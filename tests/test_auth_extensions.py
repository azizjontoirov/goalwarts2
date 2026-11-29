from urllib.parse import parse_qs, urlparse

from app.core.config import settings


def test_auth_config_defaults(client, monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "")
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", "")
    monkeypatch.setattr(settings, "FACEBOOK_CLIENT_ID", "")
    monkeypatch.setattr(settings, "FACEBOOK_CLIENT_SECRET", "")
    monkeypatch.setattr(settings, "SMTP_HOST", "")

    res = client.get("/api/v1/auth/config")
    assert res.status_code == 200
    data = res.json()
    assert data["demo_mode"] is True
    assert data["google_enabled"] is False
    assert data["facebook_enabled"] is False
    assert data["email_delivery"] is False


def test_forgot_and_reset_password_flow(client):
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "username": "reset_user",
            "email": "reset@goalwarts.uz",
            "password": "oldpassword",
            "role": "viewer",
        },
    )
    assert reg.status_code == 201

    forgot = client.post("/api/v1/auth/password/forgot", json={"email": "reset@goalwarts.uz"})
    assert forgot.status_code == 200
    fdata = forgot.json()
    assert fdata["delivery"] == "demo"
    assert fdata["demo_code"] is not None
    assert len(fdata["demo_code"]) == 6
    assert fdata["demo_code"].isdigit()

    wrong_reset = client.post(
        "/api/v1/auth/password/reset",
        json={
            "ticket": fdata["ticket"],
            "code": "999999" if fdata["demo_code"] != "999999" else "000000",
            "new_password": "newpassword123",
        },
    )
    assert wrong_reset.status_code == 400

    ok_reset = client.post(
        "/api/v1/auth/password/reset",
        json={
            "ticket": fdata["ticket"],
            "code": fdata["demo_code"],
            "new_password": "newpassword123",
        },
    )
    assert ok_reset.status_code == 200
    assert ok_reset.json()["username"] == "reset_user"

    # Yangi parol bilan kirish -> 200, eski parol bilan -> 401
    new_login = client.post(
        "/api/v1/auth/login",
        data={"username": "reset_user", "password": "newpassword123"},
    )
    assert new_login.status_code == 200

    old_login = client.post(
        "/api/v1/auth/login",
        data={"username": "reset_user", "password": "oldpassword"},
    )
    assert old_login.status_code == 401

    # Shu ticket bilan qayta tiklab bo'lmaydi
    reuse_reset = client.post(
        "/api/v1/auth/password/reset",
        json={
            "ticket": fdata["ticket"],
            "code": fdata["demo_code"],
            "new_password": "anotherpassword",
        },
    )
    assert reuse_reset.status_code == 400


def test_forgot_password_unknown_email_hides_code(client):
    res = client.post("/api/v1/auth/password/forgot", json={"email": "nobody@goalwarts.uz"})
    assert res.status_code == 200
    assert res.json()["demo_code"] is None


def test_oauth_start_unconfigured_returns_503(client, monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "")
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", "")
    res = client.get("/api/v1/auth/oauth/google/start", follow_redirects=False)
    assert res.status_code == 503


def test_oauth_google_flow_and_existing_user_reuse(client, monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "test-google-client-id")
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", "test-google-secret")

    start_res = client.get("/api/v1/auth/oauth/google/start", follow_redirects=False)
    assert start_res.status_code == 307
    location = start_res.headers["location"]
    assert location.startswith("https://accounts.google.com")
    state = parse_qs(urlparse(location).query)["state"][0]

    monkeypatch.setattr(
        "app.presentation.api.auth_extensions.fetch_oauth_profile",
        lambda provider, code, redirect_uri: {"email": "google.fan@goalwarts.uz", "name": "Google Fan"},
    )

    cb1 = client.get(
        f"/api/v1/auth/oauth/google/callback?code=auth_code_1&state={state}",
        follow_redirects=False,
    )
    assert cb1.status_code == 303
    loc1 = cb1.headers["location"]
    assert loc1.startswith("/ui#oauth_token=")
    token = loc1.split("#oauth_token=", maxsplit=1)[1]

    me1 = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me1.status_code == 200
    assert me1.json()["role"] == "viewer"
    first_id = me1.json()["id"]

    # Shu email bilan ikkinchi callback yangi foydalanuvchi yaratmaydi
    cb2 = client.get(
        f"/api/v1/auth/oauth/google/callback?code=auth_code_2&state={state}",
        follow_redirects=False,
    )
    assert cb2.status_code == 303
    token2 = cb2.headers["location"].split("#oauth_token=", maxsplit=1)[1]
    me2 = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token2}"})
    assert me2.status_code == 200
    assert me2.json()["id"] == first_id

    # Noto'g'ri state -> oauth_error
    bad_cb = client.get(
        "/api/v1/auth/oauth/google/callback?code=auth_code_3&state=invalid-state-token",
        follow_redirects=False,
    )
    assert bad_cb.status_code == 303
    assert "oauth_error=" in bad_cb.headers["location"]


def test_admin_users_list_and_role_update(client, auth_headers):
    viewer_headers = auth_headers("fan_user", "viewer")
    admin_headers = auth_headers("boss_admin", "admin")

    assert client.get("/api/v1/users/", headers=viewer_headers).status_code == 403

    users_res = client.get("/api/v1/users/", headers=admin_headers)
    assert users_res.status_code == 200
    users = users_res.json()
    fan = next(u for u in users if u["username"] == "fan_user")
    boss = next(u for u in users if u["username"] == "boss_admin")

    promote = client.patch(
        f"/api/v1/users/{fan['id']}/role",
        json={"role": "organizer"},
        headers=admin_headers,
    )
    assert promote.status_code == 200
    assert promote.json()["role"] == "organizer"

    self_demote = client.patch(
        f"/api/v1/users/{boss['id']}/role",
        json={"role": "viewer"},
        headers=admin_headers,
    )
    assert self_demote.status_code == 400
