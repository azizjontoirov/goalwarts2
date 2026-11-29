"""Dobby — GOALWARTS AI futbol agenti FastAPI routeri (`POST /api/v1/agent/chat`)."""

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.agent.dobby import DobbyAgent
from app.infrastructure.database.session import get_db

router = APIRouter(prefix="/agent", tags=["Dobby AI Agent"])
dobby_agent = DobbyAgent()


class AgentHistoryItem(BaseModel):
    role: str = Field(default="user", max_length=20)
    content: str = Field(..., min_length=1, max_length=1200)


class AgentChatRequestSchema(BaseModel):
    message: str = Field(..., min_length=1, max_length=1200, description="Foydalanuvchi savoli")
    history: list[AgentHistoryItem] | None = Field(
        default=None, description="Oldingi suhbat tarixi (oxirgi 6 xabar kontekst uchun)"
    )


class MentionedTeamSchema(BaseModel):
    id: int
    name: str


class AgentChatResponseSchema(BaseModel):
    reply: str
    source: str = Field(..., description="'gemini' yoki 'local'")
    mentioned_teams: list[MentionedTeamSchema] = Field(default_factory=list)
    steps: list[str] = Field(
        default_factory=list,
        description="Agent bajargan bosqichlar (Planner -> Tool -> LLM)",
    )


@router.post(
    "/chat",
    response_model=AgentChatResponseSchema,
    summary="Dobby AI futbol agenti bilan suhbat",
    description=(
        "Mustaqil `app/agent/` (DobbyAgent) orqali GOALWARTS bazasi hamda Yevropa Top-5 ligalari "
        "va UEFA Chempionlar Ligasi bo'yicha jonli javob qaytaradi."
    ),
)
def chat_with_dobby(payload: AgentChatRequestSchema, db: Session = Depends(get_db)):
    recent_history = (payload.history or [])[-6:]
    result = dobby_agent.run(
        message=payload.message,
        history=recent_history,
        db_session=db,
    )
    return AgentChatResponseSchema(
        reply=result.reply,
        source=result.source,
        mentioned_teams=[MentionedTeamSchema(**t) for t in result.mentioned_teams],
        steps=result.steps,
    )
