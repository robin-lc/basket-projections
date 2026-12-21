"""Team strength from the players' ratings: who is available, who gets the minutes.

Team power = team Game Score per game = Σ projected minutes × GS40 / 40 over a 10-man rotation: rated players first
(by GS40), unrated ones (GS40 ≈ position mean) fill the remaining slots; absent players (absences) get no minutes.
"""

from collections import defaultdict
from typing import NamedTuple

from .ids import PlayerId, TeamId
from .matches import game_teams
from .season import SEASON

ROTATION = [33, 31, 29, 27, 25, 20, 15, 10, 6, 4]  # minutes by rank in the team, sums to 200 = 5 × 40
ABSENT_AFTER = 3  # team games in a row without a minute: absent (injury, left out...) until he plays again
OPEN = "9999"  # "until" of a licence without an end date, after every date


def full_name(p):
    return f"{p['first_name']} {p['last_name']}"


class GameIndex(NamedTuple):
    """Dates of the competition's games: by team and, with minutes played, by player and the team he played them for."""

    team_games: dict[TeamId, set[str]]
    played: dict[tuple[PlayerId, TeamId], set[str]]


def game_index(comp_id, lnb, matches=None) -> GameIndex:
    team_games, played = defaultdict(set), defaultdict(set)
    for pid, team, g in game_teams(comp_id, lnb, matches):
        team_games[team].add(g["match_time_utc"][:10])
        if g.get("min"):
            played[pid, team].add(g["match_time_utc"][:10])
    return GameIndex(team_games, played)


def licensed_games(player, dates):
    """The dates among `dates` (sorted) when the player had a licence in his team."""
    return [d for d in dates if player.get("since", "") <= d and (not player.get("until") or d <= player["until"])]


def absences(roster, index, cutoff):
    """Players absent as of `cutoff` (the games played up to then only, nothing retroactive): no minute in their team's
    last ABSENT_AFTER games or more, counted during their licence. (team id, player id) -> {"since": date of the
    ABSENT_AFTER-th game missed, when he became absent; "missed": games missed in a row}. He is back as soon as he plays
    again for that team."""
    team_games, played = index
    out = {}
    for t in roster["teams"]:
        dates = sorted(d for d in team_games[t["id"]] if d <= cutoff[:10])
        for p in t["players"]:
            games = licensed_games(p, dates)
            missed = 0
            for d in reversed(games):
                if d in played.get((str(p["id"]), t["id"]), ()):
                    break
                missed += 1
            if missed >= ABSENT_AFTER:
                out[t["id"], p["id"]] = {"since": games[len(games) - missed + ABSENT_AFTER - 1], "missed": missed}
    return out


