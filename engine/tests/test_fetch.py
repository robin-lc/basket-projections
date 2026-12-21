"""The fetch commands against a fake LNB API: what they ask, and the files they write."""

import dataclasses

import pytest

from basket_engine import lnb_stats
from basket_engine.fetch import calendar as fetch_calendar
from basket_engine.fetch import roster as fetch_roster
from basket_engine.fetch import stats as fetch_stats
from basket_engine.fetch.roster import career_players, dated, game_dates, left_for_another_team, norm
from basket_engine.league import LEAGUES
from basket_engine.season import SEASON
from basket_engine.store import read_json

from .factories import LnbBuilder


def person(pid, first="Prénom", last="Nom", dob="1999-04-02T00:00:00"):
    return {"external_id": pid, "first_name": first, "family_name": last, "dob": dob, "height": 190, "nationality": "France"}


def roster_entry(pid, number="7", position="1 - Meneur", **kwargs):
    return {"person": person(pid, **kwargs), "player_role": {"shirt_number": number, "playing_position": position}}


class TestFetchCalendar:
    def api(self, rounds):
        def get(path, body):
            assert path == "match/getMatchesByCompetitionAndRound"
            assert body["competition_external_id"] == 30
            return {"matches": rounds.get(body["round_number"], [])}

        return get

    def game(self, home, away, status="COMPLETE"):
        return {
            "match_time_utc": "2026-09-25T18:00:00.000Z",
            "match_status": status,
            "venue_name": "Salle",
            "teams": [{"external_id": home}, {"external_id": away}],
        }

    def test_every_journee_until_the_first_empty_one(self, mini_league, monkeypatch, capsys):
        rounds = {1: [self.game(1, 2), self.game(3, 4)], 2: [self.game(2, 1, "SCHEDULED")], 4: [self.game(9, 9)]}
        monkeypatch.setattr(fetch_calendar, "get", self.api(rounds))
        fetch_calendar.main(mini_league)
        matches = read_json(mini_league.calendar)["matches"]
        assert [(m["journee"], m["home"], m["away"], m["status"]) for m in matches] == [
            (1, 1, 2, "COMPLETE"),
            (1, 3, 4, "COMPLETE"),
            (2, 2, 1, "SCHEDULED"),
        ]
        assert matches[0] == {
            "journee": 1,
            "time": "2026-09-25T18:00:00.000Z",
            "status": "COMPLETE",
            "home": 1,
            "away": 2,
            "venue": "Salle",
        }
        assert capsys.readouterr().out == "2 journées, 3 matchs\n"


@pytest.mark.parametrize(
    ("name", "expected"),
    [("Saint-Chamond", "saintchamond"), ("Élan Béarnais", "elanbearnais"), ("ASVEL  Lyon-Villeurbanne", "asvellyonvilleurbanne"), ("", "")],
)
def test_norm_keeps_the_letters_only(name, expected):
    assert norm(name) == expected


class TestDated:
    TEAM = {"id": 1}
    START = "2026-09-25"

    def dated(self, licence, played=()):
        return dated({"id": 7}, self.TEAM, licence, {("7", 1): list(played)}, self.START)

    def test_full_season_licence_has_no_end(self):
        assert self.dated(("2026-08-15", "2027-06-30")) == {"id": 7, "since": "2026-08-15"}

    def test_no_licence_no_dates(self):
        assert self.dated((None, None)) == {"id": 7}

    def test_short_licence_from_the_start_is_not_a_joker(self):
        assert self.dated(("2026-08-15", "2026-12-31")) == {"id": 7, "since": "2026-08-15", "until": "2026-12-31"}

    def test_short_licence_signed_during_the_season_is_a_joker(self):
        assert self.dated(("2026-10-06", "2026-11-30")) == {"id": 7, "since": "2026-10-06", "until": "2026-11-30", "joker": True}

    def test_a_game_played_before_the_licence_date_is_the_arrival(self):
        assert self.dated(("2026-10-06", None), played=["2026-10-02", "2026-10-09"])["since"] == "2026-10-02"

    def test_a_game_played_after_the_end_extends_the_licence(self):
        assert self.dated(("2026-08-15", "2026-10-05"), played=["2026-09-25", "2026-10-09"])["until"] == "2026-10-09"

    def test_an_end_before_the_arrival_is_ignored(self):
        assert self.dated(("2026-08-15", "2026-06-30")) == {"id": 7, "since": "2026-08-15"}

    def test_games_alone_give_the_arrival(self):
        assert self.dated((None, None), played=["2026-10-02"]) == {"id": 7, "since": "2026-10-02"}


