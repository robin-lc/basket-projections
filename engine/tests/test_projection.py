import pytest

from basket_engine.backtest import as_of
from basket_engine.league import ZONES
from basket_engine.matches import Match, played_matches
from basket_engine.projection import (
    DECISIVE,
    Calibration,
    accuracy,
    calibrate,
    cutoffs,
    last_journee,
    main_stake,
    official_journees,
    results_corrections,
)
from basket_engine.rotation import ROTATION

J1, J2, J3 = "2026-09-25", "2026-10-02", "2026-10-09"


def calendar(*journees):
    """Calendar entries from, per journée, its (date, home, away) games; journées are numbered from 1."""
    return [
        {"journee": j, "time": f"{day}T18:00:00.000Z", "home": h, "away": a} for j, games in enumerate(journees, 1) for day, h, a in games
    ]


def played(journee, day, home, away, margin=5):
    return Match(journee, home, away, margin, f"{day}T18:00:00")


SCHEDULE = calendar([(J1, 1, 2), (J1, 3, 4)], [(J2, 1, 3), (J2, 2, 4)], [(J3, 1, 4), (J3, 2, 3)])


class TestOfficialJournees:
    def test_the_calendar_decides(self):
        # 2-3 is game 1 of both teams, but it is the journée 3 game, brought forward
        assert official_journees([played(1, "2026-09-20", 2, 3)], SCHEDULE)[0].journee == 3

    def test_a_game_the_calendar_does_not_know_keeps_its_journee(self):
        assert official_journees([played(2, J2, 8, 9)], SCHEDULE)[0].journee == 2

    def test_home_and_away_are_two_different_games(self):
        assert official_journees([played(1, J1, 2, 1)], SCHEDULE)[0].journee == 1


class TestLastJournee:
    def test_before_the_season(self):
        assert last_journee([], SCHEDULE) == 0

    def test_a_journee_half_played_counts(self):
        assert last_journee([played(1, J1, 1, 2), played(1, J1, 3, 4), played(2, J2, 1, 3)], SCHEDULE) == 2

    def test_a_game_brought_forward_does_not_start_its_journee(self):
        three = calendar([(J1, 1, 2), (J1, 3, 4), (J1, 5, 6)], [(J2, 1, 3), (J2, 2, 5), (J2, 4, 6)])
        assert last_journee([played(1, J1, 1, 2), played(1, J1, 3, 4), played(1, J1, 5, 6), played(2, "2026-09-27", 1, 3)], three) == 1


class TestCutoffs:
    def test_before_the_season(self):
        assert cutoffs([], SCHEDULE, 0) == [""]

    def test_each_journee_is_seen_as_of_its_last_game(self):
        matches = [played(1, J1, 1, 2), played(1, J1, 3, 4), played(2, J2, 1, 3), played(2, J2, 2, 4)]
        assert cutoffs(matches, SCHEDULE, 2) == ["", f"{J1}T18:00:00", f"{J2}T18:00:00"]

    def test_a_postponed_game_does_not_move_the_cutoff_of_its_journee(self):
        late = played(1, "2026-10-05", 3, 4)  # journée 1, played after journée 2
        matches = [played(1, J1, 1, 2), played(2, J2, 1, 3), played(2, J2, 2, 4), late, played(3, J3, 1, 4)]
        assert cutoffs(matches, SCHEDULE, 3)[1] == f"{J1}T18:00:00"

    def test_the_latest_journee_sees_every_game_played(self):
        late = played(1, "2026-10-05", 3, 4)
        matches = [played(1, J1, 1, 2), played(2, J2, 1, 3), played(2, J2, 2, 4), late]
        assert cutoffs(matches, SCHEDULE, 2)[2] == "2026-10-05T18:00:00"

    def test_a_game_brought_forward_does_not_move_the_cutoffs_before_its_journee(self):
        early = played(3, "2026-09-28", 2, 3)
        matches = [played(1, J1, 1, 2), played(1, J1, 3, 4), early, played(2, J2, 1, 3), played(2, J2, 2, 4), played(3, J3, 1, 4)]
        assert cutoffs(matches, SCHEDULE, 3) == ["", f"{J1}T18:00:00", f"{J2}T18:00:00", f"{J3}T18:00:00"]

    def test_a_journee_wholly_postponed_keeps_the_previous_cutoff(self):
        matches = [played(1, J1, 1, 2), played(1, J1, 3, 4), played(3, J3, 1, 4), played(3, J3, 2, 3)]
        assert cutoffs(matches, SCHEDULE, 3)[2] == f"{J1}T18:00:00"

    def test_cutoffs_never_go_back_in_time(self, mini_lnb, mini_schedule):
        matches = official_journees(played_matches(30, mini_lnb), mini_schedule)
        out = cutoffs(matches, mini_schedule, last_journee(matches, mini_schedule))
        assert out == sorted(out)
        assert len(out) == 5


