"""Print the Page access token for the Page linked to IG_USER_ID (stdout only, for piping).

Reads IG_ACCESS_TOKEN from pipeline/.env. If it is a 60-day USER token, exchanges it via
GET /me/accounts for the Page token (which does not expire). If it is already a PAGE
token, prints it unchanged. Never logs the token; errors go to stderr without it.
"""

from __future__ import annotations

import os
import sys

import httpx

from magang_radar.main import ROOT, load_dotenv


def main() -> int:
    load_dotenv(ROOT / ".env")
    token, ig_user = os.environ.get("IG_ACCESS_TOKEN"), os.environ.get("IG_USER_ID")
    app_id, secret = os.environ.get("META_APP_ID"), os.environ.get("META_APP_SECRET")
    version = os.environ.get("GRAPH_API_VERSION") or "v27.0"
    if not (token and ig_user and app_id and secret):
        print(
            "missing IG_ACCESS_TOKEN / IG_USER_ID / META_APP_ID / META_APP_SECRET in .env",
            file=sys.stderr,
        )
        return 2
    g = f"https://graph.facebook.com/{version}"
    info = httpx.get(
        f"{g}/debug_token", params={"input_token": token, "access_token": f"{app_id}|{secret}"}
    ).json()
    data = info.get("data") or {}
    if not data.get("is_valid"):
        print("IG_ACCESS_TOKEN is not valid; generate and extend a new one", file=sys.stderr)
        return 1
    if data.get("type") == "PAGE":
        print(token)
        return 0
    pages = httpx.get(
        f"{g}/me/accounts",
        params={"fields": "access_token,instagram_business_account", "access_token": token},
    ).json()
    for page in pages.get("data", []):
        if (page.get("instagram_business_account") or {}).get("id") == ig_user and page.get(
            "access_token"
        ):
            print(page["access_token"])
            return 0
    print("no Page linked to IG_USER_ID found for this token", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