class TestLeftForAnotherTeam:
    def teams(self, old, new):
        return [{"id": 1, "name": "Caen", "players": [{"id": 7, **old}]}, {"id": 2, "name": "Fos", "players": [{"id": 7, **new}]}]

    def test_the_first_licence_ends_the_day_before_the_second(self):
        teams = self.teams({"since": "2026-09-08"}, {"since": "2026-12-17"})
        assert [(p["until"], t["name"]) for p, t in left_for_another_team(teams)] == [("2026-12-16", "Caen")]
        assert "until" not in teams[1]["players"][0]

    def test_a_licence_already_closed_is_kept(self):
        teams = self.teams({"since": "2026-09-08", "until": "2026-11-30"}, {"since": "2026-12-17"})
        assert left_for_another_team(teams) == []
        assert teams[0]["players"][0]["until"] == "2026-11-30"

    def test_a_player_in_one_team_is_left_alone(self):
        assert left_for_another_team([{"id": 1, "name": "Caen", "players": [{"id": 7, "since": "2026-09-08"}]}]) == []


class TestCareerPlayers:
    TEAMS = [{"id": 1, "name": "Caen", "players": [{"id": 10}]}, {"id": 2, "name": "Saint-Chamond", "players": []}]
    TAG = LEAGUES["e2"].career_tag

    def lnb(self, career, pid="50", seasons=()):
        return {
            "players": {
                pid: {
                    "first_name": "A",
                    "last_name": "B",
                    "birth_date": None,
                    "height_cm": 200,
                    "nationality": "France",
                    "seasons": list(seasons),
                    "career": [{"year": y, "title": t} for y, t in career],
                }
            }
        }

    def found(self, career, **kwargs):
        return [(team["name"], p) for team, p in career_players(self.TEAMS, self.lnb(career, **kwargs), self.TAG)]

    def test_signed_this_season_in_a_team_of_the_league(self):
        ((team, p),) = self.found([("2025-26", "Blois (ELITE 2)"), ("2026-27", "Saint Chamond (ELITE 2)")])
        assert team == "Saint-Chamond"
        assert p == {
            "id": 50,
            "first_name": "A",
            "last_name": "B",
            "number": None,
            "position": None,
            "birth_date": None,
            "height_cm": 200,
            "nationality": "France",
            "off_roster": True,
        }

    def test_position_of_his_latest_season(self):
        seasons = [{"competition": 20, "position": "3 - Ailier"}, {"competition": 30, "position": "4 - Ailier fort"}]
        ((_, p),) = self.found([("2026-27", "Caen (ELITE 2)")], seasons=seasons)
        assert p["position"] == "4 - Ailier fort"

    def test_the_last_club_of_a_line_with_two(self):
        ((team, _),) = self.found([("2026-27", "Blois puis Caen (ELITE 2)")])
        assert team == "Caen"

    @pytest.mark.parametrize(
        "career",
        [
            [("2025-26", "Caen (ELITE 2)")],  # last season
            [("2026-27", "Caen (Espoirs ELITE 2)")],  # another league
            [("2026-27", "Blois (ELITE 2)")],  # a team that is not in the league
            [],
        ],
    )
    def test_not_a_candidate(self, career):
        assert self.found(career) == []

    def test_a_player_already_on_a_roster_is_not_a_candidate(self):
        assert self.found([("2026-27", "Caen (ELITE 2)")], pid="10") == []

    def test_a_player_without_career_is_skipped(self):
        lnb = self.lnb([])
        del lnb["players"]["50"]["career"]
        assert list(career_players(self.TEAMS, lnb, self.TAG)) == []


def test_game_dates_of_each_player_for_each_team():
    b = LnbBuilder().competition(30, "PROB", 2026)
    b.match(30, "2026-10-02T18:00:00", 1, 2, (80, 70), {1: [11, 12], 2: [21, 22]})
    b.match(30, "2026-09-25T18:00:00", 2, 1, (80, 70), {1: [11, 12], 2: [21, 22]})
    b.log(13, 30, 1, "2026-10-02T18:00:00", 2, True, (80, 70), minutes=0)
    dates = game_dates(30, b.build())
    assert dates["11", 1] == ["2026-09-25", "2026-10-02"]
    assert ("13", 1) not in dates  # on the sheet without playing
    assert game_dates(30, {"players": {}}) == {}


