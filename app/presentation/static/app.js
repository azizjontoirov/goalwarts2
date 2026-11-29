const API = "/api/v1";

let token = localStorage.getItem("football_token") || "";
let guestMode = sessionStorage.getItem("goalwarts_guest") === "1";
let currentUser = null;
let authConfig = {
  demo_mode: false,
  google_enabled: false,
  facebook_enabled: false,
  email_delivery: false,
};
let resetTicket = "";
let teamsCache = [];
let matchesCache = [];
let standingsCache = [];
let tournamentsCache = [];
let activeMatchFilter = "all";
let activeView = "competition";
let lastUpdatedMatchId = null;
let heroSlideIndex = 0;
let expandedStandingTeamId = null;
let playerStarterChoice = true;
let toastTimer = null;
let crestSeq = 0;

const teamSquadSummaryCache = new Map();

// Typewriter va splash taymerlari
let introFinished = false;
let introTimers = [];
let heroTypeTimer = null;

// Dobby AI Agent va nutq pufagi holati
let robotBubbleTimer = null;
let robotCycleTimer = null;
let robotBubbleIndex = 0;
let robotBubbleDismissed = false;
let assistantOpen = false;
let assistantInitialized = false;
let dobbyChatHistory = [];
let dobbyChatBusy = false;

// 3D / 2D Maydon va Zaxira o'rindig'i holati
const pitchState = {
  mode: "team",
  teamId: null,
  matchId: null,
  isTilted: true,
  showLinks: true,
  isCustomized: false,
  selectedKey: null,
  activeRosterSide: "home",
  nodes: [],
  rawHomePlayers: [],
  rawAwayPlayers: [],
  benchPlayers: [],
  swapStarterId: null,
  swapSubId: null,
  justSwappedInId: null,
  justSwappedOutId: null,
};

const SHOWCASE_STARS = {
  "alisson becker": { ovr: 90, code: "GK" },
  "virgil van dijk": { ovr: 90, code: "DEF" },
  "kevin de bruyne": { ovr: 91, code: "MID" },
  "jude bellingham": { ovr: 90, code: "MID" },
  "cristiano ronaldo": { ovr: 92, code: "FWD" },
};

const HERO_ATMOSPHERES = [
  { img: "/static/img/banner-1.jpg", cls: "atmo-0", label: "Tungi projektorlar" },
  { img: "/static/img/banner-2.jpg", cls: "atmo-1", label: "Quyosh botishi arenasi" },
  { img: "/static/img/banner-3.jpg", cls: "atmo-2", label: "Samarqand derbisi" },
  { img: "/static/img/banner-4.jpg", cls: "atmo-3", label: "Stadion tuneli" },
];

const teamThemeIndexById = new Map();
const teamThemeIndexByName = new Map();

const $ = (id) => document.getElementById(id);

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/* ==================== NOZIK INLINE SVG IKONKALAR (stroke-width: 1.75) ==================== */
const ICONS = {
  checkCircle:
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
  edit:
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  mapPin:
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
  pitch:
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><line x1="12" y1="4" x2="12" y2="20"/><circle cx="12" cy="12" r="3"/></svg>',
  trash:
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
  alert:
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
  swap:
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
  chevronLeft:
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>',
  chevronRight:
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>',
  chevronDown:
    '<svg class="icon row-expand-chevron" viewBox="0 0 24 24" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>',
  plus:
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
};

function showToast(msg, isError = false) {
  const el = $("toast");
  el.innerHTML = `${isError ? ICONS.alert : ICONS.checkCircle}<span>${escapeHtml(msg)}</span>`;
  el.className = isError ? "toast error" : "toast";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 3200);
}

function showAuthError(msg) {
  $("authSuccessBox").classList.add("hidden");
  const box = $("authErrorBox");
  $("authErrorText").textContent = msg;
  box.classList.remove("hidden");
  box.style.animation = "none";
  void box.offsetWidth;
  box.style.animation = "";
}

function showAuthSuccess(msg) {
  $("authErrorBox").classList.add("hidden");
  $("authSuccessText").textContent = msg;
  $("authSuccessBox").classList.remove("hidden");
}

function clearAuthError() {
  $("authErrorBox").classList.add("hidden");
  $("authSuccessBox").classList.add("hidden");
}

/* ==================== TAKRORLANMAYDIGAN KLUB GERBLARI VA FUTBOLKALAR ==================== */
const CLUB_THEMES = [
  { primary: "#1d4ed8", secondary: "#ffffff", trim: "#1e3a8a", badgeBg: "#1e3a8a", badgeText: "#ffffff", jerseyText: "#ffffff", pattern: "sash", shield: 0 },
  { primary: "#dc2626", secondary: "#111827", trim: "#111827", badgeBg: "#111827", badgeText: "#ffffff", jerseyText: "#ffffff", pattern: "stripes", shield: 1 },
  { primary: "#15803d", secondary: "#ca8a04", trim: "#facc15", badgeBg: "#14532d", badgeText: "#fef08a", jerseyText: "#ffffff", pattern: "halves", shield: 2 },
  { primary: "#6d28d9", secondary: "#ffffff", trim: "#4c1d95", badgeBg: "#4c1d95", badgeText: "#ffffff", jerseyText: "#ffffff", pattern: "chevron", shield: 0 },
  { primary: "#eab308", secondary: "#18181b", trim: "#18181b", badgeBg: "#18181b", badgeText: "#facc15", jerseyText: "#18181b", pattern: "hoops", shield: 1 },
  { primary: "#0f172a", secondary: "#d97706", trim: "#fbbf24", badgeBg: "#0f172a", badgeText: "#fbbf24", jerseyText: "#ffffff", pattern: "quarters", shield: 2 },
  { primary: "#0284c7", secondary: "#0f172a", trim: "#0c4a6e", badgeBg: "#0c4a6e", badgeText: "#ffffff", jerseyText: "#ffffff", pattern: "sash", shield: 0 },
  { primary: "#9f1239", secondary: "#f59e0b", trim: "#fde68a", badgeBg: "#4c0519", badgeText: "#fef08a", jerseyText: "#ffffff", pattern: "stripes", shield: 2 },
  { primary: "#0f766e", secondary: "#ffffff", trim: "#134e4a", badgeBg: "#134e4a", badgeText: "#ffffff", jerseyText: "#ffffff", pattern: "halves", shield: 1 },
  { primary: "#ea580c", secondary: "#18181b", trim: "#18181b", badgeBg: "#18181b", badgeText: "#ffffff", jerseyText: "#ffffff", pattern: "chevron", shield: 0 },
];

const SHIELD_PATHS = [
  "M32 4 L55 11.5 V29 C55 44.2 45.2 55 32 59.5 C18.8 55 9 44.2 9 29 V11.5 Z",
  "M12 6 H52 L55 25 C55 42.5 44.5 54 32 59.5 C19.5 54 9 42.5 9 25 Z",
  "M32 4 L54 14 V31.5 C54 45.5 44 55.5 32 59.5 C20 55.5 10 45.5 10 31.5 V14 Z",
];

function hashString(str) {
  let hash = 2166136261;
  const text = String(str || "Club");
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function rebuildTeamThemes(teams) {
  teamThemeIndexById.clear();
  teamThemeIndexByName.clear();
  [...teams]
    .sort((a, b) => a.id - b.id)
    .forEach((team, idx) => {
      const themeIdx = idx % CLUB_THEMES.length;
      teamThemeIndexById.set(team.id, themeIdx);
      teamThemeIndexByName.set(team.name, themeIdx);
    });
}

function getClubTheme(teamName, teamId = null) {
  if (teamId !== null && teamThemeIndexById.has(teamId)) return CLUB_THEMES[teamThemeIndexById.get(teamId)];
  if (teamThemeIndexByName.has(teamName)) return CLUB_THEMES[teamThemeIndexByName.get(teamName)];
  return CLUB_THEMES[hashString(teamName) % CLUB_THEMES.length];
}

function getClubInitials(name) {
  const words = String(name || "FC").trim().split(/\s+/).filter(Boolean);
  return words.length >= 2 ? (words[0][0] + words[1][0]).toUpperCase() : words[0].slice(0, 2).toUpperCase();
}

function generateTeamCrestSVG(teamName, size = 32, teamId = null) {
  crestSeq += 1;
  const theme = getClubTheme(teamName, teamId);
  const shieldPath = SHIELD_PATHS[theme.shield];
  const initials = escapeHtml(getClubInitials(teamName));
  const clipId = `gwCrest_${crestSeq}`;

  let patternSvg = "";
  if (theme.pattern === "stripes") {
    patternSvg = `<rect x="17" y="4" width="9" height="58" fill="${theme.secondary}"/><rect x="38" y="4" width="9" height="58" fill="${theme.secondary}"/>`;
  } else if (theme.pattern === "sash") {
    patternSvg = `<polygon points="4,46 48,2 60,14 16,58" fill="${theme.secondary}"/>`;
  } else if (theme.pattern === "halves") {
    patternSvg = `<rect x="32" y="4" width="28" height="58" fill="${theme.secondary}"/>`;
  } else if (theme.pattern === "chevron") {
    patternSvg = `<polygon points="6,17 32,37 58,17 58,28 32,48 6,28" fill="${theme.secondary}"/>`;
  } else if (theme.pattern === "hoops") {
    patternSvg = `<rect x="4" y="18" width="56" height="9" fill="${theme.secondary}"/><rect x="4" y="38" width="56" height="9" fill="${theme.secondary}"/>`;
  } else {
    patternSvg = `<rect x="32" y="4" width="28" height="28" fill="${theme.secondary}"/><rect x="4" y="32" width="28" height="28" fill="${theme.secondary}"/>`;
  }

  return `
    <svg width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="flex-shrink:0">
      <defs><clipPath id="${clipId}"><path d="${shieldPath}"/></clipPath></defs>
      <g clip-path="url(#${clipId})">
        <rect x="4" y="4" width="56" height="58" fill="${theme.primary}"/>
        ${patternSvg}
      </g>
      <path d="${shieldPath}" stroke="${theme.trim}" stroke-width="2.75" fill="none"/>
      <circle cx="32" cy="34" r="12.5" fill="${theme.badgeBg}" stroke="#ffffff" stroke-width="1.6"/>
      <text x="32" y="38.2" text-anchor="middle" fill="${theme.badgeText}" font-size="11.5" font-weight="800" font-family="Inter, Segoe UI, sans-serif">${initials}</text>
    </svg>
  `;
}

function generateJerseySVG(number, theme, isGk = false, size = 44) {
  const bodyColor = isGk ? "#f59e0b" : theme.primary;
  const sleeveTrim = isGk ? "#0f172a" : theme.secondary;
  const collarColor = isGk ? "#78350f" : theme.trim;
  const textColor = isGk ? "#0f172a" : theme.jerseyText;

  return `
    <svg width="${size}" height="${size}" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M14 8 L19 6 C21 9.5 27 9.5 29 6 L34 8 L44 16 L39 24 L34 21 V42 H14 V21 L9 24 L4 16 Z"
            fill="${bodyColor}" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round" />
      <path d="M6 17.5 L10.5 22.8 M42 17.5 L37.5 22.8" stroke="${sleeveTrim}" stroke-width="2.6" stroke-linecap="round" />
      <path d="M19 6 C21 10.2 27 10.2 29 6" stroke="${collarColor}" stroke-width="2.2" fill="none" />
      <text x="24" y="31" text-anchor="middle" fill="${textColor}" font-size="14" font-weight="800" font-family="Inter, Segoe UI, sans-serif">${escapeHtml(number)}</text>
    </svg>
  `;
}

/* ==================== API YORDAMCHISI ==================== */
async function apiFetch(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (options.body && !(options.body instanceof URLSearchParams)) {
    headers["Content-Type"] = "application/json";
  }
  const res = await fetch(`${API}${path}`, { ...options, headers });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || `Xatolik yuz berdi (${res.status})`);
  return data;
}

/* ==================== INTRO SPLASH VA HERO TYPEWRITER ==================== */
function finishIntroSplash() {
  if (introFinished) return;
  introFinished = true;
  localStorage.setItem("goalwarts_intro_seen", "1");
  introTimers.forEach((t) => clearTimeout(t));
  introTimers = [];
  const splash = $("introSplash");
  if (!splash) return;
  splash.classList.add("is-done");
  setTimeout(() => splash.remove(), 600);
}

function runIntroSplash() {
  const splash = $("introSplash");
  if (!splash) return;
  const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reducedMotion || localStorage.getItem("goalwarts_intro_seen") === "1") {
    localStorage.setItem("goalwarts_intro_seen", "1");
    splash.remove();
    introFinished = true;
    return;
  }

  splash.classList.remove("hidden");
  const lines = [
    "Assalomu alaykum!",
    "GOALWARTS’ga xush kelibsiz",
    "Havaskor Futbol Tizimi",
  ];
  const textEl = $("introTypeText");
  let lineIdx = 0;
  let charIdx = 0;
  let deleting = false;

  function step() {
    if (introFinished) return;
    const currentLine = lines[lineIdx];

    if (!deleting) {
      charIdx += 1;
      textEl.textContent = currentLine.slice(0, charIdx);
      if (charIdx < currentLine.length) {
        introTimers.push(setTimeout(step, 55));
      } else if (lineIdx < lines.length - 1) {
        deleting = true;
        introTimers.push(setTimeout(step, 700));
      } else {
        introTimers.push(setTimeout(finishIntroSplash, 900));
      }
    } else {
      charIdx -= 1;
      textEl.textContent = currentLine.slice(0, charIdx);
      if (charIdx > 0) {
        introTimers.push(setTimeout(step, 30));
      } else {
        deleting = false;
        lineIdx += 1;
        introTimers.push(setTimeout(step, 180));
      }
    }
  }

  introTimers.push(setTimeout(step, 350));
}

const HERO_PHRASES = [
  "Salom, futbol muxlisi!",
  "Har bir gol — tarix.",
  "Jamoangizni 2D maydonda kuzating.",
  "Samarqand futbolining yuragi shu yerda.",
];

function startHeroTypewriter() {
  stopHeroTypewriter();
  const el = $("heroTypeText");
  if (!el) return;

  const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reducedMotion) {
    el.textContent = HERO_PHRASES[0];
    return;
  }

  let pIdx = 0;
  let cIdx = HERO_PHRASES[0].length;
  let deleting = true;
  el.textContent = HERO_PHRASES[0];

  function tick() {
    if ($("authScreen").classList.contains("hidden")) return;
    const phrase = HERO_PHRASES[pIdx];

    if (!deleting) {
      cIdx += 1;
      el.textContent = phrase.slice(0, cIdx);
      if (cIdx < phrase.length) {
        heroTypeTimer = setTimeout(tick, 60);
      } else {
        deleting = true;
        heroTypeTimer = setTimeout(tick, 1800);
      }
    } else {
      cIdx -= 1;
      el.textContent = phrase.slice(0, cIdx);
      if (cIdx > 0) {
        heroTypeTimer = setTimeout(tick, 32);
      } else {
        deleting = false;
        pIdx = (pIdx + 1) % HERO_PHRASES.length;
        heroTypeTimer = setTimeout(tick, 220);
      }
    }
  }

  heroTypeTimer = setTimeout(tick, 1800);
}

function stopHeroTypewriter() {
  clearTimeout(heroTypeTimer);
  heroTypeTimer = null;
}

async function loadAuthShowcase() {
  try {
    const [teams, tours] = await Promise.all([apiFetch("/teams/"), apiFetch("/tournaments/")]);
    rebuildTeamThemes(teams);

    const stack = $("heroCrestStack");
    const countEl = $("heroCrestCount");
    if (teams.length) {
      stack.innerHTML = teams
        .slice(0, 4)
        .map((t) => `<span class="hero-crest-chip">${generateTeamCrestSVG(t.name, 22, t.id)}</span>`)
        .join("");
      countEl.textContent = `${teams.length} ta klub qatnashmoqda`;
    } else {
      stack.innerHTML = "";
      countEl.textContent = "Yangi mavsum boshlanmoqda";
    }

    const nextCard = $("heroNextMatchCard");
    if (!tours.length) {
      nextCard.classList.add("hidden");
      return;
    }

    const matches = await apiFetch(`/tournaments/${tours[0].id}/matches`);
    const nextMatch = matches.find((m) => m.status === "scheduled") || matches[matches.length - 1];
    if (!nextMatch) {
      nextCard.classList.add("hidden");
      return;
    }

    const findTeamName = (id) => teams.find((t) => t.id === id)?.name || `Jamoa #${id}`;
    const homeName = findTeamName(nextMatch.home_team_id);
    const awayName = findTeamName(nextMatch.away_team_id);
    const isSched = nextMatch.status === "scheduled";

    nextCard.innerHTML = `
      <div class="hero-next-head">
        <span>${isSched ? "Navbatdagi o‘yin" : "So‘nggi uchrashuv"}</span>
        <span>${escapeHtml(tours[0].name)}</span>
      </div>
      <div class="hero-next-match">
        <div class="hero-next-team home">
          <span>${escapeHtml(homeName)}</span>
          ${generateTeamCrestSVG(homeName, 24, nextMatch.home_team_id)}
        </div>
        <div class="hero-next-vs">${isSched ? "VS" : `${nextMatch.home_score}:${nextMatch.away_score}`}</div>
        <div class="hero-next-team">
          ${generateTeamCrestSVG(awayName, 24, nextMatch.away_team_id)}
          <span>${escapeHtml(awayName)}</span>
        </div>
      </div>
    `;
    nextCard.classList.remove("hidden");
  } catch {
    // Public vitrina ma'lumotlari yuklanmasa jim davom etadi
  }
}

/* ==================== NAVIGATSIYA VA EKRAN O'TISHI ==================== */
function positionNavIndicator() {
  const activeBtn = document.querySelector(".main-nav .nav-link.active");
  const indicator = $("navIndicator");
  if (!activeBtn || !indicator) return;
  indicator.style.width = `${activeBtn.offsetWidth - 20}px`;
  indicator.style.transform = `translateX(${activeBtn.offsetLeft + 10}px)`;
}

function showAuthScreen() {
  closeAssistantPanel();
  stopRobotBubbleCycle();
  $("appShell").classList.add("hidden");
  $("authScreen").classList.remove("hidden", "is-leaving");
  clearAuthError();
  switchAuthTab("login");
  startHeroTypewriter();
  loadAuthShowcase();
}

function enterAppShellAnimated() {
  stopHeroTypewriter();
  const auth = $("authScreen");
  const shell = $("appShell");
  if (!auth.classList.contains("hidden")) {
    auth.classList.add("is-leaving");
    setTimeout(() => {
      auth.classList.add("hidden");
      auth.classList.remove("is-leaving");
      shell.classList.remove("hidden");
      shell.classList.add("is-entering");
      requestAnimationFrame(positionNavIndicator);
      startRobotBubbleCycle();
      setTimeout(() => shell.classList.remove("is-entering"), 480);
    }, 300);
  } else {
    shell.classList.remove("hidden");
    requestAnimationFrame(positionNavIndicator);
    startRobotBubbleCycle();
  }
}

/* ==================== RBAC ==================== */
function getRole() {
  return currentUser?.role || "viewer";
}

function canManage() {
  const role = getRole();
  return role === "admin" || role === "organizer";
}

function isAdmin() {
  return getRole() === "admin";
}

function updateAuthUI() {
  const nameEl = $("userNameDisplay");
  const avatarEl = $("userAvatarBadge");
  const roleBadge = $("userRoleBadge");

  if (currentUser) {
    const displayName = currentUser.username === "viewer" ? "Muxlis" : currentUser.username;
    nameEl.textContent = displayName;
    avatarEl.textContent = displayName.slice(0, 2).toUpperCase();
    $("openAuthBtn").classList.add("hidden");
    $("logoutBtn").classList.remove("hidden");

    if (currentUser.role === "admin") {
      roleBadge.textContent = "Admin";
      roleBadge.className = "user-role-badge is-admin";
    } else if (currentUser.role === "organizer") {
      roleBadge.textContent = "Tashkilotchi";
      roleBadge.className = "user-role-badge";
    } else {
      roleBadge.textContent = "";
      roleBadge.className = "user-role-badge hidden";
    }
  } else {
    nameEl.textContent = "Muxlis";
    avatarEl.textContent = "M";
    roleBadge.textContent = "";
    roleBadge.className = "user-role-badge hidden";
    $("openAuthBtn").classList.remove("hidden");
    $("logoutBtn").classList.add("hidden");
  }

  $("managerBar").classList.toggle("hidden", !canManage());
  $("navManageBtn").classList.toggle("hidden", !canManage());
  $("teamsAddClubBtn").classList.toggle("hidden", !canManage());
  $("openUsersBtn").classList.toggle("hidden", !isAdmin());
  $("drawerAdminShortcut").classList.toggle("hidden", !isAdmin());
  $("pitchAddPlayerBtn").classList.toggle("hidden", !canManage() || pitchState.mode !== "team");
  loadGameState();
  renderFanZoneAll();
  requestAnimationFrame(positionNavIndicator);
}

