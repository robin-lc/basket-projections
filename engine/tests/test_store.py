import json

import pytest

from basket_engine.store import read_json, write_json, write_text


def test_json_round_trip_keeps_accents_readable(tmp_path):
    path = tmp_path / "x.json"
    write_json(path, {"name": "Élite 2", "n": [1, 2.5, None]})
    assert read_json(path) == {"name": "Élite 2", "n": [1, 2.5, None]}
    assert "Élite" in path.read_text(encoding="utf-8")


def test_published_json_is_compact_and_working_json_is_indented(tmp_path):
    write_json(tmp_path / "compact.json", {"a": [1, 2]})
    write_json(tmp_path / "pretty.json", {"a": [1, 2]}, indent=2)
    assert (tmp_path / "compact.json").read_text() == '{"a":[1,2]}'
    assert (tmp_path / "pretty.json").read_text() == json.dumps({"a": [1, 2]}, indent=2)


def test_write_creates_the_directories(tmp_path):
    write_text(tmp_path / "a" / "b" / "x.txt", "hé")
    assert (tmp_path / "a" / "b" / "x.txt").read_text(encoding="utf-8") == "hé"


def test_write_leaves_no_temporary_file(tmp_path):
    write_text(tmp_path / "x.txt", "1")
    write_text(tmp_path / "x.txt", "2")
    assert [f.name for f in tmp_path.iterdir()] == ["x.txt"]


def test_a_failed_write_keeps_the_previous_file(tmp_path):
    path = tmp_path / "x.json"
    write_json(path, {"ok": True})
    with pytest.raises(TypeError):
        write_json(path, {"bad": object()})
    assert read_json(path) == {"ok": True}
