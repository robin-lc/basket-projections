"""Client of the (undocumented) LNB API used by lnb.fr."""

import json
import time
import urllib.request
from typing import Any

API = "https://api-prod.lnb.fr/"

_token = (0, "")


def token():
    """Anonymous bearer token of the lnb.fr website (valid 15 min), required by the API."""
    global _token
    if time.time() - _token[0] > 600:
        req = urllib.request.Request("https://lnb.fr/api/token", headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=30) as r:
            _token = (time.time(), json.load(r)["token"])
    return _token[1]


def get(path, body=None) -> Any:
    """GET, or POST with a JSON body. Retries network errors twice, after 10 then 20 s."""
    headers = {"device_type": "web", "User-Agent": "Mozilla/5.0", "Content-Type": "application/json", "Authorization": f"Bearer {token()}"}
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(API + path, data, headers)
    for wait in (10, 20):
        try:
            return _data(request)
        except OSError:
            time.sleep(wait)
    return _data(request)


def _data(request) -> Any:
    with urllib.request.urlopen(request, timeout=30) as r:
        return json.load(r)["data"]
