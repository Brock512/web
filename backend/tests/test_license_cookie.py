from fastapi import Response

from lib.accounts import device_session_token
from routers.license import _set_device_cookie


def test_device_session_prefers_token_header_to_cookie():
    request = type("Request", (), {
        "headers": {"x-device-token": "header-token"},
        "cookies": {"tp_device": "cookie-token"},
    })()

    assert device_session_token(request) == "header-token"


def test_device_cookie_allows_cross_site_api_requests():
    response = Response()

    _set_device_cookie(response, "test-token")

    cookie = response.headers["set-cookie"].lower()
    assert "samesite=none" in cookie
    assert "secure" in cookie
    assert "httponly" in cookie
