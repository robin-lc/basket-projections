"""The season the engine works on. A new season also needs the competition ids of league.py; the front (YEARS of
DataPage.tsx) and the mini league of the tests name it too."""

SEASON = 2026  # year the season starts in: 2026 = 2026/2027
LABEL = f"{SEASON}/{SEASON + 1}"  # "2026/2027"
SHORT_END = f"{(SEASON + 1) % 100:02}"  # "27", as in the LNB career lines: "2026-27"
END = f"{SEASON + 1}-06-30"  # end date of a full-season licence
