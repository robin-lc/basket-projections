import dataclasses

import pytest

from basket_engine import rating
from basket_engine.boxscore import STATS, game_score, per40, totals
from basket_engine.rating import (
    AGE_DOWN,
    AGE_UP,
    RATED_MIN,
    K,
    age_factor,
    calibrate,
    coefs_at,
    notes,
    position,
    prepare,
    rate,
    rate_players,
    sub_scores,
)
from basket_engine.season import SEASON

from .factories import LnbBuilder, player, roster

SCORES = ("global", "tir", "creation", "rebond", "defense")


class TestNotes:
    def test_percentile_rank_from_0_to_100(self):
        assert notes([3, 1, 2]) == [100, 0, 50]

    def test_ties_share_their_mean_rank(self):
        assert notes([1, 1, 2]) == [25, 25, 100]

    def test_alone_is_average(self):
        assert notes([7]) == [50]

    def test_nobody(self):
        assert notes([]) == []


class TestAgeFactor:
    def test_young_player_improves_every_year(self):
        assert age_factor("2004-01-01", SEASON - 3) == pytest.approx(AGE_UP**3)

    def test_old_player_declines_every_year(self):
        assert age_factor("1985-01-01", SEASON - 2) == pytest.approx(AGE_DOWN**2)

    def test_prime_years_are_flat(self):
        assert age_factor(f"{SEASON - 28}-01-01", SEASON - 3) == 1.0

    def test_unknown_birth_date_is_flat(self):
        assert age_factor(None, SEASON - 3) == 1.0

    def test_current_season_needs_no_projection(self):
        assert age_factor("2004-01-01", SEASON) == 1.0


@pytest.mark.parametrize(
    ("raw", "expected"),
    [("1 - Meneur", "1"), ("4/5 - Intérieur", "4"), ("Meneur", "?"), ("", "?"), (None, "?")],
)
def test_position_is_the_first_digit(raw, expected):
    assert position(raw) == expected


class TestSubScores:
    def test_keys(self):
        assert set(sub_scores(dict.fromkeys(STATS, 1.0))) == set(SCORES)

    def test_shooting_is_points_times_efficiency(self):
        s = dict.fromkeys(STATS, 0.0) | {"pts": 20, "fga": 10, "fta": 0}
        assert sub_scores(s)["tir"] == pytest.approx(20 * 20 / 20)  # 1 point per shot attempt × 2

    def test_no_shot_no_shooting_score(self):
        assert sub_scores(dict.fromkeys(STATS, 0.0))["tir"] == 0

    def test_global_is_the_game_score(self):
        s = {k: float(i) for i, k in enumerate(STATS)}
        assert sub_scores(s)["global"] == game_score(s)


def movers(builder, n, league="PROA", ref="PROB", ratio=0.5):
    """`n` players with a season in `league` then one in `ref`, where they score `ratio` times as much."""
    for pid in range(n):
        builder.totals(pid, 21, 900, minutes=600, pts=300).totals(pid, 30, 1, minutes=600, pts=300 * ratio)
    return builder


class TestCalibrate:
    @pytest.fixture
    def builder(self):
        return (
            LnbBuilder()
            .competition(21, "PROA", 2025)
            .competition(30, "PROB", 2026)
            .competition(20, "PROB", 2025)
            .competition(31, "PROA", 2026)
        )

    def coefs(self, builder, ref):
        lnb = builder.build()
        comps = {int(k): v for k, v in lnb["competitions"].items()}
        seasons = {pid: {s["competition"]: totals(s["games"]) for s in p["seasons"]} for pid, p in lnb["players"].items()}
        return calibrate(seasons, comps, ref)

    def test_rated_league_is_1(self, builder):
        assert self.coefs(builder, "PROB")["PROB"] == (1.0, True)

    def test_measured_from_the_players_who_moved(self, builder):
        coef, calibrated = self.coefs(movers(builder, rating.CALIB_PAIRS), "PROB")["PROA"]
        assert calibrated
        assert coef == pytest.approx(0.5)  # what a Betclic Élite stat line is worth in Élite 2, in this made-up world

    def test_too_few_movers_keeps_the_provisional_coefficient(self, builder):
        assert self.coefs(movers(builder, rating.CALIB_PAIRS - 1), "PROB")["PROA"] == (rating.PROVISIONAL["PROA"], False)

    def test_small_seasons_are_not_pairs(self, builder):
        for pid in range(rating.CALIB_PAIRS):
            builder.totals(pid, 21, 900, minutes=rating.CALIB_MIN - 1, pts=100).totals(pid, 30, 1, minutes=600, pts=100)
        assert self.coefs(builder, "PROB")["PROA"][1] is False

    def test_moves_count_in_both_directions(self, builder):
        for pid in range(rating.CALIB_PAIRS):  # Élite 2 last season, Betclic Élite this season
            builder.totals(pid, 20, 1, minutes=600, pts=150).totals(pid, 31, 900, minutes=600, pts=300)
        assert self.coefs(builder, "PROB")["PROA"] == (pytest.approx(0.5), True)

    def test_provisional_coefficients_are_brought_to_the_scale_of_the_rated_league(self, builder):
        # rating Betclic Élite without any mover: Élite 2 = 1 / 1.3, the Espoirs follow
        coefs = self.coefs(builder, "PROA")
        assert coefs["PROA"] == (1.0, True)
        assert coefs["PROB"] == (pytest.approx(1 / 1.3), False)
        assert coefs["ESPA"] == (pytest.approx(0.6 / 1.3), False)

    def test_provisional_coefficients_follow_the_measured_elite_2(self, builder):
        for pid in range(rating.CALIB_PAIRS):  # Élite 2 then Betclic Élite, half the production
            builder.totals(pid, 20, 1, minutes=600, pts=300).totals(pid, 31, 900, minutes=600, pts=150)
        coefs = self.coefs(builder, "PROA")
        assert coefs["PROB"] == (pytest.approx(0.5), True)
        assert coefs["ESPA"] == (pytest.approx(0.6 * 0.5), False)

    def test_says_what_it_measured(self, builder, capsys):
        self.coefs(movers(builder, rating.CALIB_PAIRS), "PROB")
        out = capsys.readouterr().out
        assert "coef PROA: 0.50 (15 transfers)" in out
        assert "coef ESPA: 0.60 (0 transfers, provisional)" in out


