"""Mustaqil Dobby AI Futbol Agenti (`plan -> execute_tools -> generate_answer`)."""

from __future__ import annotations

import logging
import os
import re
import sys
from dataclasses import dataclass, field
from typing import Any

import httpx
from sqlalchemy.orm import Session

from app.agent.planner import AgentPlan, plan_agent_actions
from app.agent.tools import (
    LEAGUES,
    get_goalwarts_context,
    get_league_display_name,
    get_league_fixtures,
    get_league_standings,
)
from app.core.config import load_root_dotenv, settings

load_root_dotenv()

logger = logging.getLogger("football_system.agent.dobby")
EMOJI_PATTERN = re.compile(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]+")

FALLBACK_GEMINI_MODELS = (
    "gemini-3.5-flash",
    "gemini-flash-lite-latest",
    "gemini-flash-latest",
    "gemini-2.5-flash",
)


@dataclass
class AgentReply:
    reply: str
    source: str
    mentioned_teams: list[dict[str, Any]] = field(default_factory=list)
    steps: list[str] = field(default_factory=list)


def strip_emojis(text: str) -> str:
    return EMOJI_PATTERN.sub("", text).strip()


def _extract_gemini_text(data: dict[str, Any]) -> str:
    candidates = data.get("candidates") or []
    if not candidates:
        raise ValueError("Gemini javob qaytarmadi")
    parts = (candidates[0].get("content") or {}).get("parts") or []
    text = "".join(str(part.get("text") or "") for part in parts).strip()
    if not text:
        raise ValueError("Gemini bo'sh matn qaytardi")
    return strip_emojis(text)


def _post_gemini(url: str, payload: dict[str, Any], api_key: str) -> str:
    with httpx.Client(timeout=10.0) as http:
        res = http.post(url, json=payload)
        if res.status_code >= 400:
            body_preview = res.text[:350].replace(api_key, "***")
            raise RuntimeError(f"Gemini HTTP {res.status_code}: {body_preview}")
        data = res.json()
    return _extract_gemini_text(data)


def call_gemini_llm(
    api_key: str,
    message: str,
    history: list[dict[str, str]] | None,
    context_text: str,
) -> tuple[str, str]:
    """Gemini API ga murojaat qiladi (thinkingBudget=0) va `(reply, model_name)` qaytaradi."""
    primary_model = (os.getenv("GEMINI_MODEL") or settings.GEMINI_MODEL or "gemini-3.5-flash").strip()
    candidate_models: list[str] = []
    for m in (primary_model, *FALLBACK_GEMINI_MODELS):
        if m and m not in candidate_models:
            candidate_models.append(m)

    system_prompt = (
        "Sen Dobby — GOALWARTS futbol agentisan. Faqat o'zbek tilida, qisqa (2-5 gap), "
        "jonli, samimiy va aniq javob ber. Hech qachon emoji ishlatma. "
        "Toollar orqali taqdim etilgan real liga jadvallari (APL, La Liga, A Seriya, Bundesliga, "
        "Liga 1, UEFA Chempionlar Ligasi) va o'yinlar taqvimidan aniq jamoa nomlari, ochkolar va "
        "sanalar bilan javob ber, aslo 'internetdan tekshiring' dema. "
        "Agar foydalanuvchi tashqi liga (masalan, APL, La Liga, UCL) haqida so'rasa, "
        "GOALWARTS mahalliy klublarini javobga aralashtirma. "
        "Agar shunchaki 'ayni shu kunda kim yetakchi' desa — avval GOALWARTS Samarqand Kubogi "
        "peshqadamini, keyin 1 gap bilan Angliya Premyer Ligasi yetakchisini ayt. "
        "Agar GOALWARTS turniri, Samarqand jamoalari yoki mahalliy o'yinchilar haqida so'rasa — "
        "GOALWARTS bazasidagi aniq ma'lumotlardan foydalan.\n\n"
        f"{context_text}"
    )

    contents: list[dict[str, Any]] = []
    for item in (history or [])[-6:]:
        role = "model" if item.get("role") in ("assistant", "model", "bot") else "user"
        contents.append({"role": role, "parts": [{"text": str(item.get("content") or "")}]})
    contents.append({"role": "user", "parts": [{"text": message}]})

    fast_payload: dict[str, Any] = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": contents,
        "generationConfig": {
            "thinkingConfig": {"thinkingBudget": 0},
            "maxOutputTokens": 350,
            "temperature": 0.4,
        },
    }
    plain_payload: dict[str, Any] = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": contents,
        "generationConfig": {
            "maxOutputTokens": 350,
            "temperature": 0.4,
        },
    }

    last_error: Exception | None = None
    for model in candidate_models:
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{model}:generateContent?key={api_key}"
        )
        try:
            return _post_gemini(url, fast_payload, api_key), model
        except Exception as exc:
            last_error = exc
            safe_msg = str(exc).replace(api_key, "***")
            if "HTTP 400" in safe_msg:
                try:
                    return _post_gemini(url, plain_payload, api_key), model
                except Exception as plain_exc:
                    last_error = plain_exc
                    safe_msg = str(plain_exc).replace(api_key, "***")
            logger.warning("Dobby Gemini (%s) xatosi: %s", model, safe_msg)
            print(f"[Dobby Gemini fallback ({model})] {safe_msg}", flush=True)

    raise RuntimeError(str(last_error or "Gemini javob bermadi"))


