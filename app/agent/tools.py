"""Dobby AI Agent toollari: ESPN jonli ligalari (jadval + taqvim) va GOALWARTS lokal bazasi."""

from __future__ import annotations

import logging
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
from sqlalchemy.orm import Session

from app.domain.entities.match import Match, MatchStatus
from app.domain.entities.team import Team
from app.domain.services.standings_service import StandingsService
from app.domain.strategies.scoring_strategy import ScoringStrategyFactory
from app.infrastructure.database.models import (
    MatchModel,
    PlayerModel,
    TeamModel,
    TournamentModel,
)
from app.infrastructure.database.session import SessionLocal

logger = logging.getLogger("football_system.agent.tools")

# Kalitsiz bepul ESPN API liga kodlari xaritasi
LEAGUES: dict[str, dict[str, str]] = {
    "eng.1": {"name": "Angliya Premyer Ligasi", "short": "APL"},
    "esp.1": {"name": "Ispaniya La Ligasi", "short": "La Liga"},
    "ita.1": {"name": "Italiya A Seriyasi", "short": "A Seriya"},
    "ger.1": {"name": "Germaniya Bundesligasi", "short": "Bundesliga"},
    "fra.1": {"name": "Fransiya Liga 1", "short": "Liga 1"},
    "uefa.champions": {"name": "UEFA Chempionlar Ligasi", "short": "UCL"},
}

ESPN_STANDINGS_URL = "https://site.api.espn.com/apis/v2/sports/soccer/{league_code}/standings"
ESPN_SCOREBOARD_URL = "https://site.api.espn.com/apis/site/v2/sports/soccer/{league_code}/scoreboard"

STANDINGS_CACHE_TTL_SECONDS = 15 * 60
FIXTURES_CACHE_TTL_SECONDS = 10 * 60
HTTP_TIMEOUT_SECONDS = 4.0

_standings_cache: dict[str, tuple[float, dict[str, Any]]] = {}
_fixtures_cache: dict[str, tuple[float, dict[str, Any]]] = {}


def clear_tool_caches() -> None:
    """Testlar yoki qo'lda yangilash uchun in-memory keshni tozalaydi."""
    _standings_cache.clear()
    _fixtures_cache.clear()


def get_league_display_name(league_code: str) -> str:
    meta = LEAGUES.get(league_code)
    return meta["name"] if meta else league_code


def _extract_standings_entries(payload: dict[str, Any]) -> list[dict[str, Any]]:
    """ESPN standings JSON dan barcha guruh/liga yozuvlarini yig'adi."""
    entries: list[dict[str, Any]] = []
    children = payload.get("children") or []
    if children:
        for child in children:
            child_entries = (child.get("standings") or {}).get("entries") or []
            entries.extend(child_entries)
    if not entries:
        entries = (payload.get("standings") or {}).get("entries") or []
    return entries


def get_league_standings(league_code: str) -> dict[str, Any]:
    """ESPN API dan tanlangan liganing Top-10 jadvalini oladi (15 daqiqa kesh, timeout=4s)."""
    code = league_code.strip().lower()
    league_name = get_league_display_name(code)
    empty = {"league_code": code, "league_name": league_name, "rows": [], "text": ""}
    if code not in LEAGUES:
        return empty

    now = time.monotonic()
    cached = _standings_cache.get(code)
    if cached and (now - cached[0]) < STANDINGS_CACHE_TTL_SECONDS:
        return dict(cached[1])

    url = ESPN_STANDINGS_URL.format(league_code=code)
    try:
        with httpx.Client(timeout=HTTP_TIMEOUT_SECONDS) as http:
            res = http.get(url)
            res.raise_for_status()
            payload = res.json()

        raw_entries = _extract_standings_entries(payload)
        parsed_rows: list[dict[str, Any]] = []
        for idx, entry in enumerate(raw_entries, start=1):
            team_name = str((entry.get("team") or {}).get("displayName") or "").strip()
            if not team_name:
                continue
            stats_map = {
                str(s.get("name")): s.get("value")
                for s in (entry.get("stats") or [])
                if s.get("name")
            }
            rank = int(round(float(stats_map.get("rank", idx))))
            played = int(round(float(stats_map.get("gamesPlayed", 0))))
            points = int(round(float(stats_map.get("points", 0))))
            gd = int(round(float(stats_map.get("pointDifferential", 0))))
            parsed_rows.append(
                {
                    "rank": rank,
                    "team": team_name,
                    "played": played,
                    "points": points,
                    "goal_diff": gd,
                }
            )

        parsed_rows.sort(key=lambda r: (r["rank"], -r["points"], -r["goal_diff"]))
        top_rows = parsed_rows[:10]
        if not top_rows:
            return empty

        lines = [f"JONLI {league_name.upper()} JADVALI (Top-10):"]
        for row in top_rows:
            lines.append(
                f"{row['rank']}. {row['team']} — {row['played']} o'yin, "
                f"{row['points']} ochko (T/N {row['goal_diff']:+d})"
            )

        result = {
            "league_code": code,
            "league_name": league_name,
            "rows": top_rows,
            "text": "\n".join(lines),
        }
        _standings_cache[code] = (now, result)
        return dict(result)
    except Exception as exc:
        logger.warning("ESPN standings (%s) yuklanmadi: %s", code, exc)
        return empty


