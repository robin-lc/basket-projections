"""Non-regression of the whole computation on the mini league: ratings, projections and the unrated report must stay
what tests/golden says, to the last decimal. A deliberate change of method: `pytest --update-golden`, then review the diff."""

from basket_engine import unrated


def test_ratings(mini_rated, golden):
    golden("roster.json", mini_rated, owner=True)


def test_projection(mini_projection, golden):
    golden("teams.json", mini_projection, owner=True)


def test_unrated_report(mini_lnb, mini_rated, mini_projection, mini_league, golden):
    text, _ = unrated.report(mini_lnb, mini_rated, mini_projection, mini_league)
    golden("unrated.txt", text, owner=True)
