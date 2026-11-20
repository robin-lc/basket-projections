"""Client of the (undocumented) LNB API used by lnb.fr."""
import json
import re
import time
import unicodedata
import urllib.request

API = "https://api-prod.lnb.fr/"

_token = (0, "")


def token():
    """Anonymous bearer token of the lnb.fr website (valid 15 min), required by the API since 2026-10."""
    global _token
    if time.time() - _token[0] > 600:
        req = urllib.request.Request("https://lnb.fr/api/token", headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=30) as r:
            _token = (time.time(), json.load(r)["token"])
    return _token[1]


def get(path, body=None):
    """GET, or POST with a JSON body. Retries network errors 3 times."""
    headers = {"device_type": "web", "User-Agent": "Mozilla/5.0", "Content-Type": "application/json",
               "Authorization": f"Bearer {token()}"}
    data = json.dumps(body).encode() if body is not None else None
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(API + path, data, headers), timeout=30) as r:
                return json.load(r)["data"]
        except OSError:
            if attempt == 2:
                raise
            time.sleep(10 * (attempt + 1))


def norm(s):
    return re.sub(r"[^a-z]", "", unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower())
