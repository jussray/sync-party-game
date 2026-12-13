import { predictionHit } from "./prediction-round.mjs";
// CHATGPT_SYNC_VISUAL_V1
// Surface-only prediction lens. Never mutates shared SYNC gameplay authority.

const STORAGE_KEY = "sync.chat.prediction.v2";
// Lifetime prediction read lives in localStorage so it survives sessions.
// The per-round store above stays session-scoped by design (PR #18): its
// keys are unique per room + round + deadline, and the isolation proofs pin
// that scope. Only the aggregate below crosses sessions — never a selection.
const LIFETIME_KEY = "sync.chat.prediction.lifetime.v1";
// Marks the game whose round 1 this surface has seen, so a later reload can
// scope the session prediction store to that game. Store keys are per room +
// round + deadline (PR #18), so without this a rematch in the same room would
// resurface the previous game's resolved entries after a reload.
const GAME_MARKER_KEY = "sync.chat.prediction.game.v1";
const visualState = {
  currentRoundKey: null,
  stage: "prediction",
  currentRoom: null,
  currentRound: null,
  matchKeys: new Set()
};

document.documentElement.dataset.visualCookie = "CHATGPT_SYNC_VISUAL_V1";

function readPredictions() {
  try { return JSON.parse(sessionStorage.getItem(STORAGE_KEY)) || {}; }
  catch { return {}; }
}

function writePredictions(value) {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value));
}

function readGameMarker() {
  try {
    const value = JSON.parse(sessionStorage.getItem(GAME_MARKER_KEY));
    if (!value || typeof value.room !== "string" || !Number.isInteger(value.deadline)) return null;
    return value;
  } catch { return null; }
}

function readLifetime() {
  try {
    const value = JSON.parse(localStorage.getItem(LIFETIME_KEY));
    if (!value || !Number.isInteger(value.resolved)) return { resolved: 0, hits: 0, streak: 0, bestStreak: 0 };
    return {
      resolved: value.resolved || 0,
      hits: value.hits || 0,
      streak: value.streak || 0,
      bestStreak: value.bestStreak || 0
    };
  } catch { return { resolved: 0, hits: 0, streak: 0, bestStreak: 0 }; }
}

// Called exactly once per resolved prediction: decorateReveal only invokes
// this on the stored entry's unresolved -> resolved transition, so re-renders
// and reloads can never double-count a round.
function recordLifetime(accurate) {
  try {
    const lifetime = readLifetime();
    lifetime.resolved += 1;
    if (accurate) {
      lifetime.hits += 1;
      lifetime.streak += 1;
      lifetime.bestStreak = Math.max(lifetime.bestStreak, lifetime.streak);
    } else {
      lifetime.streak = 0;
    }
    localStorage.setItem(LIFETIME_KEY, JSON.stringify(lifetime));
  } catch { /* localStorage unavailable: lifetime is a bonus, never a blocker */ }
}

function activeRoundKey() {
  return document.querySelector(".choices")?.dataset.roundKey || null;
}

function decorateHome() {
  const thread = document.querySelector(".thread");
  if (!thread || document.querySelector(".prompt") || document.querySelector(".room-code")) return;
  const articles = [...thread.querySelectorAll(":scope > .bubble")];
  if (articles.length < 2) return;

  thread.classList.add("chat-home-v1");
  const hero = articles[0];
  const action = articles[1];
  const heading = hero.querySelector("h1");
  const copy = hero.querySelector(".copy");
  const eyebrow = hero.querySelector(".eyebrow");

  if (heading && heading.dataset.chatVisual !== "1") {
    heading.innerHTML = `Predict the prompt.<br><strong>Read the room.</strong>`;
    heading.dataset.chatVisual = "1";
  }
  if (copy && copy.dataset.chatVisual !== "1") {
    copy.textContent = "Chat SYNC adds a local prediction lens before your real SYNC answer: guess what the room will choose, then make your own pick. Shared room authority stays unchanged.";
    copy.dataset.chatVisual = "1";
  }
  if (eyebrow && eyebrow.dataset.chatVisual !== "1") {
    eyebrow.textContent = "AI-HOSTED PREDICTION LENS";
    eyebrow.dataset.chatVisual = "1";
  }

  const actionHeading = action.querySelector("h2");
  if (actionHeading && actionHeading.dataset.chatVisual !== "1") {
    actionHeading.textContent = "Can you predict your people?";
    actionHeading.dataset.chatVisual = "1";
  }
  const local = action.querySelector(".local-only");
  if (local && local.dataset.chatVisual !== "1") {
    local.textContent = "Prediction is private to this Chat SYNC surface. The shared Durable Object still owns room state, timing, answers and scoring.";
    local.dataset.chatVisual = "1";
  }

  if (!action.querySelector(".ai-host-card")) {
    const host = document.createElement("div");
    host.className = "ai-host-card";
    host.setAttribute("aria-hidden", "true");
    host.innerHTML = `
      <img src="/chat/ai-host.svg" alt="" />
      <span class="ai-chip one">SAME PROMPT.<br>DIFFERENT MINDS.</span>
      <span class="ai-chip two">CAN YOU PREDICT<br>THE ROOM?</span>
      <span class="ai-chip three">AI HOST ONLINE ✦</span>`;
    action.prepend(host);
  }
}