class TestFetchRoster:
    """Team 1 "Caen": players 11 (full season) and 12 (joker). Player 50 has a Caen career line and a licence, 51 a
    career line only."""

    LICENCES = {(11, 1): ("2026-08-15", "2027-06-30"), (12, 1): ("2026-10-06", "2026-11-30"), (50, 1): ("2026-10-01", "2027-06-30")}

    def api(self, calls):
        def get(path, body=None):
            calls.append(path.split("?")[0])
            if path == "competition/getCompetitionTeams?competition_external_id=30":
                return [{"external_id": 1, "team_name": "Caen", "team_code": "CAE"}]
            if path == "teams/getRoster?team_external_id=1&competition_external_id=30":
                return [roster_entry(11, number="4"), roster_entry(12, dob=None)]
            if path == "person/getPersonDetail":
                assert body is not None
                since, until = self.LICENCES.get((body["person_external_id"], body["team_external_id"]), (None, None))
                return {"from_date": since, "to_date": until} if since else []
            raise AssertionError(path)

        return get

    @pytest.fixture
    def fetched(self, tmp_path, mini_league, monkeypatch):
        b = LnbBuilder().competition(30, "PROB", 2026)
        b.match(30, "2026-09-25T18:00:00", 1, 2, (80, 70), {1: [11, 13, 14], 2: [21, 22, 23]})
        lnb = b.build()
        for pid in ("50", "51"):
            lnb["players"][pid] = {
                "first_name": "Hors",
                "last_name": f"Effectif{pid}",
                "birth_date": "2000-01-01",
                "height_cm": 201,
                "nationality": "France",
                "seasons": [],
                "career": [{"year": "2026-27", "title": "Caen (ELITE 2)"}],
            }
        lnb_stats.write(tmp_path / "lnb", lnb)
        monkeypatch.setattr(fetch_roster, "LNB_STATS", tmp_path / "lnb")
        calls = []
        monkeypatch.setattr(fetch_roster, "get", self.api(calls))
        fetch_roster.main(mini_league)
        return read_json(mini_league.roster), calls

    def test_header_and_team(self, fetched):
        roster, _ = fetched
        assert (roster["season"], roster["competition"]) == ("2026/2027", "MINI")
        assert [(t["id"], t["name"], t["code"]) for t in roster["teams"]] == [(1, "Caen", "CAE")]

    def test_official_roster_with_licence_dates(self, fetched):
        players = {p["id"]: p for p in fetched[0]["teams"][0]["players"]}
        assert players[11] == {
            "id": 11,
            "first_name": "Prénom",
            "last_name": "Nom",
            "number": "4",
            "position": "1 - Meneur",
            "birth_date": "1999-04-02",
            "height_cm": 190,
            "nationality": "France",
            "since": "2026-08-15",
        }
        assert players[12]["birth_date"] is None
        assert (players[12]["since"], players[12]["until"], players[12]["joker"]) == ("2026-10-06", "2026-11-30", True)

    def test_licensed_player_off_the_roster_is_added(self, fetched):
        players = {p["id"]: p for p in fetched[0]["teams"][0]["players"]}
        assert (players[50]["off_roster"], players[50]["since"]) == (True, "2026-10-01")
        assert 51 not in players  # a career line, but no licence in the team

    def test_one_licence_call_per_player_and_candidate(self, fetched):
        assert fetched[1].count("person/getPersonDetail") == 4

    def test_works_before_the_first_fetch_of_the_stats(self, tmp_path, mini_league, monkeypatch):
        monkeypatch.setattr(fetch_roster, "LNB_STATS", tmp_path / "missing")
        monkeypatch.setattr(fetch_roster, "get", self.api([]))
        fetch_roster.main(mini_league)
        assert [p["id"] for p in read_json(mini_league.roster)["teams"][0]["players"]] == [11, 12]


def test_strip_drops_the_logos_and_the_competition_block_at_any_depth():
    raw = [{"pts": 3, "competition": {"id": 1}, "away_team": {"external_id": 2, "logo_white": "w", "logo_black": "b"}}]
    assert fetch_stats.strip(raw) == [{"pts": 3, "away_team": {"external_id": 2}}]


