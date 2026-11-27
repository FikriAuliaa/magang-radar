"""Web Push notifications (VAPID) sent after a pipeline run."""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from typing import Any, Protocol

from pywebpush import WebPushException, webpush

log = logging.getLogger(__name__)

TTL_SECONDS = 12 * 60 * 60  # a morning digest is useless by evening


@dataclass(frozen=True)
class TopJob:
    title: str
    company: str | None
    score: float


def build_message(count: int, top: TopJob) -> str:
    company = f" @ {top.company}" if top.company else ""
    return (
        f"🎯 {count} lowongan baru cocok hari ini, tertinggi: "
        f"{top.title}{company} ({round(top.score)})"
    )


class SubscriptionStore(Protocol):
    def push_subscriptions(self) -> list[dict[str, Any]]: ...
    def delete_push_subscription(self, endpoint: str) -> None: ...


@dataclass
class Notifier:
    private_key: str
    subject: str

    def send_all(self, store: SubscriptionStore, payload: dict[str, Any]) -> dict[str, int]:
        """Send one payload to every subscription; remove subscriptions that are gone."""
        stats = {"sent": 0, "removed": 0, "failed": 0}
        data = json.dumps(payload, ensure_ascii=False)
        for sub in store.push_subscriptions():
            info = {"endpoint": sub["endpoint"], "keys": sub["keys"]}
            try:
                webpush(
                    subscription_info=info,
                    data=data,
                    vapid_private_key=self.private_key,
                    vapid_claims={"sub": self.subject},
                    ttl=TTL_SECONDS,
                )
                stats["sent"] += 1
            except WebPushException as exc:
                status = exc.response.status_code if exc.response is not None else None
                if status in (404, 410):
                    store.delete_push_subscription(sub["endpoint"])
                    stats["removed"] += 1
                else:
                    log.warning("push failed (%s): %s", status, exc)
                    stats["failed"] += 1
        return stats
