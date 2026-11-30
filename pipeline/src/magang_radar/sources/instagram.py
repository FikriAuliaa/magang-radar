"""Instagram source via the official Graph API (Business Discovery).

For every enabled row in `instagram_accounts`, reads the account's newest posts through
`GET /{ig-user-id}?fields=business_discovery.username(...)` with the owner's token, and
turns each post into a RawItem. No scraping of instagram.com, no unofficial libraries,
no automated logins, and images are referenced by URL only (never downloaded).
"""

from __future__ import annotations

import logging
import re
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, Protocol

import httpx

from ..models import RawItem
from ..normalize import contains_keyword
from .base import USER_AGENT, FetchResult, Source

log = logging.getLogger(__name__)

GRAPH_HOST = "https://graph.facebook.com"
PAGE_SIZE = 25
NEW_ACCOUNT_LIMIT = 25
MAX_POSTS_PER_ACCOUNT = 50
ACCOUNT_DELAY_S = 1.0
MEDIA_FIELDS = "id,caption,media_type,media_url,permalink,timestamp,children{media_url,media_type}"

RATE_LIMIT_CODES = {4, 17, 32, 613}
TOKEN_INVALID_CODE = 190
USERNAME_RE = re.compile(r"^[a-z0-9._]{1,30}$")
_TOKEN_RE = re.compile(r"(access_token=)[^&\s\"']+")


def redact(text: str) -> str:
    """Strip access tokens from anything that might end up in a log or the database."""
    return _TOKEN_RE.sub(r"\1<redacted>", text)


def normalize_username(raw: str) -> str:
    return raw.strip().lstrip("@").lower()


class GraphError(Exception):
    def __init__(self, code: int | None, subcode: int | None, message: str):
        super().__init__(redact(f"Graph API error {code}/{subcode}: {message}"))
        self.code = code
        self.subcode = subcode
        self.message = redact(message)

    @property
    def rate_limited(self) -> bool:
        return self.code in RATE_LIMIT_CODES

    @property
    def token_invalid(self) -> bool:
        return self.code == TOKEN_INVALID_CODE

    def account_status(self) -> str:
        """Map an account-level error to instagram_accounts.last_status."""
        m = self.message.lower()
        if (
            self.code == 110
            or "cannot find user" in m
            or "invalid user" in m
            or "does not exist" in m
        ):
            return "not_found"
        if "business" in m or "creator" in m or "professional" in m:
            return "not_business"
        return "error"


class AccountStore(Protocol):
    def instagram_accounts(self) -> list[dict[str, Any]]: ...
    def update_instagram_account(
        self,
        account_id: int,
        *,
        status: str,
        error: str | None,
        last_media_id: str | None,
        checked_at: datetime,
    ) -> None: ...


@dataclass
class AccountInfo:
    username: str
    name: str | None
    followers: int | None
    media_count: int | None


class GraphClient:
    """Thin Business Discovery client. The token travels as a query param and is never logged."""

    def __init__(
        self,
        ig_user_id: str,
        token: str,
        version: str = "v27.0",
        http: httpx.Client | None = None,
    ):
        self.ig_user_id = ig_user_id
        self.token = token
        self.version = version
        self.http = http or httpx.Client(timeout=30.0, headers={"User-Agent": USER_AGENT})

    def discover(
        self, username: str, after: str | None = None, limit: int = PAGE_SIZE
    ) -> dict[str, Any]:
        media = f"media.after({after}).limit({limit})" if after else f"media.limit({limit})"
        fields = (
            f"business_discovery.username({username})"
            f"{{username,name,followers_count,media_count,{media}{{{MEDIA_FIELDS}}}}}"
        )
        try:
            resp = self.http.get(
                f"{GRAPH_HOST}/{self.version}/{self.ig_user_id}",
                params={"fields": fields, "access_token": self.token},
            )
        except httpx.HTTPError as exc:
            raise GraphError(None, None, f"network error: {redact(str(exc))}") from None
        try:
            body = resp.json()
        except ValueError:
            raise GraphError(None, None, f"HTTP {resp.status_code}, non-JSON response") from None
        if "error" in body:
            e = body["error"]
            raise GraphError(e.get("code"), e.get("error_subcode"), str(e.get("message", "")))
        bd = body.get("business_discovery")
        if not bd:
            raise GraphError(None, None, "response has no business_discovery")
        return bd

    def account_info(self, username: str) -> AccountInfo:
        bd = self.discover(username, limit=1)
        return AccountInfo(
            bd.get("username", username),
            bd.get("name"),
            bd.get("followers_count"),
            bd.get("media_count"),
        )


def image_urls(media: dict[str, Any]) -> list[str]:
    """Image URLs of a post (main image or carousel children). Videos have none we can use."""
    urls: list[str] = []
    if media.get("media_type") == "IMAGE" and media.get("media_url"):
        urls.append(media["media_url"])
    for child in (media.get("children") or {}).get("data", []):
        if child.get("media_type") == "IMAGE" and child.get("media_url"):
            urls.append(child["media_url"])
    return urls