class TestMainStake:
    GAME = {"home": 1, "away": 2}

    def test_the_zone_the_game_moves_most(self):
        stakes = {(1, 2): {1: {"promotion": (0.30, 0.25), "playoffs": (0.9, 0.5), "relegation": (0.0, 0.1)}}}
        assert main_stake(stakes, self.GAME, 1) == {"zone": "playoffs", "win": 0.9, "loss": 0.5}

    def test_rounded_to_three_decimals(self):
        stakes = {(1, 2): {1: {"playin": (0.12345, 0.98765)}}}
        assert main_stake(stakes, self.GAME, 1) == {"zone": "playin", "win": 0.123, "loss": 0.988}

    def test_none_for_a_game_that_is_not_tracked(self):
        assert main_stake({}, self.GAME, 1) is None


class TestCalibrate:
    def test_game_model_of_the_mini_league(self, mini_lnb):
        cal = calibrate(mini_lnb, "PROB")
        assert cal["seasons"] == [2025]  # 2024 has no season before it for the position means
        assert cal["games"] == 30  # 6 teams, double round robin
        assert cal["beta"] > 0  # stronger teams win by more
        assert cal["k"] == pytest.approx(cal["beta"] / cal["s"])
        assert cal["sigma"] > 0
        assert 0 < cal["brier"] < 1
        assert not cal["held_out"]  # one season only: forecast by the model fitted on it

    def test_a_league_without_a_season_to_replay_cannot_be_projected(self, mini_lnb):
        with pytest.raises(ValueError, match="no past season"):
            calibrate(as_of(mini_lnb, 2024), "PROB")  # 2024 alone: no season before it for the position means

    def test_a_finished_season_alone_is_fitted_on_itself(self, mini_lnb):
        assert calibrate(mini_lnb, "PROB", 2025) == calibrate(mini_lnb, "PROB")


class TestResultsCorrections:
    CAL: Calibration = {  # home advantage: 0.4 × 5 = 2 points
        "k": 0.1,
        "h": 0.4,
        "s": 5.0,
        "beta": 0.5,
        "prior_games": 8,
        "sigma": 12.0,
        "home_win": 0.6,
        "seasons": [2025],
        "games": 30,
        "brier": 0.2,
        "brier_home": 0.24,
        "held_out": False,
    }

    def corrections(self, done, powers, earlier=()):
        return results_corrections(self.CAL, done, powers, list(earlier))

    def test_no_game_no_correction(self):
        assert self.corrections([], {1: 10.0, 2: 0.0}) == {1: (0.0, 0), 2: (0.0, 0)}

    def test_a_result_as_expected_changes_nothing(self):
        # 10 points of power × 0.5 + 2 at home = 7 points
        out = self.corrections([played(1, J1, 1, 2, margin=7)], {1: 10.0, 2: 0.0})
        assert out[1] == (pytest.approx(0), 1)

    def test_a_team_that_does_better_than_its_players_goes_up(self):
        out = self.corrections([played(1, J1, 1, 2, margin=17)], {1: 10.0, 2: 0.0})
        assert out[1][0] == pytest.approx(-out[2][0])
        assert 0 < out[1][0] < 10 / 0.5  # part of the 10 points of surprise only, in points of power

    def test_a_game_is_compared_with_the_powers_projected_before_it(self):
        game = played(2, J2, 1, 2, margin=7)
        now = {1: 0.0, 2: 0.0}  # team 1 has lost a player since
        earlier = [("", {1: 10.0, 2: 0.0}), (f"{J1}T18:00:00", {1: 10.0, 2: 0.0}), (f"{J2}T18:00:00", now)]
        assert self.corrections([game], now, earlier)[1][0] == pytest.approx(0)
        assert self.corrections([game], now)[1][0] > 0