async function loadUser() {
  if (!token) {
    currentUser = null;
    updateAuthUI();
    return false;
  }
  try {
    currentUser = await apiFetch("/auth/me");
    updateAuthUI();
    return true;
  } catch {
    token = "";
    currentUser = null;
    localStorage.removeItem("football_token");
    updateAuthUI();
    return false;
  }
}

/* ==================== OXIRGI O'YINLAR FORMASI (G / D / M) ==================== */
function getTeamName(teamId) {
  return teamsCache.find((t) => t.id === teamId)?.name || `Jamoa #${teamId}`;
}

function getTeamForm(teamId) {
  const finished = matchesCache.filter(
    (m) => m.status === "finished" && (m.home_team_id === teamId || m.away_team_id === teamId)
  );
  return finished.slice(-5).map((m) => {
    const isHome = m.home_team_id === teamId;
    const myGoals = isHome ? m.home_score : m.away_score;
    const oppGoals = isHome ? m.away_score : m.home_score;
    const oppName = getTeamName(isHome ? m.away_team_id : m.home_team_id);
    if (myGoals > oppGoals) return { code: "G", cls: "form-w", title: `G'alaba ${myGoals}:${oppGoals} (${oppName})` };
    if (myGoals < oppGoals) return { code: "M", cls: "form-l", title: `Mag'lubiyat ${myGoals}:${oppGoals} (${oppName})` };
    return { code: "D", cls: "form-d", title: `Durang ${myGoals}:${oppGoals} (${oppName})` };
  });
}

function renderFormBadges(teamId) {
  const items = getTeamForm(teamId);
  if (!items.length) return `<span class="gd-zero">-</span>`;
  return `<span class="form-strip">${items
    .map((f) => `<span class="form-dot ${f.cls}" title="${escapeHtml(f.title)}">${f.code}</span>`)
    .join("")}</span>`;
}

