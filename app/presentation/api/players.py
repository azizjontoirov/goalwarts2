from dataclasses import asdict

from fastapi import APIRouter, Depends, HTTPException, Response, status

from app.application.use_cases.player_use_case import PlayerUseCase
from app.core.auth import require_roles
from app.core.dependencies import get_player_use_case
from app.domain.entities.user import User, UserRole
from app.presentation.api.schemas import (
    ErrorResponseSchema,
    PlayerCreateSchema,
    PlayerResponseSchema,
    PlayerUpdateSchema,
)

router = APIRouter(prefix="/players", tags=["O'yinchilar"])


@router.post(
    "/",
    status_code=status.HTTP_201_CREATED,
    response_model=PlayerResponseSchema,
    summary="Jamoaga yangi o'yinchi qo'shish",
    description=(
        "Tanlangan jamoaga yangi futbolchini biriktiradi. "
        "Agar jamoada 5 nafar asosiy o'yinchi to'lgan bo'lsa va is_starter aniq yuborilmagan bo'lsa, "
        "yangi o'yinchi avtomatik zaxiraga qo'shiladi."
    ),
    responses={
        400: {"model": ErrorResponseSchema, "description": "Futbolka raqami band yoki noto'g'ri"},
        404: {"model": ErrorResponseSchema, "description": "Ko'rsatilgan jamoa topilmadi"},
    },
)
def create_player(
    payload: PlayerCreateSchema,
    use_case: PlayerUseCase = Depends(get_player_use_case),
    _: User = Depends(require_roles(UserRole.ADMIN, UserRole.ORGANIZER)),
):
    explicit_starter = payload.is_starter if "is_starter" in payload.model_fields_set else None
    try:
        player = use_case.register_player(
            full_name=payload.full_name,
            team_id=payload.team_id,
            jersey_number=payload.jersey_number,
            position=payload.position,
            is_starter=explicit_starter,
        )
        return asdict(player)
    except LookupError as err:
        raise HTTPException(status_code=404, detail=str(err))
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))


@router.patch(
    "/{player_id}",
    response_model=PlayerResponseSchema,
    summary="O'yinchi holatini (asosiy / zaxira yoki pozitsiyasini) yangilash",
    responses={
        400: {"model": ErrorResponseSchema, "description": "Asosiy tarkib to'lgan yoki noto'g'ri ma'lumot"},
        404: {"model": ErrorResponseSchema, "description": "O'yinchi topilmadi"},
    },
)
def patch_player(
    player_id: int,
    payload: PlayerUpdateSchema,
    use_case: PlayerUseCase = Depends(get_player_use_case),
    _: User = Depends(require_roles(UserRole.ADMIN, UserRole.ORGANIZER)),
):
    try:
        updated = use_case.update_player(
            player_id=player_id,
            is_starter=payload.is_starter,
            position=payload.position,
        )
        return asdict(updated)
    except LookupError as err:
        raise HTTPException(status_code=404, detail=str(err))
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))


@router.delete(
    "/{player_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="O'yinchini jamoadan o'chirish",
    responses={404: {"model": ErrorResponseSchema, "description": "O'yinchi topilmadi"}},
)
def delete_player(
    player_id: int,
    use_case: PlayerUseCase = Depends(get_player_use_case),
    _: User = Depends(require_roles(UserRole.ADMIN, UserRole.ORGANIZER)),
):
    try:
        use_case.delete_player(player_id)
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    except LookupError as err:
        raise HTTPException(status_code=404, detail=str(err))