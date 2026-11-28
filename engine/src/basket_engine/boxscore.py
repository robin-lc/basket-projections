"""Box score maths on the LNB game logs: totals, per 40 minutes, Game Score."""

from collections import defaultdict

type Stats = dict[str, float]

STATS = ["pts", "fgm", "fga", "ftm", "fta", "orb", "drb", "ast", "stl", "blk", "tov", "pf"]


def totals(games) -> Stats:
    """Season totals from LNB game logs."""
    t = defaultdict(float)
    for g in games:
        v = lambda k, g=g: g.get(k) or 0
        t["gp"] += 1
        t["min"] += v("min")
        t["pts"] += v("pts")
        t["fgm"] += v("two_r") + v("three_r")
        t["fga"] += v("two_t") + v("three_t")
        t["ftm"] += v("lr")
        t["fta"] += v("lt")
        t["orb"] += v("rd")  # the LNB API swaps them: "ro" is the defensive count (ORB share 70% otherwise; lnb.fr box score agrees)
        t["drb"] += v("ro")
        t["ast"] += v("pd")
        t["stl"] += v("in")
        t["blk"] += v("ct")
        t["tov"] += v("bp")
        t["pf"] += v("fte")
    return t


def game_score(s):
    return (
        s["pts"]
        + 0.4 * s["fgm"]
        - 0.7 * s["fga"]
        - 0.4 * (s["fta"] - s["ftm"])
        + 0.7 * s["orb"]
        + 0.3 * s["drb"]
        + s["stl"]
        + 0.7 * s["ast"]
        + 0.7 * s["blk"]
        - 0.4 * s["pf"]
        - s["tov"]
    )


def per40(t) -> Stats:
    return {k: t[k] * 40 / t["min"] for k in STATS}