def media_to_item(media: dict[str, Any], username: str) -> RawItem:
    caption = (media.get("caption") or "").strip()
    permalink = media.get("permalink")
    ts = media.get("timestamp")
    posted = datetime.fromisoformat(ts) if ts else None
    text = "\n".join(
        [
            f"Instagram account: @{username}",
            f"Post link (not an application link): {permalink}" if permalink else "",
            f"Posted: {posted.date().isoformat()}" if posted else "",
            "",
            caption,
        ]
    ).strip()
    return RawItem(
        source_kind="instagram",
        source_name="instagram",
        external_id=f"instagram:{media['id']}",
        text=text,
        url=None,  # the application link, if any, comes from extraction; permalink goes to lineage
        posted_at=posted,
        payload={
            "username": username,
            "media_id": media["id"],
            "caption": caption,
            "permalink": permalink,
            "timestamp": ts,
            "media_type": media.get("media_type"),
            "image_urls": image_urls(media),
        },
    )


def caption_wanted(caption: str, keywords: list[str], excluded: list[str]) -> bool:
    """Skip only captions that hit an excluded keyword AND none of the profile's keywords."""
    if not any(contains_keyword(caption, k) for k in excluded):
        return True
    return any(contains_keyword(caption, k) for k in keywords)


@dataclass
class InstagramFetch(FetchResult):
    """FetchResult plus Instagram-specific counters/warnings for run stats and quality."""

    skipped: int = 0
    warnings: list[str] | None = None
    token_invalid: bool = False
    rate_limited: bool = False


class InstagramSource(Source):
    kind = "instagram"

    def __init__(
        self,
        store: AccountStore,
        client: GraphClient,
        keywords: list[str],
        excluded_keywords: list[str],
        name: str = "instagram",
        sleep: Callable[[float], None] = time.sleep,
        now: Callable[[], datetime] = lambda: datetime.now(UTC),
    ):
        self.name = name
        self.store = store
        self.client = client
        self.keywords = keywords
        self.excluded = excluded_keywords
        self.sleep = sleep
        self.now = now

    def _posts_since(self, username: str, last_media_id: str | None) -> list[dict[str, Any]]:
        """Newest-first posts up to (not including) last_media_id, capped per account."""
        limit = NEW_ACCOUNT_LIMIT if last_media_id is None else MAX_POSTS_PER_ACCOUNT
        posts: list[dict[str, Any]] = []
        after: str | None = None
        while len(posts) < limit:
            bd = self.client.discover(username, after=after)
            media = bd.get("media") or {}
            for m in media.get("data", []):
                if m.get("id") == last_media_id:
                    return posts
                posts.append(m)
                if len(posts) >= limit:
                    return posts
            after = (media.get("paging") or {}).get("cursors", {}).get("after")
            if not after or not media.get("data"):
                break
        return posts

    def fetch(self) -> InstagramFetch:
        result = InstagramFetch(warnings=[])
        accounts = [a for a in self.store.instagram_accounts() if a.get("enabled", True)]
        for i, acc in enumerate(accounts):
            if i:
                self.sleep(ACCOUNT_DELAY_S)
            username = acc["username"]
            try:
                posts = self._posts_since(username, acc.get("last_media_id"))
            except GraphError as exc:
                if exc.token_invalid:
                    result.token_invalid = True
                    result.errors.append(f"@{username}: token invalid or expired")
                    result.warnings.append(
                        "Instagram access token is invalid or expired; renew it (see Pengaturan)."
                    )
                    break  # the token is shared: every other account would fail too
                if exc.rate_limited:
                    result.rate_limited = True
                    result.errors.append(
                        f"@{username}: rate limited ({exc.code}), stopping for this run"
                    )
                    break
                status = exc.account_status()
                result.errors.append(f"@{username}: {status}: {exc.message}")
                self.store.update_instagram_account(
                    acc["id"], status=status, error=exc.message[:500],
                    last_media_id=acc.get("last_media_id"), checked_at=self.now(),
                )  # fmt: skip
                continue

            result.fetched += len(posts)
            kept_before = len(result.items)
            for m in posts:
                item = media_to_item(m, username)
                if caption_wanted(item.payload["caption"], self.keywords, self.excluded):
                    result.items.append(item)
                else:
                    result.skipped += 1
            newest = posts[0]["id"] if posts else acc.get("last_media_id")
            self.store.update_instagram_account(
                acc["id"], status="ok", error=None, last_media_id=newest, checked_at=self.now()
            )
            log.info(
                "instagram @%s: %d new posts, %d kept",
                username,
                len(posts),
                len(result.items) - kept_before,
            )
        return result
