"""A finished season replayed: the files of the current one, from what was known then."""

import dataclasses
from pathlib import Path

import pytest

from basket_engine import past
from basket_engine.matches import played_matches

from .conftest import mini_league_in, quick_simulate

CURRENT = mini_league_in(Path("unused"))  # nothing is written: the files are computed in memory


@pytest.fixture(scope="module")
def league(_mini):
    return past.league_at(CURRENT, _mini["lnb_stats"], 2025)


@pytest.fixture(scope="module")
def schedule(_mini, league):
    """The calendar of the mini league's 2025 season: its games as they were played."""
    return [
        {"journee": m.journee, "time": m.time, "status": "COMPLETE", "home": m.home, "away": m.away, "venue": ""}
        for m in played_matches(league.competition, _mini["lnb_stats"])
    ]


@pytest.fixture(scope="module")
def teams(_mini, league, schedule):
    """The projections of the 2025 season. Computed once: do not modify."""
    return past.teams_file(_mini["lnb_stats"], schedule, league, quick_simulate)


def without_later_seasons(lnb, season):
    """`lnb` as it was when `season` ended, the finished seasons the models are fitted on kept as they are."""
    comps = {cid: c for cid, c in lnb["competitions"].items() if c["year"] <= season}
    players = {pid: p | {"seasons": [s for s in p["seasons"] if str(s["competition"]) in comps]} for pid, p in lnb["players"].items()}
    return {"competitions": comps, "players": players}


class TestLeagueAt:
    def test_the_competition_and_the_files_of_that_season(self, league):
        assert (league.season, league.competition) == (2025, 20)
        assert league.calendar != CURRENT.calendar
        assert league.calendar.parent == CURRENT.calendar.parent

    @pytest.mark.parametrize("season", [2024, 2026, 2019])
    def test_only_the_finished_seasons_that_can_be_rated(self, mini_league, mini_lnb, season):
        with pytest.raises(ValueError, match="not a finished season"):
            past.league_at(mini_league, mini_lnb, season)

    def test_a_working_file_must_name_its_season(self, mini_league, tmp_path):
        unnamed = dataclasses.replace(mini_league, roster=tmp_path / "roster.json")
        with pytest.raises(ValueError, match="does not name its season"):
            unnamed.at(2025, 20)


class TestRoster:
    def test_every_team_of_the_season_with_what_the_front_reads(self, mini_lnb, league):
        roster = past.roster(mini_lnb, league)
        assert roster["season"] == "2025/2026"
        assert len(roster["teams"]) == 6
        for team in roster["teams"]:
            assert team["name"] and team["code"]
            for p in team["players"]:
                assert {"id", "first_name", "last_name", "position", "birth_date", "number", "height_cm", "nationality"} <= set(p)
                assert isinstance(p["position"], str) and isinstance(p["nationality"], str)

    def test_rated_as_of_the_end_of_the_season(self, mini_lnb, league):
        rated = past.rated_roster(mini_lnb, league)
        players = [p for t in rated["teams"] for p in t["players"]]
        assert any(p["rating"] for p in players)
        assert rated == past.rated_roster(without_later_seasons(mini_lnb, 2025), league)


class TestTeamsFile:
    def test_one_snapshot_per_journee_until_the_last_game(self, teams, schedule):
        assert [s["journee"] for s in teams["history"]] == list(range(max(m["journee"] for m in schedule) + 1))
        assert teams["history"][-1]["matches"] == len(schedule)
        assert teams["method"]["season"] == 2025
        assert set(teams["method"]["weights"]) == {"2024", "2023", "2022"}

    def test_the_season_is_over_at_the_last_snapshot(self, teams):
        last = teams["history"][-1]
        assert last["next"] == []
        for team in last["teams"].values():
            assert team["left"] == 0
            assert team["sos"] is None
            assert team["wins"] == team["real_wins"]

    def test_nothing_played_later_changes_it(self, teams, mini_lnb, league, schedule):
        replayed = past.teams_file(without_later_seasons(mini_lnb, 2025), schedule, league, quick_simulate)
        assert replayed["history"] == teams["history"]


class TestEloFile:
    def test_the_journees_of_the_projection(self, teams, mini_lnb, league, schedule):
        elo = past.elo_file(mini_lnb, schedule, league)
        assert [(s["journee"], s["matches"]) for s in elo["history"]] == [(s["journee"], s["matches"]) for s in teams["history"]]
        assert elo["backtest"]["games"] == teams["calibration"]["games"]
        assert elo["accuracy"]["games"] == teams["accuracy"]["games"]