class DobbyAgent:
    """Mustaqil modulli futbol agenti: `plan -> execute_tools -> generate_answer`."""

    def __init__(self, api_key: str | None = None) -> None:
        self._explicit_api_key = api_key

    def _resolve_api_key(self) -> str:
        if self._explicit_api_key is not None:
            return self._explicit_api_key.strip()
        return (os.getenv("GEMINI_API_KEY") or settings.GEMINI_API_KEY or "").strip()

    @staticmethod
    def _normalize_history(history: list[Any] | None) -> list[dict[str, str]]:
        normalized: list[dict[str, str]] = []
        for entry in (history or [])[-6:]:
            if isinstance(entry, dict):
                role = str(entry.get("role") or "user")
                content = str(entry.get("content") or "").strip()
            else:
                role = str(getattr(entry, "role", "user"))
                content = str(getattr(entry, "content", "")).strip()
            if content:
                normalized.append({"role": role, "content": content})
        return normalized

    def plan(self, message: str, history: list[Any] | None = None) -> AgentPlan:
        return plan_agent_actions(message, history)

    def execute_tools(
        self,
        plan: AgentPlan,
        db_session: Session | None = None,
    ) -> tuple[dict[str, Any], list[str]]:
        steps: list[str] = [plan.summary_step]
        results: dict[str, Any] = {
            "goalwarts": None,
            "standings": {},
            "fixtures": {},
            "context_blocks": [],
        }

        # Mahalliy GOALWARTS bazasi (mentioned_teams tekshiruvi uchun jamoalar ro'yxati ham kerak)
        goalwarts_data = get_goalwarts_context(db_session)
        results["goalwarts"] = goalwarts_data
        if "local" in plan.tools:
            if goalwarts_data.get("text"):
                results["context_blocks"].append(goalwarts_data["text"])
            steps.append("Tool: GOALWARTS DB")

        for league_code in plan.leagues:
            short_name = (LEAGUES.get(league_code) or {}).get("short", league_code)
            if "standings" in plan.tools:
                st = get_league_standings(league_code)
                results["standings"][league_code] = st
                if st.get("text"):
                    results["context_blocks"].append(st["text"])
                    steps.append(f"Tool: ESPN {short_name} jadvali")
                else:
                    steps.append(f"Tool: ESPN {short_name} jadvali (bo'sh)")

            if "fixtures" in plan.tools:
                fx = get_league_fixtures(league_code, days_ahead=plan.days_ahead)
                results["fixtures"][league_code] = fx
                if fx.get("text"):
                    results["context_blocks"].append(fx["text"])
                    steps.append(f"Tool: ESPN {short_name} taqvimi")
                else:
                    steps.append(f"Tool: ESPN {short_name} taqvimi (bo'sh)")

        return results, steps

    def _build_local_fallback(
        self,
        message: str,
        plan: AgentPlan,
        tool_results: dict[str, Any],
    ) -> str:
        q = message.lower().strip()
        gw = tool_results.get("goalwarts") or {}
        standings = gw.get("standings") or []
        matches = gw.get("matches") or []
        teams = gw.get("teams") or []
        players_by_team = gw.get("players_by_team") or {}

        # 1. Umumiy yetakchi (GOALWARTS + APL)
        if plan.is_general_leader:
            parts: list[str] = []
            if standings:
                top_gw = standings[0]
                parts.append(
                    f"GOALWARTS Samarqand Kubogida {top_gw.team_name} {top_gw.played} o‘yinda "
                    f"{top_gw.points} ochko bilan peshqadamlik qilmoqda."
                )
            epl = (tool_results.get("standings") or {}).get("eng.1") or {}
            if epl.get("rows"):
                top_epl = epl["rows"][0]
                parts.append(
                    f"Angliya Premyer Ligasida esa {top_epl['team']} {top_epl['played']} o‘yinda "
                    f"{top_epl['points']} ochko bilan 1-o‘rinda bormoqda."
                )
            if parts:
                return " ".join(parts)

        # 2. Tashqi ligalar taqvimi va jadvali (ESPN toollaridan to'g'ridan-to'g'ri)
        if plan.leagues and "local" not in plan.tools:
            reply_parts: list[str] = []
            for code in plan.leagues:
                league_name = get_league_display_name(code)
                fx_data = (tool_results.get("fixtures") or {}).get(code) or {}
                st_data = (tool_results.get("standings") or {}).get(code) or {}

                if "fixtures" in plan.tools and fx_data.get("fixtures"):
                    upcoming = fx_data["fixtures"][:4]
                    fx_txt = "; ".join(
                        f"{m['date']}: {m['match']} ({m['status']})" for m in upcoming
                    )
                    reply_parts.append(f"{league_name} yaqin o‘yinlari: {fx_txt}.")

                if "standings" in plan.tools and st_data.get("rows"):
                    rows = st_data["rows"]
                    top1 = rows[0]
                    second = (
                        f" 2-o‘rinda {rows[1]['team']} ({rows[1]['points']} ochko)."
                        if len(rows) > 1
                        else ""
                    )
                    reply_parts.append(
                        f"{league_name} jadvalida {top1['team']} {top1['played']} o‘yinda "
                        f"{top1['points']} ochko bilan 1-o‘rinda yetakchilik qilmoqda.{second}"
                    )

            if reply_parts:
                return " ".join(reply_parts)
            first_league = get_league_display_name(plan.leagues[0])
            return (
                f"{first_league} bo‘yicha jonli ma’lumotlarni olishda qisqa uzilish bo‘ldi, "
                "birozdan keyin qayta so‘rab ko‘ring."
            )

        # 3. Jahon futboli yulduzlari / qoidalar
        if any(w in q for w in ("messi", "ronaldo", "ronaldu")):
            return (
                "Lionel Messi (8 karra Oltin to‘p sohibi, 2022 Jahon chempioni) va Cristiano Ronaldo "
                "(5 karra Oltin to‘p, UEFA Chempionlar ligasi to‘purari) zamonaviy futbol afsonalaridir."
            )
        if any(w in q for w in ("ofsayd", "offside", "penalti", "var", "qoida")):
            return (
                "Futbolda ofsayd — hujumchi pas berilgan lahzada raqib yarim maydonida to‘p va "
                "ikkinchi eng oxirgi himoyachidan oldinda turib o‘yinga aralashganda belgilanadi."
            )

        # 4. GOALWARTS futbolchi qidiruvi
        for t in teams:
            for p in players_by_team.get(t["id"], []):
                p_lower = p["full_name"].lower()
                last_name = p_lower.split(" ")[-1]
                if p_lower in q or (len(last_name) >= 5 and last_name in q):
                    role_label = "asosiy tarkib" if p["is_starter"] else "zaxira o‘rindig‘i"
                    return (
                        f"{p['full_name']} (#{p['jersey_number']}, {p['position']}) — {t['name']} "
                        f"klubi futbolchisi, hozirda {role_label}da ro‘yxatdan o‘tgan."
                    )

        # 5. GOALWARTS muayyan jamoa tahlili
        for t in teams:
            t_lower = t["name"].lower()
            first_word = t_lower.split(" ")[0]
            if t_lower in q or (len(first_word) >= 5 and first_word in q):
                st = next((s for s in standings if s.team_id == t["id"]), None)
                roster = players_by_team.get(t["id"], [])
                starters = [p["full_name"] for p in roster if p["is_starter"]][:5]
                subs_cnt = sum(1 for p in roster if not p["is_starter"])
                stat_text = (
                    f"{st.played} o‘yinda {st.won} g‘alaba, {st.goals_for}:{st.goals_against} gol "
                    f"va {st.points} ochko to‘plagan."
                    if st
                    else "joriy mavsumda ishtirok etmoqda."
                )
                starters_text = (
                    f" Asosiy beshlik: {', '.join(starters)} (+{subs_cnt} zaxira)."
                    if starters
                    else ""
                )
                return f"{t['name']} ({t['city']}) {stat_text}{starters_text}"

        # 6. Eng kuchli hujum
        if any(w in q for w in ("hujum", "ko'p gol", "eng ko'p", "to'purar", "gol urgan")):
            if not standings:
                return "Hozircha yakunlangan o‘yinlar bo‘yicha hujum statistikasi shakllanmagan."
            top = max(standings, key=lambda s: (s.goals_for, s.goal_difference))
            avg = (top.goals_for / top.played) if top.played else 0.0
            return (
                f"Eng kuchli hujum {top.team_name} jamoasida: {top.played} o‘yinda jami "
                f"{top.goals_for} ta gol (har o‘yinda o‘rtacha {avg:.1f} gol)."
            )

        # 7. Eng mustahkam himoya
        if any(w in q for w in ("himoya", "darvoza", "kam gol", "o'tkaz")):
            played_teams = [s for s in standings if s.played > 0]
            if not played_teams:
                return "Hozircha himoya ko‘rsatkichlarini taqqoslash uchun o‘yinlar yetarli emas."
            best_def = min(played_teams, key=lambda s: (s.goals_against / s.played, s.goals_against))
            return (
                f"Eng mustahkam himoya {best_def.team_name} klubida: {best_def.played} o‘yinda "
                f"atigi {best_def.goals_against} ta gol o‘tkazib yuborgan."
            )

        # 8. GOALWARTS turnir jadvali
        if any(w in q for w in ("jadval", "peshqadam", "birinchi", "ochko", "yetakchi", "turnir")):
            if not standings:
                return "Turnir jadvali hozircha bo‘sh."
            top3 = ", ".join(
                f"{i + 1}) {s.team_name} ({s.points} ochko, T/N {s.goal_difference:+d})"
                for i, s in enumerate(standings[:3])
            )
            return f"GOALWARTS turnir jadvali yetakchilari: {top3}."

        # 9. GOALWARTS uchrashuvlar
        if any(w in q for w in ("uchrashuv", "o'yin", "natija", "keyingi", "taqvim")):
            sched = [m for m in matches if m["status"] == "scheduled"]
            fin = [m for m in matches if m["status"] == "finished"]
            next_txt = (
                f" Navbatdagi o‘yin: {sched[0]['home_team']} vs {sched[0]['away_team']}."
                if sched
                else " Barcha rejalashtirilgan uchrashuvlar yakunlangan."
            )
            return (
                f"GOALWARTS turnirida jami {len(matches)} ta uchrashuv bor "
                f"({len(fin)} tugagan, {len(sched)} rejalashtirilgan).{next_txt}"
            )

        # 10. Salomlashuv va umumiy javob
        leader_line = (
            f" Hozir GOALWARTS peshqadami — {standings[0].team_name} ({standings[0].points} ochko)."
            if standings
            else ""
        )
        return (
            "Salom! Men Dobby — GOALWARTS futbol agentiman. Mahalliy turnir jadvali, tarkiblar "
            "hamda Yevropa Top-5 ligalari va Chempionlar Ligasi bo‘yicha jonli savollarga javob "
            f"beraman.{leader_line}"
        )

    def generate_answer(
        self,
        message: str,
        history: list[dict[str, str]],
        plan: AgentPlan,
        tool_results: dict[str, Any],
    ) -> tuple[str, str, str]:
        api_key = self._resolve_api_key()
        context_text = "\n\n".join(tool_results.get("context_blocks") or [])

        if api_key:
            try:
                reply, used_model = call_gemini_llm(
                    api_key=api_key,
                    message=message,
                    history=history,
                    context_text=context_text,
                )
                return reply, "gemini", f"LLM: Gemini ({used_model})"
            except Exception as exc:
                safe_err = str(exc).replace(api_key, "***")
                logger.warning("Dobby Gemini API xatosi (lokal fallback ishlatiladi): %s", safe_err)
                print(f"[Dobby Gemini ERROR] {safe_err}", flush=True)

        fallback_reply = strip_emojis(self._build_local_fallback(message, plan, tool_results))
        return fallback_reply, "local", "LLM: Local Fallback"

    @staticmethod
    def _find_mentioned_teams(
        reply_text: str,
        teams: list[dict[str, Any]],
    ) -> list[dict[str, Any]]:
        lower_reply = reply_text.lower()
        mentioned: list[dict[str, Any]] = []
        for t in teams:
            full = str(t.get("name") or "").lower().strip()
            if full and full in lower_reply:
                mentioned.append({"id": t["id"], "name": t["name"]})
        return mentioned

    def run(
        self,
        message: str,
        history: list[Any] | None = None,
        db_session: Session | None = None,
    ) -> AgentReply:
        clean_msg = message.strip()
        norm_history = self._normalize_history(history)

        agent_plan = self.plan(clean_msg, norm_history)
        tool_results, steps = self.execute_tools(agent_plan, db_session=db_session)
        reply_text, source, llm_step = self.generate_answer(
            clean_msg, norm_history, agent_plan, tool_results
        )
        steps.append(llm_step)

        gw_teams = (tool_results.get("goalwarts") or {}).get("teams") or []
        mentioned = self._find_mentioned_teams(reply_text, gw_teams)

        return AgentReply(
            reply=reply_text,
            source=source,
            mentioned_teams=mentioned,
            steps=steps,
        )