class TestFetchLnbStats:
    """One competition per season (ids = the years), one team, players 1 and 2; player 3 joins in the current season."""

    @pytest.fixture
    def api(self, tmp_path, monkeypatch):
        class Calls(list):
            games = 1  # games each player has in each competition so far

        calls = Calls()

        def get(path, body=None):
            calls.append((path.split("?")[0], body))
            if path.startswith("competition/getMainCompetition?year="):
                year = int(path[-4:])
                return [{"external_id": year, "competition_abbrev": "PROB", "competition_name": "ÉLITE 2"}]
            if path.startswith("competition/getCompetitionTeams"):
                return [{"external_id": 1, "team_name": "Caen"}]
            if path.startswith("teams/getRoster"):
                current = path.endswith(f"={SEASON}")
                return [roster_entry(pid) for pid in ((1, 2, 3) if current else (1, 2))]
            if path == "altrstats/getPersonSeasonAdvanced":
                assert body is not None
                return [{"pts": body["person_external_id"], "competition": {"x": 1}}] * calls.games
            if path == "altrstats/getPersonCareer":
                return [{"year": "2020-27", "title": "Caen"}]
            raise AssertionError(path)

        monkeypatch.setattr(fetch_stats, "get", get)
        monkeypatch.setattr(fetch_stats, "DELAY", 0)
        monkeypatch.setattr(fetch_stats, "OUT", tmp_path / "lnb")
        return calls

    def count(self, calls, path):
        return sum(1 for p, _ in calls if p == path)

    def test_first_run_fetches_four_seasons_and_the_careers(self, api, tmp_path):
        fetch_stats.main()
        data = lnb_stats.read(tmp_path / "lnb")
        assert {int(k): v["year"] for k, v in data["competitions"].items()} == {y: y for y in range(SEASON - 3, SEASON + 1)}
        assert sorted(data["players"]) == ["1", "2", "3"]
        assert [s["competition"] for s in data["players"]["1"]["seasons"]] == list(range(SEASON - 3, SEASON + 1))
        assert [s["competition"] for s in data["players"]["3"]["seasons"]] == [SEASON]
        assert data["players"]["1"]["seasons"][0] == {
            "competition": SEASON - 3,
            "team": 1,
            "team_name": "Caen",
            "position": "1 - Meneur",
            "games": [{"pts": 1}],
        }
        assert (
            data["players"]["1"] | {"first_name": "Prénom", "last_name": "Nom", "birth_date": "1999-04-02", "height_cm": 190}
            == data["players"]["1"]
        )
        assert all(p["career"] == [{"year": "2020-27", "title": "Caen"}] for p in data["players"].values())
        assert self.count(api, "altrstats/getPersonSeasonAdvanced") == 3 * 2 + 3
        assert self.count(api, "altrstats/getPersonCareer") == 3

    def test_second_run_only_refetches_the_current_season(self, api, tmp_path):
        fetch_stats.main()
        api.clear()
        api.games = 2  # a journée later
        fetch_stats.main()
        assert self.count(api, "altrstats/getPersonSeasonAdvanced") == 3
        assert self.count(api, "altrstats/getPersonCareer") == 0
        seasons = lnb_stats.read(tmp_path / "lnb")["players"]["1"]["seasons"]
        assert [(s["competition"], len(s["games"])) for s in seasons] == [(SEASON - 3, 1), (SEASON - 2, 1), (SEASON - 1, 1), (SEASON, 2)]

    def test_with_a_league_only_its_competition_is_refetched(self, api, tmp_path):
        fetch_stats.main()
        api.clear()
        api.games = 2
        fetch_stats.main(dataclasses.replace(LEAGUES["e2"], competition=SEASON + 100))
        assert self.count(api, "altrstats/getPersonSeasonAdvanced") == 0
        assert self.count(api, "teams/getRoster") == 0
        fetch_stats.main(dataclasses.replace(LEAGUES["e2"], competition=SEASON))
        assert self.count(api, "altrstats/getPersonSeasonAdvanced") == 3
        assert len(lnb_stats.read(tmp_path / "lnb")["players"]["1"]["seasons"][-1]["games"]) == 2

    def test_a_competition_refetched_alone_changes_nothing_else(self, api, tmp_path):
        out, league = tmp_path / "lnb", dataclasses.replace(LEAGUES["e2"], competition=SEASON)
        fetch_stats.main()
        expected = lnb_stats.read(out)
        fetch_stats.main(league)
        assert lnb_stats.read(out) == expected

    def test_the_files_of_the_finished_seasons_are_not_written_again(self, api, tmp_path):
        fetch_stats.main()
        written = {p.name: p.stat().st_mtime_ns for p in (tmp_path / "lnb").iterdir()}
        api.games = 2  # a journée later
        fetch_stats.main()
        again = {p.name: p.stat().st_mtime_ns for p in (tmp_path / "lnb").iterdir()}
        assert {name for name in written if again[name] != written[name]} == {lnb_stats.season_file(SEASON)}

    def test_with_a_league_a_competition_never_fetched_still_is(self, api, tmp_path):
        fetch_stats.main(dataclasses.replace(LEAGUES["e2"], competition=SEASON + 100))
        assert len(lnb_stats.read(tmp_path / "lnb")["competitions"]) == 4
