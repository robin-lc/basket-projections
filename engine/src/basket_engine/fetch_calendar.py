"""Dump the schedule of a league (--league e1|e2, every journée, played or not) from the LNB API to its calendar file."""

from .league import selected
from .lnb_api import get
from .store import write_json

L = selected()


def main():
    matches, rnd = [], 1
    while True:
        # ponytail: stops at the first empty journée, the regular season has no gap
        ms = get("match/getMatchesByCompetitionAndRound", {"competition_external_id": L["competition"], "round_number": rnd})["matches"]
        if not ms:
            break
        for m in ms:
            home, away = m["teams"]  # the API lists the home team first
            matches.append(
                {
                    "journee": rnd,
                    "time": m["match_time_utc"],
                    "status": m["match_status"],
                    "home": home["external_id"],
                    "away": away["external_id"],
                    "venue": m["venue_name"],
                }
            )
        rnd += 1
    write_json(L["calendar"], {"matches": matches}, indent=1)
    print(f"{rnd - 1} journées, {len(matches)} matchs")
