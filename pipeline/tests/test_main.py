from magang_radar.main import main, parse_args


def test_parse_args_defaults():
    args = parse_args([])
    assert args.dry_run is False
    assert args.source is None
    assert args.no_llm is False


def test_parse_args_flags():
    args = parse_args(["--dry-run", "--source", "lever", "--no-llm"])
    assert (args.dry_run, args.source, args.no_llm) == (True, "lever", True)


def test_main_dry_run_exits_zero():
    assert main(["--dry-run"]) == 0