class TestCoefsAt:
    """15 players moved from Betclic Élite to Élite 2 this season: their Élite 2 games are dated 2000-01-01 to 10."""

    @pytest.fixture
    def ctx(self):
        builder = LnbBuilder().competition(21, "PROA", SEASON - 1).competition(20, "PROB", SEASON - 1).competition(30, "PROB", SEASON)
        builder.totals(900, 20, 1, minutes=600, pts=200)  # last season of the rated league: the position means
        return prepare(movers(builder, rating.CALIB_PAIRS).build(), "PROB")

    def test_without_cutoff_every_game_counts(self, ctx):
        assert coefs_at(ctx, None) is ctx.coefs
        assert ctx.coefs["PROA"] == (pytest.approx(0.5), True)

    def test_games_played_after_the_cutoff_are_left_out(self, ctx):
        assert coefs_at(ctx, "")["PROA"] == (rating.PROVISIONAL["PROA"], False)
        # 5 of their 10 games: 300 minutes, the least a season needs to count
        assert coefs_at(ctx, "2000-01-05T20:00:00")["PROA"] == (pytest.approx(0.5), True)
        assert coefs_at(ctx, "2000-01-04T20:00:00")["PROA"][1] is False

    def test_says_nothing(self, ctx, capsys):
        capsys.readouterr()
        coefs_at(ctx, "")
        assert capsys.readouterr().out == ""

    def test_the_ratings_as_of_a_journee_use_them(self, ctx):
        team = roster({1: [player(0)]})
        before, now = rate_players(ctx, team, "")["0"], rate_players(ctx, team, None)["0"]
        assert before["data"]["cur"] == 0
        assert now["data"]["cur"] == 600
        past_only = lambda coef: rate_players(dataclasses.replace(ctx, coefs=ctx.coefs | {"PROA": coef}, cur_games={}), team)["0"]["fill"]
        assert before["fill"] == past_only((rating.PROVISIONAL["PROA"], False))
        assert before["fill"] != past_only(ctx.coefs["PROA"])


class TestPrepare:
    def test_context_of_the_mini_league(self, mini_lnb):
        ctx = prepare(mini_lnb, "PROB")
        assert ctx.ref == "PROB"
        assert set(ctx.pos40) == {"1", "2", "3", "4", "5"}  # positions seen in Élite 2 last season
        assert set(ctx.all40) == set(STATS)

    def test_current_games_are_those_of_the_rated_league_this_season(self, mini_lnb):
        ctx = prepare(mini_lnb, "PROB")
        assert len(ctx.cur_games["10101"]) == 5  # Alpha has played 5 games
        assert ctx.cur_games["10106"] == []  # an Espoir: his games of the season are in ESPB


