"""Mustaqil Dobby AI Futbol Agenti paketi (`app.agent`)."""

from __future__ import annotations

from typing import Any

from app.agent.planner import AgentPlan, plan_agent_actions
from app.agent.tools import (
    LEAGUES,
    get_goalwarts_context,
    get_league_fixtures,
    get_league_standings,
)

__all__ = [
    "AgentPlan",
    "AgentReply",
    "DobbyAgent",
    "LEAGUES",
    "get_goalwarts_context",
    "get_league_fixtures",
    "get_league_standings",
    "plan_agent_actions",
]


def __getattr__(name: str) -> Any:
    """`python -m app.agent.dobby` da RuntimeWarning chiqmasligi uchun lazy eksport."""
    if name in ("AgentReply", "DobbyAgent"):
        from app.agent import dobby

        return getattr(dobby, name)
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
