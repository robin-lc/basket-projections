"""The replay of the past seasons: nothing from the future, and a game model fitted on what was projected."""

import pytest

from basket_engine.backtest import (
    MARGIN_CAP,
    PRIOR_GAMES,
    Game,
    Model,
    as_of,
    backtestable,
    brier,
    corrections,
    evaluate,
    expected_margins,
    fit,
    margin_fit,
    past_roster,
    replay,
    score,
    shared_prior_games,
    squared_error,
)
from basket_engine.matches import played_matches

from .factories import LnbBuilder

A, B, C = 1, 2, 3
LINEUPS = {A: [11, 12, 13], B: [21, 22, 23], C: [31, 32, 33]}
T1, T2, T3 = "2025-09-19T18:00:00", "2025-09-26T18:00:00", "2025-10-03T18:00:00"


def game(time, home, away, diff, margin):
    return Game(2025, time, home, away, diff, 0.0, margin)


class TestAsOf:
    def test_later_seasons_do_not_exist(self):
        builder = LnbBuilder().competition(20, "PROB", 2025).competition(30, "PROB", 2026)
        builder.match(20, T1, A, B, (80, 70), LINEUPS).match(30, "2026-09-25T18:00:00", A, B, (80, 70), LINEUPS)
        view = as_of(builder.build(), 2025)
        assert list(view["competitions"]) == ["20"]
        assert [s["competition"] for s in view["players"]["11"]["seasons"]] == [20]


class TestBacktestable:
    def test_a_season_needs_the_one_before(self, mini_lnb):
        assert backtestable(mini_lnb, "PROB", 2026) == [2025]

    def test_only_the_seasons_before(self, mini_lnb):
        assert backtestable(mini_lnb, "PROB", 2025) == []


class TestPastRoster:
    @pytest.fixture
    def builder(self):
        return LnbBuilder().competition(20, "PROB", 2025)

    def roster(self, builder):
        lnb = builder.build()
        return {t["id"]: {p["id"]: p for p in t["players"]} for t in past_roster(20, lnb, played_matches(20, lnb))["teams"]}

    def test_players_of_the_first_sheets_are_there_from_the_start(self, builder):
        builder.match(20, T1, A, B, (80, 70), LINEUPS)
        assert "since" not in self.roster(builder)[A][11]

    def test_a_player_who_appears_later_arrives_then(self, builder):
        builder.match(20, T1, A, B, (80, 70), LINEUPS)
        builder.match(20, T2, B, A, (80, 70), LINEUPS | {A: [11, 12, 13, 14]})
        assert self.roster(builder)[A][14]["since"] == "2025-09-26"

    def test_a_traded_player_leaves_his_first_team_at_his_last_game_with_it(self, builder):
        builder.match(20, T1, A, B, (80, 70), LINEUPS)
        builder.match(20, T1, C, 4, (80, 70), {C: [32, 33, 34], 4: [41, 42, 43]})
        builder.match(20, T2, C, B, (80, 70), {B: LINEUPS[B], C: [32, 33, 34]})
        builder.log(31, 20, A, T1, B, True, (80, 70))
        builder.log(31, 20, C, T2, B, True, (80, 70), filed=A)
        teams = self.roster(builder)
        assert teams[A][31]["until"] == "2025-09-19"
        assert teams[C][31]["since"] == "2025-09-26"
        assert "until" not in teams[C][31]


class TestReplay:
    def test_every_game_of_the_season_once(self, mini_lnb):
        games = replay(mini_lnb, "PROB", 2025)
        assert len(games) == 30
        assert {g.season for g in games} == {2025}

    def test_the_first_journee_is_projected_without_a_game_of_the_season(self, mini_lnb):
        first = sorted(replay(mini_lnb, "PROB", 2025), key=lambda g: g.time)[:3]
        powers = {t: p for g in first for t, p in ((g.home, g.power_home), (g.away, g.power_away))}
        assert len(powers) == 6
        assert len(set(powers.values())) > 1  # from the season before

    def test_nothing_played_later_is_seen(self, mini_lnb):
        assert replay(as_of(mini_lnb, 2025), "PROB", 2025) == replay(mini_lnb, "PROB", 2025)


