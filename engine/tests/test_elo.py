"""Elo ratings: the update rule, what a club keeps between two seasons, and the file of the mini league."""

import copy
from pathlib import Path

import pytest

from basket_engine.elo import (
    GRID,
    PROMOTED,
    RELEGATED,
    START,
    STAYED,
    Clubs,
    Params,
    Season,
    fit,
    play,
    ratings_file,
    run,
    season_start,
    seasons,
    win_probability,
)
from basket_engine.matches import Match

from .conftest import mini_league_in
from .factories import LnbBuilder

A, B, C = 1, 2, 3
LINEUPS = {A: [11, 12, 13], B: [21, 22, 23], C: [31, 32, 33]}
PLAIN = Params(k=20, home=0, carry=0.5, promoted=100, relegated=60, margin=False)


def match(home, away, margin, time="2025-09-19T18:00:00"):
    return Match(1, home, away, margin, time)


class TestWinProbability:
    def test_equal_teams_on_neutral_ground_are_even(self):
        assert win_probability(1500, 1500, PLAIN) == 0.5

    def test_400_points_are_odds_of_10_to_1(self):
        assert win_probability(1900, 1500, PLAIN) == pytest.approx(10 / 11)

    def test_the_home_advantage_counts_as_rating_points(self):
        assert win_probability(1500, 1900, PLAIN._replace(home=400)) == 0.5


class TestPlay:
    def test_the_winner_takes_what_the_loser_gives(self):
        ratings = {A: 1500.0, B: 1500.0}
        assert play(ratings, [match(A, B, 5)], PLAIN) == [(0.5, True)]
        assert ratings == {A: 1510.0, B: 1490.0}

    def test_an_upset_moves_the_ratings_more(self):
        expected, upset = {A: 1700.0, B: 1500.0}, {A: 1700.0, B: 1500.0}
        play(expected, [match(A, B, 5)], PLAIN)
        play(upset, [match(A, B, -5)], PLAIN)
        assert upset[B] - 1500 > 3 * (expected[A] - 1700)

    def test_a_game_is_forecast_with_the_games_before_it(self):
        ratings = {A: 1500.0, B: 1500.0}
        first, second = play(ratings, [match(A, B, 5), match(A, B, 5, "2025-09-26T18:00:00")], PLAIN)
        assert first[0] == 0.5 < second[0]

    def test_a_larger_win_moves_more_when_the_margin_counts(self):
        def gain(margin):
            ratings = {A: 1500.0, B: 1500.0}
            play(ratings, [match(A, B, margin)], PLAIN._replace(margin=True))
            return ratings[A] - 1500

        assert gain(10) == pytest.approx(10)
        assert gain(2) < gain(10) < gain(25) == gain(60)


class TestSeasonStart:
    def start(self, origin, last):
        return season_start(Season(2026, [], {A: 10, B: 20}, origin), last, PLAIN)

    def test_a_club_keeps_a_share_of_its_gap_to_the_mean(self):
        assert self.start({A: STAYED, B: STAYED}, {10: 1700, 20: 1300}) == {A: 1600, B: 1400}

    def test_newcomers_start_below_or_above_the_mean_which_stays_where_it_is(self):
        start = self.start({A: PROMOTED, B: RELEGATED}, {})
        assert start[B] - start[A] == 160
        assert sum(start.values()) / 2 == START


class TestClubs:
    def test_a_club_is_followed_through_a_new_name_or_a_new_code(self):
        clubs = Clubs()
        vichy = clubs.number(1, ("VCM", "Vichy"))
        assert clubs.number(2, ("VIC", "Vichy")) == vichy
        assert clubs.number(3, ("VIC", "Vichy-Clermont")) == vichy
        assert clubs.number(4, ("BLO", "Blois")) != vichy

    def test_without_labels_a_team_is_its_id(self):
        clubs = Clubs()
        assert clubs.number(1, (None, None)) == clubs.number(1, (None, None)) != clubs.number(2, (None, None))


class TestSeasons:
    @pytest.fixture
    def lnb(self):
        builder = LnbBuilder().competition(20, "PROB", 2025).competition(21, "PROA", 2025).competition(30, "PROB", 2026)
        builder.match(20, "2025-09-19T18:00:00", A, B, (80, 70), LINEUPS)
        builder.match(21, "2025-09-19T18:00:00", C, 4, (80, 70), {C: [31, 32, 33], 4: [41, 42, 43]})
        builder.match(30, "2026-09-25T18:00:00", A, C, (80, 70), LINEUPS)
        builder.match(30, "2026-10-02T18:00:00", 5, A, (80, 70), {A: LINEUPS[A], 5: [51, 52, 53]})
        return builder.build()

    def test_only_the_seasons_of_the_league_in_order(self, lnb):
        assert [s.year for s in seasons(lnb, "PROB", 2026)] == [2025, 2026]

    def test_where_each_club_was_the_season_before(self, lnb):
        assert seasons(lnb, "PROB", 2026)[-1].origin == {A: STAYED, C: RELEGATED, 5: PROMOTED}

    def test_nobody_comes_down_into_the_top_league(self, lnb):
        lnb["competitions"]["31"] = {"abbrev": "PROA", "name": "PROA", "year": 2026}
        for p in lnb["players"].values():
            for s in p["seasons"]:
                s["competition"] = 31 if s["competition"] == 30 else s["competition"]
        assert seasons(lnb, "PROA", 2026)[-1].origin == {A: PROMOTED, C: STAYED, 5: PROMOTED}

    def test_two_teams_of_a_season_cannot_be_the_same_club(self, lnb):
        for p in lnb["players"].values():
            for s in p["seasons"]:
                for g in s["games"]:
                    g["away_team"]["team_code"] = "SAME"
        with pytest.raises(ValueError, match="same club"):
            seasons(lnb, "PROB", 2026)


