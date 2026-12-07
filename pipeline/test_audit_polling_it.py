from datetime import date

from pipeline.audit_polling_it import METRIC, compare_benchmarks, differences, poll_set


def test_window_includes_boundary_and_excludes_future_publication():
    polls = [
        {"documentId": 1, "pollster": "A", "fieldworkEnd": "2026-11-12", "publishedAt": "2026-11-12"},
        {"documentId": 2, "pollster": "A", "fieldworkEnd": "2026-11-30", "publishedAt": "2026-12-03"},
        {"documentId": 3, "pollster": "B", "fieldworkEnd": "2026-11-11", "publishedAt": "2026-11-12"},
    ]
    assert [poll["documentId"] for poll in poll_set(polls, date(2026, 12, 2))] == [1]


def test_comparison_uses_common_lists_and_treats_zero_as_present():
    result = differences({"a": 0, "b": 49, "c": 50}, {"a": 0.5, "b": 47, "d": 1}, (0.5, 1, 2))
    assert result["mae"] == 1.25
    assert result["maxAbsolute"] == 2
    assert result["byList"]["a"]["band"] == "watch"
    assert list(result["byList"]) == ["a", "b"]


def test_stale_benchmark_is_logged_without_calculating_differences():
    entry = {
        "country": "IT", "metric": METRIC,
        "source": "Example", "sourceUrl": "https://example.com/snapshot",
        "windowStart": "2026-11-01", "windowEnd": "2026-11-20", "retrievedOn": "2026-12-06",
        "shares": {"a": 12}, "method": "Illustrative", "reuse": "Test fixture",
    }
    results = compare_benchmarks([entry], {"baseline": {"a": 14}}, date(2026, 12, 2), (0.5, 1, 2), 4)
    assert not results["Example"][0]["eligible"]
    assert results["Example"][0]["comparisons"] == {}