class TestCorrections:
    def test_no_weight_for_the_players_no_correction(self):
        assert corrections([(A, B, 10.0)], 0) == {A: 0.0, B: 0.0}

    def test_one_surprise_is_shared_between_the_two_teams(self):
        out = corrections([(A, B, 10.0)], 8)
        assert out[A] == pytest.approx(10 / (8 + 2))
        assert out[B] == pytest.approx(-out[A])

    def test_more_games_more_trust(self):
        few = corrections([(A, B, 10.0)], 8)[A]
        many = corrections([(A, B, 10.0), (B, A, -10.0), (A, B, 10.0)], 8)[A]
        assert few < many < 5  # towards half the surprise each

    def test_the_opponent_counts(self):
        # A and C both beat expectations by 10 against B; C then loses by 10 to A
        out = corrections([(A, B, 10.0), (C, B, 10.0), (A, C, 10.0)], 4)
        assert out[A] > out[C] > out[B]


class TestExpectedMargins:
    def test_a_game_is_expected_from_the_games_before_it_only(self):
        games = [game(T1, A, B, 4.0, 22), game(T2, A, B, 4.0, 22)]
        (_, first), (_, second) = expected_margins(games, beta=0.5, home=3.0, prior_games=4)
        assert first == pytest.approx(0.5 * 4 + 3)
        assert first < second < 22

    def test_a_margin_counts_up_to_the_cap(self):
        expected = lambda margin: expected_margins([game(T1, A, B, 0.0, margin), game(T2, A, B, 0.0, 0)], 0.5, 0.0, 4)[1][1]
        assert expected(MARGIN_CAP + 30) == expected(MARGIN_CAP)


class TestFit:
    def test_margin_fit_finds_the_slope_and_the_home_advantage(self):
        games = [game(T1, A, B, d, round(2 * d + 3)) for d in (-4.0, -2.0, 0.0, 2.0, 4.0)]
        beta, home = margin_fit(games)
        assert (beta, home) == (pytest.approx(2), pytest.approx(3))

    def test_brier(self):
        assert brier([(0.7, True), (0.7, False)]) == pytest.approx((0.09 + 0.49) / 2)

    def test_model_of_the_mini_league(self, mini_lnb):
        seasons = {2025: replay(mini_lnb, "PROB", 2025)}
        model = fit(seasons, 8)
        assert model.beta > 0
        assert model.s > 0
        assert model.prior_games == 8
        forecasts = score(model, seasons[2025])
        assert len(forecasts) == 30
        assert all(0 < p < 1 for p, _ in forecasts)

    def test_the_weight_of_the_players_is_the_best_for_all_the_leagues_together(self, mini_lnb):
        leagues = {"PROB": {2025: replay(mini_lnb, "PROB", 2025)}, "PROA": {2025: season(2025)}}
        shared = shared_prior_games(leagues)
        error = lambda n: sum(squared_error(fit(seasons, n), seasons) for seasons in leagues.values())
        assert all(error(shared) <= error(n) for n in PRIOR_GAMES)

    def test_one_season_is_evaluated_on_itself(self, mini_lnb):
        leagues = {"PROB": {2025: replay(mini_lnb, "PROB", 2025)}}
        evaluation = evaluate(leagues, "PROB")
        assert not evaluation.held_out
        model = fit(leagues["PROB"], shared_prior_games(leagues))
        assert evaluation.brier == pytest.approx(brier(score(model, leagues["PROB"][2025])))

    def test_two_seasons_are_evaluated_on_each_other(self):
        assert evaluate({"PROB": {2024: season(2024), 2025: season(2025)}}, "PROB").held_out

    def test_a_league_with_one_season_is_no_longer_there_when_its_year_is_held_out(self):
        leagues = {"PROB": {2024: season(2024), 2025: season(2025)}, "PROA": {2025: season(2025)}}
        assert evaluate(leagues, "PROB").held_out


def season(year):
    return [Game(year, f"{year}-10-{d:02}T18:00:00", A, B, float(x), 0.0, m) for d, (x, m) in enumerate(GAMES, 1)]


GAMES = [(4, 9), (-3, -6), (2, -4), (-5, -12), (1, 8), (6, 3), (-2, 5), (3, 14), (-4, -1), (0, -7)]


def test_model_is_a_plain_tuple():
    assert Model(0.5, 3.0, 7.0, 8).prior_games == 8
