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


@pytest.fixture
def past_calls(monkeypatch):
    """Replaces the commands of a finished season by a recorder, and the reading of the 47 MB of game logs."""
    out = []
    for name in cli.PAST_COMMANDS:
        monkeypatch.setitem(cli.PAST_COMMANDS, name, lambda league, name=name: out.append((name, league.key, league.season)))
    monkeypatch.setattr(cli.lnb_stats, "read", lambda _: {})
    monkeypatch.setattr(cli.past, "league_at", lambda league, lnb, season: league.at(season, 1))
    return out


def test_a_finished_season_is_computed_without_fetching_or_listing_the_unrated(past_calls):
    cli.main(["compute", "--league", "e1", "--season", "2025"])
    assert past_calls == [("rate", "e1", 2025), ("project", "e1", 2025), ("elo", "e1", 2025)]


def test_the_calendar_of_a_finished_season_can_be_fetched(past_calls):
    cli.main(["fetch-calendar", "--season", "2025"])
    assert past_calls == [("fetch-calendar", "e2", 2025)]


def test_the_current_season_by_its_year_is_the_current_season(calls):
    cli.main(["rate", "--league", "e1", "--season", str(LEAGUES["e1"].season)])
    assert calls == [("rate", LEAGUES["e1"])]


@pytest.mark.parametrize("command", ["fetch-roster", "fetch-stats", "unrated", "export"])
def test_the_other_commands_do_not_take_a_finished_season(past_calls, command):
    with pytest.raises(SystemExit):
        cli.main([command, "--season", "2025"])
    assert past_calls == []