def _parse_espn_events(events: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """ESPN scoreboard events ro'yxatini tartibli o'yinlar ro'yxatiga o'giradi."""
    fixtures: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    for ev in events:
        ev_id = str(ev.get("id") or "")
        if ev_id and ev_id in seen_ids:
            continue
        if ev_id:
            seen_ids.add(ev_id)

        raw_date = str(ev.get("date") or "")
        date_str = raw_date[:10] if len(raw_date) >= 10 else ""
        time_str = raw_date[11:16] if len(raw_date) >= 16 else ""

        comps = ev.get("competitions") or []
        competitors = (comps[0].get("competitors") or []) if comps else []
        home_team = ""
        away_team = ""
        home_score = ""
        away_score = ""
        for comp in competitors:
            team_name = str((comp.get("team") or {}).get("displayName") or "").strip()
            score = str(comp.get("score") or "").strip()
            if comp.get("homeAway") == "home":
                home_team = team_name
                home_score = score
            elif comp.get("homeAway") == "away":
                away_team = team_name
                away_score = score

        if not home_team or not away_team:
            match_label = str(ev.get("name") or ev.get("shortName") or "").strip()
        else:
            match_label = f"{home_team} vs {away_team}"

        status_type = (ev.get("status") or {}).get("type") or {}
        state = str(status_type.get("state") or "pre")
        short_detail = str(status_type.get("shortDetail") or "").strip()

        if state == "post":
            score_text = f"{home_score}:{away_score}" if home_score and away_score else "Tugagan"
            status_uz = f"Tugagan ({score_text})"
        elif state == "in":
            score_text = f"{home_score}:{away_score}" if home_score and away_score else ""
            status_uz = f"Jonli {short_detail} ({score_text})".strip()
        else:
            status_uz = f"Rejalashtirilgan ({time_str} UTC)" if time_str else "Rejalashtirilgan"

        fixtures.append(
            {
                "id": ev_id,
                "date": date_str,
                "time_utc": time_str,
                "raw_date": raw_date,
                "home_team": home_team,
                "away_team": away_team,
                "match": match_label,
                "status": status_uz,
                "state": state,
            }
        )

    fixtures.sort(key=lambda item: item["raw_date"])
    return fixtures


def _fetch_single_day_events(base_url: str, date_ymd: str) -> list[dict[str, Any]]:
    try:
        with httpx.Client(timeout=HTTP_TIMEOUT_SECONDS) as http:
            res = http.get(base_url, params={"dates": date_ymd})
            if res.status_code != 200:
                return []
            return list(res.json().get("events") or [])
    except Exception:
        return []


def get_league_fixtures(league_code: str, days_ahead: int = 7) -> dict[str, Any]:
    """ESPN scoreboard orqali keyingi N kundagi o'yinlar taqvimini oladi (10 daqiqa kesh, timeout=4s)."""
    code = league_code.strip().lower()
    league_name = get_league_display_name(code)
    empty = {"league_code": code, "league_name": league_name, "fixtures": [], "text": ""}
    if code not in LEAGUES:
        return empty

    days = max(1, min(int(days_ahead), 14))
    cache_key = f"{code}:{days}"
    now = time.monotonic()
    cached = _fixtures_cache.get(cache_key)
    if cached and (now - cached[0]) < FIXTURES_CACHE_TTL_SECONDS:
        return dict(cached[1])

    base_url = ESPN_SCOREBOARD_URL.format(league_code=code)
    today = datetime.now(UTC).date()
    end_date = today + timedelta(days=days)
    date_range = f"{today.strftime('%Y%m%d')}-{end_date.strftime('%Y%m%d')}"

    try:
        events: list[dict[str, Any]] = []
        with httpx.Client(timeout=HTTP_TIMEOUT_SECONDS) as http:
            # 1-urinish: standart sanalar oralig'i (dates=YYYYMMDD-YYYYMMDD)
            range_res = http.get(base_url, params={"dates": date_range})
            if range_res.status_code == 200:
                events = list(range_res.json().get("events") or [])
            else:
                # ESPN ba'zi ligalarda diapazon uchun 400 qaytarsa, bugungi scoreboard + calendar kunlarini olamiz
                base_res = http.get(base_url)
                if base_res.status_code == 200:
                    base_data = base_res.json()
                    events.extend(base_data.get("events") or [])
                    leagues_meta = base_data.get("leagues") or []
                    calendar_dates = leagues_meta[0].get("calendar") or [] if leagues_meta else []
                    today_ymd = today.strftime("%Y%m%d")
                    target_days: list[str] = []
                    for cal_entry in calendar_dates:
                        cal_str = str(cal_entry)[:10]
                        try:
                            cal_dt = datetime.strptime(cal_str, "%Y-%m-%d").date()
                        except ValueError:
                            continue
                        if today <= cal_dt <= end_date:
                            ymd = cal_dt.strftime("%Y%m%d")
                            if ymd != today_ymd and ymd not in target_days:
                                target_days.append(ymd)

                    if not target_days:
                        target_days = [
                            (today + timedelta(days=offset)).strftime("%Y%m%d")
                            for offset in range(1, min(days + 1, 5))
                        ]

                    with ThreadPoolExecutor(max_workers=4) as pool:
                        for day_events in pool.map(
                            lambda d: _fetch_single_day_events(base_url, d), target_days[:6]
                        ):
                            events.extend(day_events)

        fixtures = _parse_espn_events(events)
        if not fixtures:
            return empty

        lines = [
            f"JONLI {league_name.upper()} O'YINLAR TAQVIMI "
            f"({today.isoformat()} dan {end_date.isoformat()} gacha):"
        ]
        for fx in fixtures[:12]:
            lines.append(f"- {fx['date']}: {fx['match']} — {fx['status']}")

        result = {
            "league_code": code,
            "league_name": league_name,
            "fixtures": fixtures[:15],
            "text": "\n".join(lines),
        }
        _fixtures_cache[cache_key] = (now, result)
        return dict(result)
    except Exception as exc:
        logger.warning("ESPN fixtures (%s) yuklanmadi: %s", code, exc)
        return empty


def _build_goalwarts_snapshot(db: Session) -> dict[str, Any]:
    teams_rows = db.query(TeamModel).order_by(TeamModel.id).all()
    players_rows = (
        db.query(PlayerModel)
        .order_by(PlayerModel.team_id, PlayerModel.is_starter.desc(), PlayerModel.jersey_number)
        .all()
    )
    tournaments_rows = db.query(TournamentModel).order_by(TournamentModel.id).all()
    matches_rows = db.query(MatchModel).order_by(MatchModel.id).all()

    team_name_by_id = {t.id: t.name for t in teams_rows}
    players_by_team: dict[int, list[dict[str, Any]]] = {t.id: [] for t in teams_rows}
    for p in players_rows:
        players_by_team.setdefault(p.team_id, []).append(
            {
                "id": p.id,
                "full_name": p.full_name,
                "jersey_number": p.jersey_number,
                "position": p.position,
                "is_starter": bool(p.is_starter),
            }
        )

    active_tournament = next(
        (t for t in tournaments_rows if t.status == "active"),
        tournaments_rows[0] if tournaments_rows else None,
    )

    domain_teams = [Team(id=t.id, name=t.name, city=t.city) for t in teams_rows]
    tour_matches = (
        [m for m in matches_rows if m.tournament_id == active_tournament.id]
        if active_tournament
        else matches_rows
    )
    domain_matches = [
        Match(
            id=m.id,
            tournament_id=m.tournament_id,
            home_team_id=m.home_team_id,
            away_team_id=m.away_team_id,
            home_score=m.home_score,
            away_score=m.away_score,
            status=MatchStatus(m.status),
        )
        for m in tour_matches
    ]

    standings = (
        StandingsService(ScoringStrategyFactory.create("standard")).calculate(
            domain_teams, domain_matches
        )
        if domain_teams
        else []
    )

    lines: list[str] = ["GOALWARTS BAZASI MA'LUMOTLARI:"]
    if active_tournament:
        lines.append(f"Faol turnir: {active_tournament.name} (mavsum {active_tournament.season}).")
    if standings:
        lines.append("Turnir jadvali (standart 3-1-0):")
        for idx, row in enumerate(standings, start=1):
            lines.append(
                f"{idx}. {row.team_name}: {row.played} o'yin, {row.won}G-{row.drawn}D-{row.lost}M, "
                f"gollar {row.goals_for}:{row.goals_against} (T/N {row.goal_difference:+d}), {row.points} ochko"
            )
    if tour_matches:
        lines.append("Uchrashuvlar:")
        for m in tour_matches:
            h_name = team_name_by_id.get(m.home_team_id, f"Jamoa #{m.home_team_id}")
            a_name = team_name_by_id.get(m.away_team_id, f"Jamoa #{m.away_team_id}")
            score = f"{m.home_score}:{m.away_score}" if m.status == "finished" else "rejalashtirilgan"
            lines.append(f"- {h_name} vs {a_name} ({score})")

    lines.append("Jamoalar va tarkiblar (asosiy 5 + zaxira):")
    for t in teams_rows:
        roster = players_by_team.get(t.id, [])
        starters = [
            f"#{p['jersey_number']} {p['full_name']} ({p['position']})"
            for p in roster
            if p["is_starter"]
        ]
        subs = [
            f"#{p['jersey_number']} {p['full_name']} ({p['position']})"
            for p in roster
            if not p["is_starter"]
        ]
        lines.append(
            f"- {t.name} ({t.city}): Asosiy: {', '.join(starters) or 'yoq'} | "
            f"Zaxira: {', '.join(subs) or 'yoq'}"
        )

    return {
        "teams": [{"id": t.id, "name": t.name, "city": t.city} for t in teams_rows],
        "team_name_by_id": team_name_by_id,
        "players_by_team": players_by_team,
        "tournaments": [
            {"id": t.id, "name": t.name, "season": t.season, "status": t.status}
            for t in tournaments_rows
        ],
        "active_tournament": (
            {
                "id": active_tournament.id,
                "name": active_tournament.name,
                "season": active_tournament.season,
            }
            if active_tournament
            else None
        ),
        "matches": [
            {
                "id": m.id,
                "home_team_id": m.home_team_id,
                "away_team_id": m.away_team_id,
                "home_team": team_name_by_id.get(m.home_team_id, f"Jamoa #{m.home_team_id}"),
                "away_team": team_name_by_id.get(m.away_team_id, f"Jamoa #{m.away_team_id}"),
                "home_score": m.home_score,
                "away_score": m.away_score,
                "status": m.status,
            }
            for m in tour_matches
        ],
        "standings": standings,
        "text": "\n".join(lines),
    }


def get_goalwarts_context(db_session: Session | None = None) -> dict[str, Any]:
    """Mahalliy GOALWARTS bazasidan joriy jadval, uchrashuvlar va tarkiblarni oladi."""
    if db_session is not None:
        return _build_goalwarts_snapshot(db_session)

    db = SessionLocal()
    try:
        return _build_goalwarts_snapshot(db)
    except Exception as exc:
        logger.warning("GOALWARTS bazasidan kontekst olinmadi: %s", exc)
        return {
            "teams": [],
            "team_name_by_id": {},
            "players_by_team": {},
            "tournaments": [],
            "active_tournament": None,
            "matches": [],
            "standings": [],
            "text": "",
        }
    finally:
        db.close()
