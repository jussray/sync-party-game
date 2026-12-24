import { mountAudio } from './audio.js';
const app = document.querySelector("#app");
const themeToggle = document.querySelector("#themeToggle");
const toast = document.querySelector("#toast");

let socket = null;
let roomState = null;
let serverOffset = 0;
let timerHandle = null;
let lastTickSecond = null;

const prefs = {
  theme: localStorage.getItem("sync.theme") || "dark"
};

const GROWTH_VISITOR_COOKIE = "sync_growth_vid";
const GROWTH_VISITOR_MAX_AGE = 60 * 60 * 24 * 90;

function growthId(prefix) {
  return `${prefix}_${crypto.randomUUID().replaceAll("-", "").slice(0, 20)}`;
}
function readCookie(name) {
  const prefix = `${name}=`;
  const part = document.cookie.split(";").map((item) => item.trim()).find((item) => item.startsWith(prefix));
  return part ? decodeURIComponent(part.slice(prefix.length)) : null;
}
function anonymousVisitorId() {
  let value = readCookie(GROWTH_VISITOR_COOKIE) || localStorage.getItem("sync.growth.visitor");
  if (!value) value = growthId("visitor");
  localStorage.setItem("sync.growth.visitor", value);
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${GROWTH_VISITOR_COOKIE}=${encodeURIComponent(value)}; Max-Age=${GROWTH_VISITOR_MAX_AGE}; Path=/; SameSite=Lax${secure}`;
  return value;
}
function anonymousSessionId() {
  let value = sessionStorage.getItem("sync.growth.session");
  if (!value) {
    value = growthId("session");
    sessionStorage.setItem("sync.growth.session", value);
  }
  return value;
}
function referrerHost() {
  if (!document.referrer) return null;
  try { return new URL(document.referrer).hostname || null; } catch { return null; }
}
function campaignContext() {
  const params = new URLSearchParams(location.search);
  const fresh = {
    campaign_id: params.get("utm_campaign") || params.get("campaign"),
    source: params.get("utm_source") || params.get("source"),
    medium: params.get("utm_medium") || params.get("medium"),
    content: params.get("utm_content") || params.get("content"),
    referrer_host: referrerHost()
  };
  const hasFresh = Object.values(fresh).some(Boolean);
  if (hasFresh) {
    sessionStorage.setItem("sync.growth.context", JSON.stringify(fresh));
    return fresh;
  }
  try {
    return JSON.parse(sessionStorage.getItem("sync.growth.context")) || fresh;
  } catch {
    return fresh;
  }
}
const growthSession = {
  visitor_id: anonymousVisitorId(),
  session_id: anonymousSessionId(),
  ...campaignContext()
};
function growthEnvelope() { return { ...growthSession }; }
function trackGrowth(event) {
  fetch("/api/growth/event", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ event, event_id: growthId("ge"), growth: growthEnvelope() })
  }).then((response) => response.text()).catch(() => {});
}

const sound = mountAudio();
setTheme(prefs.theme);
themeToggle.addEventListener("click", () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
let audioRoomKey = null;
let audioPhaseKey = null;
let audioChoiceLocked = false;

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem("sync.theme", theme);
  themeToggle.textContent = theme === "dark" ? "☀︎" : "☾";
}
function notify(message) {
  toast.textContent = message;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2200);
}
function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]));
}
function identity(code) {
  try { return JSON.parse(localStorage.getItem(`sync.room.${code}`)); } catch { return null; }
}
function saveIdentity(code, value) { localStorage.setItem(`sync.room.${code}`, JSON.stringify(value)); }
// Cross-session player memory: who you are (name + face) and your personal record.
// Presentation-layer only — never sent to the room or used by gameplay.
const PROFILE_KEY = "sync.profile";
function profile() {
  try { return JSON.parse(localStorage.getItem(PROFILE_KEY)); } catch { return null; }
}
function saveProfile(name, fallbackFaceIndex) {
  const current = profile() || {};
  const faceIndex = Number.isInteger(current.faceIndex) ? current.faceIndex : fallbackFaceIndex;
  localStorage.setItem(PROFILE_KEY, JSON.stringify({ name, faceIndex }));
}
const RECORD_KEY = "sync.record";
function record() {
  try { return JSON.parse(localStorage.getItem(RECORD_KEY)) || {}; } catch { return {}; }
}
function recordCardHtml() {
  const r = record();
  if (!r.games) return "";
  return `<div class="record-card"><span class="record-title">YOUR RECORD</span><span>Games <b>${r.games}</b></span><span>Wins <b>${r.wins || 0}</b></span><span>Best room sync <b>${r.bestSync || 0}%</b></span></div>`;
}
function noteGameResult(state, me, roomSync) {
  // Count each finished game exactly once. The guard value must stay stable for
  // the whole results phase: keying it by state.stateHash re-arms on EVERY
  // commit during results (a player leaving or rejoining mints a new hash), so
  // one finished game could be counted again and again. The finished game's own
  // signature — room, per-round sync history, final scores — cannot change once
  // the game is over. The id:score pairs are sorted before joining: publicState
  // orders players host-first, so a host transfer during results (the host
  // leaves, a guest is promoted) would otherwise reorder the signature and
  // mint a "new" finished game for the players still watching. localStorage
  // (not sessionStorage) so the guard also holds
  // across tabs and reloads of the results screen.
  const signature = [state.code, (state.syncHistory || []).join("."), state.players.map((player) => `${player.id}:${state.scores[player.id] || 0}`).sort().join(",")].join("|");
  const key = `sync.record.counted.${state.code}`;
  try {
    if (localStorage.getItem(key) === signature) return;
    localStorage.setItem(key, signature);
  } catch { return; }
  const r = record();
  const high = Math.max(...state.players.map((player) => state.scores[player.id] || 0));
  const mine = state.scores[me.playerId] || 0;
  const topScorers = state.players.filter((player) => (state.scores[player.id] || 0) === high).length;
  localStorage.setItem(RECORD_KEY, JSON.stringify({
    games: (r.games || 0) + 1,
    wins: (r.wins || 0) + (mine === high && high > 0 && topScorers === 1 ? 1 : 0),
    bestSync: Math.max(r.bestSync || 0, roomSync)
  }));
}
async function copyResultText(value) {
  if (navigator.clipboard?.writeText) {
    try { await navigator.clipboard.writeText(value); return; } catch { /* fall through to DOM copy */ }
  }
  const textarea = document.createElement("textarea");
  textarea.value = value;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.append(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  textarea.remove();
  if (!copied) throw new Error("Copy is unavailable in this browser.");
}
function closeSocket() {
  stopPendingPick();
  if (socket) { socket.onclose = null; socket.close(); socket = null; }
  clearInterval(timerHandle);
  timerHandle = null;
}
function choiceParts(choice) {
  const value = String(choice || "").trim();
  const firstSpace = value.indexOf(" ");
  if (firstSpace < 0) return { icon: "✦", label: value };
  return { icon: value.slice(0, firstSpace), label: value.slice(firstSpace + 1) };
}
function avatar(index, extra = "") {
  return `<span class="face face-${index % 4} ${extra}" aria-hidden="true"></span>`;
}
// Each new screen starts at the top, instantly. The founder home is tall, and with
// html { scroll-behavior: smooth } a leftover scroll offset kept the game screen moving.
let lastViewKey = null;
function snapToTop(key) {
  if (key === lastViewKey) return;
  lastViewKey = key;
  window.scrollTo({ top: 0, left: 0, behavior: "instant" });
}
function gameFrame(body, label = "LIVE MULTIPLAYER") {
  snapToTop(`game:${label}:${roomState?.phase || ""}:${roomState?.roundIndex ?? ""}`);
  app.innerHTML = `<section class="game-wrap"><div class="game-top"><span>✦ ${label}</span><button class="text-btn" id="exitGame" type="button">← HOME</button></div><div class="game-card" id="gameCard">${body}</div></section>`;
  document.querySelector("#exitGame")?.addEventListener("click", () => {
    closeSocket();
    history.pushState({}, "", "/");
    home();
  });
}
function home() {
  snapToTop("home");
  closeSocket(); roomState = null; sound.stopEffects(); sound.setPhase("home"); audioRoomKey = null; audioPhaseKey = null;
  const savedProfile = profile();
  app.innerHTML = `<section class="party-home founder-home"><div class="fl-hero"><div class="fl-title"><div class="game-logo" role="img" aria-label="Live Site SYNC: can you read the room before time runs out?">SYNC</div><div class="fl-people-strip" aria-hidden="true"></div><h1 class="fl-tagline">Think alike. Beat the clock.</h1><p class="fl-lede">Pick in private. Reveal together. Find out who’s in sync.</p>${savedProfile?.name ? `<p class="profile-greeting">Welcome back, <b>${escapeHtml(savedProfile.name)}</b> — the room missed you.</p>` : ""}<div class="hero-actions fl-actions"><button id="create" class="btn btn-primary" type="button">Create a game <span aria-hidden="true">→</span></button><button id="join" class="btn btn-secondary" type="button">Join a game <span aria-hidden="true">→</span></button></div><p class="fl-sub"><span>2–8 players</span><span>No login · No install</span></p><nav class="sync-info-links" aria-label="Explore SYNC"><a href="/modes/">Modes</a><a href="/features/">Features</a><a href="/how-it-works/">How it works</a><a href="/worlds/">Other SYNCs</a></nav></div></div><details id="game-details" class="simple-details"><summary>How SYNC works</summary><p class="simple-steps">Join → Pick → Reveal → Sync</p>${recordCardHtml()}<section class="fl-features" id="features" aria-label="Features"><div><span aria-hidden="true">👥</span><p><b>2 – 8 players</b><small>Friends. Anywhere.</small></p></div><div><span aria-hidden="true">⤨</span><p><b>Changing modes</b><small>A new twist every round</small></p></div><div><span aria-hidden="true">⚡</span><p><b>Pressure rounds</b><small>Fast. Fun. Unpredictable.</small></p></div><div><span aria-hidden="true">🏆</span><p><b>Big reveal</b><small>Same minds. Big moments.</small></p></div></section><section class="fl-board" id="how" aria-label="How a round looks (demo)"><div class="fl-board-top"><div class="fl-round"><span>Round 3 / 5</span><b class="fl-mode-pill">ODD ONE OUT</b><small>Be the only one to pick it.<br>One player picked differently.</small></div><div class="fl-clock" aria-label="Timer demo, 7 seconds"><strong>07</strong><small>PICK NOW</small></div><ol class="fl-steps" aria-label="Pick, lock, reveal"><li>Pick</li><li>Lock</li><li class="on">Reveal</li></ol></div><div class="fl-players" aria-hidden="true"><div class="fl-player"><b>Alex</b><span class="fl-face" style="background-image:url(/founder/live-face-0.webp)"></span><span class="fl-pick">🍕</span></div><div class="fl-player"><b>Mina</b><span class="fl-face" style="background-image:url(/founder/live-face-1.webp)"></span><span class="fl-pick">🍕</span></div><div class="fl-player"><b>Jace</b><span class="fl-face" style="background-image:url(/founder/live-face-2.webp)"></span><span class="fl-pick">🍕</span></div><div class="fl-player"><b>Riley</b><span class="fl-face" style="background-image:url(/founder/live-face-3.webp)"></span><span class="fl-pick">🍕</span></div><div class="fl-player"><b>Taylor</b><span class="fl-face" style="background-image:url(/founder/live-face-4.webp)"></span><span class="fl-pick">🍕</span></div><div class="fl-player fl-player--odd"><b>Noah</b><span class="fl-face" style="background-image:url(/founder/live-face-5.webp)"></span><span class="fl-pick">🍔</span></div><div class="fl-player"><b>Casey</b><span class="fl-face" style="background-image:url(/founder/live-face-6.webp)"></span><span class="fl-pick">🍕</span></div><div class="fl-player"><b>Jamie</b><span class="fl-face" style="background-image:url(/founder/live-face-7.webp)"></span><span class="fl-pick">🍕</span></div></div><div class="fl-reveal" aria-hidden="true"><b class="fl-reveal-word">Reveal!</b><div class="fl-reveal-row"><span class="">🍕</span><span class="">🍕</span><span class="">🍕</span><span class="">🍕</span><span class="odd">🍔</span><span class="">🍕</span><span class="">🍕</span></div><div class="fl-roomsync"><span>ROOM SYNC</span><strong>87%</strong><i><em style="width:87%"></em></i></div></div><p class="fl-demo-tag">Demo round · names are examples</p></section><section class="fl-modes" id="modes" aria-label="Game modes"><div class="fl-mode fl-mode--classic"><span class="fl-mode-icon" aria-hidden="true">👑</span><h3>Classic Sync</h3><p>Pick the same as the room.<br><span>Simple. Timeless. Always fun.</span></p></div><div class="fl-mode fl-mode--twin"><span class="fl-mode-icon" aria-hidden="true">∞</span><h3>Twin</h3><p>Match exactly one other player.<br><span>You're on the same wavelength?</span></p></div><div class="fl-mode fl-mode--odd"><span class="fl-mode-icon" aria-hidden="true">👥</span><h3>Odd One Out</h3><p>Be the only one to pick it.<br><span>Blend in or stand out?</span></p></div><div class="fl-mode fl-mode--reverse"><span class="fl-mode-icon" aria-hidden="true">⇄</span><h3>Reverse</h3><p>The smallest group wins.<br><span>Trust nothing.</span></p></div><div class="fl-mode fl-mode--perfect"><span class="fl-mode-icon" aria-hidden="true">◎</span><h3>Perfect Sync</h3><p>Everyone must match.<br><span>No mistakes. Legendary.</span></p></div></section><div class="fl-crowd" aria-hidden="true"><p>Different people<br>different minds<br><span>same thrill</span></p></div></details></section>`;
  document.querySelector("#create").addEventListener("click", () => setup(false));
  document.querySelector("#join").addEventListener("click", () => setup(true));
}
function setup(joining) {
  snapToTop(joining ? "join" : "create");
  closeSocket(); roomState = null; sound.stopEffects(); sound.setPhase("home"); audioRoomKey = null; audioPhaseKey = null;
  gameFrame(`<div class="center"><div class="setup-icon">${joining ? "🎮" : "✦"}</div><h1 class="screen-title">${joining ? "Join the party." : "Start something fun."}</h1><p class="little">${joining ? "Drop the room code your friend sent you." : "Create the room, send the code, then read the room."}</p></div>${joining ? `<form id="joinForm" class="setup-form"><div class="field"><label for="joinCode">ROOM CODE</label><input class="input code-input" id="joinCode" placeholder="ABCDE" maxlength="5" autocomplete="off" required /></div><div class="field"><label for="joinName">NICKNAME</label><div class="name-input">${avatar(1)}<input class="input" id="joinName" placeholder="Your friends know you as…" maxlength="18" autocomplete="nickname" required /></div></div><button class="btn btn-primary wide" type="submit">JOIN A GAME →</button><p class="little center">Room codes are five characters.</p></form>` : `<form id="createForm" class="setup-form"><div class="field"><label for="createName">YOUR NICKNAME</label><div class="name-input">${avatar(0)}<input class="input" id="createName" placeholder="Your friends know you as…" maxlength="18" autocomplete="nickname" required /></div></div><button class="btn btn-primary wide" type="submit">CREATE A GAME →</button><p class="little center">You’ll be the host. Share the code after the room opens.</p></form>`}`, joining ? "JOIN SYNC" : "HOST SYNC");
  const savedProfile = profile();
  if (savedProfile?.name) {
    const nameInput = document.querySelector(joining ? "#joinName" : "#createName");
    if (nameInput) nameInput.value = savedProfile.name;
  }
  if (Number.isInteger(savedProfile?.faceIndex)) {
    const face = document.querySelector(".name-input .face");
    if (face) face.className = `face face-${savedProfile.faceIndex % 4}`;
  }
  document.querySelector("#createForm")?.addEventListener("submit", createRoom);
  document.querySelector("#joinForm")?.addEventListener("submit", joinRoom);
}
async function createRoom(event) {
  event.preventDefault();
  trackGrowth("play_intent");
  sound.play("tap");
  const name = document.querySelector("#createName").value.trim();
  const response = await fetch("/api/rooms/create", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, growth: growthEnvelope() }) });
  const data = await response.json();
  if (!response.ok) return notify(data.error || "Could not create room");
  saveIdentity(data.code, { playerId: data.playerId, resumeToken: data.resumeToken, name });
  saveProfile(name, 0);
  history.pushState({}, "", `/?room=${data.code}`);
  connect(data.code);
}
async function joinRoom(event) {
  event.preventDefault();
  trackGrowth("play_intent");
  sound.play("tap");
  const code = document.querySelector("#joinCode").value.trim().toUpperCase();
  const name = document.querySelector("#joinName").value.trim();
  const response = await fetch(`/api/rooms/${encodeURIComponent(code)}/join`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, growth: growthEnvelope() }) });
  const data = await response.json();
  if (!response.ok) return notify(data.error || "Could not join room");
  saveIdentity(code, { playerId: data.playerId, resumeToken: data.resumeToken, name });
  saveProfile(name, 1);
  history.pushState({}, "", `/?room=${code}`);
  connect(code);
}
function connect(code) {
  closeSocket();
  const me = identity(code);
  if (!me) { notify("Enter through Create or Join first"); history.replaceState({}, "", "/"); return home(); }
  gameFrame(`<div class="center"><div class="setup-icon">✦</div><h1 class="screen-title">Connecting to ${escapeHtml(code)}…</h1><p class="little">Finding your people.</p></div>`, "CONNECTING");
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  socket = new WebSocket(`${protocol}//${location.host}/api/rooms/${code}/ws?playerId=${encodeURIComponent(me.playerId)}&token=${encodeURIComponent(me.resumeToken)}`);
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.type === "STATE") { serverOffset = message.serverTime - Date.now(); roomState = message.state; renderRoom(code, me); }
    if (message.type === "ERROR") {
      // "Choice already locked" means the server already holds my pick (an
      // earlier send landed) — the held retry has done its job; stop quietly.
      if (pendingPick && /already locked/i.test(message.error)) stopPendingPick();
      else notify(message.error);
    }
  };
  socket.onclose = () => setTimeout(() => { if (new URLSearchParams(location.search).get("room")?.toUpperCase() === code) connect(code); }, 900);
}
function send(type, payload = {}) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type, ...payload }));
}
// A pick counts only when the room state shows it. The click handler locks the
// UI optimistically, but send() is fire-and-forget: one lost frame or one
// rejected message used to eat the pick while the player sat "locked"
// (witnessed live: room ZFLMC round 1, 2026-11-28 — UI locked, no answer
// recorded server-side, round ended by timeout). Hold the pick and re-send it
// until the state reflects it, the round moves on, or the retry budget ends.
let pendingPick = null;
function stopPendingPick() {
  if (pendingPick) clearInterval(pendingPick.timer);
  pendingPick = null;
}
function submitPick(state, me, choiceIndex) {
  send("SUBMIT_CHOICE", { choiceIndex });
  stopPendingPick();
  const pick = { key: `${state.code}:${state.roundIndex}`, playerId: me.playerId, choiceIndex, attempts: 0, timer: null };
  pick.timer = setInterval(() => {
    const current = roomState;
    const reflected = current && Object.prototype.hasOwnProperty.call(current.answers, pick.playerId);
    if (!current || current.phase !== "choosing" || `${current.code}:${current.roundIndex}` !== pick.key || reflected || pick.attempts >= 20) {
      if (pendingPick === pick) stopPendingPick();
      return;
    }
    pick.attempts += 1;
    send("SUBMIT_CHOICE", { choiceIndex: pick.choiceIndex });
  }, 700);
  pendingPick = pick;
}
function renderRoom(code, me) {
  clearInterval(timerHandle); timerHandle = null;
  const state = roomState; if (!state) return;
  const fingerprint = document.querySelector("#fingerprint");
  if (fingerprint) { fingerprint.textContent = `room ${state.code} · seq ${state.seq} · #${state.stateHash}`; fingerprint.dataset.seq = state.seq; fingerprint.dataset.hash = state.stateHash; }
  const roundKey = `${code}:${state.deadline}:${state.roundIndex}`;
  const phaseKey = `${roundKey}:${state.phase}`;
  const locked = state.answers?.[me.playerId] === true;
  if (phaseKey !== audioPhaseKey) {
    sound.stopEffects();
    sound.setPhase(state.phase);
    if (audioPhaseKey !== null) {
      if (state.phase === "choosing") sound.play("round");
      if (state.phase === "locked") sound.play("lock");
      if (state.phase === "reveal") sound.play("reveal");
      if (state.phase === "results") sound.play("win");
    }
    lastTickSecond = null;
  }
  if (roundKey === audioRoomKey && state.phase === "choosing" && locked && !audioChoiceLocked) sound.play("lock");
  audioRoomKey = roundKey; audioPhaseKey = phaseKey; audioChoiceLocked = locked;
  const connectedCount = state.players.filter((player) => player.connected).length;
  if (state.phase === "lobby") {
    const players = state.players.map((player, index) => `<div class="lobby-player">${avatar(index)}<b>${escapeHtml(player.name)}</b><small>${player.id === state.hostId ? "Host 👑" : player.connected ? "Connected" : "Reconnecting"}</small></div>`).join("");
    const empty = Math.max(0, Math.min(2, 8 - state.players.length));
    gameFrame(`<div class="center"><p class="meta">ROOM</p><h1 class="room-code">${state.code}</h1><h2 class="lobby-title">SEND THIS CODE TO YOUR PEOPLE</h2><p class="little">Everyone can join from any phone or laptop.</p><div class="lobby-players">${players}${Array.from({ length: empty }, () => `<div class="lobby-player vacant"><span class="empty-avatar">Ｌ</span><small>Open spot</small></div>`).join("")}</div><p class="meta">${connectedCount} connected · ${state.players.length}/8 joined</p><div class="room-settings"><div><span>👥</span><p><small>FIRST MODE</small><b>Classic Sync</b></p></div><div><span>🏦</span><p><small>ROUNDS</small><b>${state.rounds}</b></p></div><div><span>⏑️</span><p><small>EACH PICK</small><b>15 seconds</b></p></div></div>${me.playerId === state.hostId ? `<button id="startBtn" class="btn btn-primary wide" ${connectedCount < 2 ? "disabled" : ""}>START GAME →</button>` : `<p class="little"><b>Waiting for the host…</b></p>`}<p class="little">Sound controls are in the top bar. Visual countdowns always carry the required timing.</p></div>`, "LIVE ROOM");
    document.querySelector("#startBtn")?.addEventListener("click", () => { sound.play("tap"); send("START_GAME"); }); return;
  }
  if (state.phase === "choosing") return renderChoosing(state, me);
  if (state.phase === "locked") return renderLocked(state);
  if (state.phase === "reveal") return renderReveal(state, me);
  if (state.phase === "results") return renderResults(state, me);
}
function progress(state) { return `<div class="round-progress" aria-label="Round ${state.roundIndex + 1} of ${state.rounds}">${Array.from({ length: state.rounds }, (_, index) => `<span class="${index <= state.roundIndex ? "on" : ""}"></span>`).join("")}</div>`; }
function modeCard(state) { return `<div class="mode-card"><span class="mode-label">${escapeHtml(state.mode?.label || "SYNC")}</span><span>${escapeHtml(state.mode?.instruction || "Read the room.")}</span></div>`; }
function renderChoosing(state, me) {
  const selected = Object.prototype.hasOwnProperty.call(state.answers, me.playerId);
  gameFrame(`<div class="timer-row"><span class="meta">Round ${state.roundIndex + 1} of ${state.rounds}</span><span id="timer" class="timer">15s</span></div>${progress(state)}<div class="time-track"><div id="timeFill" style="width:100%"></div></div>${modeCard(state)}<h1 class="prompt">${escapeHtml(state.prompt.text)}</h1><div class="choices">${state.prompt.choices.map((choice, index) => { const part = choiceParts(choice); return `<button class="choice" data-choice="${index}" ${selected ? "disabled" : ""}><span class="choice-icon">${escapeHtml(part.icon)}</span><span>${escapeHtml(part.label)}</span><span class="choice-check" aria-hidden="true">${state.answers[me.playerId] === index ? "✓" : ""}</span></button>`; }).join("")}</div><p class="lock-message" id="lock" role="status">${selected ? "✓ Choice locked. Waiting for everybody else." : "One pick. Keep it to yourself."}</p><p class="meta center" id="lockCount">${lockedCount(state)}</p>`, "LIVE MULTIPLAYER");
  document.querySelectorAll(".choice").forEach((button) => button.addEventListener("click", () => {
    if (selected) return;
    sound.play("tap"); document.querySelectorAll(".choice").forEach((item) => { item.disabled = true; }); button.classList.add("selected"); button.querySelector(".choice-check").textContent = "✓"; document.querySelector("#lock").textContent = "✓ Choice locked. Waiting for everybody else."; submitPick(state, me, Number(button.dataset.choice));
  }));
  updateTimer(state.deadline); timerHandle = setInterval(() => updateTimer(state.deadline), 150);
}
function lockedCount(state) {
  return `${Object.keys(state.answers).length}/${state.players.filter((player) => player.connected).length} locked in`;
}
// Server-authoritative LOCK beat: no more choices, answers still private, reveal follows from the room alarm.
function renderLocked(state) {
  const players = state.players.map((player) => `<span class="locked-player ${state.answers[player.id] ? "in" : ""}">${escapeHtml(player.name)}${state.answers[player.id] ? " 🔒" : " · no answer"}</span>`).join("");
  gameFrame(`${progress(state)}<div class="locked-stage center" role="status"><p class="meta">ROUND ${state.roundIndex + 1} · ${escapeHtml(state.mode?.label || "SYNC")}</p><h1 class="lock-title">LOCKED 🔒</h1><p class="little">Revealing…</p><div class="locked-players">${players}</div><p class="meta" id="lockCount">${lockedCount(state)}</p></div>`, "LOCKED");
}
function updateTimer(deadline) {
  const timer = document.querySelector("#timer"); if (!timer) return;
  const ms = Math.max(0, deadline - (Date.now() + serverOffset));
  const left = Math.max(0, Math.ceil(ms / 1000));
  timer.textContent = `${left}s`;
  const fill = document.querySelector("#timeFill");
  if (fill) fill.style.width = `${Math.min(100, (ms / 15000) * 100)}%`;
  const card = document.querySelector("#gameCard");
  if (left <= 5) { timer.classList.add("danger"); card?.classList.add("pressure"); if (left > 0 && lastTickSecond !== left) { sound.play(`tick-${left}`); lastTickSecond = left; } }
  else { timer.classList.remove("danger"); card?.classList.remove("pressure"); lastTickSecond = null; }
}
function syncLabel(percent) {
  if (percent === 100) return "PERFECT SYNC ✦";
  if (percent >= 80) return "LOCKED IN ⚡";
  if (percent >= 60) return "SAME WAVELENGTH";
  if (percent >= 40) return "GETTING THERE";
  return "SIGNAL LOST 📡";
}
function renderReveal(state, me) {
  const total = Math.max(1, state.lastResults?.totalAnswers || Object.keys(state.answers).length);
  const rows = state.prompt.choices.map((choice, index) => { const count = state.lastResults?.counts?.[index] || 0; const part = choiceParts(choice); return `<div class="answer-result"><span class="choice-icon">${escapeHtml(part.icon)}</span><span>${escapeHtml(part.label)}</span><div class="answer-bar"><i style="--fill:${(count / total) * 100}%"></i></div><b>${count}</b></div>`; }).join("");
  const won = state.lastResults?.winners?.includes(me.playerId);
  const mine = state.answers[me.playerId];
  const syncPercent = state.lastResults?.syncPercent || 0;
  gameFrame(`${progress(state)}<p class="meta center">ROUND ${state.roundIndex + 1} · ${escapeHtml(state.mode?.label || "SYNC")}</p><h1 class="screen-title center">Here’s what everyone chose!</h1><div class="sync-readout"><span>ROOM SYNC</span><strong>${syncPercent}%</strong><b>${syncLabel(syncPercent)}</b></div><div class="answer-results">${rows}</div><div class="your-result ${won ? "won" : ""}"><div><small>YOUR CHOICE</small><b>${mine === undefined ? "No pick this round" : escapeHtml(state.prompt.choices[mine])}</b><span>${won ? "You nailed this round." : "Read the room again."}</span></div><strong>${won ? "+3" : "0"} pts</strong></div>${me.playerId === state.hostId ? `<button id="nextBtn" class="btn btn-primary wide">${state.roundIndex + 1 >= state.rounds ? "SEE FINAL SCORES" : "NEXT ROUND"} →</button>` : `<p class="little center">Waiting for the host…</p>`}`, "LIVE REVEAL");
  document.querySelector("#nextBtn")?.addEventListener("click", () => { sound.play("tap"); send("NEXT_ROUND"); });
}
function renderResults(state, me) {
  const ranking = [...state.players].sort((a, b) => (state.scores[b.id] || 0) - (state.scores[a.id] || 0));
  const roomSync = state.syncHistory?.length ? Math.round(state.syncHistory.reduce((sum, value) => sum + value, 0) / state.syncHistory.length) : 0;
  const high = Math.max(...ranking.map((player) => state.scores[player.id] || 0));
  noteGameResult(state, me, roomSync);
  const leaders = ranking.filter((player) => (state.scores[player.id] || 0) === high);
  const headline = leaders.length > 1
    ? `IT'S A TIE ✦ ${leaders.map((player) => escapeHtml(player.name)).join(" & ")}`
    : `${escapeHtml(ranking[0]?.name || "Nobody")} wins!`;
  gameFrame(`<div class="celebration" aria-hidden="true">${Array.from({ length: 16 }, (_, index) => `<i style="--x:${index * 6.3}%;--r:${index * 37}deg;--d:${(index % 5) * .13}s;--color:${["#ffcc4d", "#ef3cbe", "#7296ff"][index % 3]}"></i>`).join("")}</div><div class="center"><div class="trophy" aria-hidden="true">🏆</div><p class="meta">GAME OVER · ROOM ${escapeHtml(state.code)}</p><h1 class="screen-title">${headline}</h1><div class="final-sync"><span>FINAL ROOM SYNC</span><strong>${roomSync}%</strong><b>${syncLabel(roomSync)}</b></div></div><div class="scoreboard">${ranking.map((player, index) => `<div class="rank-row ${(state.scores[player.id] || 0) === high ? "leader" : ""}"><span class="rank-number">${index + 1}</span>${avatar(index)}<span class="rank-name">${escapeHtml(player.name)}${player.id === me.playerId ? " <small>(you)</small>" : ""}${(state.scores[player.id] || 0) === high ? " ♛" : ""}</span><strong>${state.scores[player.id] || 0}</strong></div>`).join("")}</div>${recordCardHtml()}<section id="leaderboard" class="leaderboard" aria-labelledby="leaderboardTitle"><h2 id="leaderboardTitle" class="meta">SYNC LEADERBOARD · TOP ROOMS BY SIZE</h2><p class="little" id="leaderboardStatus" role="status">Loading the board…</p><ol class="leaderboard-list" id="leaderboardList"></ol></section><div class="actions" style="margin-top:22px">${me.playerId === state.hostId ? `<button id="rematchBtn" class="btn btn-primary">PLAY AGAIN ↻</button>` : ""}<button id="shareResultBtn" class="btn btn-secondary">SHARE RESULT</button><button id="homeBtn" class="btn btn-secondary">NEW ROOM</button></div>`, "FINAL SCORES");
  loadLeaderboard(roomSync, state.players.length);
  document.querySelector("#shareResultBtn")?.addEventListener("click", async () => {
    const url = new URL("/", location.origin);
    url.searchParams.set("room", state.code);
    const text = `We hit ${roomSync}% SYNC — beat that`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "SYNC Party result", text, url: url.toString() });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await copyResultText(`${text} ${url.toString()}`);
      notify("Result copied — go share it.");
    } catch {
      notify("Sharing is unavailable in this browser.");
    }
  });
  document.querySelector("#rematchBtn")?.addEventListener("click", () => send("REMATCH"));
  document.querySelector("#homeBtn").addEventListener("click", () => { closeSocket(); history.pushState({}, "", "/"); home(); });
}
// Public board: anonymous rooms only (sync %, players, rounds, day). No names or room codes.
// Ranked separately by room size (2, 3, 4+), so easy two-player rooms never bury bigger rooms.
const BOARD_BRACKETS = ["2", "3", "4+"];
const boardBracket = (players) => players >= 4 ? "4+" : String(players);
async function loadLeaderboard(roomSync, roomPlayers) {
  const status = document.querySelector("#leaderboardStatus");
  const list = document.querySelector("#leaderboardList");
  if (!status || !list) return;
  const mine = boardBracket(roomPlayers);
  try {
    const response = await fetch("/api/leaderboard", { headers: { accept: "application/json" } });
    if (!response.ok) throw new Error(String(response.status));
    const board = await response.json();
    if (!document.body.contains(list)) return;
    const boards = board.boards && typeof board.boards === "object" ? board.boards : {};
    list.innerHTML = BOARD_BRACKETS.map((key) => {
      const rows = (Array.isArray(boards[key]) ? boards[key] : []).slice(0, 3);
      const body = rows.length
        ? rows.map((entry) => `<li class="leaderboard-row"><span class="rank-number">${Number(entry.rank)}</span><strong>${Number(entry.sync)}%</strong><span>${Number(entry.players)} players · ${Number(entry.rounds)} rounds</span><small>${escapeHtml(String(entry.day))}</small></li>`).join("")
        : `<li class="leaderboard-empty">No rooms yet</li>`;
      return `<li class="leaderboard-board ${key === mine ? "yours" : ""}" data-bracket="${key}"><h3>${key} PLAYERS</h3><ol>${body}</ol></li>`;
    }).join("");
    const own = Array.isArray(boards[mine]) ? boards[mine] : [];
    const cutoff = own.length >= Number(board.size) ? Number(own[own.length - 1].sync) : null;
    status.textContent = cutoff === null
      ? `Your room synced ${roomSync}%. The ${mine}-player board isn't full yet. Real players who finish a game land on it.`
      : `Your room synced ${roomSync}%. The ${mine}-player top ${Number(board.size)} starts at ${cutoff}%.`;
  } catch {
    status.textContent = "The leaderboard is unavailable right now. Your game is unaffected.";
  }
}
addEventListener("popstate", route);
function route() { const code = new URLSearchParams(location.search).get("room")?.toUpperCase(); code ? connect(code) : home(); }
trackGrowth("landing_view");
route();
// Scroll reveal for the long-page sections (modes, how-it-works demo, SYNC worlds).
// The hidden start state (.reveal-init) is applied here, never by CSS defaults:
// with no JS, or with reduced motion, every section is simply visible.
const revealObserver = !matchMedia("(prefers-reduced-motion: reduce)").matches && "IntersectionObserver" in window
  ? new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) { entry.target.classList.add("revealed"); revealObserver.unobserve(entry.target); }
      }
    }, { threshold: 0.12 })
  : null;
function armReveal() {
  if (!revealObserver) return;
  document.querySelectorAll(".fl-modes, .fl-board, .sync-worlds").forEach((node) => {
    if (node.dataset.revealArmed) return;
    node.dataset.revealArmed = "1";
    node.classList.add("reveal-init");
    revealObserver.observe(node);
  });
}
new MutationObserver(armReveal).observe(document.body, { childList: true, subtree: true });
armReveal();