function animateCounter(el, target) {
  const end = Number(target) || 0;
  if (end <= 0) {
    el.textContent = "0";
    return;
  }
  const startTime = performance.now();
  const duration = 480;
  function tick(now) {
    const progress = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    el.textContent = String(Math.round(end * eased));
    if (progress < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

/* ==================== BROADCAST BENTO BLOKLARI (CHAP + MARKAZ) ==================== */
function renderBroadcastPanels() {
  const finishedMatches = matchesCache.filter((m) => m.status === "finished");
  const scheduledMatches = matchesCache.filter((m) => m.status === "scheduled");
  const totalGoals = finishedMatches.reduce((acc, m) => acc + m.home_score + m.away_score, 0);
  const avgGoals = finishedMatches.length ? (totalGoals / finishedMatches.length).toFixed(1) : "0.0";

  $("metricTotalMatches").textContent = String(matchesCache.length);
  $("metricMatchesSub").textContent = scheduledMatches.length
    ? `${scheduledMatches.length} rejalashtirilgan`
    : `${finishedMatches.length} yakunlangan`;
  $("metricTotalGoals").textContent = String(totalGoals);
  $("metricGoalsSub").textContent = `${avgGoals} har o‘yinda`;

  const activeTour = tournamentsCache.find((t) => String(t.id) === $("tournamentSelect").value);
  $("leaderSeasonTag").textContent = activeTour ? activeTour.season : "2026";
  $("trophyTourLabel").textContent = activeTour
    ? `${activeTour.name} • ${activeTour.season}`
    : "GOALWARTS Samarqand Kubogi";

  // 1. Tur yetakchisi
  const leader = standingsCache[0];
  if (!leader) {
    $("leaderHighlightBody").innerHTML = `<div class="empty-cell">Ma’lumot yo‘q</div>`;
  } else {
    $("leaderHighlightBody").innerHTML = `
      <div class="leader-top-row">
        ${generateTeamCrestSVG(leader.team_name, 46, leader.team_id)}
        <div>
          <div class="leader-club-name">${escapeHtml(leader.team_name)}</div>
          <div class="leader-club-sub">1-o‘rin • ${renderFormBadges(leader.team_id)}</div>
        </div>
      </div>
      <div class="leader-stats-strip">
        <div class="leader-stat-cell"><strong>${leader.points}</strong><span>Ochko</span></div>
        <div class="leader-stat-cell"><strong>${leader.goals_for}</strong><span>Gollar</span></div>
        <div class="leader-stat-cell"><strong>${leader.goal_difference > 0 ? `+${leader.goal_difference}` : leader.goal_difference}</strong><span>T/N</span></div>
      </div>
      <button type="button" class="btn btn-outline btn-sm btn-block" onclick="openPitchModal(${leader.team_id})">
        ${ICONS.pitch}<span>3D Tarkibni ko‘rish</span>
      </button>
    `;
  }

  // 2. Chempionlik poygasi
  const raceEl = $("titleRaceList");
  if (!standingsCache.length) {
    raceEl.innerHTML = `<div class="empty-cell">Turnir jadvali bo‘sh</div>`;
  } else {
    const scores = standingsCache.map((r) => Math.max(1, r.points * 3 + r.goal_difference + 6));
    const sum = scores.reduce((a, b) => a + b, 0) || 1;
    raceEl.innerHTML = standingsCache
      .slice(0, 5)
      .map((r, i) => {
        const pct = Math.max(5, Math.round((scores[i] / sum) * 100));
        return `
          <div class="race-row" onclick="openPitchModal(${r.team_id})" title="3D Tarkibni ko‘rish">
            <div class="race-row-top">
              <span class="race-club">
                ${generateTeamCrestSVG(r.team_name, 20, r.team_id)}
                <span>${escapeHtml(r.team_name)}</span>
              </span>
              <span class="race-pct">${pct}%</span>
            </div>
            <div class="race-bar-track">
              <div class="race-bar-fill" style="width:${pct}%"></div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  // 3. Robot bashorati (rejalashtirilgan o'yinlar uchun g'alaba ehtimoli)
  const predEl = $("robotPredictionList");
  if (!scheduledMatches.length) {
    predEl.innerHTML = `<div class="empty-cell">Rejalashtirilgan o‘yin yo‘q</div>`;
  } else {
    predEl.innerHTML = scheduledMatches
      .slice(0, 3)
      .map((m) => {
        const homeName = getTeamName(m.home_team_id);
        const awayName = getTeamName(m.away_team_id);
        const hSt = standingsCache.find((s) => s.team_id === m.home_team_id);
        const aSt = standingsCache.find((s) => s.team_id === m.away_team_id);
        const hPower = Math.max(1, (hSt?.points || 0) * 2 + (hSt?.goal_difference || 0) + 6);
        const aPower = Math.max(1, (aSt?.points || 0) * 2 + (aSt?.goal_difference || 0) + 6);
        const hPct = Math.round((hPower / (hPower + aPower)) * 100);
        const aPct = 100 - hPct;
        return `
          <div class="prediction-row" onclick="openMatchPitchModal(${m.id})" title="3D Maydonda ko‘rish">
            <div class="prediction-teams">
              <span class="prediction-side">${generateTeamCrestSVG(homeName, 18, m.home_team_id)}<span>${escapeHtml(homeName)}</span></span>
              <span class="prediction-side"><span>${escapeHtml(awayName)}</span>${generateTeamCrestSVG(awayName, 18, m.away_team_id)}</span>
            </div>
            <div class="prediction-bar">
              <div class="prediction-fill-home" style="width:${hPct}%"></div>
              <div class="prediction-fill-away" style="width:${aPct}%"></div>
            </div>
            <div class="prediction-pct-row">
              <span>${hPct}%</span>
              <span>${aPct}%</span>
            </div>
          </div>
        `;
      })
      .join("");
  }

  // 4. Dinamik 4-atmosferali markaziy uchrashuv slayderi
  renderHeroSlider(false);
}

function getHeroSliderMatches() {
  const scheduled = matchesCache.filter((m) => m.status === "scheduled");
  const finished = [...matchesCache.filter((m) => m.status === "finished")].sort(
    (a, b) => b.home_score + b.away_score - (a.home_score + a.away_score)
  );
  return [...scheduled, ...finished];
}

function renderHeroSlider(animate = false) {
  const slides = getHeroSliderMatches();
  const activeTour = tournamentsCache.find((t) => String(t.id) === $("tournamentSelect").value);
  const heroCard = $("stadiumHeroCard");
  const heroBg = $("stadiumHeroBg");
  const heroBox = $("stadiumHeroContent");

  if (!slides.length) {
    heroBg.style.backgroundImage = `url('/static/img/banner-1.jpg')`;
    heroBox.innerHTML = `
      <div class="hero-top-meta">
        <span class="hero-tour-pill">${escapeHtml(activeTour ? `${activeTour.name} • ${activeTour.season}` : "GOALWARTS 2026")}</span>
      </div>
      <div class="hero-loading">Hozircha uchrashuvlar belgilanmagan</div>
    `;
    return;
  }

  if (heroSlideIndex >= slides.length) heroSlideIndex = 0;
  if (heroSlideIndex < 0) heroSlideIndex = slides.length - 1;

  const featured = slides[heroSlideIndex];
  const atmoIdx = Math.abs((featured.id || 1) - 1) % HERO_ATMOSPHERES.length;
  const atmo = HERO_ATMOSPHERES[atmoIdx];

  HERO_ATMOSPHERES.forEach((a) => heroCard.classList.remove(a.cls));
  heroCard.classList.add(atmo.cls);
  heroBg.style.backgroundImage = `url('${atmo.img}')`;

  const homeName = getTeamName(featured.home_team_id);
  const awayName = getTeamName(featured.away_team_id);
  const isSched = featured.status === "scheduled";
  const homeSt = standingsCache.find((s) => s.team_id === featured.home_team_id);
  const awaySt = standingsCache.find((s) => s.team_id === featured.away_team_id);
  const hPower = Math.max(1, (homeSt?.points || 0) * 2 + (homeSt?.goal_difference || 0) + 6);
  const aPower = Math.max(1, (awaySt?.points || 0) * 2 + (awaySt?.goal_difference || 0) + 6);
  const homePct = Math.round((hPower / (hPower + aPower)) * 100);
  const awayPct = 100 - homePct;

  const sliderControlsHtml =
    slides.length > 1
      ? `
        <div class="hero-slider-controls">
          <button type="button" class="hero-nav-arrow" onclick="stepHeroSlide(-1)" aria-label="Oldingi uchrashuv">${ICONS.chevronLeft}</button>
          <div class="hero-dots" role="tablist" aria-label="Uchrashuvlar slayderi">
            ${slides
              .map(
                (_, idx) =>
                  `<button type="button" class="hero-dot ${idx === heroSlideIndex ? "active" : ""}" onclick="goHeroSlide(${idx})" aria-label="${idx + 1}-uchrashuv"></button>`
              )
              .join("")}
          </div>
          <button type="button" class="hero-nav-arrow" onclick="stepHeroSlide(1)" aria-label="Keyingi uchrashuv">${ICONS.chevronRight}</button>
        </div>
      `
      : `<span class="hero-tour-pill">${escapeHtml(activeTour ? activeTour.name : "Turnir")}</span>`;

  heroBox.innerHTML = `
    <div class="hero-top-meta">
      <div class="hero-meta-left">
        <span class="hero-tour-pill">
          ${isSched ? '<span class="live-pulse-dot"></span><span>Navbatdagi uchrashuv</span>' : `${ICONS.checkCircle}<span>Yakunlangan o‘yin</span>`}
        </span>
        <span class="hero-tour-pill hero-atmo-pill">${escapeHtml(atmo.label)}</span>
      </div>
      ${sliderControlsHtml}
    </div>

    <div class="hero-match-row">
      <button type="button" class="hero-team home" onclick="openPitchModal(${featured.home_team_id})">
        <span>${escapeHtml(homeName)}</span>
        ${generateTeamCrestSVG(homeName, 42, featured.home_team_id)}
      </button>
      <div class="hero-score-badge">${isSched ? "VS" : `${featured.home_score} - ${featured.away_score}`}</div>
      <button type="button" class="hero-team away" onclick="openPitchModal(${featured.away_team_id})">
        ${generateTeamCrestSVG(awayName, 42, featured.away_team_id)}
        <span>${escapeHtml(awayName)}</span>
      </button>
    </div>

    <div class="hero-bottom-bar">
      <div class="hero-split-bar">
        <div class="hero-split-labels">
          <span>${escapeHtml(homeName)} ${homePct}%</span>
          <span>${awayPct}% ${escapeHtml(awayName)}</span>
        </div>
        <div class="hero-split-track">
          <div class="hero-split-home" style="width:${homePct}%"></div>
          <div class="hero-split-away" style="width:${awayPct}%"></div>
        </div>
      </div>
      <button type="button" class="btn btn-hero-pitch" onclick="openMatchPitchModal(${featured.id})">
        ${ICONS.pitch}<span>3D Maydonda ko‘rish</span>
      </button>
    </div>
  `;

  if (animate) {
    heroBox.classList.remove("is-sliding");
    void heroBox.offsetWidth;
    heroBox.classList.add("is-sliding");
  }
}

window.stepHeroSlide = (delta) => {
  heroSlideIndex += delta;
  renderHeroSlider(true);
};

window.goHeroSlide = (idx) => {
  heroSlideIndex = idx;
  renderHeroSlider(true);
};

/* ==================== JAMOALAR ==================== */
async function refreshSquadSummaries() {
  await Promise.all(
    teamsCache.map(async (t) => {
      try {
        const list = await apiFetch(`/teams/${t.id}/players`);
        const starters = list.filter((p) => p.is_starter !== false).length;
        const subs = list.length - starters;
        const hasShowcase = list.some((p) => SHOWCASE_STARS[String(p.full_name || "").toLowerCase()]);
        teamSquadSummaryCache.set(t.id, { total: list.length, starters, subs, hasShowcase, players: list });
      } catch {
        // Xatolik bo'lsa o'tkazib yuboramiz
      }
    })
  );
}

async function loadTeams() {
  teamsCache = await apiFetch("/teams/");
  rebuildTeamThemes(teamsCache);
  await refreshSquadSummaries();
  renderTeamsGrid();

  const optionsHtml = teamsCache.map((t) => `<option value="${t.id}">${escapeHtml(t.name)}</option>`).join("");
  $("playerTeamSelect").innerHTML = optionsHtml || `<option value="">Jamoa yo‘q</option>`;
  $("homeTeamSelect").innerHTML = optionsHtml;
  $("awayTeamSelect").innerHTML = optionsHtml;
  if (teamsCache.length >= 2) {
    $("homeTeamSelect").value = String(teamsCache[0].id);
    $("awayTeamSelect").value = String(teamsCache[1].id);
  }
}

function renderTeamsGrid() {
  $("teamsCountBadge").textContent = `${teamsCache.length} ta jamoa`;
  const grid = $("teamsGrid");
  if (!teamsCache.length) {
    grid.innerHTML = `<div class="empty-cell">Hozircha jamoalar mavjud emas</div>`;
    return;
  }

  grid.innerHTML = teamsCache
    .map((t, idx) => {
      const st = standingsCache.find((s) => s.team_id === t.id);
      const theme = getClubTheme(t.name, t.id);
      const summary = teamSquadSummaryCache.get(t.id);
      const squadLabel = summary
        ? `${Math.min(5, summary.starters)} asosiy • ${summary.subs} zaxira`
        : "Tarkib tayyor";

      return `
        <div class="team-card" style="--row-delay:${idx * 50}ms">
          <div class="team-card-ribbon" style="background: linear-gradient(90deg, ${theme.primary}, ${theme.secondary === '#ffffff' ? theme.trim : theme.secondary})"></div>
          <div class="team-card-inner">
            <div class="team-card-top">
              ${generateTeamCrestSVG(t.name, 48, t.id)}
              <div>
                <div class="team-card-name">${escapeHtml(t.name)}</div>
                <div class="team-card-city">${ICONS.mapPin}<span>${escapeHtml(t.city)} • ${squadLabel}</span></div>
              </div>
              ${summary?.hasShowcase ? '<span class="team-showcase-pill">Yulduzlar 5</span>' : ""}
            </div>
            <div class="team-mini-stats">
              <span>${st ? `${st.played} o‘yin • ${st.points} ochko • ${st.goals_for}:${st.goals_against}` : "Joriy mavsum"}</span>
              ${renderFormBadges(t.id)}
            </div>
            <div class="team-card-actions">
              <button type="button" class="btn btn-primary btn-sm btn-squad" onclick="openPitchModal(${t.id})">
                ${ICONS.pitch}<span>3D Tarkib va Zaxira</span>
              </button>
              ${
                canManage()
                  ? `<button type="button" class="btn btn-outline btn-sm" onclick="openManageForTeam(${t.id})" title="O‘yinchi qo‘shish" aria-label="O‘yinchi qo‘shish">${ICONS.plus}</button>`
                  : ""
              }
              ${
                isAdmin()
                  ? `<button type="button" class="btn btn-danger-ghost btn-sm" onclick="deleteTeam(${t.id})" title="Jamoani o‘chirish" aria-label="Jamoani o‘chirish">${ICONS.trash}</button>`
                  : ""
              }
            </div>
          </div>
        </div>
      `;
    })
    .join("");
}

window.openManageForTeam = (teamId) => openManageModal("player", teamId);

window.deleteTeam = async (teamId) => {
  const team = teamsCache.find((t) => t.id === teamId);
  if (!confirm(`"${team ? team.name : teamId}" jamoasini o‘chirishni tasdiqlaysizmi?`)) return;
  try {
    await apiFetch(`/teams/${teamId}`, { method: "DELETE" });
    showToast("Jamoa o‘chirildi");
    await refreshData();
  } catch (err) {
    showToast(err.message, true);
  }
};

/* ==================== ADMIN FOYDALANUVCHILAR VA ROLLAR ==================== */
const ROLE_LABELS = {
  viewer: "Muxlis",
  organizer: "Tashkilotchi",
  admin: "Admin",
};

window.openUsersModal = async () => {
  if (!isAdmin()) return;
  $("usersModal").classList.remove("hidden");
  $("usersTableBody").innerHTML = `<tr><td colspan="3" class="empty-cell">Yuklanmoqda...</td></tr>`;
  try {
    const users = await apiFetch("/users/");
    if (!users.length) {
      $("usersTableBody").innerHTML = `<tr><td colspan="3" class="empty-cell">Foydalanuvchilar topilmadi</td></tr>`;
      return;
    }
    $("usersTableBody").innerHTML = users
      .map((u) => {
        const isSelf = currentUser && u.id === currentUser.id;
        return `
          <tr>
            <td><strong>${escapeHtml(u.username)}</strong>${isSelf ? " (siz)" : ""}</td>
            <td>${escapeHtml(u.email)}</td>
            <td>
              <select
                aria-label="${escapeHtml(u.username)} roli"
                ${isSelf ? "disabled" : ""}
                onchange="changeUserRole(${u.id}, this.value, '${escapeHtml(u.username)}')"
              >
                ${["viewer", "organizer", "admin"]
                  .map(
                    (r) => `<option value="${r}" ${u.role === r ? "selected" : ""}>${ROLE_LABELS[r]}</option>`
                  )
                  .join("")}
              </select>
            </td>
          </tr>
        `;
      })
      .join("");
  } catch (err) {
    showToast(err.message, true);
  }
};

window.changeUserRole = async (userId, newRole, username) => {
  try {
    await apiFetch(`/users/${userId}/role`, {
      method: "PATCH",
      body: JSON.stringify({ role: newRole }),
    });
    showToast(`${username} roli "${ROLE_LABELS[newRole] || newRole}" ga o‘zgartirildi`);
  } catch (err) {
    showToast(err.message, true);
    await window.openUsersModal();
  }
};

/* ==================== TURNIRLAR, JADVAL VA UCHRASHUVLAR ==================== */
async function loadTournaments() {
  tournamentsCache = await apiFetch("/tournaments/");
  const sel = $("tournamentSelect");
  const prev = sel.value;

  sel.innerHTML = tournamentsCache.length
    ? tournamentsCache.map((t) => `<option value="${t.id}">${escapeHtml(t.name)} (${escapeHtml(t.season)})</option>`).join("")
    : `<option value="">Turnir yo‘q</option>`;

  if (prev && tournamentsCache.some((t) => String(t.id) === prev)) sel.value = prev;
  await loadStandingsAndMatches();
}

async function loadStandingsAndMatches() {
  const tourId = $("tournamentSelect").value;
  if (!tourId) {
    standingsCache = [];
    matchesCache = [];
    renderBroadcastPanels();
    $("standingsBody").innerHTML = `<tr><td colspan="10" class="empty-cell">Turnir topilmadi</td></tr>`;
    $("matchesList").innerHTML = `<div class="empty-cell">Uchrashuvlar mavjud emas</div>`;
    updateFilterCounts();
    return;
  }

  const scoring = $("scoringSelect").value;
  const [standings, matches] = await Promise.all([
    apiFetch(`/tournaments/${tourId}/standings?scoring=${scoring}`),
    apiFetch(`/tournaments/${tourId}/matches`),
  ]);

  standingsCache = standings;
  matchesCache = matches;
  renderBroadcastPanels();
  renderStandings();
  renderMatches();
  renderTeamsGrid();
  reconcilePredictorBonuses();
  renderFanZoneAll();
}

function getRecentTeamMatches(teamId) {
  return matchesCache
    .filter((m) => m.status === "finished" && (m.home_team_id === teamId || m.away_team_id === teamId))
    .slice(-4)
    .map((m) => {
      const isHome = m.home_team_id === teamId;
      const myScore = isHome ? m.home_score : m.away_score;
      const oppScore = isHome ? m.away_score : m.home_score;
      const oppName = getTeamName(isHome ? m.away_team_id : m.home_team_id);
      const badgeCls = myScore > oppScore ? "form-w" : myScore < oppScore ? "form-l" : "form-d";
      const code = myScore > oppScore ? "G" : myScore < oppScore ? "M" : "D";
      return `<span class="expand-match-pill"><span class="form-dot ${badgeCls}">${code}</span><span>${myScore}:${oppScore} vs ${escapeHtml(oppName)}</span></span>`;
    });
}

function renderStandings() {
  const tbody = $("standingsBody");
  if (!standingsCache.length) {
    tbody.innerHTML = `<tr><td colspan="10" class="empty-cell">Turnir jadvali bo‘sh</td></tr>`;
    return;
  }

  const maxGoals = Math.max(1, ...standingsCache.map((s) => s.goals_for));

  tbody.innerHTML = standingsCache
    .map((r, idx) => {
      const rank = idx + 1;
      const isExpanded = expandedStandingTeamId === r.team_id;
      const rowCls = [
        "standings-main-row",
        rank === 1 ? "pos-first" : rank <= 3 ? "pos-top" : "",
        isExpanded ? "is-open-row" : "",
      ]
        .filter(Boolean)
        .join(" ");
      const gd = r.goal_difference;
      const gdCls = gd > 0 ? "gd-pos" : gd < 0 ? "gd-neg" : "gd-zero";
      const gdStr = gd > 0 ? `+${gd}` : String(gd);

      const recentPills = getRecentTeamMatches(r.team_id);
      const recentHtml = recentPills.length
        ? recentPills.join("")
        : `<span class="gd-zero">Yakunlangan o‘yinlar hali yo‘q</span>`;

      const attackPct = Math.min(100, Math.max(10, Math.round((r.goals_for / maxGoals) * 100)));
      const avgScored = r.played ? (r.goals_for / r.played).toFixed(1) : "0.0";
      const avgConceded = r.played ? (r.goals_against / r.played).toFixed(1) : "0.0";
      const defStrengthPct = r.played
        ? Math.max(12, Math.min(100, Math.round(100 - (r.goals_against / (r.played * 3)) * 100)))
        : 50;

      return `
        <tr class="${rowCls}" data-team-row="${r.team_id}" style="--row-delay:${idx * 40}ms" onclick="toggleStandingExpand(${r.team_id})">
          <td class="col-pos"><span class="pos-num">${rank}</span></td>
          <td>
            <div class="club-cell-wrap">
              ${generateTeamCrestSVG(r.team_name, 24, r.team_id)}
              <span class="club-name-label"><strong>${escapeHtml(r.team_name)}</strong></span>
              ${ICONS.chevronDown}
            </div>
          </td>
          <td class="col-num">${r.played}</td>
          <td class="col-num">${r.won}</td>
          <td class="col-num">${r.drawn}</td>
          <td class="col-num">${r.lost}</td>
          <td class="col-num">${r.goals_for}:${r.goals_against}</td>
          <td class="col-num ${gdCls}">${gdStr}</td>
          <td class="col-form">${renderFormBadges(r.team_id)}</td>
          <td class="col-pts"><span class="pts-value" data-count-to="${r.points}">${r.points}</span></td>
        </tr>
        <tr class="standings-detail-row ${isExpanded ? "is-expanded" : ""}" data-detail-for="${r.team_id}">
          <td colspan="10">
            <div class="standings-expand-drawer">
              <div class="standings-expand-inner">
                <div class="standings-expand-content">
                  <div>
                    <div class="expand-col-title">Oxirgi o‘yinlar natijalari</div>
                    <div class="expand-recent-matches">${recentHtml}</div>
                  </div>
                  <div class="expand-meters">
                    <div class="expand-meter-row">
                      <div class="expand-meter-head">
                        <span>Hujum samaradorligi</span>
                        <span>${r.goals_for} gol (${avgScored} / o‘yin)</span>
                      </div>
                      <div class="expand-meter-track">
                        <div class="expand-meter-fill attack" style="width:${attackPct}%"></div>
                      </div>
                    </div>
                    <div class="expand-meter-row">
                      <div class="expand-meter-head">
                        <span>Himoya barqarorligi</span>
                        <span>O‘tkazilgan: ${r.goals_against} (${avgConceded} / o‘yin)</span>
                      </div>
                      <div class="expand-meter-track">
                        <div class="expand-meter-fill defense" style="width:${defStrengthPct}%"></div>
                      </div>
                    </div>
                  </div>
                  <div>
                    <button type="button" class="btn btn-primary btn-sm" onclick="event.stopPropagation(); openPitchModal(${r.team_id})">
                      ${ICONS.pitch}<span>3D Tarkibni ko‘rish</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");

  tbody.querySelectorAll("[data-count-to]").forEach((el) => {
    animateCounter(el, el.getAttribute("data-count-to"));
  });
}

window.toggleStandingExpand = (teamId) => {
  expandedStandingTeamId = expandedStandingTeamId === teamId ? null : teamId;
  document.querySelectorAll("#standingsBody tr.standings-main-row").forEach((tr) => {
    const id = Number(tr.getAttribute("data-team-row"));
    tr.classList.toggle("is-open-row", id === expandedStandingTeamId);
  });
  document.querySelectorAll("#standingsBody tr.standings-detail-row").forEach((tr) => {
    const id = Number(tr.getAttribute("data-detail-for"));
    tr.classList.toggle("is-expanded", id === expandedStandingTeamId);
  });
};

function updateFilterCounts() {
  const scheduled = matchesCache.filter((m) => m.status === "scheduled").length;
  const finished = matchesCache.filter((m) => m.status === "finished").length;
  $("countAll").textContent = matchesCache.length;
  $("countScheduled").textContent = scheduled;
  $("countFinished").textContent = finished;
}

function renderMatches() {
  updateFilterCounts();
  const filtered = matchesCache.filter((m) =>
    activeMatchFilter === "all" ? true : m.status === activeMatchFilter
  );

  const list = $("matchesList");
  if (!filtered.length) {
    list.innerHTML = `<div class="empty-cell">Ushbu bo‘limda uchrashuvlar yo‘q</div>`;
    return;
  }

  list.innerHTML = filtered
    .map((m, idx) => {
      const homeName = getTeamName(m.home_team_id);
      const awayName = getTeamName(m.away_team_id);
      const isFin = m.status === "finished";
      const highlightCls = m.id === lastUpdatedMatchId ? "just-updated" : "";

      return `
        <div class="match-row ${highlightCls}" style="--row-delay:${idx * 45}ms">
          <div class="match-meta">
            <span class="match-status ${isFin ? "is-finished" : ""}">
              ${isFin ? ICONS.checkCircle : '<span class="live-pulse-dot"></span>'}
              <span>${isFin ? "Tugagan" : "Rejalashtirilgan"}</span>
            </span>
            <div class="match-meta-actions">
              <button type="button" class="btn btn-outline btn-xs" onclick="openMatchPitchModal(${m.id})" title="3D maydon tarkibi">
                ${ICONS.pitch}<span>3D</span>
              </button>
              ${
                canManage()
                  ? `<button type="button" class="btn btn-outline btn-xs" onclick="openScoreModal(${m.id})">
                      ${ICONS.edit}<span>${isFin ? "Tahrirlash" : "Hisob"}</span>
                    </button>`
                  : ""
              }
            </div>
          </div>
          <div class="match-grid">
            <button type="button" class="match-team home" onclick="openPitchModal(${m.home_team_id})">
              <span>${escapeHtml(homeName)}</span>
              ${generateTeamCrestSVG(homeName, 22, m.home_team_id)}
            </button>
            <div class="score-box ${isFin ? "" : "is-scheduled"}">
              ${isFin ? `${m.home_score} - ${m.away_score}` : "vs"}
            </div>
            <button type="button" class="match-team away" onclick="openPitchModal(${m.away_team_id})">
              ${generateTeamCrestSVG(awayName, 22, m.away_team_id)}
              <span>${escapeHtml(awayName)}</span>
            </button>
          </div>
        </div>
      `;
    })
    .join("");
}

/* ==================== SO'NGGI YANGILIKLAR ==================== */
function formatNewsItem(item) {
  const rawType = item.event_type || "";
  let text = String(item.message || "");
  text = text.replace(/Jamoa #(\d+)/g, (_, idStr) => getTeamName(Number(idStr)));
  text = text.replace(/,\s*ID=\d+/g, "");
  text = text.replace(/^Uchrashuv #\d+ yakunlandi\s*\(Turnir #\d+\):\s*/i, "");

  let category = "Yangilik";
  if (rawType === "MatchFinishedEvent") category = "O‘yin natijasi";
  else if (rawType === "TeamRegisteredEvent") category = "Yangi klub";

  let timeText = "";
  const rawTime = item.occurred_at || item.timestamp || "";
  if (rawTime) {
    const dt = new Date(rawTime);
    if (!Number.isNaN(dt.getTime())) {
      const hh = String(dt.getHours()).padStart(2, "0");
      const mm = String(dt.getMinutes()).padStart(2, "0");
      const dd = String(dt.getDate()).padStart(2, "0");
      const mo = String(dt.getMonth() + 1).padStart(2, "0");
      timeText = `${dd}.${mo} ${hh}:${mm}`;
    }
  }
  return { category, text, timeText };
}

async function loadNews() {
  const items = await apiFetch("/notifications/");
  const list = $("newsList");
  if (!items.length) {
    list.innerHTML = `<li class="empty-cell">Hozircha yangiliklar yo‘q</li>`;
    return;
  }

  list.innerHTML = items
    .slice(0, 6)
    .map((item) => {
      const { category, text, timeText } = formatNewsItem(item);
      return `
        <li class="news-item">
          <div class="news-top">
            <span class="news-category">${escapeHtml(category)}</span>
            <span class="news-time">${escapeHtml(timeText)}</span>
          </div>
          <p class="news-text">${escapeHtml(text)}</p>
        </li>
      `;
    })
    .join("");
}

/* ==================== CSV EKSPORT ==================== */
function exportStandingsCSV() {
  if (!standingsCache.length) {
    showToast("Jadvalda eksport qilish uchun ma’lumot yo‘q", true);
    return;
  }
  const headers = ["O'rin", "Jamoa", "O'yin", "G'alaba", "Durang", "Mag'lubiyat", "Urilgan gollar", "O'tkazilgan gollar", "To'plar nisbati", "Ochko"];
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = standingsCache.map((r, i) =>
    [i + 1, r.team_name, r.played, r.won, r.drawn, r.lost, r.goals_for, r.goals_against, r.goal_difference, r.points].map(esc).join(",")
  );
  const csv = "\uFEFF" + [headers.map(esc).join(","), ...rows].join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `goalwarts_jadval_${$("scoringSelect").value}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast("Turnir jadvali CSV formatida yuklab olindi");
  triggerRobotCelebrate("Jadval CSV fayli tayyor! Yana nimani tahlil qilamiz?");
}

/* ==================== DOBBY — GOALWARTS AI FUTBOL AGENTI + MASKOT ==================== */
function getRobotTips() {
  const tips = [
    "Salom! Men Dobby — bugungi jadvalni tahlil qilaymi?",
    "Eng kuchli hujum yoki jahon futboli haqida so‘rang!",
    "Qaysi jamoaning 3D tarkibini ko‘ramiz?",
  ];
  if (standingsCache.length) {
    tips.push(`${standingsCache[0].team_name} hozir 1-o‘rinda — tarkibini ko‘ramizmi?`);
  }
  const upcoming = matchesCache.filter((m) => m.status === "scheduled").length;
  if (upcoming > 0) {
    tips.push(`${upcoming} ta navbatdagi o‘yin kutmoqda — tahlil qilaymi?`);
  }
  return tips;
}

function showRobotBubble(text, durationMs = 5000) {
  if (assistantOpen) return;
  const bubble = $("robotSpeechBubble");
  if (!bubble) return;
  $("robotBubbleText").textContent = text;
  bubble.classList.remove("is-collapsed");
  clearTimeout(robotBubbleTimer);
  robotBubbleTimer = setTimeout(() => {
    bubble.classList.add("is-collapsed");
  }, durationMs);
}

function hideRobotBubble() {
  clearTimeout(robotBubbleTimer);
  const bubble = $("robotSpeechBubble");
  if (bubble) bubble.classList.add("is-collapsed");
}

function startRobotBubbleCycle() {
  stopRobotBubbleCycle();
  if (robotBubbleDismissed) return;
  robotBubbleTimer = setTimeout(() => {
    const tips = getRobotTips();
    showRobotBubble(tips[robotBubbleIndex % tips.length], 5000);
    robotBubbleIndex += 1;
  }, 2200);

  robotCycleTimer = setInterval(() => {
    if (assistantOpen || robotBubbleDismissed) return;
    const tips = getRobotTips();
    showRobotBubble(tips[robotBubbleIndex % tips.length], 5000);
    robotBubbleIndex += 1;
  }, 22000);
}

function stopRobotBubbleCycle() {
  clearTimeout(robotBubbleTimer);
  clearInterval(robotCycleTimer);
}

function setDobbyThinking(active) {
  const btn = $("robotMascotBtn");
  if (!btn) return;
  btn.classList.toggle("is-thinking", Boolean(active));
}

function triggerRobotCelebrate(message = null) {
  const btn = $("robotMascotBtn");
  if (!btn) return;
  btn.classList.remove("is-happy");
  void btn.offsetWidth;
  btn.classList.add("is-happy");
  setTimeout(() => btn.classList.remove("is-happy"), 1600);
  if (message && !assistantOpen) {
    showRobotBubble(message, 5000);
  }
}

function formatDobbyReplyHtml(rawText) {
  const safe = escapeHtml(String(rawText || "").trim());
  return safe
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\r?\n/g, "<br>");
}

function appendAssistantMsg(sender, htmlText, actions = []) {
  const container = $("assistantMessages");
  const msgEl = document.createElement("div");
  msgEl.className = `chat-msg ${sender}`;
  msgEl.innerHTML = htmlText;

  if (actions.length) {
    const bar = document.createElement("div");
    bar.className = "chat-actions";
    actions.forEach((act) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chat-action-btn";
      btn.textContent = act.label;
      btn.onclick = act.onClick;
      bar.appendChild(btn);
    });
    msgEl.appendChild(bar);
  }

  container.appendChild(msgEl);
  container.scrollTop = container.scrollHeight;
  return msgEl;
}

function appendDobbyTypingBubble() {
  const container = $("assistantMessages");
  const el = document.createElement("div");
  el.className = "chat-msg bot typing";
  el.innerHTML = `
    <span class="typing-dots" aria-hidden="true"><span></span><span></span><span></span></span>
    <span>Dobby tahlil qilmoqda...</span>
  `;
  container.appendChild(el);
  container.scrollTop = container.scrollHeight;
  return el;
}

function openAssistantPanel() {
  assistantOpen = true;
  hideRobotBubble();
  $("assistantPanel").classList.remove("hidden");

  if (!assistantInitialized) {
    assistantInitialized = true;
    appendAssistantMsg(
      "bot",
      "Salom! Men <strong>Dobby</strong> — GOALWARTS futbol agentiman. Jonli turnir jadvali, jamoalar tarkibi yoki jahon futboli (Premyer Liga, Chempionlar Ligasi, yulduzlar) haqida istalgan savolingizni bering."
    );
  }
  setTimeout(() => $("assistantInput").focus(), 120);
}

function closeAssistantPanel() {
  assistantOpen = false;
  $("assistantPanel").classList.add("hidden");
}

function buildDobbyTeamActions(mentionedFromApi = [], replyText = "") {
  const seenIds = new Set();
  const matched = [];

  (Array.isArray(mentionedFromApi) ? mentionedFromApi : []).forEach((team) => {
    if (team && team.id && !seenIds.has(Number(team.id))) {
      seenIds.add(Number(team.id));
      matched.push({ id: Number(team.id), name: String(team.name || getTeamName(team.id)) });
    }
  });

  if (!matched.length && replyText && teamsCache.length) {
    const lowerReply = replyText.toLowerCase();
    teamsCache.forEach((t) => {
      const full = t.name.toLowerCase().trim();
      if (full && lowerReply.includes(full) && !seenIds.has(t.id)) {
        seenIds.add(t.id);
        matched.push({ id: t.id, name: t.name });
      }
    });
  }

  return matched.slice(0, 3).map((team) => ({
    label: `${team.name} — 3D Tarkibini ochish`,
    onClick: () => {
      closeAssistantPanel();
      openPitchModal(team.id);
    },
  }));
}

async function handleAssistantQuery(rawText) {
  const query = String(rawText || "").trim();
  if (!query || dobbyChatBusy) return;

  if (!assistantOpen) openAssistantPanel();
  dobbyChatBusy = true;

  appendAssistantMsg("user", escapeHtml(query));
  setDobbyThinking(true);
  const typingBubble = appendDobbyTypingBubble();

  const historySnapshot = dobbyChatHistory.slice(-8);

  try {
    const res = await apiFetch("/agent/chat", {
      method: "POST",
      body: JSON.stringify({
        message: query,
        history: historySnapshot,
      }),
    });

    typingBubble.remove();

    const replyText = String(res?.reply || "Savolingizni qabul qildim. Yana aniqroq so‘rab ko‘ring!");
    const actions = buildDobbyTeamActions(res?.mentioned_teams, replyText);

    appendAssistantMsg("bot", formatDobbyReplyHtml(replyText), actions);

    dobbyChatHistory.push({ role: "user", content: query });
    dobbyChatHistory.push({ role: "assistant", content: replyText });
    if (dobbyChatHistory.length > 14) {
      dobbyChatHistory = dobbyChatHistory.slice(-14);
    }
    setDobbyThinking(false);
    triggerRobotCelebrate();
  } catch {
    typingBubble.remove();
    const leaderText = standingsCache.length
      ? `Hozir turnir jadvalida peshqadam: <strong>${escapeHtml(standingsCache[0].team_name)}</strong> (${standingsCache[0].points} ochko).`
      : "Turnir jadvali va jamoalar tarkibini yuqoridagi bo‘limlardan ko‘rishingiz mumkin.";
    appendAssistantMsg(
      "bot",
      `Server bilan bog‘lanishda qisqa uzilish bo‘ldi, ammo lokal ma’lumotga ko‘ra: ${leaderText}`
    );
  } finally {
    setDobbyThinking(false);
    dobbyChatBusy = false;
  }
}

/* ==================== 3D PERSPEKTIVALI MAYDON + ZAXIRA + JONLI SWAP ==================== */
function classifyPosition(pos) {
  const p = String(pos || "").toLowerCase().trim();
  if (p.includes("darvozabon") || p === "gk") return "gk";
  if (p.includes("yarim") || p.includes("markaz") || p === "mid") return "mid";
  if (p.includes("himoya") || p === "def") return "def";
  return "fwd";
}

function posShortCode(lineKey) {
  return { gk: "GK", def: "DEF", mid: "MID", fwd: "FWD" }[lineKey] || "FWD";
}

function posTagClass(lineKey) {
  return { gk: "pos-gk", def: "pos-def", mid: "pos-mid", fwd: "pos-fwd" }[lineKey] || "pos-fwd";
}

function posRoleDesc(lineKey) {
  return {
    gk: "So‘nggi chiziq posboni — jarima maydoni himoyachisi",
    def: "Mudofaa chizig‘i tayanchi — raqib hujumlarini to‘xtatadi",
    mid: "Markaz boshqaruvchisi — himoya va hujumni bog‘laydi",
    fwd: "Hujum yetakchisi — raqib darvozasiga asosiy tahdid",
  }[lineKey] || "Asosiy tarkib o‘yinchisi";
}

function getPlayerCardMeta(player, lineKey) {
  const star = SHOWCASE_STARS[String(player.full_name || "").toLowerCase().trim()];
  if (star) {
    return { ovr: star.ovr, code: star.code, isStar: true };
  }
  const baseRating = 77 + (hashString(player.full_name) % 7);
  return { ovr: baseRating, code: posShortCode(lineKey), isStar: false };
}

function buildFormationNodes(allPlayers, side, teamId, teamName, yCoords) {
  const theme = getClubTheme(teamName, teamId);
  // Maydonda qat'iy maksimal 5 nafar asosiy (is_starter=True) o'yinchi ko'rinadi
  const starters = allPlayers.filter((p) => p.is_starter !== false).slice(0, 5);
  const starterIds = new Set(starters.map((p) => p.id));
  const bench = allPlayers.filter((p) => !starterIds.has(p.id));

  const groups = { gk: [], def: [], mid: [], fwd: [] };
  starters.forEach((p) => groups[classifyPosition(p.position)].push(p));

  const nodes = [];
  ["gk", "def", "mid", "fwd"].forEach((lineKey) => {
    const linePlayers = groups[lineKey];
    const count = linePlayers.length;
    linePlayers.forEach((player, idx) => {
      const x = count === 1 ? 50 : 18 + ((idx + 0.5) / count) * 64;
      const y = yCoords[lineKey];
      nodes.push({
        key: `${side}_${player.id}`,
        side,
        teamId,
        teamName,
        player,
        x,
        y,
        defaultX: x,
        defaultY: y,
        lineKey,
        theme,
      });
    });
  });

  return {
    nodes,
    bench,
    starters,
    formation: `${groups.def.length}-${groups.mid.length}-${groups.fwd.length}`,
  };
}

function drawTacticalLinks() {
  const svg = $("pitchLinksSvg");
  svg.classList.toggle("links-hidden", !pitchState.showLinks);

  const edges = [];
  const sides = pitchState.mode === "match" ? ["home", "away"] : ["home"];
  const linePairs = [["gk", "def"], ["def", "mid"], ["mid", "fwd"]];

  sides.forEach((side) => {
    const sideNodes = pitchState.nodes.filter((n) => n.side === side);
    linePairs.forEach(([fromLine, toLine]) => {
      const fromList = sideNodes.filter((n) => n.lineKey === fromLine);
      const toList = sideNodes.filter((n) => n.lineKey === toLine);
      fromList.forEach((a) => {
        toList.forEach((b) => {
          const isActive = pitchState.selectedKey === a.key || pitchState.selectedKey === b.key;
          edges.push(
            `<line class="tactical-link-line ${isActive ? "is-active" : ""}" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" />`
          );
        });
      });
    });
  });

  svg.innerHTML = edges.join("");
}