function decorateChoosing() {
  const choices = document.querySelector(".choices");
  if (!choices) return;
  const key = activeRoundKey();
  if (!key) return;
  const store = readPredictions();
  const saved = store[key];

  if (visualState.currentRoundKey !== key) {
    const identity = /^room:([A-Z0-9]{4,8}):round:(\d+):deadline:(\d+)$/.exec(key);
    const room = new URLSearchParams(location.search).get("room")?.toUpperCase();
    if (!identity || identity[1] !== room) return;
    const round = Number(identity[2]);
    if (visualState.currentRoom !== room || (round === 1 && visualState.currentRound !== 1)) {
      visualState.matchKeys = new Set();
    }
    if (round === 1 && visualState.currentRound !== 1) {
      // First round of a (re)match: remember its deadline. Only round 1 may
      // move the marker — a reload mid-game must not re-scope it to a later
      // round, or earlier rounds' predictions would be lost on results.
      try { sessionStorage.setItem(GAME_MARKER_KEY, JSON.stringify({ room, deadline: Number(identity[3]) })); } catch {}
    }
    visualState.currentRoundKey = key;
    visualState.currentRoom = room;
    visualState.currentRound = round;
    visualState.stage = saved?.predictionIndex !== undefined ? "answer" : "prediction";
  }

  const bubble = choices.closest(".bubble");
  if (!bubble) return;

  let badge = bubble.querySelector(".chat-prediction-badge");
  if (!badge) {
    badge = document.createElement("div");
    badge.className = "chat-prediction-badge";
    badge.textContent = "✦ Prediction Lens";
    choices.before(badge);
  }

  let intro = bubble.querySelector(".prediction-intro");
  if (!intro) {
    intro = document.createElement("div");
    choices.before(intro);
  }

  if (visualState.stage === "prediction") {
    intro.className = "prediction-intro";
    const next = `<strong>FIRST:</strong> tap the answer you think the room will choose most. This guess stays on your device.`;
    if (intro.innerHTML !== next) intro.innerHTML = next;
    choices.dataset.predictionStage = "prediction";
  } else {
    intro.className = "prediction-intro prediction-locked";
    const predictedButton = choices.querySelectorAll(".choice")[saved?.predictionIndex];
    const label = predictedButton?.textContent?.trim() || "your prediction";
    const next = `<strong>Prediction locked:</strong> ${escapeLocal(label)}. Now make your own real SYNC pick.`;
    if (intro.innerHTML !== next) intro.innerHTML = next;
    choices.dataset.predictionStage = "answer";
  }

  // Two-tap stage indicator: step 1 is the private prediction, step 2 is the
  // real pick. Stage comes only from this device's own saved prediction and
  // this player's own rendered controls (disabled = own pick locked, per the
  // server's privacy-safe answered flag) — never from anyone else's state.
  let steps = bubble.querySelector(".prediction-steps");
  if (!steps) {
    steps = document.createElement("div");
    steps.className = "prediction-steps";
    steps.setAttribute("role", "list");
    steps.setAttribute("aria-label", "Pick progress");
    steps.innerHTML = `
      <span class="p-step" data-step="predict" role="listitem">1 · Predict</span>
      <span class="p-step-arrow" aria-hidden="true">→</span>
      <span class="p-step" data-step="pick" role="listitem">2 · Your pick</span>`;
    choices.before(steps);
  }
  const choiceButtons = [...choices.querySelectorAll(".choice")];
  const pickLocked = visualState.stage === "answer" && choiceButtons.length > 0 && choiceButtons.every((button) => button.disabled);
  const stageState = visualState.stage === "prediction" ? "predict" : pickLocked ? "locked" : "pick";
  if (steps.dataset.stageState !== stageState) {
    steps.dataset.stageState = stageState;
    const predictStep = steps.querySelector('[data-step="predict"]');
    const pickStep = steps.querySelector('[data-step="pick"]');
    const paint = (node, cls, text, current) => {
      if (node.className !== `p-step ${cls}`) node.className = `p-step ${cls}`;
      if (node.textContent !== text) node.textContent = text;
      if (current) node.setAttribute("aria-current", "step");
      else node.removeAttribute("aria-current");
    };
    if (stageState === "predict") {
      paint(predictStep, "active", "1 · Predict", true);
      paint(pickStep, "", "2 · Your pick", false);
    } else if (stageState === "pick") {
      paint(predictStep, "done", "✓ Predicted", false);
      paint(pickStep, "active", "2 · Your pick", true);
    } else {
      paint(predictStep, "done", "✓ Predicted", false);
      paint(pickStep, "done", "✓ Pick locked", false);
    }
  }
}

