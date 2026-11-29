import dataclasses

from basket_engine import export
from basket_engine.league import LEAGUES
from basket_engine.store import read_json, write_json


def test_leagues_file_lists_the_public_fields_in_site_order(tmp_path):
    export.leagues(tmp_path)
    assert read_json(tmp_path / "leagues.json") == [lg.public([lg.season]) for lg in LEAGUES.values()]


def test_a_finished_season_is_published_in_its_own_directory_and_listed(tmp_path, mini_league):
    past = mini_league.at(2025, 20)
    write_json(mini_league.teams, {"history": []})
    write_json(past.teams, {"history": [], "season": 2025})
    export.league(mini_league, tmp_path / "out")
    export.league(past, tmp_path / "out")
    assert read_json(tmp_path / "out" / "mini" / "2025" / "teams.json") == {"history": [], "season": 2025}
    assert read_json(tmp_path / "out" / "mini" / "teams.json") == {"history": []}
    assert export.published_seasons(mini_league, tmp_path / "out") == [2026, 2025]


def test_league_publishes_its_two_files_compact(tmp_path, mini_league, capsys):
    write_json(mini_league.roster, {"teams": []}, indent=2)
    write_json(mini_league.teams, {"history": []}, indent=2)
    export.league(mini_league, tmp_path / "out")
    assert (tmp_path / "out" / "mini" / "roster.json").read_text() == '{"teams":[]}'
    assert (tmp_path / "out" / "mini" / "teams.json").read_text() == '{"history":[]}'
    assert (tmp_path / "out" / "leagues.json").exists()
    assert capsys.readouterr().out.count("written") == 2


def test_league_skips_the_files_not_computed_yet(tmp_path, mini_league):
    write_json(mini_league.roster, {"teams": []})
    export.league(mini_league, tmp_path / "out")
    assert sorted(p.name for p in (tmp_path / "out" / "mini").iterdir()) == ["roster.json"]


def test_working_files_are_never_published(tmp_path, mini_league):
    write_json(mini_league.calendar, {"matches": []})
    mini_league.sans_stats.write_text("x")
    export.league(mini_league, tmp_path / "out")
    assert [p.name for p in (tmp_path / "out").iterdir()] == ["leagues.json"]


def test_main_publishes_every_league(tmp_path, monkeypatch):
    leagues = {}
    for key, lg in LEAGUES.items():
        leagues[key] = dataclasses.replace(
            lg,
            roster=tmp_path / f"{key}_roster.json",
            teams=tmp_path / f"{key}_teams.json",
            elo=tmp_path / f"{key}_elo.json",
        )
        write_json(leagues[key].roster, {"league": key})
    monkeypatch.setattr(export, "LEAGUES", leagues)
    export.main(tmp_path / "out")
    assert {key: read_json(tmp_path / "out" / key / "roster.json")["league"] for key in LEAGUES} == {key: key for key in LEAGUES}
