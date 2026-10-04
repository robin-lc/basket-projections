"""Team strength + season simulation for Élite 2 2026/2027 -> teams_2026.json (+ index.html).

Run after rating.py (needs the "gs40" and "rating" fields of elite2_2026.json) and fetch_lnb_stats.py.

Team power = team Game Score per game = Σ projected minutes × GS40 / 40 over a 10-man rotation of RATED players only
(unrated players are excluded, the rotation minutes are rescaled to 200).
Calibration on past Élite 2 seasons (from lnb_stats.json game logs):
  win% ≈ 0.5 + b × (power − season mean)   ->  game model P(A beats B) = logistic(4b × (pA − pB) ± h)
  h = home advantage, logit of the home win rate.
"""
import datetime
import json
import math
import os
import random
import sys
from collections import Counter, defaultdict

import build_page
import rating
from rating import SEASON, game_score, played_matches, prepare, rate_players, totals

ROTATION = [33, 31, 29, 27, 25, 20, 15, 10, 6, 4]  # minutes by rank in the team, sums to 200 = 5 × 40
SIMS = 10_000
# Élite 2 2026/27: 1st promoted, 2-6 play-offs, 7-10 play-in, last 2 relegated. Probabilities are cumulative: top 6, top 10
PROMOTION, PLAYOFFS, PLAYIN, RELEGATION = 1, 6, 10, 2


def team_records(comp_id, lnb):
    """Past season: team id -> (name, power, games, wins, home games, home wins)."""
    games = defaultdict(lambda: defaultdict(list))  # team -> match time -> [(is_win, is_home)] from its players
    gs = defaultdict(float)
    names = {}
    for p in lnb["players"].values():
        for s in p["seasons"]:
            if s["competition"] != comp_id or not s["games"]:
                continue
            t = s["team"]
            names[t] = s["team_name"]
            # ponytail: a traded player's games all count for his first team, noise we accept
            gs[t] += game_score(totals(s["games"]))
            for g in s["games"]:
                games[t][g["match_time_utc"]].append((g.get("is_win") == "yes", bool(g.get("is_home_game"))))
    out = {}
    for t, by_match in games.items():
        # majority vote per match drops the games a traded player played for another team
        results = [Counter(v).most_common(1)[0][0] for v in by_match.values()]
        n = len(results)
        out[t] = (names[t], gs[t] / n, n, sum(w for w, _ in results),
                  sum(h for _, h in results), sum(w and h for w, h in results))
    return out


def calibrate(lnb):
    comps = {int(k): v for k, v in lnb["competitions"].items()}
    xs, ys, home_n, home_w = [], [], 0, 0
    for cid, c in comps.items():
        if c["abbrev"] != "PROB" or c["year"] >= SEASON:
            continue
        rec = team_records(cid, lnb)
        mean = sum(r[1] for r in rec.values()) / len(rec)
        for name, power, n, w, hn, hw in rec.values():
            if n >= 10:
                xs.append(power - mean)
                ys.append(w / n - 0.5)
                home_n += hn
                home_w += hw
    b = sum(x * y for x, y in zip(xs, ys)) / sum(x * x for x in xs)
    ss_res = sum((y - b * x) ** 2 for x, y in zip(xs, ys))
    r2 = 1 - ss_res / sum(y * y for y in ys)
    home = home_w / home_n
    return {"k": 4 * b, "h": math.log(home / (1 - home)), "home_win": home, "r2": r2, "team_seasons": len(xs)}


def simulate(powers, k, h, sims=SIMS, seed=2026, played=(), base=None):
    """Double round robin. -> {team: [P(rank 1), ..., P(rank n)]}, {team: expected wins}.
    `played` = (home, away) games already played, `base` = wins they gave: only the other games are simulated."""
    rng = random.Random(seed)
    teams = list(powers)
    n = len(teams)
    done = set(played)
    p_home = {(a, b): 1 / (1 + math.exp(-(k * (powers[a] - powers[b]) + h)))
              for a in teams for b in teams if a != b and (a, b) not in done}
    ranks = {t: [0] * n for t in teams}
    wins_total = Counter()
    for _ in range(sims):
        wins = Counter(base or {})
        for (a, b), p in p_home.items():
            wins[a if rng.random() < p else b] += 1
        order = sorted(teams, key=lambda t: (-wins[t], rng.random()))  # ponytail: random tiebreak, not LNB rules
        for i, t in enumerate(order):
            ranks[t][i] += 1
        wins_total.update(wins)
    return {t: [c / sims for c in r] for t, r in ranks.items()}, {t: wins_total[t] / sims for t in teams}


