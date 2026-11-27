"""PgStore reconnect logic, exercised with a fake connection (no database needed)."""

import psycopg
import pytest
from psycopg.pq import TransactionStatus

from magang_radar import db


class FakeConn:
    def __init__(self, *, broken=False, ping_fails=False):
        self.closed = False
        self.broken = broken
        self.ping_fails = ping_fails
        self.info = type("Info", (), {"transaction_status": TransactionStatus.IDLE})()
        self.executed = []

    def execute(self, sql, params=()):
        if self.ping_fails:
            raise psycopg.OperationalError("the connection is lost")
        self.executed.append(sql)
        return self

    def close(self):
        self.closed = True


def test_fresh_connection_is_used_without_ping():
    conn = FakeConn()
    store = db.PgStore(conn, url="postgres://x")  # type: ignore[arg-type]
    assert store.conn is conn
    assert conn.executed == []


def test_idle_connection_is_pinged_and_replaced_when_dead(monkeypatch):
    dead, fresh = FakeConn(ping_fails=True), FakeConn()
    monkeypatch.setattr(db, "connect", lambda url: fresh)
    store = db.PgStore(dead, url="postgres://x")  # type: ignore[arg-type]
    store._last_used -= 60
    assert store.conn is fresh
    assert dead.closed


def test_broken_connection_is_replaced(monkeypatch):
    fresh = FakeConn()
    monkeypatch.setattr(db, "connect", lambda url: fresh)
    store = db.PgStore(FakeConn(broken=True), url="postgres://x")  # type: ignore[arg-type]
    assert store.conn is fresh


def test_no_url_means_no_reconnect():
    store = db.PgStore(FakeConn(broken=True))  # type: ignore[arg-type]
    with pytest.raises(psycopg.OperationalError):
        _ = store.conn


def test_never_pings_inside_a_transaction():
    conn = FakeConn(ping_fails=True)
    conn.info.transaction_status = TransactionStatus.INTRANS
    store = db.PgStore(conn, url="postgres://x")  # type: ignore[arg-type]
    store._last_used -= 60
    assert store.conn is conn