function updateSwapBannerUI() {
  const banner = $("swapActiveBanner");
  const msg = $("swapBannerMsg");
  if (pitchState.mode !== "team" || (!pitchState.swapStarterId && !pitchState.swapSubId)) {
    banner.classList.add("hidden");
    return;
  }

  if (pitchState.swapStarterId) {
    const st = pitchState.rawHomePlayers.find((p) => p.id === pitchState.swapStarterId);
    msg.textContent = `${st ? st.full_name : "Asosiy o‘yinchi"} tanlandi — maydonga tushirish uchun pastdagi zaxira o‘rindig‘idan o‘yinchi tanlang`;
  } else if (pitchState.swapSubId) {
    const sb = pitchState.rawHomePlayers.find((p) => p.id === pitchState.swapSubId);
    msg.textContent = `Zaxiradan ${sb ? sb.full_name : "o‘yinchi"} tanlandi — almashtirish uchun maydondagi asosiy o‘yinchi ustidagi Almashtirish tugmasini bosing`;
  }
  banner.classList.remove("hidden");
}

function clearSwapSelection() {
  pitchState.swapStarterId = null;
  pitchState.swapSubId = null;
  updateSwapBannerUI();
}

function selectPitchPlayer(key) {
  pitchState.selectedKey = key;
  const node = pitchState.nodes.find((n) => n.key === key);

  if (node && pitchState.mode === "match" && pitchState.activeRosterSide !== node.side) {
    pitchState.activeRosterSide = node.side;
    $("rosterTabHome").classList.toggle("active", node.side === "home");
    $("rosterTabAway").classList.toggle("active", node.side === "away");
    renderRosterTable();
    renderPitchBench();
  }

  document.querySelectorAll("#pitchPlayersLayer .pitch-player").forEach((el) => {
    el.classList.toggle("is-selected", el.dataset.key === key);
  });

  document.querySelectorAll("#pitchRosterBody tr").forEach((tr) => {
    tr.classList.toggle("is-active-row", tr.dataset.key === key);
  });

  drawTacticalLinks();

  const card = $("playerSpotlight");
  if (!node) {
    card.classList.add("hidden");
    return;
  }

  const meta = getPlayerCardMeta(node.player, node.lineKey);
  const manageActions =
    canManage() && pitchState.mode === "team"
      ? `
        <div class="spotlight-actions">
          <button type="button" class="btn btn-outline btn-xs" onclick="triggerSwapFromStarter(${node.player.id})">
            ${ICONS.swap}<span>Almashtirish</span>
          </button>
          <button type="button" class="btn btn-danger-ghost btn-xs" onclick="deletePlayerConfirm(${node.player.id})">
            ${ICONS.trash}<span>O‘chirish</span>
          </button>
        </div>
      `
      : "";

  card.innerHTML = `
    <div class="spotlight-main">
      ${generateJerseySVG(node.player.jersey_number, node.theme, node.lineKey === "gk", 52)}
      <div>
        <div class="spotlight-player-name">${escapeHtml(node.player.full_name)} <span class="count-pill">OVR ${meta.ovr}</span></div>
        <div class="spotlight-player-role">
          <span class="pos-tag ${posTagClass(node.lineKey)}">${escapeHtml(node.player.position)}</span>
          <span> • ${escapeHtml(node.teamName)}</span>
        </div>
        <div class="spotlight-player-role">${escapeHtml(posRoleDesc(node.lineKey))}</div>
      </div>
    </div>
    ${manageActions}
  `;
  card.classList.remove("hidden");
}

function renderPitchPlayersLayer() {
  const layer = $("pitchPlayersLayer");
  if (!pitchState.nodes.length) {
    layer.innerHTML = `<div class="pitch-empty">Maydonda asosiy tarkib o‘yinchilari yo‘q</div>`;
    $("pitchLinksSvg").innerHTML = "";
    return;
  }

  const isMatch = pitchState.mode === "match";
  const jerseySize = isMatch ? 32 : 36;
  const showCardControls = canManage() && !isMatch;

  layer.innerHTML = pitchState.nodes
    .map((n, idx) => {
      const parts = n.player.full_name.trim().split(/\s+/);
      const shortName = parts.length > 1 ? `${parts[0][0]}. ${parts.slice(1).join(" ")}` : parts[0];
      const meta = getPlayerCardMeta(n.player, n.lineKey);
      const isSwapTarget =
        !isMatch &&
        (pitchState.swapStarterId === n.player.id || Boolean(pitchState.swapSubId));
      const swappedInCls = pitchState.justSwappedInId === n.player.id ? "just-swapped-in" : "";

      return `
        <div
          class="pitch-player ${pitchState.selectedKey === n.key ? "is-selected" : ""} ${isSwapTarget ? "is-swap-target" : ""} ${swappedInCls}"
          data-key="${n.key}"
          data-player-id="${n.player.id}"
          style="left:${n.x.toFixed(1)}%; top:${n.y.toFixed(1)}%; --p-delay:${idx * 50}ms"
        >
          <div class="pitch-player-inner">
            <div class="fut-card ${meta.isStar ? "is-showcase-star" : ""}">
              <div class="fut-card-top">
                <span class="fut-ovr">${meta.ovr}</span>
                <span class="fut-pos-code">${meta.code}</span>
              </div>
              ${generateJerseySVG(n.player.jersey_number, n.theme, n.lineKey === "gk", jerseySize)}
              <span class="fut-name" title="${escapeHtml(n.player.full_name)}">${escapeHtml(shortName)}</span>
              ${
                showCardControls
                  ? `
                    <div class="fut-card-actions">
                      <button type="button" class="fut-mini-btn" data-no-drag="1" onclick="event.stopPropagation(); triggerSwapFromStarter(${n.player.id})" title="Zaxira bilan almashtirish" aria-label="Almashtirish">${ICONS.swap}</button>
                      <button type="button" class="fut-mini-btn danger" data-no-drag="1" onclick="event.stopPropagation(); deletePlayerConfirm(${n.player.id})" title="O‘yinchini o‘chirish" aria-label="O‘chirish">${ICONS.trash}</button>
                    </div>
                  `
                  : ""
              }
            </div>
          </div>
        </div>
      `;
    })
    .join("");

  drawTacticalLinks();
  attachPitchDragHandlers();
}

function attachPitchDragHandlers() {
  const pitch = $("tacticalPitch");
  document.querySelectorAll("#pitchPlayersLayer .pitch-player").forEach((el) => {
    el.addEventListener("pointerdown", (e) => {
      if (e.target.closest("[data-no-drag]")) return;
      e.preventDefault();
      const key = el.dataset.key;
      const node = pitchState.nodes.find((n) => n.key === key);
      if (!node) return;

      // Agar avval zaxiradan o'yinchi tanlangan bo'lsa, asosiy kartani bosish bilan ham darhol swap ishlaydi
      if (pitchState.mode === "team" && pitchState.swapSubId && canManage()) {
        executeLiveSwap(node.player.id, pitchState.swapSubId);
        return;
      }

      selectPitchPlayer(key);
      el.setPointerCapture(e.pointerId);
      el.classList.add("is-dragging");

      const rect = pitch.getBoundingClientRect();
      const onMove = (ev) => {
        const nextX = Math.max(11, Math.min(89, ((ev.clientX - rect.left) / rect.width) * 100));
        const nextY = Math.max(10, Math.min(90, ((ev.clientY - rect.top) / rect.height) * 100));
        node.x = nextX;
        node.y = nextY;
        el.style.left = `${nextX.toFixed(1)}%`;
        el.style.top = `${nextY.toFixed(1)}%`;
        pitchState.isCustomized = true;
        $("resetPositionsBtn").classList.remove("hidden");
        drawTacticalLinks();
      };

      const onUp = () => {
        el.classList.remove("is-dragging");
        el.removeEventListener("pointermove", onMove);
        el.removeEventListener("pointerup", onUp);
        el.removeEventListener("pointercancel", onUp);
      };

      el.addEventListener("pointermove", onMove);
      el.addEventListener("pointerup", onUp);
      el.addEventListener("pointercancel", onUp);
    });
  });
}

function getActiveSideAllPlayers() {
  if (pitchState.mode === "match") {
    return pitchState.activeRosterSide === "away"
      ? pitchState.rawAwayPlayers
      : pitchState.rawHomePlayers;
  }
  return pitchState.rawHomePlayers;
}

function renderPitchBench() {
  const grid = $("pitchBenchGrid");
  const countBadge = $("benchCountBadge");
  const allPlayers = getActiveSideAllPlayers();
  const starters = allPlayers.filter((p) => p.is_starter !== false).slice(0, 5);
  const starterIds = new Set(starters.map((p) => p.id));
  const bench = allPlayers.filter((p) => !starterIds.has(p.id));
  pitchState.benchPlayers = bench;

  countBadge.textContent = `${bench.length} zaxira`;

  if (!bench.length) {
    grid.innerHTML = `<div class="empty-cell" style="grid-column: 1 / -1; padding: 12px;">Zaxira o‘rindig‘ida hozircha o‘yinchilar yo‘q</div>`;
    return;
  }

  const activeTeamId =
    pitchState.mode === "team"
      ? pitchState.teamId
      : pitchState.activeRosterSide === "away"
        ? matchesCache.find((m) => m.id === pitchState.matchId)?.away_team_id
        : matchesCache.find((m) => m.id === pitchState.matchId)?.home_team_id;
  const activeTeamName = getTeamName(activeTeamId);
  const theme = getClubTheme(activeTeamName, activeTeamId);
  const editable = canManage() && pitchState.mode === "team";

  grid.innerHTML = bench
    .map((sub) => {
      const lineKey = classifyPosition(sub.position);
      const isSwapReady = editable && Boolean(pitchState.swapStarterId);
      const isChosenSub = editable && pitchState.swapSubId === sub.id;
      const swappedOutCls = pitchState.justSwappedOutId === sub.id ? "just-swapped-out" : "";

      let actionButtons = "";
      if (editable) {
        if (pitchState.swapStarterId) {
          actionButtons = `
            <button type="button" class="btn btn-primary btn-xs" onclick="executeLiveSwap(${pitchState.swapStarterId}, ${sub.id})">
              ${ICONS.swap}<span>Tushirish</span>
            </button>
          `;
        } else if (starters.length < 5) {
          actionButtons = `
            <button type="button" class="btn btn-outline btn-xs" onclick="promoteSubToStarter(${sub.id})" title="Asosiy tarkibga chiqarish">
              <span>Asosiyga</span>
            </button>
          `;
        } else {
          actionButtons = `
            <button type="button" class="btn btn-outline btn-xs" onclick="triggerSwapFromSub(${sub.id})" title="Maydondagi o‘yinchi bilan almashtirish">
              ${ICONS.swap}<span>Almashtirish</span>
            </button>
          `;
        }
        actionButtons += `
          <button type="button" class="btn btn-danger-ghost btn-xs" onclick="deletePlayerConfirm(${sub.id})" title="O‘yinchini o‘chirish" aria-label="O‘chirish">
            ${ICONS.trash}
          </button>
        `;
      }

      return `
        <div class="bench-card ${isSwapReady ? "is-swap-ready" : ""} ${isChosenSub ? "is-swap-chosen" : ""} ${swappedOutCls}" data-bench-id="${sub.id}">
          ${generateJerseySVG(sub.jersey_number, theme, lineKey === "gk", 34)}
          <div class="bench-info">
            <div class="bench-name">#${sub.jersey_number} ${escapeHtml(sub.full_name)}</div>
            <div class="bench-sub">
              <span class="pos-tag ${posTagClass(lineKey)}">${escapeHtml(sub.position)}</span>
            </div>
          </div>
          ${editable ? `<div class="bench-actions">${actionButtons}</div>` : ""}
        </div>
      `;
    })
    .join("");
}

function renderRosterTable() {
  const allPlayers = getActiveSideAllPlayers();
  const side = pitchState.mode === "match" ? pitchState.activeRosterSide : "home";
  const lineOrder = { gk: 1, def: 2, mid: 3, fwd: 4 };
  const startersIds = new Set(allPlayers.filter((p) => p.is_starter !== false).slice(0, 5).map((p) => p.id));

  const sorted = [...allPlayers].sort((a, b) => {
    const aMain = startersIds.has(a.id) ? 0 : 1;
    const bMain = startersIds.has(b.id) ? 0 : 1;
    if (aMain !== bMain) return aMain - bMain;
    const diff = lineOrder[classifyPosition(a.position)] - lineOrder[classifyPosition(b.position)];
    return diff !== 0 ? diff : a.jersey_number - b.jersey_number;
  });

  const tbody = $("pitchRosterBody");
  if (!sorted.length) {
    tbody.innerHTML = `<tr><td colspan="3" class="empty-cell">O‘yinchilar ro‘yxatga olinmagan</td></tr>`;
    return;
  }

  tbody.innerHTML = sorted
    .map((p) => {
      const isMain = startersIds.has(p.id);
      const key = `${side}_${p.id}`;
      const lineKey = classifyPosition(p.position);
      return `
        <tr data-key="${key}" class="${pitchState.selectedKey === key ? "is-active-row" : ""}" onclick="${isMain ? `selectPitchPlayerByKey('${key}')` : ""}">
          <td class="col-pos"><strong>${p.jersey_number}</strong></td>
          <td>
            <div><strong>${escapeHtml(p.full_name)}</strong></div>
            <div><span class="pos-tag ${posTagClass(lineKey)}">${escapeHtml(p.position)}</span></div>
          </td>
          <td>
            <span class="starter-pill ${isMain ? "is-main" : "is-sub"}">${isMain ? "Asosiy" : "Zaxira"}</span>
          </td>
        </tr>
      `;
    })
    .join("");
}

window.selectPitchPlayerByKey = (key) => selectPitchPlayer(key);

window.triggerSwapFromStarter = (starterId) => {
  if (!canManage() || pitchState.mode !== "team") return;
  if (!pitchState.benchPlayers.length) {
    showToast("Almashtirish uchun zaxira o‘rindig‘ida o‘yinchi yo‘q", true);
    return;
  }
  if (pitchState.swapSubId) {
    executeLiveSwap(starterId, pitchState.swapSubId);
    return;
  }
  pitchState.swapStarterId = pitchState.swapStarterId === starterId ? null : starterId;
  pitchState.swapSubId = null;
  updateSwapBannerUI();
  renderPitchPlayersLayer();
  renderPitchBench();
};

window.triggerSwapFromSub = (subId) => {
  if (!canManage() || pitchState.mode !== "team") return;
  if (pitchState.swapStarterId) {
    executeLiveSwap(pitchState.swapStarterId, subId);
    return;
  }
  pitchState.swapSubId = pitchState.swapSubId === subId ? null : subId;
  pitchState.swapStarterId = null;
  updateSwapBannerUI();
  renderPitchPlayersLayer();
  renderPitchBench();
};

async function executeLiveSwap(starterId, subId) {
  if (!pitchState.teamId) return;
  try {
    const res = await apiFetch(`/teams/${pitchState.teamId}/players/swap`, {
      method: "POST",
      body: JSON.stringify({
        starter_id: starterId,
        sub_id: subId,
        swap_positions: true,
      }),
    });
    clearSwapSelection();
    pitchState.justSwappedInId = res.swapped_in.id;
    pitchState.justSwappedOutId = res.swapped_out.id;
    applyTeamPlayersToPitch(pitchState.teamId, res.players);
    await refreshSquadSummaries();
    renderTeamsGrid();
    showToast(`Almashtirish: ${res.swapped_out.full_name} → ${res.swapped_in.full_name}`);
    triggerRobotCelebrate(`${res.swapped_in.full_name} zaxiradan maydonga tushdi!`);
    setTimeout(() => {
      pitchState.justSwappedInId = null;
      pitchState.justSwappedOutId = null;
    }, 1200);
  } catch (err) {
    showToast(err.message, true);
  }
}

window.executeLiveSwap = executeLiveSwap;

window.promoteSubToStarter = async (playerId) => {
  if (!pitchState.teamId) return;
  try {
    await apiFetch(`/players/${playerId}`, {
      method: "PATCH",
      body: JSON.stringify({ is_starter: true }),
    });
    const updatedList = await apiFetch(`/teams/${pitchState.teamId}/players`);
    pitchState.justSwappedInId = playerId;
    applyTeamPlayersToPitch(pitchState.teamId, updatedList);
    await refreshSquadSummaries();
    renderTeamsGrid();
    showToast("O‘yinchi asosiy tarkibga o‘tkazildi");
    setTimeout(() => {
      pitchState.justSwappedInId = null;
    }, 1000);
  } catch (err) {
    showToast(err.message, true);
  }
};

window.deletePlayerConfirm = async (playerId) => {
  if (!canManage()) return;
  const player = pitchState.rawHomePlayers.find((p) => p.id === playerId);
  const label = player ? player.full_name : `#${playerId}`;
  if (!confirm(`"${label}" o‘yinchisini tarkibdan o‘chirishni tasdiqlaysizmi?`)) return;

  try {
    await apiFetch(`/players/${playerId}`, { method: "DELETE" });
    clearSwapSelection();
    showToast(`${label} o‘chirildi`);
    if (pitchState.mode === "team" && pitchState.teamId) {
      const updatedList = await apiFetch(`/teams/${pitchState.teamId}/players`);
      applyTeamPlayersToPitch(pitchState.teamId, updatedList);
    }
    await refreshSquadSummaries();
    renderTeamsGrid();
  } catch (err) {
    showToast(err.message, true);
  }
};

function setPitchPerspective(tilted) {
  pitchState.isTilted = tilted;
  $("tacticalPitch").classList.toggle("is-tilted", tilted);
  $("view3dBtn").classList.toggle("active", tilted);
  $("view2dBtn").classList.toggle("active", !tilted);
}

function applyTeamPlayersToPitch(teamId, players, highlightPlayerId = null) {
  const team = teamsCache.find((t) => t.id === teamId);
  const teamName = team ? team.name : `Jamoa #${teamId}`;
  const teamCity = team ? team.city : "Samarqand";

  pitchState.rawHomePlayers = players;
  const { nodes, bench, starters, formation } = buildFormationNodes(players, "home", teamId, teamName, {
    fwd: 19,
    mid: 44,
    def: 68,
    gk: 87,
  });
  pitchState.nodes = nodes;
  pitchState.benchPlayers = bench;
  $("pitchCountBadge").textContent = `${players.length} o‘yinchi`;
  $("pitchTeamMeta").textContent = `${teamCity} • Sxema ${formation} (${starters.length} asosiy, ${bench.length} zaxira)`;

  renderPitchPlayersLayer();
  renderPitchBench();
  renderRosterTable();

  const preferredNode =
    nodes.find((n) => n.player.id === (highlightPlayerId || pitchState.justSwappedInId)) ||
    nodes[nodes.length - 1];
  if (preferredNode) selectPitchPlayer(preferredNode.key);
  else $("playerSpotlight").classList.add("hidden");
}

window.openPitchModal = async (teamId, highlightPlayerId = null) => {
  pitchState.mode = "team";
  pitchState.teamId = teamId;
  pitchState.matchId = null;
  pitchState.isCustomized = false;
  pitchState.selectedKey = null;
  clearSwapSelection();
  setPitchPerspective(true);

  const team = teamsCache.find((t) => t.id === teamId);
  const teamName = team ? team.name : `Jamoa #${teamId}`;
  const teamCity = team ? team.city : "Samarqand";

  $("pitchTeamCrest").innerHTML = generateTeamCrestSVG(teamName, 44, teamId);
  $("pitchTeamName").textContent = teamName;
  $("pitchTeamMeta").textContent = `${teamCity} • Yuklanmoqda...`;
  $("rosterSectionTitle").textContent = "To‘liq tarkib";
  $("rosterTabs").classList.add("hidden");
  $("pitchZoneLabels").classList.remove("hidden");
  $("resetPositionsBtn").classList.add("hidden");
  $("playerSpotlight").classList.add("hidden");
  $("pitchAddPlayerBtn").classList.toggle("hidden", !canManage());
  $("pitchPlayersLayer").innerHTML = "";
  $("pitchBenchGrid").innerHTML = "";
  $("pitchRosterBody").innerHTML = `<tr><td colspan="3" class="empty-cell">Yuklanmoqda...</td></tr>`;
  $("pitchModal").classList.remove("hidden");

  try {
    const players = await apiFetch(`/teams/${teamId}/players`);
    applyTeamPlayersToPitch(teamId, players, highlightPlayerId);
  } catch (err) {
    showToast(err.message, true);
  }
};

