"""The season the engine works on. A new season also needs the competition ids of league.py; the "minutes_2026" key of
the ratings and the front (web/src/data/schema.ts, YEARS of DataPage.tsx) and the mini league of the tests name it too."""

SEASON = 2026  # year the season starts in: 2026 = 2026/2027
LABEL = f"{SEASON}/{SEASON + 1}"  # "2026/2027"
SHORT_END = f"{(SEASON + 1) % 100:02}"  # "27", as in the LNB career lines: "2026-27"
END = f"{SEASON + 1}-06-30"  # end date of a full-season licence
