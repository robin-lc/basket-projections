import random

import pytest

from basket_engine.league import ZONES, Zones
from basket_engine.simulation import rank_tied, simulate, win_probability

ZONES_2 = Zones(promotion=1, playoffs=1, playin=2, relegation=1)


class TestRankTied:
    def test_single_team(self):
        assert rank_tied(["A"], {}, random.Random(0)) == ["A"]

    def test_wins_between_them_first(self):
        margin = {("A", "B"): -5, ("B", "A"): 3, ("A", "C"): 40, ("C", "A"): -40}  # B beat A twice; A crushed C
        assert rank_tied(["A", "B"], margin, random.Random(0)) == ["B", "A"]

    def test_then_point_difference_between_them(self):
        # A, B, C 2-2 between them -> point difference between them: A +10-4-1+5 = 10, B -7, C -3
        margin = {("A", "B"): 10, ("B", "A"): 4, ("B", "C"): 2, ("C", "B"): 3, ("C", "A"): 1, ("A", "C"): 5}
        assert rank_tied(["C", "B", "A"], margin, random.Random(0)) == ["A", "C", "B"]

    def test_then_overall_point_difference(self):
        margin = {("A", "B"): 5, ("B", "A"): 5, ("A", "C"): -1, ("B", "C"): 20}  # 1-1, +0 between them; B better overall
        assert rank_tied(["A", "B"], margin, random.Random(0)) == ["B", "A"]

    def test_a_split_subgroup_restarts_from_the_first_criterion(self):
        # A wins all 4, then the rule restarts on B, C: B-C point difference (C +19) decides, not the 3-team one (B -21, C -41)
        margin = {("A", "B"): 1, ("B", "A"): -1, ("A", "C"): 30, ("C", "A"): -30, ("B", "C"): 1, ("C", "B"): 20}
        assert rank_tied(["B", "C", "A"], margin, random.Random(0)) == ["A", "C", "B"]

    def test_draw_when_nothing_separates(self):
        orders = {tuple(rank_tied(["A", "B"], {}, random.Random(seed))) for seed in range(20)}
        assert orders == {("A", "B"), ("B", "A")}

    def test_same_draw_for_the_same_seed(self):
        assert rank_tied(list("ABCDE"), {}, random.Random(3)) == rank_tied(list("ABCDE"), {}, random.Random(3))


class TestZones:
    def test_mask_has_one_bit_per_zone_in_order(self):
        zones = Zones(promotion=1, playoffs=6, playin=10, relegation=2)
        in_zones = lambda rank: [z for i, z in enumerate(ZONES) if zones.mask(rank, 20) >> i & 1]
        assert in_zones(0) == ["promotion", "playoffs", "playin"]
        assert in_zones(5) == ["playoffs", "playin"]
        assert in_zones(9) == ["playin"]
        assert in_zones(10) == []
        assert in_zones(17) == []
        assert in_zones(18) == in_zones(19) == ["relegation"]


class TestWinProbability:
    def test_even_game(self):
        assert win_probability(0) == 0.5

    def test_symmetric(self):
        assert win_probability(1.3) + win_probability(-1.3) == pytest.approx(1)


class TestSimulate:
    def test_much_stronger_team_finishes_first(self):
        ranks, wins, _ = simulate({"A": 10, "B": 0}, k=1, h=0, s=6, zones=ZONES_2, sims=2000)
        assert ranks["A"][0] > 0.99
        assert wins["A"] > 1.98

    def test_equal_teams_are_a_coin_flip(self):
        ranks, _, _ = simulate({"A": 0, "B": 0}, k=1, h=0, s=6, zones=ZONES_2, sims=4000)
        assert ranks["A"][0] == pytest.approx(0.5, abs=0.05)

    def test_probabilities_are_consistent(self):
        powers = {"A": 3, "B": 1, "C": 0, "D": -2}
        ranks, wins, _ = simulate(powers, k=0.3, h=0.2, s=8, zones=ZONES_2, sims=500)
        for t in powers:
            assert sum(ranks[t]) == pytest.approx(1)  # a team has exactly one rank
        for i in range(4):
            assert sum(ranks[t][i] for t in powers) == pytest.approx(1)  # a rank has exactly one team
        assert sum(wins.values()) == pytest.approx(12)  # 4 teams: 12 games, one win each

    def test_home_advantage_helps_the_home_team(self):
        played = {("B", "A"): 1}  # only A-B at A's is left, B already won the other
        _ranks, wins, _ = simulate({"A": 0, "B": 0}, k=1, h=1.5, s=6, zones=ZONES_2, sims=4000, played=played)
        assert wins["A"] == pytest.approx(win_probability(1.5), abs=0.03)

    def test_played_games_are_kept(self):
        played = {("A", "B"): 5, ("B", "A"): -3}
        ranks, wins, _ = simulate({"A": 0, "B": 0}, k=1, h=0, s=6, zones=ZONES_2, sims=100, played=played)
        assert ranks["A"][0] == 1
        assert wins == {"A": 2, "B": 0}

    def test_same_seed_same_result(self):
        run = lambda seed: simulate({"A": 1, "B": 0, "C": -1}, k=0.5, h=0.3, s=8, zones=ZONES_2, sims=200, seed=seed, track=[("A", "B")])
        assert run(1) == run(1)
        assert run(1) != run(2)

    def test_stakes_of_a_tracked_game(self):
        _, _, stakes = simulate({"A": 0, "B": 0}, k=1, h=0, s=6, zones=ZONES_2, sims=4000, track=[("A", "B")])
        win, loss = stakes[("A", "B")]["A"]["promotion"]
        # winning A-B: 1st unless B wins B-A, then the 1-1 is settled by the margins: about 3 times in 4
        assert win == pytest.approx(0.75, abs=0.05)
        assert loss == pytest.approx(0.25, abs=0.05)
        assert set(stakes[("A", "B")]) == {"A", "B"}
        assert set(stakes[("A", "B")]["B"]) == set(ZONES)

    def test_played_games_have_no_stakes(self):
        _, _, stakes = simulate(
            {"A": 0, "B": 0}, k=1, h=0, s=6, zones=ZONES_2, sims=50, played={("A", "B"): 5}, track=[("A", "B"), ("B", "A")]
        )
        assert list(stakes) == [("B", "A")]

    def test_no_tracking_no_stakes(self):
        assert simulate({"A": 0, "B": 0}, k=1, h=0, s=6, zones=ZONES_2, sims=10)[2] == {}

    def test_uncertain_powers_spread_the_final_records(self):
        powers = {"A": 2, "B": 0, "C": -2}
        run = lambda spread: simulate(powers, k=0.5, h=0, s=6, zones=ZONES_2, sims=3000, spread=spread)[0]
        exact, uncertain = run(None), run(dict.fromkeys(powers, 4.0))
        assert uncertain["A"][0] < exact["A"][0]  # the favourite is less sure to finish first
        assert uncertain["C"][0] > exact["C"][0]

    def test_no_spread_is_the_exact_powers(self):
        run = lambda spread: simulate({"A": 1, "B": 0}, k=0.5, h=0.2, s=6, zones=ZONES_2, sims=200, spread=spread)
        assert run(None) == run({})
