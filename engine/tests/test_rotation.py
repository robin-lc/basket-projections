import pytest

from basket_engine.rotation import ABSENT_AFTER, ROTATION, absences, build_teams, game_index, licensed_games, team_profile
from basket_engine.season import SEASON

from .factories import LnbBuilder, info, player, roster

DAY = "2026-10-20"


def squad(n, **kwargs):
    """`n` rated players, ids 1..n, the best first (GS40 n..1)."""
    return [player(i, **kwargs) for i in range(1, n + 1)], {str(i): info(fill=float(n + 1 - i)) for i in range(1, n + 1)}


def build(players, infos, **kwargs):
    """build_teams for one team: its entry, and its players by id (the order of the rotation is the list's)."""
    (team,) = build_teams(roster({1: players}), infos, **{"day": DAY, **kwargs})
    return team, {p["id"]: p for p in team["players"]}


def test_rotation_minutes_are_five_players_on_the_floor():
    assert sum(ROTATION) == 5 * 40
    assert sorted(ROTATION, reverse=True) == ROTATION


class TestBuildTeams:
    def test_minutes_go_to_the_best_players_first(self):
        team, _by_id = build(*squad(12))
        assert [p["minutes"] for p in team["players"]] == [*ROTATION, 0, 0]
        assert [p["id"] for p in team["players"]] == list(range(1, 13))
        assert team["rotation_size"] == 10

    def test_power_is_the_team_game_score_per_game(self):
        players, infos = squad(10)
        team, _ = build(players, {pid: info(fill=12.0) for pid in infos})
        assert team["power"] == pytest.approx(12.0 * 5)  # 200 minutes at 12 per 40

    def test_short_roster_is_scaled_to_a_full_game(self):
        team, _ = build([player(1)], {"1": info(fill=10.0)})
        assert team["players"][0]["minutes"] == ROTATION[0]
        assert team["power"] == pytest.approx(50.0)

    def test_power_rel_is_relative_to_the_league_mean(self):
        teams = build_teams(roster({1: [player(1)], 2: [player(2)]}), {"1": info(12.0), "2": info(8.0)}, day=DAY)
        assert [t["power_rel"] for t in teams] == [10.0, -10.0]
        assert [t["power"] for t in teams] == [60.0, 40.0]

    def test_unrated_players_only_fill_the_remaining_slots(self):
        players, infos = squad(9)
        players += [player(20), player(21)]
        infos |= {"20": info(fill=99.0, rated=False), "21": info(fill=98.0, rated=False)}
        team, by_id = build(players, infos, started=set())  # before the first game
        assert by_id[20]["minutes"] == ROTATION[9]  # last slot, whatever his estimated GS40
        assert by_id[21]["minutes"] == 0
        assert (team["unrated_rotation"], team["complete"]) == (1, False)

    def test_complete_when_the_whole_rotation_is_rated(self):
        team, _ = build(*squad(10))
        assert (team["unrated_rotation"], team["complete"]) == (0, True)

    def test_likely_espoirs_come_last_among_the_unrated(self):
        players, infos = squad(9)
        players += [player(20), player(21)]
        infos |= {"20": info(fill=10.0, rated=False, esp={SEASON - 1: 400}), "21": info(fill=5.0, rated=False)}
        _, by_id = build(players, infos, started=set())  # before the first game
        assert (by_id[21]["minutes"], by_id[20]["minutes"]) == (ROTATION[9], 0)

    def test_an_espoir_with_pro_minutes_last_season_is_not_held_back(self):
        players, infos = squad(9)
        players += [player(20), player(21)]
        infos |= {"20": info(fill=10.0, rated=False, esp={SEASON - 1: 400}, lnb={SEASON - 1: 30}), "21": info(fill=5.0, rated=False)}
        _, by_id = build(players, infos, started=set())  # before the first game
        assert (by_id[20]["minutes"], by_id[21]["minutes"]) == (ROTATION[9], 0)

    def test_unrated_without_a_minute_is_inactive_once_his_team_has_played(self):
        players, infos = squad(9)
        players.append(player(20))
        infos["20"] = info(fill=10.0, rated=False)
        _, before = build(players, infos, started=set())
        _, after = build(players, infos, started={1})
        assert (before[20]["inactive"], before[20]["minutes"]) == (False, ROTATION[9])
        assert (after[20]["inactive"], after[20]["minutes"]) == (True, 0)

    def test_unrated_who_played_this_season_stays_active(self):
        players, infos = squad(9)
        players.append(player(20))
        infos["20"] = info(fill=10.0, rated=False, cur=12)
        _, by_id = build(players, infos, started={1})
        assert (by_id[20]["inactive"], by_id[20]["minutes"]) == (False, ROTATION[9])

    def test_mid_season_signing_who_plays_is_ranked_with_the_rated_players(self):
        players, infos = squad(10)
        players.append(player(20, since="2026-10-06", until="2026-11-30", joker=True))
        infos["20"] = info(fill=8.5, rated=False, cur=45)
        team, by_id = build(players, infos, season_start="2026-09-25")
        assert [p["id"] for p in team["players"]][:4] == [1, 2, 20, 3]  # GS40 10, 9, 8.5, 8
        assert (by_id[20]["joker"], by_id[20]["until"], by_id[20]["gone"]) == (True, "2026-11-30", False)

    def test_a_signing_who_has_not_played_yet_waits_with_the_unrated(self):
        players, infos = squad(10)
        players.append(player(20, since="2026-10-06"))
        infos["20"] = info(fill=8.5, rated=False, cur=0)
        _, by_id = build(players, infos, season_start="2026-09-25")
        assert by_id[20]["minutes"] == 0

    def test_absent_player_gives_his_minutes_to_the_next_ones(self):
        players, infos = squad(11)
        team, by_id = build(players, infos, absent={(1, 1): {"since": "2026-10-09", "missed": 4}})
        assert by_id[1] | {"minutes": 0, "absent": True, "absent_since": "2026-10-09", "missed": 4, "would_play": True} == by_id[1]
        assert [by_id[i]["minutes"] for i in range(2, 12)] == ROTATION
        assert team["players"][-1]["id"] == 1  # listed after the players who play

    def test_absent_bench_player_would_not_play_anyway(self):
        players, infos = squad(12)
        _, by_id = build(players, infos, absent={(1, 12): {"since": "2026-10-09", "missed": 3}})
        assert (by_id[12]["absent"], by_id[12]["would_play"]) == (True, False)

    def test_would_play_is_judged_alone_the_other_absent_players_staying_out(self):
        players, infos = squad(12)
        absent = {(1, i): {"since": "2026-10-09", "missed": 3} for i in (11, 12)}
        _, by_id = build(players, infos, absent=absent)
        assert (by_id[11]["would_play"], by_id[12]["would_play"]) == (False, False)
        absent = {(1, i): {"since": "2026-10-09", "missed": 3} for i in (1, 11)}
        _, by_id = build(players, infos, absent=absent)
        assert (by_id[1]["would_play"], by_id[11]["would_play"]) == (True, True)  # 11th man: in, while the 1st is out

    def test_player_who_arrives_later_is_not_listed(self):
        players, infos = squad(3)
        players[0]["since"] = "2026-11-01"
        team, _ = build(players, infos)
        assert [p["id"] for p in team["players"]] == [2, 3]

    def test_licence_over_is_gone_not_absent(self):
        players, infos = squad(3)
        players[0]["until"] = "2026-10-05"
        _, by_id = build(players, infos, absent={(1, 1): {"since": "2026-10-16", "missed": 3}})
        assert by_id[1] | {"gone": True, "absent": False, "minutes": 0, "would_play": False, "absent_since": None, "missed": 0} == by_id[1]

    def test_licence_counts_until_its_last_day(self):
        players, infos = squad(3)
        players[0]["until"] = DAY
        _, by_id = build(players, infos)
        assert (by_id[1]["gone"], by_id[1]["minutes"]) == (False, ROTATION[0])

    def test_espoir_flag_is_espoirs_minutes_this_season(self):
        _, by_id = build([player(1), player(2)], {"1": info(5.0, esp={SEASON: 80}), "2": info(5.0, esp={SEASON - 1: 80})})
        assert (by_id[1]["espoir"], by_id[2]["espoir"]) == (True, False)


