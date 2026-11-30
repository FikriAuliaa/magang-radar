import pytest

from magang_radar import main as cli


def test_parse_args_defaults():
    args = cli.parse_args([])
    assert (args.dry_run, args.source, args.no_llm) == (False, None, False)


def test_parse_args_flags():
    args = cli.parse_args(["--dry-run", "--source", "lever", "--no-llm"])
    assert (args.dry_run, args.source, args.no_llm) == (True, "lever", True)


@pytest.fixture
def no_env(monkeypatch):
    monkeypatch.setattr(cli, "load_dotenv", lambda _path: None)
    for key in ("DATABASE_URL", "ANTHROPIC_API_KEY"):
        monkeypatch.delenv(key, raising=False)


def test_real_run_requires_database_url(no_env):
    assert cli.main(["--no-llm"]) == 2


def test_llm_run_requires_api_key(no_env):
    assert cli.main(["--dry-run"]) == 2


def test_build_sources_respects_selection(monkeypatch):
    monkeypatch.delenv("GMAIL_ADDRESS", raising=False)
    assert [s.name for s in cli.build_sources("lever", [])] == ["lever"]
    assert [s.name for s in cli.build_sources(None, [])] == ["greenhouse", "lever"]
    assert cli.build_sources("gmail", []) == []
    monkeypatch.setenv("GMAIL_ADDRESS", "someone@example.com")
    monkeypatch.setenv("GMAIL_APP_PASSWORD", "abcd efgh ijkl mnop")
    assert [s.name for s in cli.build_sources(None, [])] == [
        "gmail-job-alerts",
        "greenhouse",
        "lever",
    ]


def test_instagram_source_needs_token_and_can_be_disabled(monkeypatch):
    from magang_radar.db import MemoryStore

    store = MemoryStore()
    monkeypatch.delenv("GMAIL_ADDRESS", raising=False)
    monkeypatch.delenv("IG_ACCESS_TOKEN", raising=False)
    monkeypatch.setenv("IG_USER_ID", "17841412911937457")
    assert cli.build_sources("instagram", [], store=store) == []
    monkeypatch.setenv("IG_ACCESS_TOKEN", "token")
    assert [s.name for s in cli.build_sources("instagram", [], store=store)] == ["instagram"]
    monkeypatch.setenv("INSTAGRAM_ENABLED", "false")
    assert cli.build_sources("instagram", [], store=store) == []
