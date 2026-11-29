"""The commands as the CLI runs them, files in and files out, on the mini league in a temporary directory."""

import datetime
import shutil

import pytest

from basket_engine import elo, export, projection, rating, unrated
from basket_engine.store import read_json

from .conftest import MINI, MINI_TODAY


@pytest.fixture
def workdir(tmp_path, mini_league, monkeypatch):
    """The fetched files of the mini league where the commands expect them; nothing is written outside tmp_path."""
    shutil.copy(MINI / "roster.json", mini_league.roster)
    shutil.copy(MINI / "calendar.json", mini_league.calendar)
    for module in (rating, projection, elo, unrated):
        monkeypatch.setattr(module, "LNB_STATS", MINI / "lnb_stats.json")
    monkeypatch.setattr(export, "EXPORT", tmp_path / "published")

    class Today(datetime.date):
        @classmethod
        def today(cls):
            return cls.fromisoformat(MINI_TODAY)

    monkeypatch.setattr(projection.datetime, "date", Today)
    return tmp_path


def test_rate_writes_the_ratings_into_the_roster_and_publishes_it(workdir, mini_league, golden, capsys):
    rating.main(mini_league)
    golden("roster.json", read_json(mini_league.roster))
    assert read_json(workdir / "published" / "mini" / "roster.json") == read_json(mini_league.roster)
    assert "players rated" in capsys.readouterr().out


def test_compute_chain(workdir, mini_league, golden, capsys):
    rating.main(mini_league)
    projection.main(mini_league)
    unrated.main(mini_league)
    golden("teams.json", read_json(mini_league.teams))
    golden("unrated.txt", mini_league.sans_stats.read_text(encoding="utf-8"))
    assert read_json(workdir / "published" / "mini" / "teams.json") == read_json(mini_league.teams)
    out = capsys.readouterr().out
    assert "journée 4: 13 matchs joués" in out
    assert "unrated.txt : 10 joueurs (7 sans données, 3 avec peu de minutes), 1 dans une rotation" in out


def test_project_does_not_need_the_roster_to_be_rated(workdir, mini_league, golden):
    projection.main(mini_league)
    golden("teams.json", read_json(mini_league.teams))


def test_unrated_before_the_first_projection(workdir, mini_league):
    rating.main(mini_league)
    unrated.main(mini_league)
    assert "[rotation]" not in mini_league.sans_stats.read_text(encoding="utf-8").split("\n", 3)[3]


def test_elo_writes_the_ratings_and_publishes_them(workdir, mini_league, capsys):
    elo.main(mini_league)
    assert read_json(workdir / "published" / "mini" / "elo.json") == read_json(mini_league.elo)
    assert "Elo: K=" in capsys.readouterr().out