class TestFit:
    def played(self, years):
        games = [match(A, B, 8), match(B, C, -3), match(C, A, -12), match(B, A, -6)]
        return [Season(y, games, {A: 10, B: 20, C: 30}, dict.fromkeys((A, B, C), STAYED)) for y in years]

    def test_one_scored_season_is_forecast_with_its_own_parameters(self):
        fitted = fit(self.played([2024, 2025]), [2025])
        assert (fitted.games, fitted.held_out) == (4, False)
        assert fitted.params in GRID

    def test_two_scored_seasons_forecast_each_other(self):
        fitted = fit(self.played([2023, 2024, 2025]), [2024, 2025])
        assert (fitted.games, fitted.held_out) == (8, True)

    def test_the_ratings_carry_over_from_a_season_to_the_next(self):
        (first, _), (second, _) = run(self.played([2024, 2025]), PLAIN)
        assert set(first.values()) == {START}
        assert second[A] > START > second[B]


@pytest.fixture(scope="module")
def file(_mini):
    """The Elo file of the mini league. Computed once: do not modify."""
    return ratings_file(_mini["lnb_stats"], copy.deepcopy(_mini["roster"]), _mini["calendar"]["matches"], mini_league_in(Path("unused")))


class TestRatingsFile:
    def test_one_snapshot_per_journee_of_the_projection(self, file, mini_projection):
        assert [(s["journee"], s["matches"]) for s in file["history"]] == [(s["journee"], s["matches"]) for s in mini_projection["history"]]

    def test_every_team_is_rated_around_the_league_mean(self, file, mini_projection):
        for snap in file["history"]:
            assert sorted(map(str, snap["ratings"])) == sorted(str(t["id"]) for t in mini_projection["teams"])
            assert sum(snap["ratings"].values()) / len(snap["ratings"]) == pytest.approx(START, abs=0.1)

    def test_the_games_lead_from_the_first_ratings_to_the_latest(self, file):
        first, latest = file["history"][0]["ratings"], file["history"][-1]["ratings"]
        assert len(file["games"]) == file["history"][-1]["matches"]
        for team, rating in first.items():
            moves = [g["change"] if g["home"] == team else -g["change"] for g in file["games"] if team in (g["home"], g["away"])]
            assert rating + sum(moves) == pytest.approx(latest[team], abs=1)

    def test_the_winner_of_a_game_gains_points(self, file):
        assert all((g["change"] > 0) == (g["margin"] > 0) for g in file["games"])

    def test_the_next_journee_is_forecast_like_the_projection_s(self, file, mini_projection):
        for mine, theirs in zip(file["history"], mini_projection["history"], strict=True):
            assert [(m["home"], m["away"]) for m in mine["next"]] == [(m["home"], m["away"]) for m in theirs["next"]]

    def test_the_forecasts_checked_are_the_projection_s(self, file, mini_projection):
        assert file["accuracy"]["games"] == mini_projection["accuracy"]["games"]
        assert file["backtest"]["seasons"] == mini_projection["calibration"]["seasons"]
        assert file["backtest"]["games"] == mini_projection["calibration"]["games"]

    def test_every_team_is_rated_before_it_has_played(self, mini_lnb, mini_roster, mini_schedule, mini_league):
        first = min(m["time"] for m in mini_schedule)[:19]
        lnb = {
            "competitions": mini_lnb["competitions"],
            "players": {
                pid: p | {"seasons": [s | {"games": [g for g in s["games"] if g["match_time_utc"] <= first]} for s in p["seasons"]]}
                for pid, p in mini_lnb["players"].items()
            },
        }
        file = ratings_file(lnb, mini_roster, mini_schedule, mini_league)
        assert len(file["history"][0]["ratings"]) == len(mini_roster["teams"])
        assert len(file["history"][0]["next"]) == sum(m["journee"] == 1 for m in mini_schedule)

    def test_a_league_without_a_past_season_cannot_be_fitted(self, mini_roster, mini_schedule, mini_league):
        lnb = LnbBuilder().competition(30, "PROB", 2026).match(30, "2026-09-25T18:00:00", A, B, (80, 70), LINEUPS).build()
        with pytest.raises(ValueError, match="no past season"):
            ratings_file(lnb, mini_roster, mini_schedule, mini_league)
