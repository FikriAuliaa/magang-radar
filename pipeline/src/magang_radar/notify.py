"""Web Push notifications.

Implemented in phase 5 (pywebpush + VAPID). Until then the pipeline records the
would-be notification in run stats without sending anything.
"""

from __future__ import annotations

from dataclasses import dataclass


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
