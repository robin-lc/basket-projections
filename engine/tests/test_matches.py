import pytest

from basket_engine.matches import Match, game_teams, played_matches

from .factories import LnbBuilder

A, B, C, D = 1, 2, 3, 4
LINEUPS = {A: [11, 12, 13], B: [21, 22, 23], C: [31, 32, 33], D: [41, 42, 43]}
T1, T2, T3 = "2026-09-25T18:00:00", "2026-10-02T18:00:00", "2026-10-09T18:00:00"


@pytest.fixture
def builder():
    return LnbBuilder().competition(30, "PROB", 2026).competition(20, "PROB", 2025)


class TestPlayedMatches:
    def test_one_match_from_the_logs_of_both_teams(self, builder):
        builder.match(30, T1, A, B, (80, 70), LINEUPS)
        assert played_matches(30, builder.build()) == [Match(journee=1, home=A, away=B, margin=10, time=T1)]

    def test_away_win_has_a_negative_margin(self, builder):
        builder.match(30, T1, A, B, (70, 85), LINEUPS)
        assert played_matches(30, builder.build())[0].margin == -15

    def test_only_the_competition_asked(self, builder):
        builder.match(30, T1, A, B, (80, 70), LINEUPS).match(20, "2025-09-20T18:00:00", B, A, (60, 50), LINEUPS)
        assert [m.home for m in played_matches(20, builder.build())] == [B]

    def test_sorted_by_time(self, builder):
        builder.match(30, T2, A, B, (80, 70), LINEUPS).match(30, T1, C, D, (80, 70), LINEUPS)
        assert [m.time for m in played_matches(30, builder.build())] == [T1, T2]

    def test_journee_is_the_nth_game_of_the_team_that_played_most(self, builder):
        builder.match(30, T1, A, B, (80, 70), LINEUPS)
        builder.match(30, T2, A, C, (80, 70), LINEUPS)  # A's 2nd game, C's 1st (its first one was postponed)
        builder.match(30, T3, C, D, (80, 70), LINEUPS)
        assert [m.journee for m in played_matches(30, builder.build())] == [1, 2, 2]

    def test_a_pair_with_fewer_than_three_logs_in_all_is_not_a_match(self, builder):
        builder.match(30, T1, A, B, (80, 70), {A: [11], B: [21]})
        assert played_matches(30, builder.build()) == []

    def test_traded_player_does_not_create_a_match_for_his_first_team(self, builder):
        builder.match(30, T1, A, B, (80, 70), LINEUPS)
        builder.match(30, T2, C, D, (90, 60), LINEUPS)
        builder.log(11, 30, C, T2, D, home=True, score=(90, 60), filed=A)  # now plays for C, still filed under A
        assert [(m.home, m.away) for m in played_matches(30, builder.build())] == [(A, B), (C, D)]


class TestGameTeams:
    def test_each_log_with_the_team_of_its_player(self, builder):
        builder.match(30, T1, A, B, (80, 70), LINEUPS)
        teams = {(pid, team) for pid, team, _ in game_teams(30, builder.build())}
        assert teams == {(str(p), t) for t in (A, B) for p in LINEUPS[t]}

    def test_traded_player_gets_the_team_he_played_for(self, builder):
        builder.match(30, T1, A, B, (80, 70), LINEUPS)
        builder.match(30, T2, C, D, (90, 60), LINEUPS)
        builder.log(11, 30, C, T2, D, home=True, score=(90, 60), filed=A)
        assert [(team, g["match_time_utc"]) for pid, team, g in game_teams(30, builder.build()) if pid == "11"] == [(A, T1), (C, T2)]

    def test_log_of_an_unknown_match_is_dropped(self, builder):
        builder.match(30, T1, A, B, (80, 70), LINEUPS)
        builder.log(11, 30, A, T2, D, home=True, score=(80, 70))  # alone: no such match
        assert [g["match_time_utc"] for pid, _, g in game_teams(30, builder.build()) if pid == "11"] == [T1]

    def test_second_sheet_without_minutes_the_same_day_is_dropped(self, builder):
        builder.match(30, T1, A, B, (80, 70), LINEUPS)
        builder.match(30, T1.replace("18:", "20:"), C, D, (80, 70), LINEUPS)
        builder.log(11, 30, C, T1.replace("18:", "20:"), D, home=True, score=(80, 70), minutes=0, filed=A)
        assert [team for pid, team, _ in game_teams(30, builder.build()) if pid == "11"] == [A]

    def test_log_without_minutes_is_kept_when_it_is_the_only_one_that_day(self, builder):
        builder.match(30, T1, A, B, (80, 70), LINEUPS, minutes=0)
        assert len(game_teams(30, builder.build())) == 6

    def test_accepts_the_matches_already_computed(self, builder):
        builder.match(30, T1, A, B, (80, 70), LINEUPS)
        lnb = builder.build()
        assert game_teams(30, lnb, played_matches(30, lnb)) == game_teams(30, lnb)