window.openMatchPitchModal = async (matchId) => {
  const match = matchesCache.find((m) => m.id === matchId);
  if (!match) return;

  pitchState.mode = "match";
  pitchState.matchId = matchId;
  pitchState.teamId = null;
  pitchState.isCustomized = false;
  pitchState.selectedKey = null;
  pitchState.activeRosterSide = "home";
  clearSwapSelection();
  setPitchPerspective(true);

  const homeName = getTeamName(match.home_team_id);
  const awayName = getTeamName(match.away_team_id);
  const scoreLabel = match.status === "finished" ? `${match.home_score} - ${match.away_score}` : "vs";

  $("pitchTeamCrest").innerHTML =
    generateTeamCrestSVG(homeName, 36, match.home_team_id) +
    generateTeamCrestSVG(awayName, 36, match.away_team_id);
  $("pitchTeamName").textContent = `${homeName}  ${scoreLabel}  ${awayName}`;
  $("pitchTeamMeta").textContent = "Ikki jamoaning 3D maydondagi asosiy 5 lik tarkibi yuklanmoqda...";
  $("rosterSectionTitle").textContent = "O‘yin tarkiblari";
  $("rosterTabHome").textContent = homeName;
  $("rosterTabAway").textContent = awayName;
  $("rosterTabHome").classList.add("active");
  $("rosterTabAway").classList.remove("active");
  $("rosterTabs").classList.remove("hidden");
  $("pitchZoneLabels").classList.add("hidden");
  $("resetPositionsBtn").classList.add("hidden");
  $("pitchAddPlayerBtn").classList.add("hidden");
  $("playerSpotlight").classList.add("hidden");
  $("pitchPlayersLayer").innerHTML = "";
  $("pitchBenchGrid").innerHTML = "";
  $("pitchRosterBody").innerHTML = `<tr><td colspan="3" class="empty-cell">Yuklanmoqda...</td></tr>`;
  $("pitchModal").classList.remove("hidden");

  try {
    const [homePlayers, awayPlayers] = await Promise.all([
      apiFetch(`/teams/${match.home_team_id}/players`),
      apiFetch(`/teams/${match.away_team_id}/players`),
    ]);

    pitchState.rawHomePlayers = homePlayers;
    pitchState.rawAwayPlayers = awayPlayers;

    const homeBuilt = buildFormationNodes(homePlayers, "home", match.home_team_id, homeName, {
      fwd: 59,
      mid: 70,
      def: 81,
      gk: 91,
    });
    const awayBuilt = buildFormationNodes(awayPlayers, "away", match.away_team_id, awayName, {
      gk: 9,
      def: 19,
      mid: 30,
      fwd: 41,
    });

    pitchState.nodes = [...awayBuilt.nodes, ...homeBuilt.nodes];
    $("pitchCountBadge").textContent = `${homeBuilt.starters.length} vs ${awayBuilt.starters.length}`;
    $("pitchTeamMeta").textContent = `${homeName} (${homeBuilt.formation}) — ${awayName} (${awayBuilt.formation})`;

    renderPitchPlayersLayer();
    renderPitchBench();
    renderRosterTable();
    if (homeBuilt.nodes.length) selectPitchPlayer(homeBuilt.nodes[homeBuilt.nodes.length - 1].key);
  } catch (err) {
    showToast(err.message, true);
  }
};

/* ==================== HISOB VA SLIDE-OVER BOSHQARUV PANELI ==================== */
window.openScoreModal = (matchId) => {
  const match = matchesCache.find((m) => m.id === matchId);
  if (!match) return;
  const homeName = getTeamName(match.home_team_id);
  const awayName = getTeamName(match.away_team_id);

  $("scoreMatchId").value = String(match.id);
  $("scoreHomeName").textContent = homeName;
  $("scoreAwayName").textContent = awayName;
  $("scoreHomeCrest").innerHTML = generateTeamCrestSVG(homeName, 40, match.home_team_id);
  $("scoreAwayCrest").innerHTML = generateTeamCrestSVG(awayName, 40, match.away_team_id);
  $("scoreHomeInput").value = String(match.home_score ?? 0);
  $("scoreAwayInput").value = String(match.away_score ?? 0);
  $("scoreModal").classList.remove("hidden");
};

function setPlayerStarterChoice(isStarter, autoNote = "") {
  playerStarterChoice = Boolean(isStarter);
  $("roleStarterBtn").classList.toggle("active", playerStarterChoice);
  $("roleSubBtn").classList.toggle("active", !playerStarterChoice);
  const hint = $("playerRoleAutoHint");
  if (autoNote) {
    hint.textContent = autoNote;
    hint.classList.add("is-auto-sub");
  } else {
    hint.textContent = "Asosiy tarkibda maksimal 5 nafar o‘yinchi maydonga tushadi.";
    hint.classList.remove("is-auto-sub");
  }
}

async function syncPlayerStarterDefaultForTeam(teamId) {
  if (!teamId) return;
  try {
    const players = await apiFetch(`/teams/${teamId}/players`);
    const startersCount = players.filter((p) => p.is_starter !== false).length;
    if (startersCount >= 5) {
      setPlayerStarterChoice(
        false,
        `Asosiy tarkib to‘lgan (${startersCount}/5) — yangi o‘yinchi avtomatik Zaxiraga qo‘shiladi.`
      );
    } else {
      setPlayerStarterChoice(true, "");
      $("playerRoleAutoHint").textContent = `Asosiy tarkibda bo‘sh joy mavjud (${startersCount}/5).`;
    }
  } catch {
    setPlayerStarterChoice(true, "");
  }
}

function openManageModal(mode = "team", preselectTeamId = null) {
  if (!canManage()) return;
  const titles = {
    team: "Yangi jamoa qo‘shish",
    player: "O‘yinchi qo‘shish",
    tournament: "Turnir yaratish",
    match: "Uchrashuv belgilash",
  };
  $("manageModalTitle").textContent = titles[mode] || "Musobaqa boshqaruvi";
  $("teamForm").classList.toggle("hidden", mode !== "team");
  $("playerForm").classList.toggle("hidden", mode !== "player");
  $("tournamentForm").classList.toggle("hidden", mode !== "tournament");
  $("matchForm").classList.toggle("hidden", mode !== "match");

  document.querySelectorAll("#manageDrawerTabs .drawer-tab").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-manage-tab") === mode);
  });

  if (mode === "player") {
    if (preselectTeamId) $("playerTeamSelect").value = String(preselectTeamId);
    syncPlayerStarterDefaultForTeam(Number($("playerTeamSelect").value));
  }

  $("manageModal").classList.remove("hidden");
}

/* ==================== NAVIGATSIYA VA AUTH PANEL REJIMLARI ==================== */
function switchView(viewName) {
  activeView = viewName;
  $("navCompetition").classList.toggle("active", viewName === "competition");
  $("navTeams").classList.toggle("active", viewName === "teams");
  $("navFanZone").classList.toggle("active", viewName === "fanZone");
  $("viewCompetition").classList.toggle("hidden", viewName !== "competition");
  $("viewTeams").classList.toggle("hidden", viewName !== "teams");
  $("viewFanZone").classList.toggle("hidden", viewName !== "fanZone");
  if (viewName === "fanZone") {
    loadGameState();
    reconcilePredictorBonuses();
    renderFanZoneAll();
  }
  requestAnimationFrame(positionNavIndicator);
}

/* ==================== TEZKOR QIDIRUV (iGOLF USLUBIDA, Ctrl+K) ==================== */
let quickSearchCat = "all";

function openQuickSearch() {
  if (!$("authScreen").classList.contains("hidden")) return;
  $("quickSearchModal").classList.remove("hidden");
  $("quickSearchInput").value = "";
  renderQuickSearchResults();
  setTimeout(() => $("quickSearchInput").focus(), 40);
}

function closeQuickSearch() {
  $("quickSearchModal").classList.add("hidden");
}

function getAllCachedPlayers() {
  const all = [];
  teamsCache.forEach((team) => {
    const summary = teamSquadSummaryCache.get(team.id);
    if (summary && Array.isArray(summary.players)) {
      summary.players.forEach((p) => {
        all.push({ ...p, teamName: team.name, teamCity: team.city });
      });
    }
  });
  return all;
}

function renderQuickSearchResults() {
  const query = ($("quickSearchInput").value || "").trim().toLowerCase();
  const container = $("quickSearchResults");

  const matchedTeams =
    quickSearchCat === "all" || quickSearchCat === "teams"
      ? teamsCache.filter(
          (t) => !query || t.name.toLowerCase().includes(query) || t.city.toLowerCase().includes(query)
        )
      : [];

  const matchedPlayers =
    quickSearchCat === "all" || quickSearchCat === "players"
      ? getAllCachedPlayers().filter(
          (p) =>
            !query ||
            p.full_name.toLowerCase().includes(query) ||
            p.position.toLowerCase().includes(query) ||
            p.teamName.toLowerCase().includes(query) ||
            String(p.jersey_number) === query
        )
      : [];

  const matchedMatches =
    quickSearchCat === "all" || quickSearchCat === "matches"
      ? matchesCache.filter((m) => {
          const h = getTeamName(m.home_team_id).toLowerCase();
          const a = getTeamName(m.away_team_id).toLowerCase();
          return !query || h.includes(query) || a.includes(query) || `${h} ${a}`.includes(query);
        })
      : [];

  const chunks = [];

  if (matchedTeams.length) {
    chunks.push(`<div class="qs-group-label">Jamoalar (${matchedTeams.length})</div>`);
    matchedTeams.slice(0, 6).forEach((t) => {
      const summary = teamSquadSummaryCache.get(t.id);
      const subText = summary
        ? `${t.city} • ${Math.min(5, summary.starters)} asosiy, ${summary.subs} zaxira`
        : t.city;
      chunks.push(`
        <button type="button" class="qs-item" data-qs-action="team" data-team-id="${t.id}">
          <div class="qs-item-left">
            ${generateTeamCrestSVG(t.name, 28, t.id)}
            <div>
              <div class="qs-item-title">${escapeHtml(t.name)}</div>
              <div class="qs-item-sub">${escapeHtml(subText)}</div>
            </div>
          </div>
          <span class="qs-item-action">3D Maydon</span>
        </button>
      `);
    });
  }

  if (matchedPlayers.length) {
    chunks.push(`<div class="qs-group-label">O‘yinchilar (${matchedPlayers.length})</div>`);
    matchedPlayers.slice(0, query ? 10 : 6).forEach((p) => {
      const theme = getClubTheme(p.teamName, p.team_id);
      const lineKey = classifyPosition(p.position);
      chunks.push(`
        <button type="button" class="qs-item" data-qs-action="player" data-team-id="${p.team_id}" data-player-id="${p.id}">
          <div class="qs-item-left">
            ${generateJerseySVG(p.jersey_number, theme, lineKey === "gk", 28)}
            <div>
              <div class="qs-item-title">${escapeHtml(p.full_name)}</div>
              <div class="qs-item-sub">${escapeHtml(p.teamName)} • ${escapeHtml(p.position)} • ${p.is_starter !== false ? "Asosiy" : "Zaxira"}</div>
            </div>
          </div>
          <span class="qs-item-action">3D Tarkib</span>
        </button>
      `);
    });
  }

  if (matchedMatches.length) {
    chunks.push(`<div class="qs-group-label">Uchrashuvlar (${matchedMatches.length})</div>`);
    matchedMatches.slice(0, 6).forEach((m) => {
      const h = getTeamName(m.home_team_id);
      const a = getTeamName(m.away_team_id);
      const score = m.status === "finished" ? `${m.home_score} - ${m.away_score}` : "Rejalashtirilgan";
      chunks.push(`
        <button type="button" class="qs-item" data-qs-action="match" data-match-id="${m.id}">
          <div class="qs-item-left">
            ${generateTeamCrestSVG(h, 24, m.home_team_id)}
            <div>
              <div class="qs-item-title">${escapeHtml(h)} vs ${escapeHtml(a)}</div>
              <div class="qs-item-sub">${escapeHtml(score)}</div>
            </div>
          </div>
          <span class="qs-item-action">O‘yin 3D</span>
        </button>
      `);
    });
  }

  if (!chunks.length) {
    container.innerHTML = `<div class="empty-cell">"${escapeHtml(query)}" bo‘yicha natija topilmadi</div>`;
    return;
  }

  container.innerHTML = chunks.join("");
}

/* ==================== GOALWARTS FAN GAME-SYSTEM (O'YINLAR ZONASI) ==================== */
const DAILY_REWARDS = [150, 200, 250, 300, 350, 400, 500];
const BASE_FANS_LEADERBOARD = [
  { name: "Sardor_99", coins: 2450 },
  { name: "Malika_Sam", coins: 1480 },
  { name: "Javohir_FC", coins: 920 },
  { name: "Dilnoza_10", coins: 720 },
  { name: "Bekzod_Goal", coins: 580 },
  { name: "Aziza_Fan", coins: 460 },
];

const PENALTY_ZONES = ["tl", "tr", "c", "bl", "br"];

let gameState = {
  coins: 500,
  claimedDays: [],
  lastClaimDate: "",
  penaltyGoalsTotal: 0,
  penaltyWinsTotal: 0,
  predictions: {},
};

const penaltySession = {
  shot: 0,
  goals: 0,
  saves: 0,
  misses: 0,
  history: [],
  busy: false,
  finished: false,
};

const penaltySwipe = {
  active: false,
  pointerId: null,
  startX: 0,
  startY: 0,
  targetXPct: 50,
  targetYPct: 34,
  power: 0,
  upwardPx: 0,
  bound: false,
};

let coinPopTimer = null;

function getGameUsername() {
  const raw = currentUser?.username || "guest";
  return String(raw).trim().toLowerCase().replace(/[^a-z0-9_.-]/g, "_") || "guest";
}

function getGameStorageKey() {
  return `goalwarts_game_${getGameUsername()}`;
}

function getTodayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function loadGameState() {
  const fallback = {
    coins: 500,
    claimedDays: [],
    lastClaimDate: "",
    penaltyGoalsTotal: 0,
    penaltyWinsTotal: 0,
    predictions: {},
  };
  try {
    const raw = localStorage.getItem(getGameStorageKey());
    if (!raw) {
      gameState = fallback;
      return;
    }
    const parsed = JSON.parse(raw);
    gameState = {
      coins: typeof parsed.coins === "number" && parsed.coins >= 0 ? parsed.coins : 500,
      claimedDays: Array.isArray(parsed.claimedDays) ? parsed.claimedDays : [],
      lastClaimDate: String(parsed.lastClaimDate || ""),
      penaltyGoalsTotal: Number(parsed.penaltyGoalsTotal) || 0,
      penaltyWinsTotal: Number(parsed.penaltyWinsTotal) || 0,
      predictions: parsed.predictions && typeof parsed.predictions === "object" ? parsed.predictions : {},
    };
  } catch {
    gameState = fallback;
  }
}

function saveGameState() {
  try {
    localStorage.setItem(getGameStorageKey(), JSON.stringify(gameState));
  } catch {
    // Storage to'lgan bo'lsa jim davom etamiz
  }
}

function getTierInfo(coins) {
  if (coins >= 5000) {
    return {
      name: "Diamond",
      cls: "tier-diamond",
      range: "Diamond (5000+ GC)",
      nextText: "Maksimal darajaga yetdingiz!",
      pct: 100,
    };
  }
  if (coins >= 2500) {
    const pct = Math.round(((coins - 2500) / 2500) * 100);
    return {
      name: "Gold",
      cls: "tier-gold",
      range: "Gold (2500 – 4999 GC)",
      nextText: `Diamond darajasigacha ${5000 - coins} GC`,
      pct: Math.max(4, Math.min(100, pct)),
    };
  }
  if (coins >= 1000) {
    const pct = Math.round(((coins - 1000) / 1500) * 100);
    return {
      name: "Silver",
      cls: "tier-silver",
      range: "Silver (1000 – 2499 GC)",
      nextText: `Gold darajasigacha ${2500 - coins} GC`,
      pct: Math.max(4, Math.min(100, pct)),
    };
  }
  const pct = Math.round((coins / 1000) * 100);
  return {
    name: "Bronze",
    cls: "tier-bronze",
    range: "Bronze (0 – 999 GC)",
    nextText: `Silver darajasigacha ${1000 - coins} GC`,
    pct: Math.max(4, Math.min(100, pct)),
  };
}

