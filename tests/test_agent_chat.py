from app.agent.planner import plan_agent_actions
from app.agent.tools import LEAGUES, clear_tool_caches
from app.core.config import settings


def test_planner_detects_leagues_tools_and_followup_history():
    # 1. To'g'ridan-to'g'ri APL jadvali savoli
    p1 = plan_agent_actions("Angliya Premyer Ligasida kim 1-o'rinda?")
    assert p1.leagues == ["eng.1"]
    assert "standings" in p1.tools
    assert "local" not in p1.tools

    # 2. Davomiy savol: "ispaniyadachi?" -> avvalgi standings intentini meros oladi
    history = [
        {"role": "user", "content": "Angliya Premyer Ligasida kim 1-o'rinda?"},
        {"role": "assistant", "content": "APLda Arsenal 28 ochko bilan 1-o'rinda."},
    ]
    p2 = plan_agent_actions("ispaniyadachi?", history=history)
    assert p2.leagues == ["esp.1"]
    assert "standings" in p2.tools

    # 3. Davomiy savol: "keyingi hafta qanday o'yinlar bor?" -> avvalgi La Liga kontekstini oladi
    history_es = [
        *history,
        {"role": "user", "content": "ispaniyadachi?"},
        {"role": "assistant", "content": "Ispaniya La Ligasida Real Madrid yetakchi."},
    ]
    p3 = plan_agent_actions("keyingi hafta qanday o'yinlar bor?", history=history_es)
    assert p3.leagues == ["esp.1"]
    assert "fixtures" in p3.tools

    # 4. Barcha 6 ta liga kodi LEAGUES xaritasida mavjud
    assert {"eng.1", "esp.1", "ita.1", "ger.1", "fra.1", "uefa.champions"} <= set(LEAGUES.keys())


def test_dobby_agent_local_fallback_with_live_db(client, auth_headers, monkeypatch):
    clear_tool_caches()
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")

    org = auth_headers("agent_org", "organizer")
    t1 = client.post(
        "/api/v1/teams/", json={"name": "Samarqand United", "city": "Samarqand"}, headers=org
    ).json()["id"]
    t2 = client.post(
        "/api/v1/teams/", json={"name": "Registon FC", "city": "Samarqand"}, headers=org
    ).json()["id"]
    tour_id = client.post(
        "/api/v1/tournaments/",
        json={"name": "GOALWARTS Kubogi", "season": "2026"},
        headers=org,
    ).json()["id"]
    match_id = client.post(
        "/api/v1/matches/",
        json={"tournament_id": tour_id, "home_team_id": t1, "away_team_id": t2},
        headers=org,
    ).json()["id"]
    client.patch(
        f"/api/v1/matches/{match_id}/result",
        json={"home_score": 4, "away_score": 1},
        headers=org,
    )

    intro = client.post("/api/v1/agent/chat", json={"message": "Salom, sen kimsan?"})
    assert intro.status_code == 200
    assert intro.json()["source"] == "local"
    assert "Dobby" in intro.json()["reply"]
    assert len(intro.json()["steps"]) >= 2

    attack = client.post(
        "/api/v1/agent/chat",
        json={"message": "GOALWARTS turnirida eng kuchli hujum qaysi jamoada?"},
    )
    assert attack.status_code == 200
    body = attack.json()
    assert "Samarqand United" in body["reply"]
    assert "4" in body["reply"]
    assert any(m["name"] == "Samarqand United" for m in body["mentioned_teams"])


def test_dobby_agent_uses_gemini_tools_history_and_falls_back_on_error(
    client, auth_headers, monkeypatch
):
    clear_tool_caches()
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "fake-gemini-key")

    org = auth_headers("gem_org", "organizer")
    client.post(
        "/api/v1/teams/", json={"name": "Sugdiyona Stars", "city": "Samarqand"}, headers=org
    )

    monkeypatch.setattr(
        "app.agent.dobby.call_gemini_llm",
        lambda api_key, message, history, context_text: (
            "Men Dobby — GOALWARTS agentiman. Sugdiyona Stars tarkibi juda tezkor!",
            "gemini-3.5-flash",
        ),
    )

    res = client.post(
        "/api/v1/agent/chat",
        json={
            "message": "Sugdiyona Stars haqida nima deysan?",
            "history": [{"role": "user", "content": "Salom"}],
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["source"] == "gemini"
    assert "Sugdiyona Stars" in data["reply"]
    assert any(m["name"] == "Sugdiyona Stars" for m in data["mentioned_teams"])
    assert any("Planner:" in step for step in data["steps"])

    # La Liga taqvim + history davomiy savoli: mentioned_teams bo'sh va fixtures kontekstda bo'lishi kerak
    captured_context: dict[str, str] = {}

    monkeypatch.setattr(
        "app.agent.dobby.get_league_fixtures",
        lambda league_code, days_ahead=7: {
            "league_code": league_code,
            "league_name": "Ispaniya La Ligasi",
            "fixtures": [
                {
                    "date": "2026-11-29",
                    "match": "Real Madrid vs Sevilla",
                    "status": "Rejalashtirilgan (20:00 UTC)",
                }
            ],
            "text": "JONLI ISPANIYA LA LIGASI O'YINLAR TAQVIMI:\n- 2026-11-29: Real Madrid vs Sevilla",
        },
    )

    def _mock_world_gemini(api_key, message, history, context_text):
        captured_context["ctx"] = context_text
        return (
            "Ispaniya La Ligasida 2026-11-29 kuni Real Madrid vs Sevilla uchrashuvi bo'lib o'tadi.",
            "gemini-3.5-flash",
        )

    monkeypatch.setattr("app.agent.dobby.call_gemini_llm", _mock_world_gemini)
    followup_res = client.post(
        "/api/v1/agent/chat",
        json={
            "message": "Keyingi hafta qanday o'yinlar bor?",
            "history": [
                {"role": "user", "content": "Ispaniya La Ligasida kim 1-o'rinda?"},
                {"role": "assistant", "content": "Ispaniya La Ligasida Real Madrid peshqadam."},
            ],
        },
    )
    assert followup_res.status_code == 200
    f_data = followup_res.json()
    assert f_data["source"] == "gemini"
    assert f_data["mentioned_teams"] == []
    assert "Real Madrid vs Sevilla" in captured_context["ctx"]
    assert any("esp.1" in s for s in f_data["steps"])

    # Gemini xatolik berganda lokal fallback uzilishsiz javob qaytaradi
    def _boom(*args, **kwargs):
        raise RuntimeError("network offline")

    monkeypatch.setattr("app.agent.dobby.call_gemini_llm", _boom)
    monkeypatch.setattr(
        "app.agent.dobby.get_league_standings",
        lambda league_code: {
            "league_code": league_code,
            "league_name": "Angliya Premyer Ligasi",
            "rows": [{"rank": 1, "team": "Arsenal", "played": 11, "points": 28, "goal_diff": 10}],
            "text": "JONLI ANGLIYA PREMYER LIGASI JADVALI (Top-10):\n1. Arsenal — 11 o'yin, 28 ochko",
        },
    )
    fallback_res = client.post(
        "/api/v1/agent/chat", json={"message": "Angliya Premyer Ligasida kim yetakchi?"}
    )
    assert fallback_res.status_code == 200
    fb_data = fallback_res.json()
    assert fb_data["source"] == "local"
    assert "Arsenal" in fb_data["reply"]
    assert fb_data["mentioned_teams"] == []
