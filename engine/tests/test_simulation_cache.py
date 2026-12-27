"""The simulations kept between two projections: same results as simulating again, and only while nothing changed."""

from typing import NotRequired, TypedDict

import pytest

from basket_engine import projection, simulation
from basket_engine.league import Zones
from basket_engine.simulation_cache import SimulationCache
from basket_engine.store import read_json

from .conftest import quick_simulate
from .test_commands import workdir  # noqa: F401

ZONES = Zones(promotion=1, playoffs=1, playin=2, relegation=1)


class Call(TypedDict):
    k: float
    h: float
    s: float
    zones: Zones
    sims: int
    played: dict[tuple[str, str], int]
    track: list[tuple[str, str]]
    spread: NotRequired[dict[str, float]]


CALL: Call = {"k": 0.5, "h": 0.3, "s": 8, "zones": ZONES, "sims": 200, "played": {("A", "B"): 7}, "track": [("B", "C"), ("C", "A")]}
POWERS = {"A": 1.0, "B": 0.0, "C": -1.0}


@pytest.fixture
def simulated(monkeypatch):
    """The calls that reach simulation.simulate."""
    calls = []

    def simulate(powers, *args, **kwargs):
        calls.append(powers)
        return quick_simulate(powers, *args, **kwargs)

    monkeypatch.setattr(simulation, "simulate", simulate)
    return calls


def test_a_kept_call_gives_the_same_result_without_simulating(tmp_path, simulated):
    first = SimulationCache(tmp_path / "simulations.json")
    expected = first.simulate(POWERS, **CALL)
    first.save()
    assert expected == simulation.simulate(POWERS, **CALL)
    simulated.clear()
    assert SimulationCache(tmp_path / "simulations.json").simulate(POWERS, **CALL) == expected
    assert simulated == []


@pytest.mark.parametrize(
    "change",
    [
        {"powers": {"A": 1.01, "B": 0.0, "C": -1.0}},
        {"powers": {"B": 0.0, "A": 1.0, "C": -1.0}},  # the draws follow the order of the teams
        {"k": 0.6},
        {"sims": 201},
        {"played": {}},
        {"played": {("A", "B"): 8}},
        {"track": [("B", "C")]},
        {"spread": {"A": 1.0, "B": 1.0, "C": 1.0}},
        {"zones": Zones(promotion=1, playoffs=2, playin=2, relegation=1)},
    ],
)
def test_any_change_of_the_call_simulates_again(tmp_path, simulated, change):
    first = SimulationCache(tmp_path / "simulations.json")
    first.simulate(POWERS, **CALL)
    first.save()
    simulated.clear()
    call = CALL | change
    SimulationCache(tmp_path / "simulations.json").simulate(call.pop("powers", POWERS), **call)
    assert len(simulated) == 1


def test_a_change_of_the_simulation_code_simulates_again(tmp_path, simulated, monkeypatch):
    first = SimulationCache(tmp_path / "simulations.json")
    first.simulate(POWERS, **CALL)
    first.save()
    simulated.clear()
    monkeypatch.setattr("basket_engine.simulation_cache.CODE", "other")
    SimulationCache(tmp_path / "simulations.json").simulate(POWERS, **CALL)
    assert len(simulated) == 1


def test_save_drops_the_calls_not_made_again(tmp_path):
    first = SimulationCache(tmp_path / "simulations.json")
    other_k: Call = {**CALL, "k": 0.6}
    first.simulate(POWERS, **CALL)
    first.simulate(POWERS, **other_k)
    first.save()
    second = SimulationCache(tmp_path / "simulations.json")
    second.simulate(POWERS, **CALL)
    second.save()
    assert len(read_json(tmp_path / "simulations.json")) == 1


def test_projecting_again_simulates_nothing_and_writes_the_same_file(workdir, mini_league, simulated):  # noqa: F811
    projection.main(mini_league)
    first = mini_league.teams.read_text(encoding="utf-8")
    assert len(simulated) == 5  # journées 0 to 4
    simulated.clear()
    projection.main(mini_league)
    assert simulated == []
    assert mini_league.teams.read_text(encoding="utf-8") == first