function animateCoinCounter(el, fromVal, toVal) {
  const start = performance.now();
  const duration = 560;
  function step(now) {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = String(Math.round(fromVal + (toVal - fromVal) * eased));
    if (t < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function awardGameCoins(amount, toastMessage = "") {
  const prev = gameState.coins;
  gameState.coins += amount;
  saveGameState();

  const coinsEl = $("gameCoinsValue");
  if (coinsEl) animateCoinCounter(coinsEl, prev, gameState.coins);

  const pop = $("coinGainPop");
  if (pop) {
    pop.textContent = `+${amount} GC`;
    pop.classList.remove("hidden");
    pop.style.animation = "none";
    void pop.offsetWidth;
    pop.style.animation = "";
    clearTimeout(coinPopTimer);
    coinPopTimer = setTimeout(() => pop.classList.add("hidden"), 1350);
  }

  renderGameHud(false);
  renderLeaderboard();
  if (toastMessage) showToast(toastMessage);
}

function renderGameHud(syncNumber = true) {
  const tier = getTierInfo(gameState.coins);
  if (syncNumber) $("gameCoinsValue").textContent = String(gameState.coins);
  $("gameTierName").textContent = tier.name;
  $("gameTierEmblem").className = `game-tier-emblem ${tier.cls}`;
  $("gameTierCurrentRange").textContent = tier.range;
  $("gameTierNextText").textContent = tier.nextText;
  $("gameTierFill").style.width = `${tier.pct}%`;
  $("gameStatGoals").textContent = String(gameState.penaltyGoalsTotal);
  $("gameStatPreds").textContent = String(Object.keys(gameState.predictions).length);
  $("gameStatStreak").textContent = `${gameState.claimedDays.length} / 7`;
}

function renderDailyRewards() {
  const today = getTodayIsoDate();
  const alreadyClaimedToday = gameState.lastClaimDate === today;
  const claimedCount = gameState.claimedDays.length >= 7 && !alreadyClaimedToday ? 0 : gameState.claimedDays.length;
  const activeDay = alreadyClaimedToday ? claimedCount : claimedCount + 1;

  const btn = $("claimDailyBtn");
  const btnText = $("claimDailyBtnText");
  const sub = $("dailySubtitle");

  if (alreadyClaimedToday) {
    btn.disabled = true;
    btnText.textContent = "Bugun olindi";
    sub.textContent = `Ajoyib! ${activeDay}-kun mukofoti olindi. Ertaga davom eting.`;
  } else {
    const todayReward = DAILY_REWARDS[(activeDay - 1) % 7];
    btn.disabled = false;
    btnText.textContent = `Tangani olish (+${todayReward} GC)`;
    sub.textContent = `${activeDay}-kun bonusi tayyor — +${todayReward} GOALWARTS Coin oling`;
  }

  const grid = $("dailyRewardsGrid");
  grid.innerHTML = DAILY_REWARDS.map((amt, idx) => {
    const dayNum = idx + 1;
    const isClaimed = dayNum <= claimedCount;
    const isToday = !alreadyClaimedToday && dayNum === activeDay;
    const isLocked = !isClaimed && !isToday;
    const cls = [
      "daily-day-card",
      isClaimed ? "is-claimed" : "",
      isToday ? "is-today" : "",
      isLocked ? "is-locked" : "",
      dayNum === 7 ? "is-grand" : "",
    ]
      .filter(Boolean)
      .join(" ");

    const iconSvg = isClaimed
      ? ICONS.checkCircle
      : '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v10M9 10h5a2 2 0 0 1 0 4H9"/></svg>';

    return `
      <div class="${cls}" data-daily-day="${dayNum}">
        <span class="daily-day-num">${dayNum}-kun</span>
        <span class="daily-day-icon">${iconSvg}</span>
        <strong class="daily-day-amt">+${amt} GC</strong>
      </div>
    `;
  }).join("");
}

function claimDailyReward() {
  const today = getTodayIsoDate();
  if (gameState.lastClaimDate === today) {
    showToast("Bugungi kunlik mukofot allaqachon olingan");
    return;
  }
  if (gameState.claimedDays.length >= 7) {
    gameState.claimedDays = [];
  }
  const nextDay = gameState.claimedDays.length + 1;
  const reward = DAILY_REWARDS[nextDay - 1] || 150;
  gameState.claimedDays.push(nextDay);
  gameState.lastClaimDate = today;

  awardGameCoins(reward, `${nextDay}-kun mukofoti: +${reward} GC qo‘shildi!`);
  renderDailyRewards();
  triggerRobotCelebrate(`Tabriklayman! ${nextDay}-kun bonusi (+${reward} GC) balansingizga tushdi!`);
}

/* --- Penaltilar Seriyasi (Real Swipe-to-Shoot — Dobbyga qarshi) --- */
const BALL_HOME_X_PCT = 50;
const BALL_HOME_Y_PCT = 84;

function clampVal(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function renderPenaltyDots() {
  const dots = $("penaltyDots");
  const html = [];
  for (let i = 0; i < 5; i += 1) {
    const outcome = penaltySession.history[i];
    let cls = "penalty-dot";
    let label = `${i + 1}-zarba`;
    if (outcome === "goal") {
      cls += " is-goal";
      label = `${i + 1}-zarba: Gol`;
    } else if (outcome === "save") {
      cls += " is-miss";
      label = `${i + 1}-zarba: Dobby qaytardi`;
    } else if (outcome === "miss") {
      cls += " is-out";
      label = `${i + 1}-zarba: Noaniq`;
    } else if (i === penaltySession.shot && !penaltySession.finished) {
      cls += " is-current";
    }
    html.push(`<span class="${cls}" title="${label}"></span>`);
  }
  dots.innerHTML = html.join("");
  const missesNote = penaltySession.misses > 0 ? ` • Noaniq: ${penaltySession.misses}` : "";
  $("penaltyScorePill").textContent = `Gol: ${penaltySession.goals} • Dobby: ${penaltySession.saves}${missesNote}`;
}

function hidePenaltyAimOverlay() {
  $("penaltyAimSvg").classList.add("hidden");
  $("penaltyPowerPill").classList.add("hidden");
  $("penaltyStage").classList.remove("is-aiming");
}

function resetPenaltyBallAndKeeper() {
  const keeper = $("dobbyKeeper");
  const ball = $("penaltyBall");
  const goalWrap = $("penaltyGoalWrap");

  keeper.className = "dobby-keeper is-idle";
  ball.className = "penalty-ball";
  ball.style.left = `${BALL_HOME_X_PCT}%`;
  ball.style.top = `${BALL_HOME_Y_PCT}%`;
  ball.style.transform = "translate(-50%, -50%) scale(1) rotate(0deg)";
  ball.style.opacity = "1";

  goalWrap.classList.remove("net-ripple");
  $("penaltyResultBanner").classList.add("hidden");
  hidePenaltyAimOverlay();
}

function resetPenaltySeries() {
  penaltySession.shot = 0;
  penaltySession.goals = 0;
  penaltySession.saves = 0;
  penaltySession.misses = 0;
  penaltySession.history = [];
  penaltySession.busy = false;
  penaltySession.finished = false;
  penaltySwipe.active = false;
  penaltySwipe.pointerId = null;

  resetPenaltyBallAndKeeper();
  $("penaltyFinishOverlay").classList.add("hidden");
  $("penaltySwipeGuide").classList.remove("hidden");
  $("penaltyTurnNote").textContent = "1-zarba (5 tadan): to‘pni ushlab darvoza tomon suring";
  renderPenaltyDots();
}

function computeSwipeAim(clientX, clientY) {
  const stage = $("penaltyStage");
  const rect = stage.getBoundingClientRect();
  const dx = clientX - penaltySwipe.startX;
  const upwardPx = penaltySwipe.startY - clientY;
  const dist = Math.hypot(dx, Math.max(0, upwardPx));
  const power = clampVal(dist / (rect.height * 0.44), 0, 1);

  // Surish burchagi va kuchi asosida darvozadagi aniq (x%, y%) nuqtani hisoblash
  const spreadX = (dx / (rect.width * 0.4)) * 45;
  const targetXPct = clampVal(BALL_HOME_X_PCT + spreadX, 3, 97);
  const targetYPct = clampVal(BALL_HOME_Y_PCT - power * 82, 3, 66);

  return { targetXPct, targetYPct, power, upwardPx, dx, rect };
}

function evaluateShotAgainstGoal(targetXPct, targetYPct, power) {
  const stageRect = $("penaltyStage").getBoundingClientRect();
  const goalRect = $("penaltyGoalWrap").getBoundingClientRect();

  // Darvoza ustunlari va to'sin ichki hududi (SVG chizig'iga mos)
  const padX = goalRect.width * 0.04;
  const padTop = goalRect.height * 0.085;
  const padBottom = goalRect.height * 0.04;

  const innerLeft = goalRect.left - stageRect.left + padX;
  const innerRight = goalRect.right - stageRect.left - padX;
  const innerTop = goalRect.top - stageRect.top + padTop;
  const innerBottom = goalRect.bottom - stageRect.top - padBottom;

  const pxX = (targetXPct / 100) * stageRect.width;
  const pxY = (targetYPct / 100) * stageRect.height;

  const tooWeak = power < 0.22;
  const insideGoal =
    !tooWeak &&
    pxX >= innerLeft &&
    pxX <= innerRight &&
    pxY >= innerTop &&
    pxY <= innerBottom;

  if (!insideGoal) {
    let reason = "Noaniq";
    if (tooWeak) reason = "Kuchsiz zarba";
    else if (pxY < innerTop) reason = "To‘sindan yuqori";
    else reason = "Darvozadan tashqari";
    return { insideGoal: false, zone: null, reason };
  }

  const relX = clampVal((pxX - innerLeft) / Math.max(1, innerRight - innerLeft), 0, 1);
  const relY = clampVal((pxY - innerTop) / Math.max(1, innerBottom - innerTop), 0, 1);

  let zone = "c";
  if (relX < 0.36) {
    zone = relY < 0.5 ? "tl" : "bl";
  } else if (relX > 0.64) {
    zone = relY < 0.5 ? "tr" : "br";
  } else if (relY < 0.32) {
    zone = relX < 0.5 ? "tl" : "tr";
  } else {
    zone = "c";
  }

  return { insideGoal: true, zone, relX, relY };
}

function updateAimVisuals(aim) {
  const aimSvg = $("penaltyAimSvg");
  const aimPath = $("penaltyAimPath");
  const aimRing = $("penaltyAimRing");
  const powerPill = $("penaltyPowerPill");
  const powerFill = $("penaltyPowerFill");
  const powerVal = $("penaltyPowerVal");

  if (aim.upwardPx < 14) {
    aimSvg.classList.add("hidden");
    powerPill.classList.add("hidden");
    return;
  }

  const ctrlX = BALL_HOME_X_PCT + (aim.targetXPct - BALL_HOME_X_PCT) * 0.48;
  const ctrlY = Math.min(BALL_HOME_Y_PCT, aim.targetYPct) - 7;
  aimPath.setAttribute(
    "d",
    `M ${BALL_HOME_X_PCT} ${BALL_HOME_Y_PCT} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${aim.targetXPct.toFixed(1)} ${aim.targetYPct.toFixed(1)}`
  );
  aimRing.setAttribute("cx", aim.targetXPct.toFixed(1));
  aimRing.setAttribute("cy", aim.targetYPct.toFixed(1));

  const check = evaluateShotAgainstGoal(aim.targetXPct, aim.targetYPct, aim.power);
  const strokeColor = check.insideGoal ? "#fef08a" : "#fb923c";
  aimPath.setAttribute("stroke", strokeColor);
  aimRing.setAttribute("stroke", strokeColor);
  aimRing.setAttribute("fill", check.insideGoal ? "rgba(250, 204, 21, 0.28)" : "rgba(251, 146, 60, 0.25)");

  aimSvg.classList.remove("hidden");
  powerPill.classList.remove("hidden");
  const pct = Math.round(aim.power * 100);
  powerFill.style.width = `${pct}%`;
  powerVal.textContent = `${pct}%`;

  // To'p surish yo'nalishiga mayin og'ib turadi
  const pullX = clampVal(aim.dx * 0.08, -14, 14);
  const pullY = clampVal(-aim.upwardPx * 0.06, -12, 8);
  const ball = $("penaltyBall");
  ball.style.transform = `translate(calc(-50% + ${pullX.toFixed(1)}px), calc(-50% + ${pullY.toFixed(1)}px)) scale(1.04) rotate(${(pullX * 2).toFixed(0)}deg)`;
}

function executeSwipeShot(targetXPct, targetYPct, power) {
  if (penaltySession.busy || penaltySession.finished) return;
  penaltySession.busy = true;
  $("penaltySwipeGuide").classList.add("hidden");
  hidePenaltyAimOverlay();

  const keeper = $("dobbyKeeper");
  const ball = $("penaltyBall");
  const goalWrap = $("penaltyGoalWrap");
  const banner = $("penaltyResultBanner");

  const shotInfo = evaluateShotAgainstGoal(targetXPct, targetYPct, power);

  // Dobby darvozabon harakati
  let dobbyZone = PENALTY_ZONES[Math.floor(Math.random() * PENALTY_ZONES.length)];
  if (shotInfo.insideGoal) {
    // Dobby ~30% ehtimol bilan aniq zonani topadi, aks holda boshqa burchakka sakraydi
    if (Math.random() <= 0.3) {
      dobbyZone = shotInfo.zone;
    } else {
      const others = PENALTY_ZONES.filter((z) => z !== shotInfo.zone);
      dobbyZone = others[Math.floor(Math.random() * others.length)];
    }
  } else {
    dobbyZone = targetXPct < 50 ? "tl" : "tr";
  }

  const isSaved = shotInfo.insideGoal && dobbyZone === shotInfo.zone;
  const isGoal = shotInfo.insideGoal && !isSaved;

  // To'pning aylanish va chuqurlik masshtabi (spin + scale)
  const spinDeg = (targetXPct >= BALL_HOME_X_PCT ? 1 : -1) * Math.round(280 + power * 240);
  const landScale = power < 0.22 ? 0.78 : clampVal(0.68 - power * 0.16, 0.48, 0.66);
  const landX = power < 0.22 ? BALL_HOME_X_PCT + (targetXPct - BALL_HOME_X_PCT) * 0.55 : targetXPct;
  const landY = power < 0.22 ? 64 : targetYPct;

  keeper.className = `dobby-keeper dive-${dobbyZone}`;
  ball.className = "penalty-ball is-flying";
  // Keyingi kadrda aniq (x, y) ga silliq uchirish
  requestAnimationFrame(() => {
    ball.style.left = `${landX.toFixed(1)}%`;
    ball.style.top = `${landY.toFixed(1)}%`;
    ball.style.transform = `translate(-50%, -50%) scale(${landScale.toFixed(2)}) rotate(${spinDeg}deg)`;
    if (!shotInfo.insideGoal && power >= 0.22) {
      ball.style.opacity = "0.78";
    }
  });

  setTimeout(() => {
    penaltySession.shot += 1;
    if (isGoal) {
      penaltySession.goals += 1;
      penaltySession.history.push("goal");
      gameState.penaltyGoalsTotal += 1;
      goalWrap.classList.add("net-ripple");
      banner.textContent = "GOL! +50 GC";
      banner.className = "penalty-result-banner is-goal";
      awardGameCoins(50);
    } else if (isSaved) {
      penaltySession.saves += 1;
      penaltySession.history.push("save");
      banner.textContent = "QAYTARILDI!";
      banner.className = "penalty-result-banner is-saved";
      // To'p Dobby qo'lqopidan yon tomonga sakrab chiqadi
      ball.className = "penalty-ball is-rebound";
      const deflectX = clampVal(landX + (landX < 50 ? -14 : 14), 8, 92);
      const deflectY = clampVal(landY + 24, 34, 78);
      ball.style.left = `${deflectX.toFixed(1)}%`;
      ball.style.top = `${deflectY.toFixed(1)}%`;
      ball.style.transform = `translate(-50%, -50%) scale(0.72) rotate(${-spinDeg * 0.6}deg)`;
    } else {
      penaltySession.misses += 1;
      penaltySession.history.push("miss");
      banner.textContent = `NOANIQ ZARBA! (${shotInfo.reason})`;
      banner.className = "penalty-result-banner is-miss";
    }
    renderPenaltyDots();
  }, 480);

  setTimeout(() => {
    if (penaltySession.shot >= 5) {
      penaltySession.finished = true;
      penaltySession.busy = false;
      const won = penaltySession.goals >= 3;
      if (won) {
        gameState.penaltyWinsTotal += 1;
        awardGameCoins(150, "Penaltilar seriyasi g‘alabasi: +150 GC bonus!");
        $("penaltyFinishBadge").textContent = "G‘alaba • +150 GC Bonus";
        $("penaltyFinishTitle").textContent = "Dobbyni mag‘lub etdingiz!";
        $("penaltyFinishDesc").textContent = `5 zarbadan ${penaltySession.goals} ta gol urdingiz (${penaltySession.goals * 50 + 150} GC jamg‘arildi).`;
        triggerRobotCelebrate(`Ajoyib seriya! ${penaltySession.goals}/5 gol va +150 GC g‘alaba bonusi!`);
      } else {
        $("penaltyFinishBadge").textContent = "Seriya yakunlandi";
        $("penaltyFinishTitle").textContent = "Dobby bu safar ustun keldi";
        $("penaltyFinishDesc").textContent = `5 zarbadan ${penaltySession.goals} ta gol urdingiz (${penaltySession.saves} qaytarish, ${penaltySession.misses} noaniq). Yana urinib ko‘ring!`;
      }
      $("penaltyTurnNote").textContent = `Seriya natijasi: ${penaltySession.goals} gol / ${penaltySession.saves} qaytarish`;
      $("penaltyResultBanner").classList.add("hidden");
      $("penaltyFinishOverlay").classList.remove("hidden");
    } else {
      resetPenaltyBallAndKeeper();
      penaltySession.busy = false;
      $("penaltyTurnNote").textContent = `${penaltySession.shot + 1}-zarba (5 tadan): to‘pni darvoza tomon suring`;
      renderPenaltyDots();
    }
  }, 1280);
}

function initPenaltySwipeControls() {
  if (penaltySwipe.bound) return;
  const stage = $("penaltyStage");
  const ball = $("penaltyBall");
  if (!stage || !ball) return;
  penaltySwipe.bound = true;

  stage.addEventListener("pointerdown", (ev) => {
    if (penaltySession.busy || penaltySession.finished) return;
    if (ev.target.closest("#penaltyFinishOverlay")) return;

    const rect = stage.getBoundingClientRect();
    const localY = ev.clientY - rect.top;
    const touchedBall = Boolean(ev.target.closest("#penaltyBall"));
    if (!touchedBall && localY < rect.height * 0.42) return;

    penaltySwipe.active = true;
    penaltySwipe.pointerId = ev.pointerId;
    penaltySwipe.startX = ev.clientX;
    penaltySwipe.startY = ev.clientY;
    penaltySwipe.power = 0;
    penaltySwipe.upwardPx = 0;

    stage.classList.add("is-aiming");
    ball.classList.add("is-dragging");
    $("penaltySwipeGuide").classList.add("hidden");

    try {
      stage.setPointerCapture(ev.pointerId);
    } catch {
      // Ba'zi muhitlarda setPointerCapture ixtiyoriy
    }
  });

  stage.addEventListener("pointermove", (ev) => {
    if (!penaltySwipe.active || ev.pointerId !== penaltySwipe.pointerId) return;
    const aim = computeSwipeAim(ev.clientX, ev.clientY);
    penaltySwipe.targetXPct = aim.targetXPct;
    penaltySwipe.targetYPct = aim.targetYPct;
    penaltySwipe.power = aim.power;
    penaltySwipe.upwardPx = aim.upwardPx;
    updateAimVisuals(aim);
  });

  const finishSwipe = (ev, cancelled = false) => {
    if (!penaltySwipe.active || ev.pointerId !== penaltySwipe.pointerId) return;
    penaltySwipe.active = false;
    penaltySwipe.pointerId = null;
    ball.classList.remove("is-dragging");
    hidePenaltyAimOverlay();

    try {
      if (stage.hasPointerCapture(ev.pointerId)) stage.releasePointerCapture(ev.pointerId);
    } catch {
      // jim davom etamiz
    }

    if (cancelled) {
      resetPenaltyBallAndKeeper();
      return;
    }

    const aim = computeSwipeAim(ev.clientX, ev.clientY);
    if (aim.upwardPx < 22) {
      ball.style.transform = "translate(-50%, -50%) scale(1) rotate(0deg)";
      $("penaltyTurnNote").textContent = `${penaltySession.shot + 1}-zarba: to‘pni yuqoriga darvoza tomon kuchliroq suring`;
      return;
    }

    executeSwipeShot(aim.targetXPct, aim.targetYPct, aim.power);
  };

  stage.addEventListener("pointerup", (ev) => finishSwipe(ev, false));
  stage.addEventListener("pointercancel", (ev) => finishSwipe(ev, true));

  // Klaviatura bilan o'ynovchilar uchun zaxira imkoniyat (Enter / Space)
  ball.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter" && ev.key !== " ") return;
    ev.preventDefault();
    if (penaltySession.busy || penaltySession.finished) return;
    const randX = 24 + Math.random() * 52;
    const randY = 18 + Math.random() * 28;
    executeSwipeShot(randX, randY, 0.72);
  });
}

/* --- Tur Hisobini Toping (Match Predictor) --- */
function reconcilePredictorBonuses() {
  let bonusEarned = 0;
  let hits = 0;
  matchesCache.forEach((m) => {
    const pred = gameState.predictions[String(m.id)];
    if (
      pred &&
      !pred.bonusAwarded &&
      m.status === "finished" &&
      Number(pred.home) === Number(m.home_score) &&
      Number(pred.away) === Number(m.away_score)
    ) {
      pred.bonusAwarded = true;
      bonusEarned += 200;
      hits += 1;
    }
  });
  if (bonusEarned > 0) {
    awardGameCoins(bonusEarned, `Aniq hisob bashorati (${hits} ta o‘yin): +${bonusEarned} GC bonus!`);
  }
}

function renderMatchPredictor() {
  const grid = $("predictorGrid");
  const predCount = Object.keys(gameState.predictions).length;
  $("predictorCountBadge").textContent = `${predCount} bashorat`;

  if (!matchesCache.length) {
    grid.innerHTML = `<div class="empty-cell">Bashorat uchun uchrashuvlar topilmadi</div>`;
    return;
  }

  const ordered = [
    ...matchesCache.filter((m) => m.status === "scheduled"),
    ...matchesCache.filter((m) => m.status === "finished"),
  ];

  grid.innerHTML = ordered
    .map((m) => {
      const homeName = getTeamName(m.home_team_id);
      const awayName = getTeamName(m.away_team_id);
      const saved = gameState.predictions[String(m.id)];
      const isFin = m.status === "finished";
      const hVal = saved ? saved.home : isFin ? m.home_score : 2;
      const aVal = saved ? saved.away : isFin ? m.away_score : 1;
      const isExactHit =
        Boolean(saved) &&
        isFin &&
        Number(saved.home) === Number(m.home_score) &&
        Number(saved.away) === Number(m.away_score);

      let footNote = "";
      let footCls = "pred-status-note";
      if (isExactHit) {
        footNote = "Aniq hisob topildi! +200 GC bonus berildi";
        footCls += " is-bonus";
      } else if (saved && isFin) {
        footNote = `Bashoratingiz: ${saved.home}-${saved.away} • Haqiqiy: ${m.home_score}-${m.away_score}`;
      } else if (saved) {
        footNote = `Saqlandi: ${saved.home}-${saved.away} (+75 GC olindi)`;
        footCls += " is-saved";
      } else if (isFin) {
        footNote = `Yakuniy natija: ${m.home_score}-${m.away_score}`;
      } else {
        footNote = "Taxmin kiriting (+75 GC)";
      }

      const controlsDisabled = isFin ? "disabled" : "";
      const actionBtn = isFin
        ? `<span class="count-pill">${isExactHit ? "+200 GC" : "Tugagan"}</span>`
        : `<button type="button" class="btn ${saved ? "btn-outline" : "btn-primary"} btn-xs" onclick="saveMatchPrediction(${m.id})">
            <span>${saved ? "Yangilash" : "Bashoratni saqlash"}</span>
          </button>`;

      return `
        <div class="predictor-match-card ${isExactHit ? "is-hit" : ""}" data-pred-match="${m.id}">
          <div class="pred-card-head">
            <span class="match-status ${isFin ? "is-finished" : ""}">
              ${isFin ? ICONS.checkCircle : '<span class="live-pulse-dot"></span>'}
              <span>${isFin ? "Tugagan" : "Rejalashtirilgan"}</span>
            </span>
            <span class="count-pill">${isFin ? `${m.home_score} : ${m.away_score}` : "Aniq hisob +200 GC"}</span>
          </div>

          <div class="pred-teams-row">
            <div class="pred-team">
              ${generateTeamCrestSVG(homeName, 32, m.home_team_id)}
              <span class="pred-team-name" title="${escapeHtml(homeName)}">${escapeHtml(homeName)}</span>
              <div class="pred-score-controls">
                <button type="button" class="pred-step-btn" ${controlsDisabled} onclick="stepPredictorScore(${m.id}, 'home', -1)">-</button>
                <input id="predHome_${m.id}" class="pred-score-val" type="number" min="0" max="9" value="${hVal}" ${controlsDisabled} aria-label="${escapeHtml(homeName)} gollari" />
                <button type="button" class="pred-step-btn" ${controlsDisabled} onclick="stepPredictorScore(${m.id}, 'home', 1)">+</button>
              </div>
            </div>

            <span class="pred-vs-mid">:</span>

            <div class="pred-team">
              ${generateTeamCrestSVG(awayName, 32, m.away_team_id)}
              <span class="pred-team-name" title="${escapeHtml(awayName)}">${escapeHtml(awayName)}</span>
              <div class="pred-score-controls">
                <button type="button" class="pred-step-btn" ${controlsDisabled} onclick="stepPredictorScore(${m.id}, 'away', -1)">-</button>
                <input id="predAway_${m.id}" class="pred-score-val" type="number" min="0" max="9" value="${aVal}" ${controlsDisabled} aria-label="${escapeHtml(awayName)} gollari" />
                <button type="button" class="pred-step-btn" ${controlsDisabled} onclick="stepPredictorScore(${m.id}, 'away', 1)">+</button>
              </div>
            </div>
          </div>

          <div class="pred-card-foot">
            <span class="${footCls}">${escapeHtml(footNote)}</span>
            ${actionBtn}
          </div>
        </div>
      `;
    })
    .join("");
}

window.stepPredictorScore = (matchId, side, delta) => {
  const el = $(side === "home" ? `predHome_${matchId}` : `predAway_${matchId}`);
  if (!el || el.disabled) return;
  const next = Math.max(0, Math.min(9, (Number(el.value) || 0) + delta));
  el.value = String(next);
};

window.saveMatchPrediction = (matchId) => {
  const hEl = $(`predHome_${matchId}`);
  const aEl = $(`predAway_${matchId}`);
  if (!hEl || !aEl) return;

  const home = Math.max(0, Math.min(9, Number(hEl.value) || 0));
  const away = Math.max(0, Math.min(9, Number(aEl.value) || 0));
  const key = String(matchId);
  const isFirstSave = !gameState.predictions[key];

  gameState.predictions[key] = {
    home,
    away,
    savedAt: new Date().toISOString(),
    bonusAwarded: Boolean(gameState.predictions[key]?.bonusAwarded),
  };
  saveGameState();

  if (isFirstSave) {
    awardGameCoins(75, `Bashorat saqlandi (${home}:${away}) — +75 GC qo‘shildi!`);
    triggerRobotCelebrate(`Ajoyib taxmin (${home}:${away})! +75 GC oldingiz, aniq chiqsa yana +200 GC kutmoqda!`);
  } else {
    showToast(`Bashoratingiz yangilandi: ${home}:${away}`);
  }
  renderMatchPredictor();
};

/* --- Muxlislar Podiumi (Top-3 Leaderboard) --- */
function renderLeaderboard() {
  const displayName =
    currentUser && currentUser.username !== "viewer" ? currentUser.username : "Muxlis";
  const entries = [
    ...BASE_FANS_LEADERBOARD.filter((f) => f.name.toLowerCase() !== displayName.toLowerCase()).map((f) => ({
      ...f,
      isMe: false,
    })),
    { name: displayName, coins: gameState.coins, isMe: true },
  ].sort((a, b) => (b.coins !== a.coins ? b.coins - a.coins : a.isMe ? -1 : 1));

  const myRank = entries.findIndex((e) => e.isMe) + 1;
  $("gameUserRankPill").textContent = `#${myRank} o‘rin`;

  const top3 = entries.slice(0, 3);
  const podiumOrder = [
    { item: top3[1], rank: 2 },
    { item: top3[0], rank: 1 },
    { item: top3[2], rank: 3 },
  ].filter((x) => Boolean(x.item));

  const crownSvg =
    '<svg class="icon podium-crown" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 18h20l-2-10-4.5 4L12 5l-3.5 7L4 8l-2 10z"/></svg>';

  $("podiumVisual").innerHTML = podiumOrder
    .map(({ item, rank }) => {
      const initials = item.name.slice(0, 2).toUpperCase();
      return `
        <div class="podium-col rank-${rank} ${item.isMe ? "is-me" : ""}">
          ${rank === 1 ? crownSvg : '<span style="height:20px"></span>'}
          <span class="podium-avatar">${escapeHtml(initials)}</span>
          <span class="podium-name" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}${item.isMe ? " (Siz)" : ""}</span>
          <span class="podium-coins">${item.coins} GC</span>
          <div class="podium-block">${rank}</div>
        </div>
      `;
    })
    .join("");

  const rest = entries.slice(3);
  $("leaderboardList").innerHTML = rest
    .map((item, idx) => {
      const rank = idx + 4;
      const tier = getTierInfo(item.coins);
      return `
        <li class="lb-row ${item.isMe ? "is-me" : ""}">
          <div class="lb-left">
            <span class="lb-rank">${rank}</span>
            <span class="lb-name">${escapeHtml(item.name)}</span>
            ${item.isMe ? '<span class="lb-me-pill">Siz</span>' : ""}
            <span class="lb-tier-mini">${tier.name}</span>
          </div>
          <span class="lb-coins">${item.coins} GC</span>
        </li>
      `;
    })
    .join("");
}

function renderFanZoneAll() {
  renderGameHud(true);
  renderDailyRewards();
  renderPenaltyDots();
  renderLeaderboard();
  renderMatchPredictor();
}

function updateAuthSwitchLine(mode) {
  const line = $("authSwitchLine");
  if (mode === "login") {
    line.classList.remove("hidden");
    line.innerHTML =
      '<span>Hisobingiz yo‘qmi?</span><button type="button" class="auth-switch-btn" data-auth-tab="register">Ro‘yxatdan o‘ting</button>';
  } else if (mode === "register") {
    line.classList.remove("hidden");
    line.innerHTML =
      '<span>Hisobingiz bormi?</span><button type="button" class="auth-switch-btn" data-auth-tab="login">Kirish</button>';
  } else {
    line.classList.add("hidden");
  }
}

function resetPasswordVisibility() {
  document.querySelectorAll("[data-toggle-pwd]").forEach((btn) => {
    const input = $(btn.getAttribute("data-toggle-pwd"));
    if (!input) return;
    input.type = "password";
    btn.classList.remove("is-visible");
    btn.setAttribute("aria-pressed", "false");
    btn.setAttribute("aria-label", "Parolni ko‘rsatish");
    const showIcon = btn.querySelector(".eye-icon-show");
    const hideIcon = btn.querySelector(".eye-icon-hide");
    if (showIcon) showIcon.classList.remove("hidden");
    if (hideIcon) hideIcon.classList.add("hidden");
  });
  ["loginCapsWarn", "regCapsWarn", "forgotCapsWarn"].forEach((id) => {
    const el = $(id);
    if (el) el.classList.add("hidden");
  });
  if (!$("regPassword").value) setPasswordDrawerOpen("reg", false);
  if (!$("forgotNewPassword").value) setPasswordDrawerOpen("forgot", false);
}

const WEAK_COMMON_PASSWORDS = new Set([
  "123456",
  "1234567",
  "12345678",
  "123456789",
  "1234567890",
  "password",
  "qwerty",
  "qwerty123",
  "111111",
  "000000",
  "abcdef",
  "parol123",
]);

function evaluatePasswordRules(pwd, username = "") {
  const val = String(pwd || "");
  const min6 = val.length >= 6;
  const len8 = val.length >= 8;
  const hasLower = /[a-z]/.test(val);
  const hasUpper = /[A-Z]/.test(val);
  const hasCase = hasLower && hasUpper;
  const hasNum = /\d/.test(val);
  const hasSym = /[^A-Za-z0-9\s]/.test(val);
  const numSym = hasNum && hasSym;
  const hasSpace = /\s/.test(val);
  const lowerVal = val.toLowerCase();
  const isCommon = WEAK_COMMON_PASSWORDS.has(lowerVal);
  const sameAsUser = Boolean(username && val && lowerVal === username.trim().toLowerCase());

  let level = 0;
  if (val.length > 0) {
    if (!min6 || hasSpace || isCommon || sameAsUser) {
      level = 1;
    } else {
      let score = 1;
      if (len8) score += 1;
      if (hasCase) score += 1;
      if (hasNum || hasSym) score += 1;
      if (!numSym && score === 4) score = 3;
      level = Math.min(4, Math.max(1, score));
    }
  }

  let warning = "";
  let isHardError = false;
  if (val.length > 0) {
    if (hasSpace) {
      warning = "Ogohlantirish: parolda bo‘sh joy (probel) ishlatish mumkin emas.";
      isHardError = true;
    } else if (!min6) {
      warning = "Parol juda qisqa: kamida 6 ta belgi kiriting.";
      isHardError = true;
    } else if (sameAsUser) {
      warning = "Ogohlantirish: parol foydalanuvchi nomi bilan bir xil bo‘lmasligi kerak.";
      isHardError = true;
    } else if (isCommon) {
      warning = "Ogohlantirish: bu parol juda oddiy va oson topiladi. Murakkabroq parol tanlang.";
      isHardError = true;
    } else if (!len8 || (!hasNum && !hasSym)) {
      warning = "Tavsiya: kuchliroq himoya uchun 8+ belgi, katta harf, raqam va maxsus belgi qo‘shing.";
    }
  }

  const labels = ["Kiritilmagan", "Zaif", "O‘rtacha", "Yaxshi", "Kuchli"];
  return {
    rules: { min6, len8, case: hasCase, numSym },
    level,
    label: labels[level],
    warning,
    isHardError,
  };
}

const pwdDrawerTimers = { reg: null, forgot: null };

function setPasswordDrawerOpen(prefix, isOpen) {
  clearTimeout(pwdDrawerTimers[prefix]);
  const drawer = $(`${prefix}PwdDrawer`);
  if (drawer) drawer.classList.toggle("is-open", isOpen);
}

function renderPasswordFeedback(prefix, pwd, username = "", options = {}) {
  const { forceOpen = false } = options;
  const res = evaluatePasswordRules(pwd, username);
  const labelEl = $(`${prefix}PwdStrengthLabel`);
  const meterEl = $(`${prefix}PwdMeter`);
  const listEl = $(`${prefix}PwdRulesList`);
  const warnEl = $(`${prefix}PwdWarn`);
  const inputEl = $(prefix === "reg" ? "regPassword" : "forgotNewPassword");

  labelEl.textContent = res.label;
  labelEl.className = `pwd-strength-label ${res.level ? `lvl-${res.level}` : ""}`;
  meterEl.className = `pwd-meter-bars ${res.level ? `lvl-${res.level}` : ""}`;

  if (inputEl) {
    inputEl.classList.toggle("is-pwd-error", Boolean(pwd && res.isHardError));
    inputEl.classList.toggle("is-pwd-ok", Boolean(pwd && !res.isHardError && res.level >= 2));
  }

  listEl.querySelectorAll("li[data-rule]").forEach((li) => {
    const ruleName = li.getAttribute("data-rule");
    const ok = Boolean(res.rules[ruleName]);
    li.classList.toggle("rule-ok", ok);
    li.classList.toggle("rule-fail", pwd.length > 0 && ruleName === "min6" && !ok);
  });

  if (res.warning) {
    warnEl.textContent = res.warning;
    warnEl.classList.toggle("is-danger", res.isHardError);
    warnEl.classList.remove("hidden");
  } else {
    warnEl.textContent = "";
    warnEl.classList.add("hidden");
  }

  if (!pwd) {
    setPasswordDrawerOpen(prefix, false);
  } else if (forceOpen) {
    setPasswordDrawerOpen(prefix, true);
  }

  return res;
}

function renderConfirmMatchHint(hintId, pwd, confirmPwd) {
  const hint = $(hintId);
  if (!confirmPwd) {
    hint.classList.add("hidden");
    return;
  }
  const matched = pwd === confirmPwd;
  hint.textContent = matched ? "Parollar mos keldi" : "Parollar mos kelmayapti";
  hint.className = `pwd-match-hint ${matched ? "is-match" : "is-mismatch"}`;
}

function switchAuthTab(tab, keepMessages = false) {
  if (!keepMessages) clearAuthError();
  resetPasswordVisibility();
  setPasswordDrawerOpen("reg", false);
  setPasswordDrawerOpen("forgot", false);

  if (tab === "forgot") {
    $("authTabs").classList.add("hidden");
    $("socialAuthBlock").classList.add("hidden");
    $("loginForm").classList.add("hidden");
    $("registerForm").classList.add("hidden");
    $("forgotPanel").classList.remove("hidden");
    $("forgotRequestForm").classList.remove("hidden");
    $("forgotResetForm").classList.add("hidden");
    $("forgotDemoCode").classList.add("hidden");
    $("authHeading").textContent = "Parolni tiklash";
    $("authSubheading").textContent = "Emailingizga 6 xonali tasdiqlash kodi yuboriladi";
    updateAuthSwitchLine("forgot");
    return;
  }

  const isLogin = tab === "login";
  $("authTabs").classList.remove("hidden");
  $("socialAuthBlock").classList.remove("hidden");
  $("forgotPanel").classList.add("hidden");
  $("authTabLogin").classList.toggle("active", isLogin);
  $("authTabRegister").classList.toggle("active", !isLogin);
  $("loginForm").classList.toggle("hidden", !isLogin);
  $("registerForm").classList.toggle("hidden", isLogin);
  $("authHeading").textContent = isLogin ? "Hisobga kirish" : "Ro‘yxatdan o‘tish";
  $("authSubheading").textContent = isLogin
    ? "Musobaqalar va jonli jadvalga kirish uchun tizimga kiring"
    : "Yangi GOALWARTS ID hisobini yarating";
  updateAuthSwitchLine(tab);
}

async function loadAuthConfig() {
  try {
    authConfig = await apiFetch("/auth/config");
  } catch {
    authConfig = { demo_mode: false, google_enabled: false, facebook_enabled: false, email_delivery: false };
  }
  $("demoAccountsWrap").classList.toggle("hidden", !authConfig.demo_mode);
}

async function refreshData() {
  await loadTeams();
  await Promise.all([loadTournaments(), loadNews()]);
}

async function performLogin(username, password) {
  clearAuthError();
  try {
    const body = new URLSearchParams({ username, password });
    const data = await apiFetch("/auth/login", { method: "POST", body });
    token = data.access_token;
    guestMode = false;
    localStorage.setItem("football_token", token);
    sessionStorage.removeItem("goalwarts_guest");
    await loadUser();
    enterAppShellAnimated();
    await refreshData();
    showToast(`Xush kelibsiz, ${currentUser ? currentUser.username : username}`);
    setTimeout(() => triggerRobotCelebrate("Xush kelibsiz! Bugungi jadvalni ko‘rib chiqamizmi?"), 650);
  } catch (err) {
    showAuthError(err.message);
  }
}

async function initApp() {
  runIntroSplash();
  await loadAuthConfig();

  // OAuth callback hash'ini tekshirish
  const hash = window.location.hash || "";
  if (hash.startsWith("#oauth_token=")) {
    const incomingToken = decodeURIComponent(hash.slice("#oauth_token=".length));
    window.history.replaceState(null, "", window.location.pathname);
    token = incomingToken;
    guestMode = false;
    localStorage.setItem("football_token", token);
    sessionStorage.removeItem("goalwarts_guest");
    const ok = await loadUser();
    if (ok) {
      enterAppShellAnimated();
      await refreshData();
      showToast(`Tizimga kirildi: ${currentUser.username}`);
      return;
    }
  } else if (hash.startsWith("#oauth_error=")) {
    const errMsg = decodeURIComponent(hash.slice("#oauth_error=".length));
    window.history.replaceState(null, "", window.location.pathname);
    showAuthScreen();
    showAuthError(errMsg);
    return;
  }

  const authenticated = await loadUser();
  if (authenticated || guestMode) {
    enterAppShellAnimated();
    await refreshData();
  } else {
    showAuthScreen();
  }
}

/* ==================== DOBBY RASMLARIDAGI OQ FONNI SHAFFOF QILISH ==================== */
function stripWhiteBackdropFromImage(imgEl, extraSeeds = []) {
  if (!imgEl || imgEl.dataset.bgCleaned === "1" || !imgEl.naturalWidth || !imgEl.naturalHeight) return;
  try {
    const maxH = 512;
    const scale = Math.min(1, maxH / imgEl.naturalHeight);
    const w = Math.max(1, Math.round(imgEl.naturalWidth * scale));
    const h = Math.max(1, Math.round(imgEl.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(imgEl, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    // Agar rasm allaqachon shaffof fonli PNG/WebP bo'lsa, o'zgartirmaymiz
    const cornerOffsets = [0, (w - 1) * 4, (h - 1) * w * 4, (w * h - 1) * 4];
    const hasAlphaCorners = cornerOffsets.some((off) => data[off + 3] < 25);
    if (hasAlphaCorners) {
      imgEl.dataset.bgCleaned = "1";
      return;
    }

    const isNearWhite = (off, thresh = 240, maxSpread = 16) => {
      const r = data[off];
      const g = data[off + 1];
      const b = data[off + 2];
      const hi = r > g ? (r > b ? r : b) : (g > b ? g : b);
      const lo = r < g ? (r < b ? r : b) : (g < b ? g : b);
      return lo >= thresh && hi - lo <= maxSpread;
    };

    const total = w * h;
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let qHead = 0;
    let qTail = 0;

    const enqueue = (idx, strict = false) => {
      if (visited[idx]) return;
      const off = idx * 4;
      if (!isNearWhite(off, strict ? 248 : 238, strict ? 10 : 18)) return;
      visited[idx] = 1;
      queue[qTail++] = idx;
    };

    // 4 chetdan boshlanadigan tashqi oq fonni BFS bilan tozalash (paypoq, ko'z va to'pga tegmaydi)
    for (let x = 0; x < w; x += 1) {
      enqueue(x);
      enqueue((h - 1) * w + x);
    }
    for (let y = 0; y < h; y += 1) {
      enqueue(y * w);
      enqueue(y * w + (w - 1));
    }

    // Qo'l va bel orasidagi yopiq oq bo'shliqlar uchun qo'shimcha xavfsiz nuqtalar
    extraSeeds.forEach(([xPct, yPct]) => {
      const sx = Math.max(0, Math.min(w - 1, Math.round(w * xPct)));
      const sy = Math.max(0, Math.min(h - 1, Math.round(h * yPct)));
      enqueue(sy * w + sx, true);
    });

    while (qHead < qTail) {
      const idx = queue[qHead++];
      const x = idx % w;
      const y = (idx - x) / w;
      if (x > 0) enqueue(idx - 1);
      if (x < w - 1) enqueue(idx + 1);
      if (y > 0) enqueue(idx - w);
      if (y < h - 1) enqueue(idx + w);
    }

    // Tashqi oq fon piksellarini to'liq shaffof qilish
    for (let i = 0; i < total; i += 1) {
      if (visited[i]) data[i * 4 + 3] = 0;
    }

    // Chegara (anti-aliasing) piksellaridagi oq hoshiyani yumshoq tozalash
    for (let y = 1; y < h - 1; y += 1) {
      for (let x = 1; x < w - 1; x += 1) {
        const idx = y * w + x;
        if (visited[idx]) continue;
        const touchesBg =
          visited[idx - 1] ||
          visited[idx + 1] ||
          visited[idx - w] ||
          visited[idx + w] ||
          visited[idx - w - 1] ||
          visited[idx - w + 1] ||
          visited[idx + w - 1] ||
          visited[idx + w + 1];
        if (!touchesBg) continue;
        const off = idx * 4;
        const r = data[off];
        const g = data[off + 1];
        const b = data[off + 2];
        const hi = Math.max(r, g, b);
        const lo = Math.min(r, g, b);
        if (lo >= 200 && hi - lo <= 26) {
          const lum = (r + g + b) / 3;
          const alphaFactor = Math.max(0, Math.min(1, (246 - lum) / 48));
          data[off + 3] = Math.round(alphaFactor * 255);
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    imgEl.dataset.bgCleaned = "1";
    imgEl.src = canvas.toDataURL("image/png");
  } catch {
    imgEl.dataset.bgCleaned = "1";
  }
}

function initDobbyTransparentSprites() {
  const sprites = [
    {
      id: "dobbyMascotImg",
      // Chap tirsak va bel orasidagi yopiq oq uchburchak bo'shliq nuqtalari
      extraSeeds: [
        [0.78, 0.43],
        [0.80, 0.45],
        [0.76, 0.46],
      ],
    },
    {
      id: "dobbyGkImg",
      extraSeeds: [],
    },
  ];

  sprites.forEach(({ id, extraSeeds }) => {
    const img = $(id);
    if (!img) return;
    const run = () => stripWhiteBackdropFromImage(img, extraSeeds);
    if (img.complete && img.naturalWidth > 0) {
      run();
    } else {
      img.addEventListener("load", run, { once: true });
    }
  });
}

/* ==================== HODISALAR ==================== */
initDobbyTransparentSprites();
window.addEventListener("resize", positionNavIndicator);
$("introSkipBtn").onclick = finishIntroSplash;

$("navCompetition").onclick = () => switchView("competition");
$("navTeams").onclick = () => switchView("teams");
$("navFanZone").onclick = () => switchView("fanZone");
$("navManageBtn").onclick = () => openManageModal("team");
$("brandHomeLink").onclick = (e) => {
  e.preventDefault();
  switchView("competition");
};

// Tezkor Qidiruv (Quick Search Modal + Ctrl+K)
$("openQuickSearchBtn").onclick = openQuickSearch;
$("closeQuickSearchBtn").onclick = closeQuickSearch;
$("quickSearchModal").addEventListener("click", (e) => {
  if (e.target === $("quickSearchModal")) closeQuickSearch();
});
$("quickSearchInput").addEventListener("input", renderQuickSearchResults);
$("quickSearchInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    const first = $("quickSearchResults").querySelector(".qs-item");
    if (first) first.click();
  }
});
$("quickSearchTabs").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-qs-cat]");
  if (!btn) return;
  quickSearchCat = btn.getAttribute("data-qs-cat");
  document.querySelectorAll("#quickSearchTabs .qs-filter-btn").forEach((b) => {
    b.classList.toggle("active", b === btn);
  });
  renderQuickSearchResults();
});
$("quickSearchResults").addEventListener("click", (e) => {
  const item = e.target.closest(".qs-item");
  if (!item) return;
  const act = item.getAttribute("data-qs-action");
  closeQuickSearch();
  if (act === "team") {
    openPitchModal(Number(item.getAttribute("data-team-id")));
  } else if (act === "player") {
    openPitchModal(Number(item.getAttribute("data-team-id")), Number(item.getAttribute("data-player-id")));
  } else if (act === "match") {
    openMatchPitchModal(Number(item.getAttribute("data-match-id")));
  }
});

// Fan Game-System hodisalari (Daily Reward + Swipe-to-Shoot Penaltilar)
$("claimDailyBtn").onclick = claimDailyReward;
initPenaltySwipeControls();
$("penaltyResetBtn").onclick = resetPenaltySeries;
$("penaltyRestartBarBtn").onclick = resetPenaltySeries;

$("openAuthBtn").onclick = () => {
  guestMode = false;
  sessionStorage.removeItem("goalwarts_guest");
  showAuthScreen();
};

$("continueGuestBtn").onclick = async () => {
  guestMode = true;
  sessionStorage.setItem("goalwarts_guest", "1");
  updateAuthUI();
  enterAppShellAnimated();
  await refreshData();
};

$("logoutBtn").onclick = () => {
  token = "";
  currentUser = null;
  guestMode = false;
  localStorage.removeItem("football_token");
  sessionStorage.removeItem("goalwarts_guest");
  updateAuthUI();
  showAuthScreen();
  showToast("Hisobdan chiqildi");
};

// Auth tablar va pastki almashtirish havolasi
$("authTabs").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-auth-tab]");
  if (btn) switchAuthTab(btn.getAttribute("data-auth-tab"));
});
$("authSwitchLine").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-auth-tab]");
  if (btn) switchAuthTab(btn.getAttribute("data-auth-tab"));
});

