import dataclasses
import re

import pytest

from basket_engine.league import LEAGUES, ZONES, League, Zones
from basket_engine.paths import DATA


def test_the_first_league_is_the_home_page_of_the_site():
    assert list(LEAGUES) == ["e1", "e2"]


@pytest.mark.parametrize("key", LEAGUES)
class TestLeagues:
    def test_key(self, key):
        assert LEAGUES[key].key == key

    def test_working_files_are_in_the_data_directory_and_its_own(self, key):
        lg = LEAGUES[key]
        files = [lg.roster, lg.calendar, lg.teams, lg.sans_stats]
        assert all(f.parent == DATA for f in files)
        others = [f for k, o in LEAGUES.items() if k != key for f in (o.roster, o.calendar, o.teams, o.sans_stats)]
        assert not set(files) & set(others)

    def test_another_season_has_its_own_competition_and_working_files(self, key):
        lg = LEAGUES[key]
        past = lg.at(lg.season - 1, 1)
        assert (past.season, past.competition) == (lg.season - 1, 1)
        files = [lg.roster, lg.calendar, lg.teams, lg.elo, lg.simulations]
        others = [past.roster, past.calendar, past.teams, past.elo, past.simulations]
        assert all(f.parent == DATA for f in others)
        assert not set(files) & set(others)

    def test_zones_fit_in_the_standings(self, key):
        z = LEAGUES[key].zones
        assert 1 <= z.promotion <= z.playoffs <= z.playin
        assert z.relegation >= 1

    def test_public_fields_are_what_the_front_reads(self, key):
        public = LEAGUES[key].public([2026, 2025])
        assert set(public) == {"key", "name", "de", "le", "labels", "seasons"}
        assert public["seasons"] == [2026, 2025]
        assert set(public["labels"]) == {
            "promotion",
            "promotion_long",
            "relegation",
            "relegation_zone",
            "promotion_note",
            "relegation_note",
        }

    def test_career_tag_is_a_regex(self, key):
        re.compile(LEAGUES[key].career_tag)


def test_career_tags_tell_the_leagues_apart():
    e1, e2 = LEAGUES["e1"].career_tag, LEAGUES["e2"].career_tag
    assert re.search(e1, "Paris (Betclic ELITE)")
    assert re.search(e1, "Monaco (-BETCLIC Elite)")
    assert not re.search(e1, "Paris (Espoirs ELITE)")
    assert re.search(e2, "Caen (ELITE 2)")
    assert not re.search(e2, "Caen (Espoirs ELITE 2)")
    assert not re.search(e1, "Caen (ELITE 2)")


def test_a_league_cannot_be_modified():
    with pytest.raises(dataclasses.FrozenInstanceError):
        LEAGUES["e2"].competition = 1  # pyright: ignore[reportAttributeAccessIssue]


def test_zones_have_a_field_per_name():
    assert tuple(f.name for f in dataclasses.fields(Zones)) == ZONES
    assert isinstance(LEAGUES["e2"], League)