def _run_cli() -> None:
    agent = DobbyAgent()

    # Bir martalik savol rejimi: python -m app.agent.dobby "Ispaniyada kim 1-o'rinda?"
    if len(sys.argv) > 1:
        question = " ".join(sys.argv[1:]).strip()
        result = agent.run(question)
        print(f"Savol: {question}")
        print(f"Dobby ({result.source}): {result.reply}")
        print(f"Steps: {' -> '.join(result.steps)}")
        return

    print("============================================================")
    print(" Dobby — GOALWARTS Mustaqil AI Futbol Agenti (CLI Rejimi)")
    print(" Chiqish uchun 'exit' yoki 'quit' yozing.")
    print("============================================================")
    history: list[dict[str, str]] = []
    while True:
        try:
            user_input = input("\nSiz: ").strip()
        except (EOFError, KeyboardInterrupt):
            print("\nXayr! Futbol olamida ko'rishguncha.")
            break
        if not user_input:
            continue
        if user_input.lower() in ("exit", "quit", "chiqish"):
            print("Dobby: Xayr! Keyingi uchrashuvlarda ko'rishguncha.")
            break

        result = agent.run(user_input, history=history[-6:])
        print(f"Dobby ({result.source}): {result.reply}")
        print(f"  [Steps] {' -> '.join(result.steps)}")
        history.append({"role": "user", "content": user_input})
        history.append({"role": "assistant", "content": result.reply})
        if len(history) > 12:
            history = history[-12:]


if __name__ == "__main__":
    _run_cli()