def absents():
    """Long absences (injury...) from absents.txt: "Prénom Nom | raison | début | fin | source" per line, dates AAAA-MM-JJ,
    empty start = since the start of the season, empty end = unknown. Lines starting with # are comments."""
    if not os.path.exists("data/absents.txt"):
        return []
    out = []
    for line in open("data/absents.txt", encoding="utf-8"):
        if line.strip() and not line.lstrip().startswith("#"):
            name, reason, start, end, source = ([f.strip() for f in line.split("|")] + [""] * 4)[:5]
            out.append({"name": name, "reason": reason, "start": start, "end": end, "source": source})
    return out


def absent_on(day):
    """Names (casefolded) of the players absent on `day` (AAAA-MM-JJ): start <= day < end."""
    return {a["name"].casefold() for a in absents()
            if (not a["start"] or a["start"] <= day) and (not a["end"] or day < a["end"])}


def build_teams(roster, info, day="9999"):
    """Team strength from the players' ratings `info` (rating.rate_players). Rated players take the rotation minutes
    first (by GS40); unrated players, whose GS40 is mostly their position mean, only fill the remaining slots.
    Players absent on `day` play no minutes; unrated players without Élite 2 minutes this season ("inactive") neither."""
    teams = []
    out = absent_on(day)
    for t in roster["teams"]:
        ps = [(p, info[str(p["id"])]) for p in t["players"]]
        is_out = lambda p: f"{p['first_name']} {p['last_name']}".casefold() in out
        # unrated with 0 Élite 2 minutes this season = probably just Espoirs: listed, but not part of the rotation
        idle = lambda x: not x[1]["rating"] and not x[1]["data"]["cur"]
        order = sorted(ps, key=lambda x: (is_out(x[0]) or idle(x), not x[1]["rating"], -x[1]["fill"]))
        rotation = [{
            "name": f"{p['first_name']} {p['last_name']}", "position": p["position"],
            "gs40": i["gs40"], "fill": i["fill"], "minutes": 0 if is_out(p) or idle((p, i)) else m, "rating": i["rating"], "absent": is_out(p),
            "inactive": idle((p, i)),
        } for (p, i), m in zip(order, ROTATION + [0] * len(order))]
        ps = [x for x in ps if not is_out(x[0]) and not idle(x)]
        mins = sum(p["minutes"] for p in rotation)  # < 200 only when the roster has fewer than 10 players
        power = sum(p["minutes"] * p["fill"] for p in rotation if p["minutes"]) / (mins or 1) * 5  # 5 = 200 min / 40
        # data gap = unrated players who would be in the rotation, ranked by their estimated GS40 (diagnostic only)
        top10 = sorted((i for _, i in ps if i["gs40"] is not None), key=lambda i: -i["gs40"])[:len(ROTATION)]
        rated = [p for p in rotation if p["minutes"] and p["rating"]]
        rated_mins = sum(p["minutes"] for p in rated)
        avg = lambda *keys: (round(sum(p["minutes"] * sum(p["rating"][k] for k in keys) / len(keys) for p in rated)
                                   / rated_mins) if rated_mins else None)
        unrated_rotation = sum(1 for i in top10 if not i["rating"])
        teams.append({
            "id": t["id"], "power": power, "players": rotation,
            "unrated_rotation": unrated_rotation, "rotation_size": len(top10),
            "complete": unrated_rotation == 0,  # every player of the rotation has a rating
            "profile": {"global": avg("global"), "tir": avg("tir"), "creation": avg("creation"),
                        "rebond": avg("rebond"), "defense": avg("defense"),
                        "attaque": avg("tir", "creation"), "defense_reb": avg("rebond", "defense")},
        })
    mean = sum(t["power"] for t in teams) / len(teams)
    for t in teams:
        t.update({"power_rel": round(t["power"] - mean, 2), "power": round(t["power"], 2)})
    return teams


def method(ctx, matches):
    """Parameters and coefficients actually used, shown on the Méthode page."""
    return {
        "K": rating.K, "weights": {str(y): w for y, w in rating.PAST.items()}, "season": SEASON,
        "age": {"young": rating.AGE_YOUNG, "old": rating.AGE_OLD, "up": rating.AGE_UP, "down": rating.AGE_DOWN},
        "calib": {"min": rating.CALIB_MIN, "pairs": rating.CALIB_PAIRS},
        "lnb_coefs": [{"name": rating.LNB_LEAGUES[a], "coef": round(c, 2), "calibrated": ok}
                      for a, (c, ok) in ctx["coefs"].items()],
        "leagues": [{k: l.get(k) for k in ("name", "country", "level", "coef")}
                    for l in rating.LEAGUES["leagues"] if l["coef"] is not None],
        "unknown_fallback": rating.LEAGUES["unknown_code_fallback"],
        "pos_gs40": {p: round(game_score(s), 1) for p, s in sorted(ctx["pos40"].items()) if p != "?"},
        "rotation": ROTATION, "matches_played": len(matches),
    }


