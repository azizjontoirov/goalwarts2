"""GOALWARTS — Havaskor Futbol Tizimi uchun boshlang'ich demo ma'lumotlarni yuklash skripti."""

from app.core.security import hash_password
from app.infrastructure.database.models import (
    MatchModel,
    PlayerModel,
    TeamModel,
    TournamentModel,
    UserModel,
)
from app.infrastructure.database.session import Base, SessionLocal, engine, ensure_sqlite_schema

DEMO_USERS = [
    ("admin", "admin@goalwarts.uz", "admin123", "admin"),
    ("organizer", "organizer@goalwarts.uz", "org123", "organizer"),
    ("viewer", "viewer@goalwarts.uz", "viewer123", "viewer"),
]

DEMO_TEAMS = [
    ("Samarqand United", "Samarqand"),
    ("Registon FC", "Samarqand"),
    ("Zarafshon FC", "Samarqand"),
    ("Afrosiyob Lions", "Samarqand"),
    ("Sugdiyona Stars", "Samarqand"),
]

# Har bir jamoada 5 nafar asosiy (is_starter=True) va 2 nafar zaxira (is_starter=False) o'yinchi
DEMO_PLAYERS: dict[str, list[tuple[int, str, str, bool]]] = {
    "Samarqand United": [
        (1, "Alisson Becker", "Darvozabon", True),
        (4, "Virgil van Dijk", "Himoyachi", True),
        (17, "Kevin De Bruyne", "Yarim himoyachi", True),
        (5, "Jude Bellingham", "Yarim himoyachi", True),
        (7, "Cristiano Ronaldo", "Hujumchi", True),
        (12, "Sanjarbek Yo'ldoshev", "Darvozabon", False),
        (10, "Boburbek Abdixoliqov", "Hujumchi", False),
    ],
    "Registon FC": [
        (1, "Abduvohid Ne'matov", "Darvozabon", True),
        (3, "Sherzod Nasrullayev", "Himoyachi", True),
        (6, "Diyorbek Xolmatov", "Yarim himoyachi", True),
        (14, "Oybek Bozorov", "Yarim himoyachi", True),
        (7, "Sardorbek Rahimov", "Hujumchi", True),
        (16, "Farruxbek Sayfiyev", "Himoyachi", False),
        (11, "Azizbek Amonov", "Hujumchi", False),
    ],
    "Zarafshon FC": [
        (12, "Umidjon Ergashev", "Darvozabon", True),
        (2, "Alibek Davronov", "Himoyachi", True),
        (15, "Islombek Qobilov", "Himoyachi", True),
        (10, "Jasurbek Jaloliddinov", "Yarim himoyachi", True),
        (9, "Mirjahon Mirahmadov", "Hujumchi", True),
        (22, "Rustambek Ashurmatov", "Yarim himoyachi", False),
        (18, "Temurbek Ismoilov", "Hujumchi", False),
    ],
    "Afrosiyob Lions": [
        (1, "Otabek Boymurodov", "Darvozabon", True),
        (4, "Bekzodbek Toshmatov", "Himoyachi", True),
        (8, "Nodirbek Abdurazzoqov", "Yarim himoyachi", True),
        (11, "Xurshidbek G'iyosov", "Hujumchi", True),
        (19, "Ulug'bek Hoshimov", "Hujumchi", True),
        (23, "Jamshidbek Iskanderov", "Yarim himoyachi", False),
        (13, "Behruzbek Oblaqulov", "Himoyachi", False),
    ],
    "Sugdiyona Stars": [
        (1, "Botirali Ergashev", "Darvozabon", True),
        (3, "Islombek To'xtaxo'jayev", "Himoyachi", True),
        (6, "Abbosbek Fayzullayev", "Yarim himoyachi", True),
        (10, "Oston O'runov", "Yarim himoyachi", True),
        (9, "Eldor Shomurodov", "Hujumchi", True),
        (16, "Sherzodbek Temirov", "Hujumchi", False),
        (21, "Murodbek Rahmatov", "Himoyachi", False),
    ],
}


def _populate_team_roster(db, team_id: int, roster: list[tuple[int, str, str, bool]]) -> None:
    for jersey_number, full_name, position, is_starter in roster:
        db.add(
            PlayerModel(
                full_name=full_name,
                team_id=team_id,
                jersey_number=jersey_number,
                position=position,
                is_starter=is_starter,
            )
        )