def team_rotation(team, info, day, played, absent, season_start, season=SEASON):
    """The players of `team` (roster entry) as of `day`, in the order they get the ROTATION minutes. See build_teams."""
    players = [(p, info[str(p["id"])]) for p in team["players"] if p.get("since", "") <= day]

    def gone(p):  # licence over: gone, not absent
        return p.get("until", OPEN) < day

    def is_out(p):
        return (team["id"], p["id"]) in absent and not gone(p)

    def idle(i):
        # unrated with 0 minutes in the league this season while the team has played = probably just Espoirs: listed,
        # but not part of the rotation
        return played and not i["rating"] and not i["data"]["cur"]

    def youth(i):
        # before the team's first game: an unrated player who played Espoirs, and no pro minutes, last season or this one
        return (
            not i["rating"]
            and not i["data"]["cur"]
            and any(i["data"]["esp"].get(y) for y in (season - 1, season))
            and not i["data"]["lnb"].get(season - 1)
        )

    def off(p, i):
        return is_out(p) or idle(i) or gone(p)

    def rank(p, i):
        # rated, or signed during the season and already playing: ranked together by (estimated) GS40
        first = bool(i["rating"]) or (p.get("since", "") > season_start and i["data"]["cur"] > 0)
        return (not first, youth(i), -i["fill"])

    order = sorted(players, key=lambda x: (off(*x), *rank(*x)))
    # the absent players who would be in the rotation if they came back alone (the other absent players staying out),
    # with those who are in it: the absences that change the projection (Absences page)
    playing = [x for x in order if not off(*x)]
    would_play = {
        p["id"]
        for p, i in players
        if not (idle(i) or gone(p)) and sum(rank(*y) < rank(p, i) for y in playing if y[0] is not p) < len(ROTATION)
    }
    return [
        {
            "id": p["id"],  # engine only, not published (projection.project)
            "name": full_name(p),
            "position": p["position"],
            "gs40": i["gs40"],
            "fill": i["fill"],
            "minutes": 0 if off(p, i) else m,
            "rating": i["rating"],
            "absent": is_out(p),
            "absent_since": absent[team["id"], p["id"]]["since"] if is_out(p) else None,
            "missed": absent[team["id"], p["id"]]["missed"] if is_out(p) else 0,
            "would_play": p["id"] in would_play,
            "inactive": idle(i),
            "until": p.get("until"),
            "gone": gone(p),
            "joker": bool(p.get("joker")),
            "espoir": bool(i["data"]["esp"].get(season)),  # played Espoirs this season
        }
        for (p, i), m in zip(order, ROTATION + [0] * len(order), strict=False)
    ]


def team_profile(rotation):
    """Minutes-weighted mean ratings of the rated players of the rotation."""
    rated = [p for p in rotation if p["minutes"] and p["rating"]]
    rated_mins = sum(p["minutes"] for p in rated)

    def avg(*keys):
        return round(sum(p["minutes"] * sum(p["rating"][k] for k in keys) / len(keys) for p in rated) / rated_mins) if rated_mins else None

    return {
        "global": avg("global"),
        "tir": avg("tir"),
        "creation": avg("creation"),
        "rebond": avg("rebond"),
        "defense": avg("defense"),
        "attaque": avg("tir", "creation"),
        "defense_reb": avg("rebond", "defense"),
    }


def build_teams(roster, info, day=OPEN, started=None, absent=None, season_start="", season=SEASON):
    """Team strength from the players' ratings `info` (rating.rate_players). Rated players take the rotation minutes
    first (by GS40); unrated players, whose GS40 is mostly their position mean, only fill the remaining slots, the
    likely Espoirs last. Exception: a player who arrived after `season_start` and has already played in the league
    (medical joker, mid-season signing) is ranked by his estimated GS40 among the rated players: he was signed to play.
    Players `absent` (absences) play no minutes. Once a team has played (`started`: ids of the teams with a game, None = all),
    its unrated players without a minute in the league this season are "inactive" and play no minutes either: before its
    first game nobody has any, so they all stay in the rotation.
    Licence dates (fetch/roster.py): players who arrive after `day` ("since") are left out; a licence shorter than the
    season ("until": medical joker, short contract, departure) counts until its end, then the player is listed as gone."""
    teams = []
    for t in roster["teams"]:
        rotation = team_rotation(t, info, day, started is None or t["id"] in started, absent or {}, season_start, season)
        playing = [p for p in rotation if p["minutes"]]
        mins = sum(p["minutes"] for p in rotation)  # < 200 only when the roster has fewer than 10 players
        # data gap = players of the rotation (minutes > 0) without a rating, estimated at their position mean
        unrated = sum(1 for p in playing if not p["rating"])
        teams.append(
            {
                "id": t["id"],
                "power": sum(p["minutes"] * p["fill"] for p in playing) / (mins or 1) * 5,  # 5 = 200 min / 40
                "players": rotation,
                "unrated_rotation": unrated,
                "rotation_size": len(playing),
                "complete": unrated == 0,
                "profile": team_profile(rotation),
            }
        )
    mean = sum(t["power"] for t in teams) / len(teams)
    for t in teams:
        t.update({"power_rel": round(t["power"] - mean, 2), "power": round(t["power"], 2)})
    return teams
