from app.domain.entities.player import Player
from app.domain.ports.player_repository import PlayerRepositoryPort


class InMemoryPlayerRepository(PlayerRepositoryPort):
    def __init__(self):
        self._players: list[Player] = []
        self._next_id: int = 1

    def save(
        self,
        full_name: str,
        team_id: int,
        jersey_number: int,
        position: str,
        is_starter: bool = True,
    ) -> Player:
        player = Player(
            id=self._next_id,
            full_name=full_name,
            team_id=team_id,
            jersey_number=jersey_number,
            position=position,
            is_starter=is_starter,
        )
        self._players.append(player)
        self._next_id += 1
        return player

    def get_by_team(self, team_id: int) -> list[Player]:
        return [p for p in self._players if p.team_id == team_id]

    def get_by_id(self, player_id: int) -> Player | None:
        return next((p for p in self._players if p.id == player_id), None)

    def update(self, player: Player) -> Player:
        for idx, existing in enumerate(self._players):
            if existing.id == player.id:
                self._players[idx] = player
                return player
        raise LookupError(f"ID={player.id} bo'lgan o'yinchi topilmadi")

    def swap_players(self, starter: Player, sub: Player) -> tuple[Player, Player]:
        return self.update(starter), self.update(sub)

    def delete(self, player_id: int) -> bool:
        before = len(self._players)
        self._players = [p for p in self._players if p.id != player_id]
        return len(self._players) < before