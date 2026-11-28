import io
import json

import pytest

from basket_engine.fetch import lnb_api


class FakeWeb:
    """urlopen stand-in: answers the token page and the API, counts the calls, fails the first `failures` API calls."""

    def __init__(self, failures=0):
        self.failures = failures
        self.token_calls = 0
        self.requests = []

    def __call__(self, request, timeout):
        if request.full_url == "https://lnb.fr/api/token":
            self.token_calls += 1
            return io.BytesIO(json.dumps({"token": f"t{self.token_calls}"}).encode())
        self.requests.append(request)
        if len(self.requests) <= self.failures:
            raise OSError("network down")
        return io.BytesIO(json.dumps({"data": {"ok": True}}).encode())


@pytest.fixture
def web(monkeypatch):
    fake = FakeWeb()
    monkeypatch.setattr(lnb_api.urllib.request, "urlopen", fake)
    monkeypatch.setattr(lnb_api, "_token", (0, ""))
    monkeypatch.setattr(lnb_api.time, "sleep", lambda s: None)
    return fake


def test_get_returns_the_data_of_the_answer(web):
    assert lnb_api.get("teams/getRoster?x=1") == {"ok": True}
    (request,) = web.requests
    assert request.full_url == lnb_api.API + "teams/getRoster?x=1"
    assert request.get_method() == "GET"
    assert request.get_header("Authorization") == "Bearer t1"


def test_a_body_makes_it_a_json_post(web):
    lnb_api.get("person/getPersonDetail", {"person_external_id": 7})
    (request,) = web.requests
    assert request.get_method() == "POST"
    assert json.loads(request.data) == {"person_external_id": 7}


def test_token_is_fetched_once_while_it_is_fresh(web):
    lnb_api.get("a")
    lnb_api.get("b")
    assert web.token_calls == 1


def test_token_is_renewed_after_ten_minutes(web, monkeypatch):
    lnb_api.get("a")
    now = lnb_api.time.time()
    monkeypatch.setattr(lnb_api.time, "time", lambda: now + 601)
    lnb_api.get("b")
    assert web.token_calls == 2
    assert web.requests[-1].get_header("Authorization") == "Bearer t2"


def test_network_errors_are_retried(web):
    web.failures = 2
    assert lnb_api.get("a") == {"ok": True}
    assert len(web.requests) == 3


def test_gives_up_after_three_attempts(web):
    web.failures = 3
    with pytest.raises(OSError, match="network down"):
        lnb_api.get("a")
    assert len(web.requests) == 3
