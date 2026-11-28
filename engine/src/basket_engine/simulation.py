"""Monte Carlo of the rest of a season: a double round robin, ranked with the LNB tie-break rules.

Game model: P(home beats away) = logistic(k × (power home − power away) + h). A simulated game also gets a point margin,
logistic around s × that logit, so that ties in the standings can be broken (rank_tied).

A team's power is an estimate: with `spread`, each simulated season draws every team's own around it, and keeps it for
all its remaining games.
"""

import math
import random
from collections import Counter, defaultdict

from .league import ZONES, Zones

SIMS = 10_000
SEED = 2026


def rank_tied(group, margin, rng, overall=None):
    """LNB rules (règlement, art. 205.2) for teams with the same record. `margin` = {(home, away): home margin}.
    Criteria in order: wins between them, point difference between them, overall point difference, draw. As soon as a
    criterion splits the group, each subgroup still tied is ranked again from the first criterion."""
    if len(group) < 2:
        return list(group)
    if overall is None:  # overall point difference, same for every subgroup
        overall = Counter()
        for (a, b), m in margin.items():
            overall[a] += m
            overall[b] -= m
    wins, diff = Counter(), Counter()
    for a in group:
        for b in group:
            m = margin.get((a, b))
            if m is not None and a != b:
                wins[a if m > 0 else b] += 1
                diff[a] += m
                diff[b] -= m
    # skips "points scored" (between them, then overall) after each point difference: margins only, rare
    # teams that have not all met yet (before the last journées) still go through the head-to-head criteria
    for crit in (wins, diff, overall):
        values = sorted({crit[t] for t in group}, reverse=True)
        if len(values) > 1:
            return [t for v in values for t in rank_tied([t for t in group if crit[t] == v], margin, rng, overall)]
    return rng.sample(list(group), len(group))


def win_probability(logit):
    return 1 / (1 + math.exp(-logit))


def simulate(powers, k, h, s, zones: Zones, sims=SIMS, seed=SEED, played=None, track=(), spread=None):
    """Double round robin. -> {team: [P(rank 1), ..., P(rank n)]}, {team: expected wins}, stakes.
    `played` = {(home, away): home margin} of the games already played: only the other games are simulated.
    stakes = {(home, away): {team: {zone: (P(zone | team wins it), P(zone | team loses it))}}} for the `track`ed games.
    `spread` = {team: standard deviation of its power}, None = the powers are exact."""
    rng = random.Random(seed)
    teams = list(powers)
    n = len(teams)
    played = played or {}
    base = Counter(a if m > 0 else b for (a, b), m in played.items())
    logit_home = {(a, b): k * (powers[a] - powers[b]) + h for a in teams for b in teams if a != b and (a, b) not in played}
    track = [m for m in track if m in logit_home]
    tracked = set(track)
    ranks = {t: [0] * n for t in teams}
    wins_total = Counter()
    hits = defaultdict(Counter)  # (game, team, won it) -> zone mask -> sims
    for _ in range(sims):
        wins = Counter(base)
        margin = dict(played)
        winner = {}
        shift = {t: k * rng.gauss(0, spread[t]) for t in teams} if spread else None
        for m, x in logit_home.items():
            if shift:
                x += shift[m[0]] - shift[m[1]]
            # margin ~ logistic(s·x, s): the home team wins with probability logistic(x), as in the game model
            u = rng.random() or 0.5
            margin[m] = s * (x - math.log(u / (1 - u)))
            w = m[0] if margin[m] > 0 else m[1]
            wins[w] += 1
            if m in tracked:
                winner[m] = w
        order, overall = [], Counter()
        for (a, b), mg in margin.items():
            overall[a] += mg
            overall[b] -= mg
        for v in sorted(set(wins[t] for t in teams), reverse=True):
            order += rank_tied([t for t in teams if wins[t] == v], margin, rng, overall)
        for i, t in enumerate(order):
            ranks[t][i] += 1
        wins_total.update(wins)
        if track:
            mask = {t: zones.mask(i, n) for i, t in enumerate(order)}
            for m, w in winner.items():
                for t in m:
                    hits[m, t, t == w][mask[t]] += 1
    share = lambda c, i: sum(v for mk, v in c.items() if mk >> i & 1) / (sum(c.values()) or 1)
    stakes = {m: {t: {z: (share(hits[m, t, True], i), share(hits[m, t, False], i)) for i, z in enumerate(ZONES)} for t in m} for m in track}
    return {t: [c / sims for c in r] for t, r in ranks.items()}, {t: wins_total[t] / sims for t in teams}, stakes