class TestAccuracy:
    MATCHES = [played(1, J1, 1, 2, margin=5), played(1, J1, 3, 4, margin=-5)]

    def snap(self, *forecasts):
        return {"next": [{"home": h, "away": a, "p_home": p, "home_won": won} for h, a, p, won in forecasts]}

    def test_brier_of_the_forecasts_made_before_the_games(self):
        history = [self.snap((1, 2, 0.8, True), (3, 4, 0.6, False)), self.snap()]
        out = accuracy(history, ["", f"{J1}T18:00:00"], self.MATCHES, home_win=0.5)
        assert out == {"games": 2, "brier": pytest.approx((0.04 + 0.36) / 2), "brier_home": 0.25}

    def test_the_latest_snapshot_and_the_games_still_to_play_do_not_count(self):
        history = [self.snap((1, 2, 0.8, True), (5, 6, 0.5, None)), self.snap((3, 4, 0.6, False))]
        assert accuracy(history, ["", f"{J1}T18:00:00"], self.MATCHES, home_win=0.5)["games"] == 1

    def test_a_game_already_played_when_the_forecast_was_made_does_not_count(self):
        history = [self.snap((1, 2, 0.8, True)), self.snap()]
        assert accuracy(history, [f"{J1}T18:00:00", f"{J2}T18:00:00"], self.MATCHES, home_win=0.5) == {
            "games": 0,
            "brier": None,
            "brier_home": None,
        }


