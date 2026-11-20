"""Where the engine reads and writes, whatever the current directory."""

from pathlib import Path

ENGINE = Path(__file__).resolve().parents[2]  # engine/
DATA = ENGINE / "data"  # fetched + computed data, the engine's own working files
EXPORT = ENGINE.parent / "web" / "public" / "data"  # the published JSON the front reads (see export.py)
