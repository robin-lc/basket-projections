"""Simulations kept from one projection to the next: a snapshot whose inputs have not changed is not simulated again."""

import hashlib
import json
from dataclasses import asdict
from pathlib import Path

from . import simulation
from .league import Zones
from .store import read_json, write_json

# a change of the simulation itself makes every kept result stale
CODE = hashlib.sha256(b"".join(Path(__file__).with_name(module).read_bytes() for module in ("simulation.py", "league.py"))).hexdigest()


def encode(result):
    ranks, wins, stakes = result
    return {
        "ranks": list(ranks.items()),
        "wins": list(wins.items()),
        "stakes": [[home, away, [[team, zones] for team, zones in by_team.items()]] for (home, away), by_team in stakes.items()],
    }


def decode(kept):
    stakes = {
        (home, away): {team: {zone: tuple(odds) for zone, odds in zones.items()} for team, zones in by_team}
        for home, away, by_team in kept["stakes"]
    }
    return dict(map(tuple, kept["ranks"])), dict(map(tuple, kept["wins"])), stakes


class SimulationCache:
    """`simulate` gives what simulation.simulate would, from the file when it holds the same call. `save` keeps the
    calls made since the cache was opened, and drops the others."""

    def __init__(self, path: Path):
        self.path = path
        self.kept = read_json(path) if path.exists() else {}
        self.used = {}

    def simulate(self, powers, k, h, s, zones: Zones, sims, played, track, spread=None):
        # the order of the teams and of the games is part of the call: the random draws follow it
        games = [[*m, margin] for m, margin in played.items()]
        call = [CODE, list(powers.items()), k, h, s, asdict(zones), sims, simulation.SEED, games, track, spread and list(spread.items())]
        key = hashlib.sha256(json.dumps(call).encode()).hexdigest()
        if key in self.kept:
            result = decode(self.kept[key])
        else:
            result = simulation.simulate(powers, k, h, s, zones, sims=sims, played=played, track=track, spread=spread)
        self.used[key] = encode(result)
        return result

    def save(self):
        write_json(self.path, self.used)