class TestRatePlayers:
    """A league of one position where everybody averaged 10 points in 20 minutes last season, and nothing else."""

    @pytest.fixture
    def builder(self):
        b = LnbBuilder().competition(20, "PROB", SEASON - 1).competition(30, "PROB", SEASON).competition(22, "ESPB", SEASON - 1)
        for pid in (1, 2, 3):
            b.totals(pid, 20, 1, minutes=1000, pts=500)
        return b

    MEAN = 20.0  # points per 40 minutes of the position = its game score

    def test_unknown_player_is_the_position_mean_and_unrated(self, builder):
        out = rate_players(prepare(builder.build(), "PROB"), roster({1: [player(99)]}))["99"]
        assert out["fill"] == self.MEAN
        assert out["gs40"] is None
        assert out["rating"] is None
        assert out["data"] == {"lnb": {}, "esp": {}, "eff": 0, "cur": 0}

    def test_unknown_position_gets_the_league_mean(self, builder):
        out = rate_players(prepare(builder.build(), "PROB"), roster({1: [player(99, position=None)]}))["99"]
        assert out["fill"] == self.MEAN

    def test_history_is_shrunk_towards_the_position_mean(self, builder):
        builder.totals(50, 20, 1, minutes=750, pts=750)  # 40 points per 40 minutes
        ctx = prepare(builder.build(), "PROB")
        mean = game_score(ctx.pos40["1"])
        out = rate_players(ctx, roster({1: [player(50, birth_date=f"{SEASON - 28}-01-01")]}))["50"]
        assert out["data"]["eff"] == 750  # last season counts in full
        assert out["fill"] == pytest.approx((40 * 750 + mean * K) / (750 + K), abs=0.01)

    def test_older_seasons_weigh_less(self, builder):
        builder.competition(10, "PROB", SEASON - 3).totals(50, 10, 1, minutes=900, pts=900)
        out = rate_players(prepare(builder.build(), "PROB"), roster({1: [player(50)]}))["50"]
        assert out["data"]["eff"] == 300  # weight 1 of 3

    def test_uncalibrated_league_counts_half(self, builder):
        builder.totals(50, 22, 1, minutes=600, pts=600)
        out = rate_players(prepare(builder.build(), "PROB"), roster({1: [player(50)]}))["50"]
        assert out["data"] == {"lnb": {}, "esp": {SEASON - 1: 600}, "eff": 300, "cur": 0}

    def test_rated_from_the_threshold(self, builder):
        builder.totals(50, 20, 1, minutes=RATED_MIN, pts=50).totals(51, 20, 1, minutes=RATED_MIN - 1, pts=50)
        out = rate_players(prepare(builder.build(), "PROB"), roster({1: [player(50), player(51)]}))
        assert out["50"]["rating"] is not None
        assert out["50"]["gs40"] == out["50"]["fill"]
        assert out["51"]["rating"] is None

    def test_season_games_count_up_to_the_cutoff(self, builder):
        for day in ("05", "12", "19"):
            builder.log(50, 30, 1, f"2026-10-{day}T18:00:00", 2, True, (80, 70), minutes=40, pts=40)
        ctx = prepare(builder.build(), "PROB")
        team = roster({1: [player(50)]})
        minutes = lambda cutoff: rate_players(ctx, team, cutoff)["50"]["data"]["cur"]
        assert (minutes(""), minutes("2026-10-12T18:00:00"), minutes(None)) == (0, 80, 120)

    def test_rating_block(self, builder):
        builder.totals(50, 20, 1, minutes=1000, pts=900).totals(51, 20, 1, minutes=120, pts=30)
        out = rate_players(prepare(builder.build(), "PROB"), roster({1: [player(50), player(51)]}))
        best, worst = out["50"]["rating"], out["51"]["rating"]
        assert (best["global"], worst["global"]) == (100, 0)
        assert set(best) == {*SCORES, "minutes_season", "fiabilite", "provisoire"}
        assert (best["provisoire"], worst["provisoire"]) == (False, True)  # under K minutes: mostly the position mean
        assert 0 < worst["fiabilite"] < best["fiabilite"] < 1

    def test_young_player_is_projected_upwards(self, builder):
        builder.totals(50, 20, 1, minutes=1000, pts=600).totals(51, 20, 1, minutes=1000, pts=600)
        out = rate_players(
            prepare(builder.build(), "PROB"),
            roster({1: [player(50, birth_date=f"{SEASON - 20}-01-01"), player(51, birth_date=f"{SEASON - 28}-01-01")]}),
        )
        assert out["50"]["fill"] > out["51"]["fill"]


class TestRate:
    def test_writes_the_ratings_and_the_thresholds_into_the_roster(self, mini_lnb, mini_roster):
        out = rate(mini_lnb, mini_roster, "PROB")
        assert out is mini_roster
        assert (out["min_threshold"], out["provisional_threshold"]) == (RATED_MIN, K)
        players = [p for t in out["teams"] for p in t["players"]]
        assert all({"rating", "gs40", "fill", "data"} <= set(p) for p in players)

    def test_mini_league_ratings(self, mini_rated):
        by_name = {f"{p['first_name']} {p['last_name']}": p for t in mini_rated["teams"] for p in t["players"]}
        assert by_name["Inconnu Alpha"]["rating"] is None  # no LNB data at all
        assert by_name["Joker Charlie"]["rating"] is None  # two games so far
        assert by_name["Espoir Bravo"]["rating"] is None  # 4 Espoirs games: under the threshold
        assert by_name["Espoir Alpha"]["rating"] is not None  # a full Espoirs season
        rated = [p["rating"] for p in by_name.values() if p["rating"]]
        assert all(0 <= r[k] <= 100 for r in rated for k in SCORES)
        assert {r["global"] for r in rated} >= {0, 100}


def test_per40_of_a_position_mean_is_minutes_weighted():
    b = LnbBuilder().competition(20, "PROB", SEASON - 1).competition(30, "PROB", SEASON)
    b.totals(1, 20, 1, minutes=300, pts=300).totals(2, 20, 1, minutes=100, pts=0)
    ctx = prepare(b.build(), "PROB")
    assert ctx.pos40["1"]["pts"] == pytest.approx(per40(totals([{"min": 400, "pts": 300}]))["pts"])