def seed_database() -> None:
    """Ma'lumotlar bazasiga demo foydalanuvchilar, jamoalar, o'yinchilar va turnirni qo'shadi."""
    Base.metadata.create_all(bind=engine)
    ensure_sqlite_schema(engine)
    db = SessionLocal()

    try:
        created_users = 0
        for username, email, plain_password, role in DEMO_USERS:
            existing_user = (
                db.query(UserModel)
                .filter((UserModel.username == username) | (UserModel.email == email))
                .first()
            )
            if not existing_user:
                db.add(
                    UserModel(
                        username=username,
                        email=email,
                        hashed_password=hash_password(plain_password),
                        role=role,
                    )
                )
                created_users += 1

        db.flush()
        print(f"[GOALWARTS Seed] Demo foydalanuvchilar tekshirildi (yangi qo'shildi: {created_users} ta).")

        if db.query(TeamModel).count() == 0:
            teams_by_name: dict[str, TeamModel] = {}
            for name, city in DEMO_TEAMS:
                team = TeamModel(name=name, city=city)
                db.add(team)
                teams_by_name[name] = team
            db.flush()

            for team_name, roster in DEMO_PLAYERS.items():
                _populate_team_roster(db, teams_by_name[team_name].id, roster)

            tournament = TournamentModel(
                name="GOALWARTS Samarqand Kubogi",
                season="2026",
                status="active",
            )
            db.add(tournament)
            db.flush()

            matches = [
                MatchModel(
                    tournament_id=tournament.id,
                    home_team_id=teams_by_name["Samarqand United"].id,
                    away_team_id=teams_by_name["Registon FC"].id,
                    home_score=3,
                    away_score=2,
                    status="finished",
                ),
                MatchModel(
                    tournament_id=tournament.id,
                    home_team_id=teams_by_name["Zarafshon FC"].id,
                    away_team_id=teams_by_name["Afrosiyob Lions"].id,
                    home_score=1,
                    away_score=1,
                    status="finished",
                ),
                MatchModel(
                    tournament_id=tournament.id,
                    home_team_id=teams_by_name["Samarqand United"].id,
                    away_team_id=teams_by_name["Zarafshon FC"].id,
                    home_score=4,
                    away_score=0,
                    status="finished",
                ),
                MatchModel(
                    tournament_id=tournament.id,
                    home_team_id=teams_by_name["Registon FC"].id,
                    away_team_id=teams_by_name["Afrosiyob Lions"].id,
                    home_score=0,
                    away_score=0,
                    status="scheduled",
                ),
            ]
            db.add_all(matches)
            print(
                "[GOALWARTS Seed] 4 ta jamoa, 28 ta o'yinchi (5 asosiy + 2 zaxira), "
                "'GOALWARTS Samarqand Kubogi (2026)' turniri va 4 ta uchrashuv yaratildi."
            )
        else:
            synced_teams = 0
            for team_name, city in DEMO_TEAMS:
                team = db.query(TeamModel).filter(TeamModel.name == team_name).first()
                if not team:
                    team = TeamModel(name=team_name, city=city)
                    db.add(team)
                    db.flush()
                roster = DEMO_PLAYERS[team_name]
                current_players = db.query(PlayerModel).filter(PlayerModel.team_id == team.id).all()
                has_starters = sum(1 for p in current_players if p.is_starter) >= 5
                has_subs = sum(1 for p in current_players if not p.is_starter) >= 2
                has_showcase = (
                    team_name != "Samarqand United"
                    or any(p.full_name == "Cristiano Ronaldo" for p in current_players)
                )
                if not has_starters or not has_subs or not has_showcase:
                    db.query(PlayerModel).filter(PlayerModel.team_id == team.id).delete()
                    db.flush()
                    _populate_team_roster(db, team.id, roster)
                    synced_teams += 1

            if synced_teams:
                print(
                    f"[GOALWARTS Seed] {synced_teams} ta demo jamoa tarkibi "
                    "(5 asosiy + 2 zaxira) ko'rinishiga yangilandi."
                )
            else:
                print("[GOALWARTS Seed] Barcha demo tarkiblar va zaxira o'rindiqlari tayyor.")

        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed_database()
