from abc import ABC, abstractmethod

from app.domain.entities.player import Player


class PlayerRepositoryPort(ABC):
    @abstractmethod
    def save(
        self,
        full_name: str,
        team_id: int,
        jersey_number: int,
        position: str,
        is_starter: bool = True,
    ) -> Player:
        pass

    @abstractmethod
    def get_by_team(self, team_id: int) -> list[Player]:
        pass

    @abstractmethod
    def get_by_id(self, player_id: int) -> Player | None:
        pass

    @abstractmethod
    def update(self, player: Player) -> Player:
        pass

    @abstractmethod
    def swap_players(self, starter: Player, sub: Player) -> tuple[Player, Player]:
        pass

    @abstractmethod
    def delete(self, player_id: int) -> bool:
        pass