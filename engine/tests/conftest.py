"""Shared fixtures: the "mini" league (tests/data/mini, built by tests/data/build_mini.py) and the golden files."""

import copy
import dataclasses
import json
from pathlib import Path

import pytest

from basket_engine import lnb_stats, rating
from basket_engine.league import LEAGUES, Zones
from basket_engine.projection import project
from basket_engine.simulation import simulate
from basket_engine.simulation_cache import SimulationCache

TESTS = Path(__file__).parent
MINI = TESTS / "data" / "mini"
GOLDEN = TESTS / "golden"
MINI_TODAY = "2026-10-20"  # the day the mini league is looked at: after its journée 4


def pytest_addoption(parser):
    parser.addoption("--update-golden", action="store_true", help="rewrite tests/golden from the current outputs instead of comparing")


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


@pytest.fixture(scope="session")
def _mini():
    return {"lnb_stats": lnb_stats.read(MINI / "lnb"), "roster": load(MINI / "roster.json"), "calendar": load(MINI / "calendar.json")}


@pytest.fixture
def mini_lnb(_mini):
    """The game logs of the mini league (lnb_stats.read). Shared between the tests: the engine only reads them."""
    return _mini["lnb_stats"]


@pytest.fixture
def mini_roster(_mini):
    """Roster of the mini league as fetched (not rated). A copy: rating writes into it."""
    return copy.deepcopy(_mini["roster"])


@pytest.fixture
def mini_schedule(_mini):
    return _mini["calendar"]["matches"]


def quick_simulate(*args, **kwargs):
    """simulation.simulate with few seasons, for the tests that do not look at the probabilities themselves."""
    return simulate(*args, **kwargs | {"sims": 200})


def mini_league_in(directory):
    """The mini league: Élite 2's rules on 6 teams, its working files in `directory`."""
    return dataclasses.replace(
        LEAGUES["e2"],
        key="mini",
        competition_name="MINI",
        competition=30,
        zones=Zones(promotion=1, playoffs=2, playin=4, relegation=1),
        roster=directory / "roster_2026.json",
        calendar=directory / "calendar_2026.json",
        teams=directory / "teams_2026.json",
        elo=directory / "elo_2026.json",
        sans_stats=directory / "unrated.txt",
        simulations=directory / "simulations_2026.json",
    )


@pytest.fixture
def mini_league(tmp_path):
    """The mini league, its working files in the test's temporary directory."""
    return mini_league_in(tmp_path)


@pytest.fixture(scope="session")
def _mini_simulations(tmp_path_factory):
    return SimulationCache(tmp_path_factory.mktemp("mini") / "simulations.json")


@pytest.fixture(scope="session")
def _mini_outputs(_mini, _mini_simulations):
    lg = mini_league_in(Path("unused"))  # computed in memory
    rated = rating.rate(_mini["lnb_stats"], copy.deepcopy(_mini["roster"]), lg.abbrev)
    teams = project(
        _mini["lnb_stats"],
        copy.deepcopy(_mini["roster"]),
        _mini["calendar"]["matches"],
        lg,
        MINI_TODAY,
        simulate=_mini_simulations.simulate,
    )
    _mini_simulations.save()
    # as read back from their files: JSON turns the integer keys (team ids, seasons) into strings
    return json.loads(json.dumps(rated)), json.loads(json.dumps(teams))


@pytest.fixture
def mini_rated(_mini_outputs):
    """The rated roster of the mini league, as read from its file. Computed once: do not modify."""
    return _mini_outputs[0]


@pytest.fixture
def mini_projection(_mini_outputs):
    """The teams file of the mini league as of MINI_TODAY, as read from its file. Computed once: do not modify."""
    return _mini_outputs[1]


@pytest.fixture
def mini_simulations(_mini_outputs, _mini_simulations):
    """The file of the simulations behind mini_projection: a command given a copy of it does not simulate them again."""
    return _mini_simulations.path


@pytest.fixture
def golden(request):
    """check(name, value): compares `value` (JSON-like, or the text of a .txt) with tests/golden/<name>, as text: key
    order and number types count. With `owner=True` (test_golden.py), --update-golden rewrites the file instead."""

    def check(name, value, owner=False):
        path = GOLDEN / name
        text = value if path.suffix == ".txt" else json.dumps(value, ensure_ascii=False, indent=2)
        if owner and request.config.getoption("--update-golden"):
            path.write_text(text, encoding="utf-8")
            return
        assert text == path.read_text(encoding="utf-8"), f"{name} differs: see tests/README.md"

    return check
