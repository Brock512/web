from fastapi import Response

from routers.license import _set_device_cookie


def test_device_cookie_allows_cross_site_api_requests():
    response = Response()

    _set_device_cookie(response, "test-token")

    cookie = response.headers["set-cookie"].lower()
    assert "samesite=none" in cookie
    assert "secure" in cookie
    assert "httponly" in cookie