// Parolni ko'rsatish / yashirish (ko'zcha) tugmalari
document.querySelectorAll("[data-toggle-pwd]").forEach((btn) => {
  btn.addEventListener("mousedown", (e) => e.preventDefault());
  btn.addEventListener("click", () => {
    const input = $(btn.getAttribute("data-toggle-pwd"));
    if (!input) return;
    const makeVisible = input.type === "password";
    input.type = makeVisible ? "text" : "password";
    btn.classList.toggle("is-visible", makeVisible);
    btn.setAttribute("aria-pressed", makeVisible ? "true" : "false");
    btn.setAttribute("aria-label", makeVisible ? "Parolni yashirish" : "Parolni ko‘rsatish");
    const showIcon = btn.querySelector(".eye-icon-show");
    const hideIcon = btn.querySelector(".eye-icon-hide");
    if (showIcon) showIcon.classList.toggle("hidden", makeVisible);
    if (hideIcon) hideIcon.classList.toggle("hidden", !makeVisible);
    input.focus({ preventScroll: true });
  });
});

// Caps Lock ogohlantirishlari
[
  { inputs: ["loginPassword"], warnId: "loginCapsWarn" },
  { inputs: ["regPassword", "regPasswordConfirm"], warnId: "regCapsWarn" },
  { inputs: ["forgotNewPassword", "forgotNewPasswordConfirm"], warnId: "forgotCapsWarn" },
].forEach(({ inputs, warnId }) => {
  const warnEl = $(warnId);
  inputs.forEach((inputId) => {
    const inp = $(inputId);
    const checkCaps = (ev) => {
      if (ev.getModifierState) {
        warnEl.classList.toggle("hidden", !ev.getModifierState("CapsLock"));
      }
    };
    inp.addEventListener("keydown", checkCaps);
    inp.addEventListener("keyup", checkCaps);
    inp.addEventListener("blur", () => warnEl.classList.add("hidden"));
  });
});