function escapeLocal(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
}

function capturePrediction(event) {
  const button = event.target.closest?.(".choice");
  const choices = button?.closest?.(".choices");
  if (!button || !choices || choices.dataset.predictionStage !== "prediction") return;

  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();

  const buttons = [...choices.querySelectorAll(".choice")];
  const index = buttons.indexOf(button);
  if (index < 0) return;
  const key = activeRoundKey();
  if (!key) return;

  const store = readPredictions();
  store[key] = {
    predictionIndex: index,
    label: button.textContent.trim(),
    recordedAt: Date.now()
  };
  writePredictions(store);
  visualState.matchKeys.add(key);
  visualState.stage = "answer";

  buttons.forEach((item) => item.classList.remove("prediction-picked"));
  button.classList.add("prediction-picked");
  decorateChoosing();
}

function decorateBars() {
  const rows = [...document.querySelectorAll(".result-row")];
  if (!rows.length) return;
  const counts = rows.map((row) => {
    const text = row.querySelector("strong")?.textContent || "0/0";
    return Number(text.split("/")[0]) || 0;
  });
  const total = counts.reduce((sum, n) => sum + n, 0);
  if (!total) return;
  const winningIndex = counts.indexOf(Math.max(...counts));
  const entries = Object.values(readPredictions());
  const latest = entries[entries.length - 1];
  rows.forEach((row, i) => {
    const share = Math.round((counts[i] / total) * 100);
    row.classList.add("has-bar");
    row.style.setProperty("--share", `${share}%`);
    row.classList.toggle("room-top", i === winningIndex);
    if (latest?.predictionIndex !== undefined) {
      row.classList.toggle("your-prediction", i === latest.predictionIndex);
    }
  });
}

