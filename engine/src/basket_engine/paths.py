"""Where the engine reads and writes, whatever the current directory."""

from pathlib import Path

ENGINE = Path(__file__).resolve().parents[2]  # engine/
REPO = ENGINE.parent
DATA = ENGINE / "data"  # fetched + computed data, the engine's own working files
LNB_STATS = DATA / "lnb"  # raw game logs of every league, one file per season (lnb_stats.py), 47 MB: never published
EXPORT = REPO / "web" / "public" / "data"  # the published JSON the front reads (see export.py)
