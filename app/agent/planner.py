"""Dobby AI Agent Planner — savol va chat tarixidan liga hamda tool rejasini tuzadi."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

LEAGUE_KEYWORDS: dict[str, tuple[str, ...]] = {
    "eng.1": (
        "premyer",
        "premier",
        "apl",
        "epl",
        "angliya",
        "ingliz",
        "arsenal",
        "liverpool",
        "liverpul",
        "manchester",
        "chelsea",
        "chelsi",
        "tottenham",
        "tottenhem",
        "aston villa",
        "nyukasl",
        "newcastle",
    ),
    "esp.1": (
        "la liga",
        "laliga",
        "ispaniya",
        "ispaniy",
        "ispan",
        "real madrid",
        "barcelona",
        "barselona",
        "barsa",
        "atletiko",
        "atletico",
        "sevilya",
        "sevilla",
        "betis",
        "valensiya",
        "villarreal",
    ),
    "ita.1": (
        "a seriya",
        "serie a",
        "seriya a",
        "italiya",
        "italiy",
        "italyan",
        "inter",
        "milan",
        "yuventus",
        "juventus",
        "napoli",
        "roma",
        "lazio",
        "atalanta",
    ),
    "ger.1": (
        "bundesliga",
        "germaniya",
        "germaniy",
        "nemis",
        "bavariya",
        "bayern",
        "borussiya",
        "dortmund",
        "leverkusen",
        "leverkuzen",
        "leyptsig",
        "leipzig",
    ),
    "fra.1": (
        "liga 1",
        "ligue 1",
        "fransiya",
        "fransiy",
        "fransuz",
        "psj",
        "psg",
        "parij",
        "marsel",
        "marseille",
        "monako",
        "monaco",
        "lion",
        "lyon",
    ),
    "uefa.champions": (
        "chempionlar ligasi",
        "chempionlar",
        "champions league",
        "champions",
        "ucl",
        "ychl",
        "yechl",
        "yevropa chempionlar",
    ),
}

LOCAL_KEYWORDS: tuple[str, ...] = (
    "goalwarts",
    "samarqand",
    "registon",
    "zarafshon",
    "afrosiyob",
    "sugdiyona",
    "sug'diyona",
    "kubogi",
    "mahalliy",
    "hujum",
    "himoya",
    "tarkib",
    "zaxira",
    "o'yinchi",
    "oyinchi",
    "futbolchi",
)

FIXTURE_KEYWORDS: tuple[str, ...] = (
    "o'yin",
    "oyin",
    "uchrashuv",
    "taqvim",
    "kalendar",
    "qachon",
    "keyingi",
    "ertaga",
    "bugun",
    "hafta",
    "kim bilan",
    "schedule",
    "fixture",
    "matches",
    "o'ynaydi",
    "oynaydi",
)

STANDINGS_KEYWORDS: tuple[str, ...] = (
    "jadval",
    "peshqadam",
    "yetakchi",
    "birinchi",
    "1-o'rin",
    "1-orin",
    "ochko",
    "top",
    "lider",
    "reyting",
    "nechanchi",
    "o'rinda",
    "orinda",
    "standings",
    "table",
    "tahlil",
)

FOLLOWUP_HINTS: tuple[str, ...] = (
    "dachi",
    "chi?",
    "ular",
    "unda",
    "u yerda",
    "keyingi",
    "yana",
    "qaysi",
    "kim bilan",
    "taqvim",
    "o'yinlar",
    "oyinlar",
    "jadval",
)


@dataclass
class AgentPlan:
    leagues: list[str] = field(default_factory=list)
    tools: list[str] = field(default_factory=list)
    is_general_leader: bool = False
    days_ahead: int = 7

    @property
    def summary_step(self) -> str:
        parts: list[str] = []
        if self.leagues:
            parts.append(", ".join(self.leagues))
        if self.tools:
            parts.append(" + ".join(self.tools))
        return f"Planner: {' + '.join(parts) if parts else 'local'}"


def _detect_leagues_in_text(text: str) -> list[str]:
    lower = text.lower()
    found: list[str] = []
    for code, keywords in LEAGUE_KEYWORDS.items():
        if any(kw in lower for kw in keywords):
            found.append(code)
    return found


def _detect_intents_in_text(text: str) -> tuple[bool, bool, bool]:
    lower = text.lower()
    wants_fixtures = any(kw in lower for kw in FIXTURE_KEYWORDS)
    wants_standings = any(kw in lower for kw in STANDINGS_KEYWORDS)
    wants_local = any(kw in lower for kw in LOCAL_KEYWORDS)
    return wants_standings, wants_fixtures, wants_local


def _normalize_history(history: list[Any] | None) -> list[dict[str, str]]:
    items: list[dict[str, str]] = []
    for entry in (history or [])[-6:]:
        if isinstance(entry, dict):
            role = str(entry.get("role") or "user")
            content = str(entry.get("content") or "")
        else:
            role = str(getattr(entry, "role", "user"))
            content = str(getattr(entry, "content", ""))
        if content.strip():
            items.append({"role": role, "content": content.strip()})
    return items


def plan_agent_actions(
    message: str,
    history: list[Any] | None = None,
) -> AgentPlan:
    """Savol va oxirgi chat tarixidan kerakli liga(lar) va toollarni rejalashtiradi."""
    q = message.lower().strip()
    recent = _normalize_history(history)

    leagues = _detect_leagues_in_text(q)
    wants_standings, wants_fixtures, wants_local = _detect_intents_in_text(q)

    # 1. Agar joriy savolda liga nomi bo'lmasa va davomiy savol bo'lsa (masalan, "keyingi hafta qanday o'yinlar bor?"),
    # oxirgi xabarlardan ligani meros qilib olamiz (mahalliy GOALWARTS so'ralmagan bo'lsa).
    if not leagues and not wants_local and recent:
        looks_followup = wants_fixtures or any(h in q for h in FOLLOWUP_HINTS)
        if looks_followup:
            for item in reversed(recent):
                hist_leagues = _detect_leagues_in_text(item["content"])
                if hist_leagues:
                    leagues = hist_leagues[:1]
                    break

    # 2. Agar liga nomi aytilgan ("ispaniyadachi"), lekin tool turi ko'rsatilmagan bo'lsa,
    # avvalgi foydalanuvchi savolidagi intentni meros qilib olamiz (yoki default standings).
    if leagues and not wants_standings and not wants_fixtures:
        inherited_standings = False
        inherited_fixtures = False
        for item in reversed(recent):
            if item["role"] == "user":
                h_st, h_fx, _ = _detect_intents_in_text(item["content"])
                if h_st or h_fx:
                    inherited_standings = h_st
                    inherited_fixtures = h_fx
                    break
        if inherited_fixtures and not inherited_standings:
            wants_fixtures = True
        else:
            wants_standings = True

    # 3. Umumiy "ayni shu kunda kim yetakchi / peshqadam" savoli (aniq liga ko'rsatilmagan)
    is_general_leader = (
        not leagues
        and not wants_local
        and wants_standings
        and any(w in q for w in ("yetakchi", "peshqadam", "birinchi", "1-o'rin", "1-orin", "lider"))
    )
    if is_general_leader:
        leagues = ["eng.1"]

    tools: list[str] = []
    if wants_local or not leagues or is_general_leader:
        tools.append("local")
    if leagues:
        if wants_standings or (not wants_fixtures):
            tools.append("standings")
        if wants_fixtures:
            tools.append("fixtures")

    days_ahead = 10 if "keyingi hafta" in q else 7
    return AgentPlan(
        leagues=leagues[:2],
        tools=tools,
        is_general_leader=is_general_leader,
        days_ahead=days_ahead,
    )