function decorateReveal() {
  const rows = [...document.querySelectorAll(".result-row")];
  if (!rows.length) return;
  const bubble = rows[0].closest(".bubble");
  if (!bubble || bubble.querySelector(".prediction-result")) return;

  const grid = bubble.querySelector(".result-grid");
  const room = grid?.dataset.roomCode;
  const round = Number(grid?.dataset.roundNumber);
  if (!room || !Number.isInteger(round)) return;
  // Derive this round's prediction from the session-scoped store, not the
  // in-memory matchKeys set: a reload after the prediction tap but before
  // this reveal first renders wipes visualState, so the live-tap gate would
  // lose the round — its panel never renders and its lifetime count is never
  // recorded. Same derive-from-store direction as decorateResults. The game
  // marker (written at round 1) scopes the lookup to this game, so a rematch
  // never resurfaces the previous game's prediction for the same round; the
  // latest deadline wins, so a stale marker (joined mid-game) still picks
  // this game's entry. Without a marker (joined mid-game) every entry for
  // this room + round belongs to this game.
  const store = readPredictions();
  const marker = readGameMarker();
  const candidates = Object.keys(store)
    .map((candidate) => ({ key: candidate, identity: /^room:([A-Z0-9]{4,8}):round:(\d+):deadline:(\d+)$/.exec(candidate) }))
    .filter(({ identity }) => identity && identity[1] === room && Number(identity[2]) === round)
    .filter(({ identity }) => !marker || marker.room !== room || Number(identity[3]) >= marker.deadline)
    .sort((a, b) => Number(b.identity[3]) - Number(a.identity[3]));
  const key = candidates[0]?.key;
  if (!key) return;
  const prediction = store[key];
  if (!prediction || !Number.isInteger(prediction.predictionIndex)) return;

  const counts = rows.map((row) => {
    const text = row.querySelector("strong")?.textContent || "0/0";
    const count = Number(text.split("/")[0]) || 0;
    return count;
  });
  const winningIndex = counts.indexOf(Math.max(...counts));
  const accurate = predictionHit(counts, prediction.predictionIndex);
  const winningLabel = rows[accurate ? prediction.predictionIndex : winningIndex]?.querySelector("span")?.textContent?.trim() || "the room favorite";

  const panel = document.createElement("div");
  panel.className = `prediction-result ${accurate ? "good" : ""}`;
  panel.setAttribute("role", "status");
  panel.innerHTML = accurate
    ? `<strong>Prediction hit ✦</strong><span>You called it: ${escapeLocal(winningLabel)} was a top room answer.</span>`
    : `<strong>Prediction missed, room surprised you.</strong><span>You predicted ${escapeLocal(prediction.label)}. The room leaned ${escapeLocal(winningLabel)}.</span>`;
  rows[0].parentElement?.before(panel);

  if (store[key] && !store[key].resolved) {
    store[key].resolved = true;
    store[key].accurate = accurate;
    writePredictions(store);
    recordLifetime(accurate);
  }
}

function decorateResults() {
  const rankings = document.querySelector(".rankings");
  if (!rankings) return;
  const bubble = rankings.closest(".bubble");
  if (!bubble || bubble.querySelector(".prediction-result")) return;
  const room = rankings.dataset.roomCode;
  if (!room) return;
  const store = readPredictions();
  // After a reload the in-memory visualState is empty: currentRoom is only
  // set while a choosing screen is live and matchKeys only fills from live
  // prediction taps, so the panel used to return early here. Derive the
  // resolved set from the session-scoped prediction store instead; the game
  // marker (written at round 1) scopes it to this game, so a rematch never
  // resurfaces the previous game's predictions. Without a marker (joined
  // mid-game) every resolved entry for this room belongs to this game.
  const marker = readGameMarker();
  const values = Object.entries(store)
    .filter(([key, item]) => {
      if (!key.startsWith(`room:${room}:`) || !item?.resolved) return false;
      if (marker?.room === room) {
        const deadline = Number(key.split(":").at(-1));
        return Number.isInteger(deadline) && deadline >= marker.deadline;
      }
      return true;
    })
    .map(([, item]) => item);
  if (!values.length) return;
  const hits = values.filter((item) => item.accurate).length;
  const lifetime = readLifetime();
  const lifetimeLine = lifetime.resolved > 0
    ? `<span style="display:block;margin-top:4px">Lifetime on this device: ${lifetime.hits}/${lifetime.resolved} reads · best streak ${lifetime.bestStreak}</span>`
    : "";
  const panel = document.createElement("div");
  panel.className = "prediction-result";
  panel.innerHTML = `<strong>Your prediction read: ${hits}/${values.length}</strong><span>Surface-only prediction history. Shared SYNC scores above remain authoritative.</span>${lifetimeLine}`;
  rankings.before(panel);
}

function decorate() {
  decorateHome();
  decorateChoosing();
  decorateBars();
  decorateReveal();
  decorateResults();
}

document.addEventListener("click", capturePrediction, true);
const appRoot = document.querySelector("#chatApp");
const observer = new MutationObserver(() => requestAnimationFrame(decorate));
observer.observe(appRoot, { childList: true });
decorate();