def main():
    lnb = json.load(open("data/lnb_stats.json", encoding="utf-8"))
    roster = json.load(open("data/elite2_2026.json", encoding="utf-8"))
    players = {f"{p['first_name']} {p['last_name']}".casefold(): (p, t) for t in roster["teams"] for p in t["players"]}
    for a in absents():
        if a["name"].casefold() not in players:
            print(f"data/absents.txt : « {a['name']} » introuvable dans l'effectif (orthographe de la page Joueurs)")
    cal = calibrate(lnb)
    print(f"calibration: k={cal['k']:.3f}, home win {cal['home_win']:.1%}, R²={cal['r2']:.2f} "
          f"on {cal['team_seasons']} team-seasons")

    ctx = prepare(lnb)
    games = 2 * (len(roster["teams"]) - 1)
    comp = max(int(c) for c, v in lnb["competitions"].items() if v["abbrev"] == "PROB" and v["year"] == SEASON)
    matches = played_matches(comp, lnb)
    # History: one snapshot per journée, J0 = before the season. Real results up to journée j are kept, the rest is
    # simulated, and players are re-rated with the games played up to then (rating.rate_players).
    history = []
    today = datetime.date.today().isoformat()
    last_j = max([m[0] for m in matches], default=0)
    for j in range(last_j + 1):
        done = [m for m in matches if m[0] <= j]
        # ponytail: a match postponed to a later date than journée j's last match leaks into j's ratings, tiny effect
        cutoff = max((m[4] for m in done), default="")
        # absences as of the snapshot: last match played (J0: first match of the season), the latest one is today
        day = cutoff[:10] or min((m[4][:10] for m in matches), default=today)
        # ponytail: an absent player stays out for every remaining game, even with a known return date
        teams = build_teams(roster, rate_players(ctx, roster, cutoff), max(day, today) if j == last_j else day)
        real = Counter()
        for _, home, away, home_won, _ in done:
            real[home if home_won else away] += 1
        played = [(home, away) for _, home, away, _, _ in done]
        ranks, wins = simulate({t["id"]: t["power"] for t in teams}, cal["k"], cal["h"], played=played, base=real)
        for t in teams:
            r = ranks[t["id"]]
            t.update({
                "real_wins": real[t["id"]], "real_losses": sum(t["id"] in (m[1], m[2]) for m in done) - real[t["id"]],
                "wins": round(wins[t["id"]], 1), "losses": round(games - wins[t["id"]], 1),
                "p_promotion": round(sum(r[:PROMOTION]), 4), "p_playoffs": round(sum(r[:PLAYOFFS]), 4),
                "p_playin": round(sum(r[:PLAYIN]), 4),
                "p_relegation": round(sum(r[-RELEGATION:]), 4),
            })
        history.append({"journee": j, "matches": len(done), "teams": {t["id"]: t for t in teams}})
        print(f"journée {j}: {len(done)} matchs joués", flush=True)

    last = history[-1]["teams"]
    for h in history:
        for t in h["teams"].values():
            del t["id"]
    teams = sorted(({"id": t["id"], "name": t["name"], "code": t["code"]} for t in roster["teams"]),
                   key=lambda t: -last[t["id"]]["wins"])
    out = {"season": roster["season"], "competition": roster["competition"], "games": games, "sims": SIMS,
           "zones": {"promotion": PROMOTION, "playoffs": PLAYOFFS, "playin": PLAYIN, "relegation": RELEGATION},
           "calibration": cal, "teams": teams, "history": history, "method": method(ctx, matches),
           "absents": [a | {"team": t["name"], "position": p["position"]}
                       for a in absents() if a["name"].casefold() in players
                       for p, t in [players[a["name"].casefold()]]]}
    with open("data/teams_2026.json", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    for i, t in enumerate(teams, 1):
        h = last[t["id"]]
        print(f"{i:2} {t['name']:<36} {h['wins']:4.1f}-{h['losses']:4.1f}  power {h['power_rel']:+.2f}  "
              f"1er {h['p_promotion']:5.1%}  PO {h['p_playoffs']:5.1%}  PI {h['p_playin']:5.1%}  releg {h['p_relegation']:5.1%}")
    build_page.main()


def selftest():
    ranks, wins = simulate({"A": 10, "B": 0}, k=1, h=0, sims=2000)
    assert ranks["A"][0] > 0.99 and abs(sum(ranks["A"]) - 1) < 1e-9
    assert abs(wins["A"] + wins["B"] - 2) < 1e-9          # 2 games per season
    ranks, _ = simulate({"A": 0, "B": 0}, k=1, h=0, sims=4000)
    assert 0.45 < ranks["A"][0] < 0.55                     # equal teams ~ coin flip
    ranks, wins = simulate({"A": 0, "B": 0}, k=1, h=0, sims=100, played=[("A", "B"), ("B", "A")], base={"A": 2})
    assert ranks["A"][0] == 1 and wins["A"] == 2           # played games are kept, not re-simulated
    print("selftest ok")


if __name__ == "__main__":
    selftest() if "--selftest" in sys.argv else main()
