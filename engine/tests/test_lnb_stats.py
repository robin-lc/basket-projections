"""The game logs on disk: one file per season, put back together as the engine reads them."""

import pytest

from basket_engine import lnb_stats
from basket_engine.store import read_json

from .factories import LnbBuilder

LINEUPS = {1: [11, 12, 13], 2: [21, 22, 23]}


@pytest.fixture
def lnb():
    builder = LnbBuilder().competition(20, "PROB", 2025).competition(21, "ESPB", 2025).competition(30, "PROB", 2026)
    builder.match(20, "2025-09-19T18:00:00", 1, 2, (80, 70), LINEUPS)
    builder.match(30, "2026-09-25T18:00:00", 2, 1, (75, 70), LINEUPS)
    builder.log(11, 21, 9, "2025-09-20T15:00:00", 8, True, (60, 50))
    data = builder.build()
    data["players"]["11"]["career"] = [{"year": "2025-27", "title": "Caen"}]
    for player in data["players"].values():  # as fetch/stats.py keeps them
        player["seasons"].sort(key=lambda s: s["competition"])
    return data


def names(directory):
    return sorted(p.name for p in directory.iterdir())


def test_one_file_per_season_and_one_for_the_players(lnb, tmp_path):
    lnb_stats.write(tmp_path, lnb)
    assert names(tmp_path) == ["2025-2026.json", "2026-2027.json", "players.json"]


def test_a_file_is_a_sporting_season_not_a_calendar_year(lnb, tmp_path):
    lnb["players"]["11"]["seasons"][0]["games"].append(
        dict(lnb["players"]["11"]["seasons"][0]["games"][0], match_time_utc="2026-01-10T18:00:00")
    )
    lnb_stats.write(tmp_path, lnb)
    january = read_json(tmp_path / "2025-2026.json")["players"]["11"][0]["games"][-1]
    assert january["match_time_utc"] == "2026-01-10T18:00:00"


def test_read_back_as_written(lnb, tmp_path):
    lnb_stats.write(tmp_path, lnb)
    back = lnb_stats.read(tmp_path)
    assert back == lnb
    assert list(back["players"]["11"]) == ["first_name", "last_name", "birth_date", "seasons", "career"]
    assert [s["competition"] for s in back["players"]["11"]["seasons"]] == [20, 21, 30]


def test_ids_may_be_numbers_as_while_fetching(lnb, tmp_path):
    numbered = {
        "competitions": {int(cid): c for cid, c in lnb["competitions"].items()},
        "players": {int(pid): p for pid, p in lnb["players"].items()},
    }
    lnb_stats.write(tmp_path, numbered)
    assert lnb_stats.read(tmp_path) == lnb


def test_a_new_game_only_rewrites_the_file_of_its_season(lnb, tmp_path):
    lnb_stats.write(tmp_path, lnb)
    written = {p.name: p.stat().st_mtime_ns for p in tmp_path.iterdir()}
    game = dict(lnb["players"]["11"]["seasons"][-1]["games"][0], match_time_utc="2026-10-02T18:00:00")
    lnb["players"]["11"]["seasons"][-1]["games"].append(game)
    lnb_stats.write(tmp_path, lnb)
    assert {p.name for p in tmp_path.iterdir() if p.stat().st_mtime_ns != written[p.name]} == {"2026-2027.json"}
    assert len(lnb_stats.read(tmp_path)["players"]["11"]["seasons"][-1]["games"]) == 2


def test_exists_once_written(lnb, tmp_path):
    assert not lnb_stats.exists(tmp_path / "lnb")
    lnb_stats.write(tmp_path / "lnb", lnb)
    assert lnb_stats.exists(tmp_path / "lnb")
