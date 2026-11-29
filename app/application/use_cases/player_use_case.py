from app.domain.entities.player import Player
from app.domain.ports.player_repository import PlayerRepositoryPort
from app.domain.ports.team_repository import TeamRepositoryPort

MAX_TEAM_STARTERS = 5


class PlayerUseCase:
    def __init__(self, player_repo: PlayerRepositoryPort, team_repo: TeamRepositoryPort):
        self.player_repo = player_repo
        self.team_repo = team_repo

    def register_player(
        self,
        full_name: str,
        team_id: int,
        jersey_number: int,
        position: str,
        is_starter: bool | None = None,
    ) -> Player:
        if not self.team_repo.get_by_id(team_id):
            raise LookupError(f"ID={team_id} bo'lgan jamoa topilmadi")

        existing_players = self.player_repo.get_by_team(team_id)
        for existing in existing_players:
            if existing.jersey_number == jersey_number:
                raise ValueError(f"Bu jamoada #{jersey_number} raqami allaqachon band")

        starter_count = sum(1 for p in existing_players if p.is_starter)
        if is_starter is None:
            resolved_starter = starter_count < MAX_TEAM_STARTERS
        elif is_starter and starter_count >= MAX_TEAM_STARTERS:
            raise ValueError(
                f"Asosiy tarkibda maksimal {MAX_TEAM_STARTERS} nafar o'yinchi bo'lishi mumkin. "
                "Yangi o'yinchini zaxiraga qo'shing yoki almashtiring"
            )
        else:
            resolved_starter = is_starter

        return self.player_repo.save(
            full_name=full_name,
            team_id=team_id,
            jersey_number=jersey_number,
            position=position,
            is_starter=resolved_starter,
        )

    def list_by_team(self, team_id: int) -> list[Player]:
        if not self.team_repo.get_by_id(team_id):
            raise LookupError(f"ID={team_id} bo'lgan jamoa topilmadi")
        return self.player_repo.get_by_team(team_id)

    def update_player(
        self,
        player_id: int,
        is_starter: bool | None = None,
        position: str | None = None,
    ) -> Player:
        player = self.player_repo.get_by_id(player_id)
        if not player:
            raise LookupError(f"ID={player_id} bo'lgan o'yinchi topilmadi")

        if is_starter is not None and is_starter != player.is_starter:
            if is_starter:
                team_players = self.player_repo.get_by_team(player.team_id)
                starter_count = sum(1 for p in team_players if p.is_starter and p.id != player.id)
                if starter_count >= MAX_TEAM_STARTERS:
                    raise ValueError(
                        f"Asosiy tarkib to'lgan ({MAX_TEAM_STARTERS}/{MAX_TEAM_STARTERS}). "
                        "Maydonga tushirish uchun almashtirish (swap) amalidan foydalaning"
                    )
            player.is_starter = is_starter

        if position is not None and position.strip():
            player.position = position.strip()

        return self.player_repo.update(player)

    def swap_team_players(
        self,
        team_id: int,
        starter_id: int,
        sub_id: int,
        swap_positions: bool = False,
    ) -> tuple[Player, Player, list[Player]]:
        if not self.team_repo.get_by_id(team_id):
            raise LookupError(f"ID={team_id} bo'lgan jamoa topilmadi")

        if starter_id == sub_id:
            raise ValueError("Bir xil o'yinchini o'zi bilan almashtirib bo'lmaydi")

        starter = self.player_repo.get_by_id(starter_id)
        sub = self.player_repo.get_by_id(sub_id)
        if not starter or not sub:
            raise LookupError("Ko'rsatilgan o'yinchilardan biri topilmadi")

        if starter.team_id != team_id or sub.team_id != team_id:
            raise ValueError("Ikkala o'yinchi ham tanlangan jamoaga tegishli bo'lishi kerak")

        if not starter.is_starter or sub.is_starter:
            # Agar teskari tartibda yuborilgan bo'lsa ham moslab olamiz, ikkalasi bir xil bo'lsa xato
            if starter.is_starter == sub.is_starter:
                raise ValueError(
                    "Almashtirish uchun bitta asosiy tarkib va bitta zaxira o'yinchisi bo'lishi shart"
                )
            starter, sub = sub, starter

        if swap_positions:
            starter.position, sub.position = sub.position, starter.position

        starter.is_starter = False
        sub.is_starter = True
        updated_out, updated_in = self.player_repo.swap_players(starter, sub)
        return updated_in, updated_out, self.player_repo.get_by_team(team_id)

    def delete_player(self, player_id: int) -> None:
        if not self.player_repo.delete(player_id):
            raise LookupError(f"ID={player_id} bo'lgan o'yinchi topilmadi")