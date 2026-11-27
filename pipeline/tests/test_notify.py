from types import SimpleNamespace

import pytest
from pywebpush import WebPushException

from magang_radar import notify
from magang_radar.db import MemoryStore
from magang_radar.notify import Notifier, TopJob, build_message


def test_build_message_matches_spec():
    msg = build_message(5, TopJob("Data Engineer Intern", "X", 87.4))
    assert msg == "🎯 5 lowongan baru cocok hari ini, tertinggi: Data Engineer Intern @ X (87)"
    assert build_message(1, TopJob("Data Intern", None, 60)).endswith("Data Intern (60)")


@pytest.fixture
def store():
    s = MemoryStore()
    s.subscriptions = [
        {"endpoint": "https://push.example/ok", "keys": {"p256dh": "a", "auth": "b"}},
        {"endpoint": "https://push.example/gone", "keys": {"p256dh": "a", "auth": "b"}},
        {"endpoint": "https://push.example/flaky", "keys": {"p256dh": "a", "auth": "b"}},
    ]
    return s


def test_send_all_removes_gone_subscriptions(monkeypatch, store):
    calls = []

    def fake_webpush(subscription_info, data, vapid_private_key, vapid_claims, ttl):
        calls.append((subscription_info["endpoint"], data, vapid_claims, ttl))
        ep = subscription_info["endpoint"]
        if ep.endswith("gone"):
            raise WebPushException("gone", response=SimpleNamespace(status_code=410))
        if ep.endswith("flaky"):
            raise WebPushException("boom", response=SimpleNamespace(status_code=500))

    monkeypatch.setattr(notify, "webpush", fake_webpush)
    stats = Notifier("priv", "https://example.test").send_all(store, {"title": "t", "body": "b"})
    assert stats == {"sent": 1, "removed": 1, "failed": 1}
    assert [s["endpoint"] for s in store.subscriptions] == [
        "https://push.example/ok",
        "https://push.example/flaky",
    ]
    assert calls[0][2] == {"sub": "https://example.test"}
    assert calls[0][3] == notify.TTL_SECONDS
    assert '"body": "b"' in calls[0][1]
