"""JSON and text files of the engine. Writes are atomic: a crash never leaves a half-written file."""
import json
import os
from pathlib import Path
from typing import Any


def read_json(path: Path) -> Any:
    with path.open(encoding="utf-8") as f:
        return json.load(f)


def write_text(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, path)


def write_json(path: Path, obj: Any, indent: int | None = None) -> None:
    """indent=None writes compact JSON (published files), else pretty-printed (working files, readable diffs)."""
    separators = (",", ":") if indent is None else None
    write_text(path, json.dumps(obj, ensure_ascii=False, indent=indent, separators=separators))