class TestTeamProfile:
    def entry(self, minutes, note=None, **scores):
        base = dict.fromkeys(("global", "tir", "creation", "rebond", "defense"), note)
        return {"minutes": minutes, "rating": base | scores if note is not None else None}

    def test_minutes_weighted_mean_of_the_rated_players(self):
        profile = team_profile([self.entry(30, 80), self.entry(10, 40), self.entry(20), self.entry(0, 0)])
        assert profile["global"] == 70  # (30 × 80 + 10 × 40) / 40: the unrated and the bench do not count

    def test_attack_and_defence_are_means_of_two_scores(self):
        profile = team_profile([self.entry(20, 50, tir=90, creation=70, rebond=30, defense=10)])
        assert (profile["attaque"], profile["defense_reb"]) == (80, 20)

    def test_no_rated_player_no_profile(self):
        assert set(team_profile([self.entry(20)]).values()) == {None}


class TestLicensedGames:
    DATES = ["2026-09-25", "2026-10-02", "2026-10-09"]

    def test_full_season(self):
        assert licensed_games({}, self.DATES) == self.DATES

    def test_between_arrival_and_departure_included(self):
        assert licensed_games({"since": "2026-10-02", "until": "2026-10-02"}, self.DATES) == ["2026-10-02"]


class TestAbsences:
    """Team 1 has played 5 games; `played` says which ones each player took part in."""

    DATES = ["2026-09-25", "2026-10-02", "2026-10-09", "2026-10-16", "2026-10-23"]

    def absent(self, played, cutoff="9999", **licence):
        index = ({1: set(self.DATES)}, {("7", 1): {self.DATES[i] for i in played}})
        return absences(roster({1: [player(7, **licence)]}), index, cutoff).get((1, 7))

    def test_two_games_missed_is_not_an_absence(self):
        assert ABSENT_AFTER == 3
        assert self.absent(played=[0, 1, 2]) is None

    def test_absent_from_the_third_game_missed_in_a_row(self):
        assert self.absent(played=[0, 1]) == {"since": "2026-10-23", "missed": 3}

    def test_since_stays_the_third_game_as_the_absence_goes_on(self):
        assert self.absent(played=[0]) == {"since": "2026-10-16", "missed": 4}

    def test_back_as_soon_as_he_plays(self):
        assert self.absent(played=[4]) is None

    def test_never_played_this_season(self):
        assert self.absent(played=[]) == {"since": "2026-10-09", "missed": 5}

    def test_only_the_games_up_to_the_cutoff(self):
        assert self.absent(played=[0], cutoff="2026-10-09T20:00:00") is None  # 2 missed so far
        assert self.absent(played=[0], cutoff="2026-10-16T20:00:00") == {"since": "2026-10-16", "missed": 3}

    def test_games_before_his_arrival_are_not_missed(self):
        assert self.absent(played=[], since="2026-10-09") == {"since": "2026-10-23", "missed": 3}
        assert self.absent(played=[], since="2026-10-16") is None

    def test_games_after_his_departure_are_not_missed(self):
        assert self.absent(played=[0, 1], until="2026-10-10") is None

    def test_games_played_for_another_team_do_not_count(self):
        dates = {1: set(self.DATES), 2: {"2026-10-23"}}
        index = (dates, {("7", 2): {"2026-10-23"}})
        old, new = player(7, until="2026-10-22"), player(7, since="2026-10-22")
        out = absences(roster({1: [old], 2: [new]}), index, "9999")
        assert out == {(1, 7): {"since": "2026-10-09", "missed": 4}}  # absent at his old team only, until he left


def test_game_index_dates_by_team_and_by_player_who_played():
    b = LnbBuilder().competition(30, "PROB", 2026)
    b.match(30, "2026-09-25T18:00:00", 1, 2, (80, 70), {1: [11, 12], 2: [21, 22]})
    b.log(13, 30, 1, "2026-09-25T18:00:00", 2, True, (80, 70), minutes=0)  # on the sheet, did not play
    team_games, played = game_index(30, b.build())
    assert team_games == {1: {"2026-09-25"}, 2: {"2026-09-25"}}
    assert played["11", 1] == {"2026-09-25"}
    assert ("13", 1) not in played
