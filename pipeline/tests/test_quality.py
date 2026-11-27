from magang_radar.quality import QualityInputs, run_checks


def inputs(**kw):
    base = dict(
        jobs_touched=100,
        jobs_missing_company_or_url=0,
        extraction_attempted=50,
        extraction_failed=0,
        fetched_by_source={"greenhouse": 10, "lever": 5},
        previous_fetched_by_source={"greenhouse": 12, "lever": 4},
        stale_new=0,
    )
    return QualityInputs(**{**base, **kw})


def by_name(result):
    return {c["name"]: c for c in result["checks"]}


def test_all_pass():
    r = run_checks(inputs())
    assert r["status"] == "pass"
    assert {c["status"] for c in r["checks"]} == {"pass"}


def test_missing_company_or_url_fails_above_10_percent():
    assert (
        by_name(run_checks(inputs(jobs_missing_company_or_url=10)))["missing_company_or_url"][
            "status"
        ]
        == "pass"
    )
    r = run_checks(inputs(jobs_missing_company_or_url=11))
    assert by_name(r)["missing_company_or_url"]["status"] == "fail"
    assert r["status"] == "fail"


def test_extraction_failures_warn():
    r = run_checks(inputs(extraction_failed=20))
    assert by_name(r)["extraction_failed"]["value"] == 40.0
    assert r["status"] == "warn"


def test_silent_source_warns_only_if_it_used_to_produce():
    r = run_checks(
        inputs(
            fetched_by_source={"greenhouse": 0, "lever": 0},
            previous_fetched_by_source={"greenhouse": 12},
        )
    )
    assert by_name(r)["silent_sources"]["value"] == ["greenhouse"]


def test_expired_new_jobs_fail():
    assert run_checks(inputs(stale_new=2))["status"] == "fail"


def test_empty_run_does_not_divide_by_zero():
    r = run_checks(inputs(jobs_touched=0, extraction_attempted=0))
    assert r["status"] == "pass"