class TestProject:
    """The teams file of the mini league as of 2026-10-20 (conftest.MINI_TODAY): see tests/data/build_mini.py."""

    @pytest.fixture
    def latest(self, mini_projection):
        return mini_projection["history"][-1]

    def players(self, snapshot, team):
        return {p["name"]: p for p in snapshot["teams"][team]["players"]}

    def test_header(self, mini_projection):
        assert mini_projection["season"] == "2026/2027"
        assert mini_projection["games"] == 10
        assert mini_projection["zones"] == {"promotion": 1, "playoffs": 2, "playin": 4, "relegation": 1}
        assert list(mini_projection["zones"]) == list(ZONES)
        assert mini_projection["method"]["rotation"] == ROTATION
        assert mini_projection["method"]["matches_played"] == 13

    def test_one_snapshot_per_journee_played_plus_the_preseason(self, mini_projection):
        history = mini_projection["history"]
        assert [h["journee"] for h in history] == [0, 1, 2, 3, 4]
        # journée 3 has a game postponed to after journée 4; the latest one also sees a journée 6 game brought forward
        assert [h["matches"] for h in history] == [0, 3, 6, 8, 13]

    def test_teams_are_listed_by_projected_wins(self, mini_projection, latest):
        wins = [latest["teams"][str(t["id"])]["wins"] for t in mini_projection["teams"]]
        assert wins == sorted(wins, reverse=True)
        assert {t["name"] for t in mini_projection["teams"]} == {"Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot"}

    def test_every_team_of_every_snapshot_adds_up(self, mini_projection):
        for snap in mini_projection["history"]:
            teams = snap["teams"].values()
            assert sum(t["real_wins"] for t in teams) == snap["matches"]
            assert sum(t["real_wins"] + t["real_losses"] for t in teams) == 2 * snap["matches"]
            assert sum(t["wins"] for t in teams) == pytest.approx(30, abs=0.3)  # one win per game of the season
            assert sum(t["p_promotion"] for t in teams) == pytest.approx(1, abs=0.001)
            assert sum(t["p_relegation"] for t in teams) == pytest.approx(1, abs=0.001)
            assert sum(t["power_rel"] for t in teams) == pytest.approx(0, abs=0.05)
            for t in teams:
                assert t["wins"] + t["losses"] == pytest.approx(10)
                assert t["real_wins"] + t["real_losses"] + t["left"] == 10
                assert t["p_promotion"] <= t["p_playoffs"] <= t["p_playin"] <= 1  # cumulative zones
                assert sum(p["minutes"] for p in t["players"]) == sum(ROTATION[: t["rotation_size"]])

    def test_engine_ids_are_not_published(self, mini_projection):
        for snap in mini_projection["history"]:
            for t in snap["teams"].values():
                assert "id" not in t
                assert all("id" not in p for p in t["players"])

    def test_next_journee_of_a_past_snapshot_has_its_results(self, mini_projection):
        preseason = mini_projection["history"][0]
        assert len(preseason["next"]) == 3
        assert all(g["home_won"] in (True, False) for g in preseason["next"])
        assert all(0 < g["p_home"] < 1 for g in preseason["next"])
        assert all(set(g["stakes"]) == {str(g["home"]), str(g["away"])} for g in preseason["next"])

    def test_next_journee_of_the_latest_snapshot_is_still_to_play(self, latest):
        assert [g["home_won"] for g in latest["next"]] == [None, None, None]
        assert all(s["zone"] in ZONES for g in latest["next"] for s in g["stakes"].values())

    def test_decisive_games_only_in_the_latest_snapshot(self, mini_projection, latest):
        assert all("decisive" not in t for snap in mini_projection["history"][:-1] for t in snap["teams"].values())
        for t in latest["teams"].values():
            swings = [abs(d["win"] - d["loss"]) for d in t["decisive"]]
            assert len(swings) == DECISIVE
            assert swings == sorted(swings, reverse=True)
            assert all(d["journee"] >= 5 for d in t["decisive"])

    def test_absent_player_plays_no_minutes(self, latest):
        absent = self.players(latest, "101")["Joueur0 Alpha"]  # played journée 1, nothing since
        assert absent | {"absent": True, "minutes": 0, "would_play": True, "absent_since": "2026-10-16"} == absent

    def test_player_back_from_absence_plays_again(self, mini_projection, latest):
        at_j3 = self.players(mini_projection["history"][3], "102")["Joueur1 Bravo"]  # 3 sheets without a minute
        assert (at_j3["absent"], at_j3["minutes"]) == (True, 0)
        now = self.players(latest, "102")["Joueur1 Bravo"]
        assert now["absent"] is False
        assert now["minutes"] > 0

    def test_licence_over_is_gone(self, mini_projection, latest):
        assert self.players(mini_projection["history"][2], "104")["Joueur5 Delta"]["gone"] is False
        gone = self.players(latest, "104")["Joueur5 Delta"]
        assert (gone["gone"], gone["minutes"], gone["until"]) == (True, 0, "2026-10-05")

    def test_joker_is_in_the_rotation_from_his_arrival(self, mini_projection, latest):
        assert "Joker Charlie" not in self.players(mini_projection["history"][2], "103")
        joker = self.players(latest, "103")["Joker Charlie"]
        assert joker["joker"] is True
        assert joker["rating"] is None
        assert joker["minutes"] > 0

    def test_traded_player_changes_team_at_his_new_licence(self, mini_projection, latest):
        assert "Joueur3 Echo" not in self.players(mini_projection["history"][2], "106")
        assert self.players(latest, "106")["Joueur3 Echo"]["minutes"] > 0
        assert "Joueur3 Echo" not in self.players(latest, "105")

    def test_espoirs_without_a_pro_minute_are_inactive_once_the_season_started(self, mini_projection, latest):
        assert self.players(mini_projection["history"][0], "102")["Espoir Bravo"]["inactive"] is False
        espoir = self.players(latest, "102")["Espoir Bravo"]
        assert (espoir["inactive"], espoir["espoir"], espoir["minutes"]) == (True, True, 0)

    def test_absence_episodes(self, mini_projection):
        absents = {a["name"]: a for a in mini_projection["absents"]}
        assert absents["Joueur0 Alpha"] == {
            "name": "Joueur0 Alpha",
            "team": "Alpha",
            "position": "2 - Arrière",
            "rating": 100,
            "since": "2026-10-16",
            "back": None,
            "missed": 4,
            "gone": False,
        }
        back = absents["Joueur1 Bravo"]
        assert (back["since"], back["back"], back["missed"]) == ("2026-10-09", "2026-10-16", 3)
        assert "Joueur5 Delta" not in absents  # his licence ended: gone, not absent

    def test_current_absences_come_first(self, mini_projection):
        over = [a["back"] is not None or a["gone"] for a in mini_projection["absents"]]
        assert over == sorted(over)
