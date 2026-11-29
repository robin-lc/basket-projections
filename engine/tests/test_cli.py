import pytest

from basket_engine import __main__ as cli
from basket_engine.league import LEAGUES


@pytest.fixture
def calls(monkeypatch):
    """Replaces every command by a recorder: [(command, league it got)]."""
    out = []
    for name, (_, help_text) in cli.COMMANDS.items():
        monkeypatch.setitem(cli.COMMANDS, name, (lambda league, name=name: out.append((name, league)), help_text))
    return out


def test_runs_the_command_with_the_league(calls):
    cli.main(["rate", "--league", "e1"])
    assert calls == [("rate", LEAGUES["e1"])]


def test_default_league_is_elite_2(calls):
    cli.main(["fetch-roster"])
    assert calls == [("fetch-roster", LEAGUES["e2"])]


def test_fetch_stats_is_for_every_league_unless_one_is_given(calls):
    cli.main(["fetch-stats"])
    cli.main(["fetch-stats", "--league", "e1"])
    assert calls == [("fetch-stats", None), ("fetch-stats", LEAGUES["e1"])]


def test_compute_is_rate_then_project_then_elo_then_unrated(calls):
    cli.main(["compute", "--league", "e1"])
    assert calls == [("rate", LEAGUES["e1"]), ("project", LEAGUES["e1"]), ("elo", LEAGUES["e1"]), ("unrated", LEAGUES["e1"])]


@pytest.mark.parametrize("argv", [["nope"], ["rate", "--league", "nba"], []])
def test_rejects_what_it_does_not_know(argv, calls, capsys):
    with pytest.raises(SystemExit) as exit_:
        cli.main(argv)
    assert exit_.value.code == 2
    assert calls == []
    assert "usage: basket-engine" in capsys.readouterr().err


def test_help_lists_every_command(capsys):
    with pytest.raises(SystemExit):
        cli.main(["--help"])
    out = capsys.readouterr().out
    assert all(name in out for name in [*cli.COMMANDS, "compute"])


def test_every_command_is_wired_to_a_callable():
    assert all(callable(run) for run, _ in cli.COMMANDS.values())
    assert set(cli.COMPUTE) <= set(cli.COMMANDS)