// Jonli parol qoidalari (suzuvchi popover — sahifa balandligini o'zgartirmaydi va skroll chiqarmaydi)
function bindPasswordLiveDrawer(inputId, confirmId, hintId, prefix, getUsernameFn = () => "") {
  const inp = $(inputId);
  const conf = $(confirmId);

  inp.addEventListener("focus", () => {
    if (inp.value.length > 0) {
      renderPasswordFeedback(prefix, inp.value, getUsernameFn(), { forceOpen: true });
    }
  });

  inp.addEventListener("input", () => {
    renderPasswordFeedback(prefix, inp.value, getUsernameFn(), { forceOpen: inp.value.length > 0 });
    renderConfirmMatchHint(hintId, inp.value, conf.value);
  });

  inp.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      setPasswordDrawerOpen(prefix, false);
    }
  });

  inp.addEventListener("blur", () => {
    pwdDrawerTimers[prefix] = setTimeout(() => setPasswordDrawerOpen(prefix, false), 140);
  });

  conf.addEventListener("input", () => {
    renderConfirmMatchHint(hintId, inp.value, conf.value);
  });
}

bindPasswordLiveDrawer("regPassword", "regPasswordConfirm", "regConfirmHint", "reg", () => $("regUsername").value);
$("regUsername").addEventListener("input", () => {
  if ($("regPassword").value) {
    renderPasswordFeedback("reg", $("regPassword").value, $("regUsername").value, { forceOpen: true });
  }
});

bindPasswordLiveDrawer("forgotNewPassword", "forgotNewPasswordConfirm", "forgotConfirmHint", "forgot");

// Social OAuth tugmalari
$("googleLoginBtn").onclick = () => {
  if (authConfig.google_enabled) {
    window.location.href = `${API}/auth/oauth/google/start`;
  } else {
    showAuthError("Google orqali kirish hozircha sozlanmagan");
  }
};

$("facebookLoginBtn").onclick = () => {
  if (authConfig.facebook_enabled) {
    window.location.href = `${API}/auth/oauth/facebook/start`;
  } else {
    showAuthError("Facebook orqali kirish hozircha sozlanmagan");
  }
};

// Demo hisoblar (yig'iladigan)
$("demoToggleBtn").onclick = () => {
  $("demoButtonsList").classList.toggle("hidden");
};

document.querySelectorAll("[data-demo-user]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const u = btn.getAttribute("data-demo-user");
    const p = btn.getAttribute("data-demo-pass");
    $("loginUsername").value = u;
    $("loginPassword").value = p;
    performLogin(u, p);
  });
});

// Login / Register / Forgot Password formalari
$("loginForm").onsubmit = async (e) => {
  e.preventDefault();
  await performLogin($("loginUsername").value.trim(), $("loginPassword").value);
};

$("registerForm").onsubmit = async (e) => {
  e.preventDefault();
  clearAuthError();
  const username = $("regUsername").value.trim();
  const email = $("regEmail").value.trim();
  const password = $("regPassword").value;
  const confirmPwd = $("regPasswordConfirm").value;

  if (username.length < 3) {
    showAuthError("Foydalanuvchi nomi kamida 3 ta belgidan iborat bo‘lishi kerak");
    return;
  }

  const check = renderPasswordFeedback("reg", password, username, { forceOpen: true });
  if (check.isHardError) {
    $("regPassword").focus({ preventScroll: true });
    showAuthError(check.warning);
    return;
  }

  if (password !== confirmPwd) {
    showAuthError("Parollar bir-biriga mos kelmadi");
    return;
  }

  try {
    await apiFetch("/auth/register", {
      method: "POST",
      body: JSON.stringify({ username, email, password }),
    });
    $("registerForm").reset();
    renderPasswordFeedback("reg", "");
    $("regConfirmHint").classList.add("hidden");
    await performLogin(username, password);
  } catch (err) {
    showAuthError(err.message);
  }
};

$("forgotPasswordLink").onclick = () => switchAuthTab("forgot");
$("forgotBackBtn").onclick = () => switchAuthTab("login");

$("forgotRequestForm").onsubmit = async (e) => {
  e.preventDefault();
  clearAuthError();
  const email = $("forgotEmail").value.trim();
  try {
    const res = await apiFetch("/auth/password/forgot", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
    resetTicket = res.ticket;
    $("forgotRequestForm").classList.add("hidden");
    $("forgotResetForm").classList.remove("hidden");
    $("forgotInfo").textContent =
      res.delivery === "demo"
        ? `${email} uchun tasdiqlash kodi yaratildi (${res.expires_in_minutes} daqiqa amal qiladi).`
        : `${email} manziliga tasdiqlash kodi yuborildi (${res.expires_in_minutes} daqiqa amal qiladi).`;

    const demoBox = $("forgotDemoCode");
    if (res.delivery === "demo" && res.demo_code) {
      demoBox.innerHTML = `Demo rejim: tasdiqlash kodingiz <strong>${escapeHtml(res.demo_code)}</strong>`;
      demoBox.classList.remove("hidden");
    } else {
      demoBox.classList.add("hidden");
    }
  } catch (err) {
    showAuthError(err.message);
  }
};

$("forgotResetForm").onsubmit = async (e) => {
  e.preventDefault();
  clearAuthError();
  const code = $("forgotCode").value.trim();
  const newPwd = $("forgotNewPassword").value;
  const confirmPwd = $("forgotNewPasswordConfirm").value;

  const check = renderPasswordFeedback("forgot", newPwd, "", { forceOpen: true });
  if (check.isHardError) {
    showAuthError(check.warning);
    return;
  }

  if (newPwd !== confirmPwd) {
    showAuthError("Yangi parollar bir-biriga mos kelmadi");
    return;
  }

  try {
    const res = await apiFetch("/auth/password/reset", {
      method: "POST",
      body: JSON.stringify({
        ticket: resetTicket,
        code,
        new_password: newPwd,
      }),
    });
    resetTicket = "";
    $("forgotRequestForm").reset();
    $("forgotResetForm").reset();
    renderPasswordFeedback("forgot", "");
    $("forgotConfirmHint").classList.add("hidden");
    switchAuthTab("login", true);
    $("loginUsername").value = res.username || "";
    showAuthSuccess("Parol yangilandi. Yangi parol bilan kiring.");
  } catch (err) {
    showAuthError(err.message);
  }
};

// Robot va Yordamchi hodisalari
$("robotMascotBtn").onclick = () => {
  if (assistantOpen) closeAssistantPanel();
  else openAssistantPanel();
};

$("robotSpeechBubble").onclick = (e) => {
  if (e.target.closest("#dismissBubbleBtn")) return;
  openAssistantPanel();
};

$("dismissBubbleBtn").onclick = (e) => {
  e.stopPropagation();
  robotBubbleDismissed = true;
  hideRobotBubble();
};

$("closeAssistantBtn").onclick = closeAssistantPanel;

document.querySelectorAll(".assistant-chip").forEach((chip) => {
  chip.addEventListener("click", () => handleAssistantQuery(chip.getAttribute("data-ask")));
});

$("assistantForm").onsubmit = (e) => {
  e.preventDefault();
  const input = $("assistantInput");
  const text = input.value.trim();
  if (!text) return;
  input.value = "";
  handleAssistantQuery(text);
};

// 2D/2.5D Maydon hodisalari
$("view2dBtn").onclick = () => setPitchPerspective(false);
$("view3dBtn").onclick = () => setPitchPerspective(true);

$("toggleLinksBtn").onclick = () => {
  pitchState.showLinks = !pitchState.showLinks;
  $("toggleLinksBtn").classList.toggle("active-toggle", pitchState.showLinks);
  drawTacticalLinks();
};

$("resetPositionsBtn").onclick = () => {
  pitchState.nodes.forEach((n) => {
    n.x = n.defaultX;
    n.y = n.defaultY;
  });
  pitchState.isCustomized = false;
  $("resetPositionsBtn").classList.add("hidden");
  document.querySelectorAll("#pitchPlayersLayer .pitch-player").forEach((el) => {
    const node = pitchState.nodes.find((n) => n.key === el.dataset.key);
    if (node) {
      el.style.left = `${node.x.toFixed(1)}%`;
      el.style.top = `${node.y.toFixed(1)}%`;
    }
  });
  drawTacticalLinks();
  showToast("O‘yinchilar asl taktik sxemaga qaytarildi");
};

$("rosterTabHome").onclick = () => {
  pitchState.activeRosterSide = "home";
  $("rosterTabHome").classList.add("active");
  $("rosterTabAway").classList.remove("active");
  renderPitchBench();
  renderRosterTable();
};

$("rosterTabAway").onclick = () => {
  pitchState.activeRosterSide = "away";
  $("rosterTabAway").classList.add("active");
  $("rosterTabHome").classList.remove("active");
  renderPitchBench();
  renderRosterTable();
};

$("cancelSwapBtn").onclick = () => {
  clearSwapSelection();
  renderPitchPlayersLayer();
  renderPitchBench();
};

$("closePitchBtn").onclick = () => {
  clearSwapSelection();
  $("pitchModal").classList.add("hidden");
};
$("closeScoreBtn").onclick = () => $("scoreModal").classList.add("hidden");
$("closeManageBtn").onclick = () => $("manageModal").classList.add("hidden");
$("closeUsersBtn").onclick = () => $("usersModal").classList.add("hidden");

["pitchModal", "scoreModal", "manageModal", "usersModal"].forEach((id) => {
  $(id).addEventListener("click", (e) => {
    if (e.target === $(id)) $(id).classList.add("hidden");
  });
});

document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    if ($("authScreen").classList.contains("hidden")) {
      e.preventDefault();
      if ($("quickSearchModal").classList.contains("hidden")) openQuickSearch();
      else closeQuickSearch();
    }
    return;
  }
  if (e.key === "Escape") {
    if (!$("quickSearchModal").classList.contains("hidden")) {
      closeQuickSearch();
      return;
    }
    if (pitchState.swapStarterId || pitchState.swapSubId) {
      clearSwapSelection();
      renderPitchPlayersLayer();
      renderPitchBench();
      return;
    }
    ["pitchModal", "scoreModal", "manageModal", "usersModal"].forEach((id) =>
      $(id).classList.add("hidden")
    );
    if (assistantOpen) closeAssistantPanel();
  }
});

$("openUsersBtn").onclick = () => window.openUsersModal();
$("drawerOpenUsersBtn").onclick = () => {
  $("manageModal").classList.add("hidden");
  window.openUsersModal();
};

$("manageDrawerTabs").addEventListener("click", (e) => {
  const tabBtn = e.target.closest("[data-manage-tab]");
  if (tabBtn) openManageModal(tabBtn.getAttribute("data-manage-tab"));
});

$("playerStarterSwitch").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-starter-val]");
  if (!btn) return;
  setPlayerStarterChoice(btn.getAttribute("data-starter-val") === "true");
});

$("playerTeamSelect").addEventListener("change", () => {
  syncPlayerStarterDefaultForTeam(Number($("playerTeamSelect").value));
});

document.querySelectorAll("[data-open-manage]").forEach((btn) => {
  btn.addEventListener("click", () => openManageModal(btn.getAttribute("data-open-manage")));
});

$("pitchAddPlayerBtn").onclick = () => {
  $("pitchModal").classList.add("hidden");
  openManageModal("player", pitchState.teamId);
};

$("matchFilterGroup").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-filter]");
  if (!btn) return;
  activeMatchFilter = btn.getAttribute("data-filter");
  document.querySelectorAll("#matchFilterGroup .seg-btn").forEach((b) => {
    b.classList.toggle("active", b === btn);
  });
  renderMatches();
});

document.querySelectorAll("[data-step-target]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const input = $(btn.getAttribute("data-step-target"));
    const delta = Number(btn.getAttribute("data-step"));
    input.value = String(Math.max(0, Number(input.value || 0) + delta));
  });
});

$("scoreForm").onsubmit = async (e) => {
  e.preventDefault();
  const matchId = Number($("scoreMatchId").value);
  const homeScore = Number($("scoreHomeInput").value);
  const awayScore = Number($("scoreAwayInput").value);
  const homeName = $("scoreHomeName").textContent;
  const awayName = $("scoreAwayName").textContent;

  try {
    await apiFetch(`/matches/${matchId}/result`, {
      method: "PATCH",
      body: JSON.stringify({ home_score: homeScore, away_score: awayScore }),
    });
    lastUpdatedMatchId = matchId;
    $("scoreModal").classList.add("hidden");
    showToast(`Hisob yangilandi: ${homeName} ${homeScore} - ${awayScore} ${awayName}`);
    await refreshData();
    triggerRobotCelebrate(`Ajoyib natija! ${homeName} ${homeScore} - ${awayScore} ${awayName} — jadval yangilandi!`);
    setTimeout(() => {
      lastUpdatedMatchId = null;
    }, 1500);
  } catch (err) {
    showToast(err.message, true);
  }
};

$("teamForm").onsubmit = async (e) => {
  e.preventDefault();
  const teamName = $("teamName").value.trim();
  try {
    await apiFetch("/teams/", {
      method: "POST",
      body: JSON.stringify({ name: teamName, city: $("teamCity").value.trim() }),
    });
    $("teamName").value = "";
    $("manageModal").classList.add("hidden");
    showToast("Yangi jamoa qo‘shildi");
    await refreshData();
    triggerRobotCelebrate(`"${teamName}" klubi turnirga qo‘shildi!`);
  } catch (err) {
    showToast(err.message, true);
  }
};

$("tournamentForm").onsubmit = async (e) => {
  e.preventDefault();
  try {
    const created = await apiFetch("/tournaments/", {
      method: "POST",
      body: JSON.stringify({ name: $("tourName").value.trim(), season: $("tourSeason").value.trim() }),
    });
    $("tourName").value = "";
    $("manageModal").classList.add("hidden");
    showToast("Yangi turnir yaratildi");
    await refreshData();
    $("tournamentSelect").value = String(created.id);
    await loadStandingsAndMatches();
    triggerRobotCelebrate(`"${created.name}" turniri ochildi!`);
  } catch (err) {
    showToast(err.message, true);
  }
};

$("playerForm").onsubmit = async (e) => {
  e.preventDefault();
  const teamId = Number($("playerTeamSelect").value);
  const fullName = $("playerName").value.trim();
  try {
    const created = await apiFetch("/players/", {
      method: "POST",
      body: JSON.stringify({
        full_name: fullName,
        team_id: teamId,
        jersey_number: Number($("playerNumber").value),
        position: $("playerPos").value,
        is_starter: playerStarterChoice,
      }),
    });
    $("playerName").value = "";
    $("playerNumber").value = "";
    $("manageModal").classList.add("hidden");
    await refreshSquadSummaries();
    renderTeamsGrid();
    showToast(
      created.is_starter
        ? `${fullName} asosiy tarkibga qo‘shildi`
        : `${fullName} zaxira o‘rindig‘iga qo‘shildi`
    );
    triggerRobotCelebrate(
      created.is_starter
        ? `${fullName} 3D asosiy tarkibga tushdi!`
        : `${fullName} zaxira o‘rindig‘iga qo‘shildi!`
    );
    if (pitchState.mode === "team" && pitchState.teamId === teamId) {
      await openPitchModal(teamId);
    }
  } catch (err) {
    showToast(err.message, true);
  }
};

$("matchForm").onsubmit = async (e) => {
  e.preventDefault();
  const tourId = $("tournamentSelect").value;
  if (!tourId) {
    showToast("Avval turnir tanlang yoki yarating", true);
    return;
  }
  try {
    await apiFetch("/matches/", {
      method: "POST",
      body: JSON.stringify({
        tournament_id: Number(tourId),
        home_team_id: Number($("homeTeamSelect").value),
        away_team_id: Number($("awayTeamSelect").value),
      }),
    });
    $("manageModal").classList.add("hidden");
    showToast("Uchrashuv belgilandi");
    await refreshData();
    triggerRobotCelebrate("Yangi uchrashuv taqvimga kiritildi!");
  } catch (err) {
    showToast(err.message, true);
  }
};

$("tournamentSelect").onchange = loadStandingsAndMatches;
$("scoringSelect").onchange = loadStandingsAndMatches;
$("exportCsvBtn").onclick = exportStandingsCSV;
$("refreshNotifBtn").onclick = loadNews;

initApp();
