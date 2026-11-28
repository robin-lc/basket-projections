import pytest

from basket_engine.boxscore import STATS, game_score, per40, totals

# 40 minutes: 7/14 from the field (2 threes), 4/5 at the line, 20 points
GAME = {
    "min": 40,
    "two_r": 5,
    "two_t": 10,
    "three_r": 2,
    "three_t": 4,
    "lr": 4,
    "lt": 5,
    "pts": 20,
    "ro": 2,
    "rd": 6,
    "pd": 5,
    "in": 2,
    "ct": 1,
    "bp": 3,
    "fte": 2,
}


def test_totals_adds_field_goals_from_twos_and_threes():
    t = totals([GAME])
    assert (t["fgm"], t["fga"], t["ftm"], t["fta"]) == (7, 14, 4, 5)


def test_totals_unswaps_the_rebounds_of_the_lnb_api():
    t = totals([GAME])
    assert (t["orb"], t["drb"]) == (6, 2)  # API "rd" = offensive, "ro" = defensive


def test_totals_sums_games_and_counts_them():
    t = totals([GAME, GAME, {"min": 5, "pts": 2}])
    assert (t["gp"], t["min"], t["pts"]) == (3, 85, 42)


def test_totals_reads_missing_and_null_stats_as_zero():
    t = totals([{"min": None, "pts": None}, {}])
    assert t["gp"] == 2
    assert all(t[k] == 0 for k in [*STATS, "min"])


def test_totals_of_no_game_is_all_zero():
    assert totals([])["min"] == 0


def test_game_score_formula():
    # 20 + 0.4×7 − 0.7×14 − 0.4×(5−4) + 0.7×6 + 0.3×2 + 2 + 0.7×5 + 0.7×1 − 0.4×2 − 3
    assert game_score(totals([GAME])) == pytest.approx(19.8)


def test_per40_scales_to_forty_minutes():
    t = totals([GAME, GAME])  # 80 minutes
    assert per40(t) == {k: pytest.approx(totals([GAME])[k]) for k in STATS}


def test_per40_fails_without_minutes():
    with pytest.raises(ZeroDivisionError):
        per40(totals([]))
