import pytest

from basket_engine.unrated import block, player_line, report

COMPS = {20: {"abbrev": "PROB", "year": 2025}, 22: {"abbrev": "ESPB", "year": 2025}, 5: {"abbrev": "PROB", "year": 2020}}


def unrated(eff=0, **fields):
    return {"first_name": "Jean", "last_name": "Dupont", "nationality": "France", "data": {"eff": eff}, **fields}


def season(comp, *minutes):
    return {"competition": comp, "games": [{"min": m} for m in minutes]}


class TestPlayerLine:
    def test_no_data(self):
        assert player_line(unrated(), {}, COMPS, False) == "Jean Dupont (France)"

    def test_unknown_nationality(self):
        assert player_line(unrated(nationality=None), {}, COMPS, False) == "Jean Dupont (?)"

    def test_flags(self):
        assert player_line(unrated(off_roster=True), {}, COMPS, True) == "Jean Dupont (France) [rotation] [hors effectif officiel]"

    def test_minutes_kept_and_their_detail_by_league(self):
        lnb_player = {"seasons": [season(20, 10.4, 20.3), season(22, 40, None)]}
        line = player_line(unrated(eff=51), lnb_player, COMPS, False)
        assert line == "Jean Dupont (France) — 51 min retenues sur 100 — Élite 2 2025/2026 : 31 min, Espoirs Élite 2 2025/2026 : 40 min"

    def test_seasons_too_old_to_count_are_not_listed(self):
        assert player_line(unrated(), {"seasons": [season(5, 300)]}, COMPS, False) == "Jean Dupont (France)"

    def test_last_club_before_this_season(self):
        career = [
            {"year": "2023-25", "title": "Caen (Pro B)"},
            {"year": "2025-26", "title": "Club (NM1)"},
            {"year": "2026-27", "title": "Blois (ELITE 2)"},
        ]
        assert player_line(unrated(), {"career": career}, COMPS, False).endswith("— dernier club : Club (NM1) (2025-26)")

    def test_pro_b_is_called_by_its_new_name(self):
        career = [{"year": "2023-26", "title": "Caen (Pro B)"}]
        assert player_line(unrated(), {"career": career}, COMPS, False).endswith("— dernier club : Caen (Élite 2) (2023-26)")


def test_a_player_with_under_half_a_minute_kept_still_has_some_minutes(mini_lnb, mini_league):
    lnb = {"competitions": {"22": {"abbrev": "ESPB", "year": 2025}}, "players": {"1": {"seasons": [season(22, 0.6)]}}}
    roster = {"teams": [{"name": "Caen", "players": [unrated(eff=0, id=1, rating=None)]}]}
    _, counts = report(lnb, roster, None, mini_league)
    assert counts == {"none": 0, "few": 1, "rotation": 0}


def test_block_groups_the_lines_by_team():
    assert block([("B", "x"), ("A", "z"), ("A", "y")]) == ["\nA", "  - y", "  - z", "\nB", "  - x"]


class TestReport:
    def test_counts_of_the_mini_league(self, mini_lnb, mini_rated, mini_projection, mini_league):
        _, counts = report(mini_lnb, mini_rated, mini_projection, mini_league)
        # no data: one newcomer per team and the joker; a few minutes: the Espoirs of the three even teams
        assert counts == {"none": 7, "few": 3, "rotation": 1}

    def test_header(self, mini_lnb, mini_rated, mini_projection, mini_league):
        text, _ = report(mini_lnb, mini_rated, mini_projection, mini_league)
        lines = text.splitlines()
        assert lines[0] == "Joueurs d'Élite 2 2026/2027 sans note"
        assert lines[1] == "=" * len(lines[0])
        assert lines[2] == "10 joueurs sur 49, dont 1 dans la rotation de leur équipe [rotation]."
        assert text.endswith("\n")

    def test_the_joker_is_the_unrated_player_of_a_rotation(self, mini_lnb, mini_rated, mini_projection, mini_league):
        text, _ = report(mini_lnb, mini_rated, mini_projection, mini_league)
        assert [line for line in text.splitlines() if "[rotation]" in line and line.startswith("  - ")] == [
            "  - Joker Charlie (France) [rotation] — dernier club : Club étranger (G League) (2025-26)"
        ]

    def test_without_a_projection_nobody_is_flagged(self, mini_lnb, mini_rated, mini_league):
        text, counts = report(mini_lnb, mini_rated, None, mini_league)
        assert counts == {"none": 7, "few": 3, "rotation": 0}
        assert "Joker Charlie (France) —" in text

    def test_needs_a_rated_roster(self, mini_lnb, mini_roster, mini_league):
        with pytest.raises(KeyError, match="rating"):
            report(mini_lnb, mini_roster, None, mini_league)
