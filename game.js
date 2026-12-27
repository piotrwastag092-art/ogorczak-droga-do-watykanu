"use strict";

/*
  Ogórczak: Droga do Watykanu
  Przygodowa gra platformowa w czterech rozdziałach:
  1. Kurnik o świcie
  2. Supermarket i gęś-kontrolerka
  3. Pierogowy Księżyc i boss-indyk
  4. Watykan i pasterka
*/

const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");
const chapterEl = document.querySelector("#chapterName");
const heroEl = document.querySelector("#heroName");
const spoonsEl = document.querySelector("#spoons");
const eggsEl = document.querySelector("#eggs");
const livesEl = document.querySelector("#lives");
const progressBar = document.querySelector("#progressBar");
const captionEl = document.querySelector("#caption");
const overlay = document.querySelector("#overlay");
const overlayTitle = document.querySelector("#overlayTitle");
const overlayText = document.querySelector("#overlayText");
const startButton = document.querySelector("#startButton");
const newGameButton = document.querySelector("#newGameButton");

const W = canvas.width;
const H = canvas.height;
const SAVE_KEY = "ogorczak-droga-do-watykanu-save-v1";

const images = {
  ogorczak: loadImage("assets/ogorczak.png"),
  piotr: loadImage("assets/piotr.jpg"),
  marcin: loadImage("assets/marcin.jpg"),
};

function loadImage(src) {
  const image = new Image();
  image.src = src;
  image.addEventListener("load", () => draw(performance.now()));
  return image;
}

const HEROES = [
  {
    id: "ogorczak",
    name: "Ogórczak",
    ability: "Podwójny skok",
    color: "#7fb069",
    speed: 330,
    jump: 760,
  },
  {
    id: "piotr",
    name: "Piotr",
    ability: "Aura spokoju",
    color: "#8d99ae",
    speed: 315,
    jump: 720,
  },
  {
    id: "marcin",
    name: "Marcin",
    ability: "Paniczny sprint",
    color: "#2878ff",
    speed: 365,
    jump: 735,
  },
];

const P = (x, y, w, h = 28, type = "ground", extra = {}) => ({ x, y, w, h, type, ...extra });
const E = (x, y, kind, min, max, speed = 70) => ({
  x, y, kind, min, max, speed, dir: 1, w: kind === "turkey" ? 92 : 54,
  h: kind === "turkey" ? 92 : 54, alive: true, hp: kind === "turkey" ? 3 : 1,
  phase: Math.random() * Math.PI * 2, hurtTimer: 0,
});
const C = (x, y, kind) => ({ x, y, kind, taken: false, phase: Math.random() * Math.PI * 2 });

const CHAPTERS = [
  {
    name: "1. Kurnik o świcie",
    short: "1. Kurnik",
    theme: "farm",
    width: 3500,
    gravity: 1750,
    introTitle: "Rozdział 1: Kurnik o świcie",
    intro: "Ogórczak budzi się w kurniku z biletem tramwajowym w dziobie. Piotr twierdzi, że zna skrót do Watykanu. Marcin twierdzi, że to zdanie nigdy nie kończy się dobrze. Znajdź pierwszą Łyżkę Legendy i dotrzyj do lodówkowego tramwaju.",
    goalLabel: "Lodówkowy tramwaj",
    goalX: 3260,
    platforms: [
      P(-80, 470, 760, 90), P(760, 470, 620, 90), P(1480, 470, 720, 90),
      P(2310, 470, 560, 90), P(2960, 470, 620, 90),
      P(330, 372, 190), P(610, 292, 170), P(930, 360, 210), P(1240, 282, 180),
      P(1580, 356, 230), P(1900, 270, 190), P(2190, 350, 180), P(2480, 262, 210),
      P(2780, 348, 190), P(3030, 272, 180),
    ],
    springs: [{ x: 690, y: 442 }, { x: 2240, y: 442 }],
    spikes: [{ x: 1420, y: 438, w: 70 }, { x: 2895, y: 438, w: 70 }],
    enemies: [
      E(980, 416, "chicken", 900, 1280, 62),
      E(1760, 416, "chicken", 1640, 2050, 78),
      E(2580, 416, "duck", 2440, 2780, 88),
      E(3100, 416, "chicken", 3020, 3220, 70),
    ],
    pickups: [
      C(410, 325, "egg"), C(690, 245, "egg"), C(1025, 313, "egg"),
      C(1325, 235, "pierogi"), C(1690, 309, "egg"), C(1990, 223, "egg"),
      C(2565, 205, "spoon"), C(2870, 301, "egg"), C(3115, 225, "heart"),
    ],
    npcs: [
      { x: 520, y: 470, emoji: "🦆", name: "Kaczka-GPS", text: "Kaczka-GPS: „Przeliczam trasę… kurnik, supermarket, Księżyc, Watykan. To zupełny przypadek”." },
      { x: 2050, y: 470, emoji: "🐓", name: "Kogut", text: "Kogut: „Łyżka Legendy leży wysoko. Ogórczak skacze podwójnie, gdyby ktoś pytał”." },
    ],
    checkpoints: [120, 1510, 2380],
  },
  {
    name: "2. Supermarket",
    short: "2. Supermarket",
    theme: "market",
    width: 3900,
    gravity: 1750,
    introTitle: "Rozdział 2: Supermarket",
    intro: "Lodówkowy tramwaj zatrzymuje się w supermarkecie. Gęś-kontrolerka żąda biletu, którego Marcin oczywiście zgubił. Znajdź bilet, pokaż go gęsi i zdobądź drugą Łyżkę Legendy z najwyższej półki.",
    goalLabel: "Portal w lodówce",
    goalX: 3660,
    platforms: [
      P(-80, 470, 820, 90, "floor"), P(830, 470, 700, 90, "floor"),
      P(1620, 470, 760, 90, "floor"), P(2470, 470, 650, 90, "floor"),
      P(3210, 470, 770, 90, "floor"),
      P(260, 368, 260, 24, "shelf"), P(620, 282, 230, 24, "shelf"),
      P(980, 356, 280, 24, "shelf"), P(1370, 266, 240, 24, "shelf"),
      P(1740, 350, 280, 24, "shelf"), P(2130, 262, 230, 24, "shelf"),
      P(2520, 348, 260, 24, "shelf"), P(2890, 258, 240, 24, "shelf"),
      P(3260, 344, 260, 24, "shelf"),
      P(760, 390, 150, 22, "moving", { axis: "y", range: 58, speed: 1.25, phase: 0 }),
      P(2385, 390, 150, 22, "moving", { axis: "x", range: 72, speed: 1.05, phase: 2 }),
    ],
    springs: [{ x: 1570, y: 442 }, { x: 3160, y: 442 }],
    spikes: [{ x: 1545, y: 438, w: 80 }, { x: 3135, y: 438, w: 80 }],
    enemies: [
      E(1120, 416, "duck", 1010, 1420, 92),
      E(1880, 416, "chicken", 1760, 2180, 84),
      E(2760, 416, "duck", 2600, 3010, 105),
      E(3400, 416, "goose", 3300, 3580, 76),
    ],
    pickups: [
      C(390, 320, "egg"), C(735, 235, "egg"), C(1115, 308, "ticket"),
      C(1485, 219, "egg"), C(1875, 302, "pierogi"), C(2240, 215, "egg"),
      C(2645, 300, "egg"), C(3005, 205, "spoon"), C(3385, 296, "heart"),
    ],
    npcs: [
      { x: 470, y: 470, emoji: "🦆", name: "Kaczka-GPS", text: "Kaczka-GPS: „Bilet jest na półce z jajkami. Marcin, nie patrz tak na mnie”." },
      { x: 2320, y: 470, emoji: "🪿", name: "Gęś-kontrolerka", text: "Gęś-kontrolerka: „Bileciki do kontroli. Łyżka jest ważna do północy”." },
    ],
    gate: { x: 2385, y: 330, w: 34, h: 140, needs: "ticket", label: "GĘŚ-KONTROLERKA" },
    checkpoints: [120, 1660, 2540, 3260],
  },
  {
    name: "3. Pierogowy Księżyc",
    short: "3. Księżyc",
    theme: "moon",
    width: 3800,
    gravity: 1280,
    introTitle: "Rozdział 3: Pierogowy Księżyc",
    intro: "Portal w lodówce wyrzuca drużynę na Księżyc zrobiony z pierogów. Boss-indyk ukradł trzecią Łyżkę Legendy i żąda ziarna. Piotr nie ma ziarna. Marcin ma panikę. Ogórczak ma plan: skakać bossowi na głowę.",
    goalLabel: "Rakieta z lodówki",
    goalX: 3560,
    platforms: [
      P(-80, 470, 720, 90, "moon"), P(730, 470, 620, 90, "moon"),
      P(1440, 470, 680, 90, "moon"), P(2210, 470, 590, 90, "moon"),
      P(2880, 470, 1000, 90, "moon"),
      P(300, 360, 200, 26, "moon"), P(620, 258, 190, 26, "moon"),
      P(960, 344, 220, 26, "moon"), P(1320, 240, 200, 26, "moon"),
      P(1660, 338, 230, 26, "moon"), P(2020, 238, 200, 26, "moon"),
      P(2380, 332, 220, 26, "moon"), P(2720, 244, 190, 26, "moon"),
      P(3180, 330, 220, 26, "moon"),
      P(650, 392, 150, 22, "moving", { axis: "y", range: 72, speed: 1.35, phase: 1 }),
      P(2135, 392, 150, 22, "moving", { axis: "x", range: 66, speed: 1.2, phase: 3 }),
    ],
    springs: [{ x: 680, y: 442 }, { x: 1390, y: 442 }, { x: 2830, y: 442 }],
    spikes: [{ x: 1360, y: 438, w: 80 }, { x: 2140, y: 438, w: 70 }, { x: 2810, y: 438, w: 70 }],
    enemies: [
      E(1030, 416, "chicken", 920, 1280, 82),
      E(1810, 416, "duck", 1680, 2040, 96),
      E(2520, 416, "goose", 2380, 2720, 88),
    ],
    boss: E(3220, 378, "turkey", 2960, 3440, 118),
    pickups: [
      C(395, 312, "egg"), C(710, 210, "egg"), C(1065, 296, "pierogi"),
      C(1415, 192, "egg"), C(1770, 290, "egg"), C(2115, 190, "heart"),
      C(2485, 284, "egg"), C(2810, 196, "egg"),
    ],
    npcs: [
      { x: 560, y: 470, emoji: "🦆", name: "Kaczka-GPS", text: "Kaczka-GPS: „Grawitacja jest tu mniejsza. Panika Marcina niestety nie”." },
      { x: 2920, y: 470, emoji: "🦃", name: "Boss-indyk", text: "Boss-indyk: „Oddajcie ziarno!”. Piotr: „Nie mamy ziarna. Mamy łyżkę”." },
    ],
    checkpoints: [120, 1480, 2260, 2920],
  },
  {
    name: "4. Watykan",
    short: "4. Watykan",
    theme: "vatican",
    width: 3300,
    gravity: 1750,
    introTitle: "Rozdział 4: Watykan",
    intro: "Drużyna ląduje na Placu Świętego Piotra tuż przed pasterką. Z trzema Łyżkami Legendy mogą otworzyć drzwi bazyliki. Zostaje tylko jedno pytanie: dlaczego papież gdacze?",
    goalLabel: "Bazylika św. Piotra",
    goalX: 3020,
    platforms: [
      P(-80, 470, 900, 90, "marble"), P(910, 470, 720, 90, "marble"),
      P(1720, 470, 760, 90, "marble"), P(2570, 470, 810, 90, "marble"),
      P(330, 364, 220, 26, "marble"), P(700, 276, 210, 26, "marble"),
      P(1080, 352, 240, 26, "marble"), P(1460, 262, 220, 26, "marble"),
      P(1840, 348, 240, 26, "marble"), P(2220, 258, 220, 26, "marble"),
      P(2580, 348, 220, 26, "marble"),
      P(820, 392, 150, 22, "moving", { axis: "y", range: 54, speed: 1.15, phase: 0.5 }),
      P(2485, 392, 150, 22, "moving", { axis: "x", range: 58, speed: 1.0, phase: 2.4 }),
    ],
    springs: [{ x: 865, y: 442 }, { x: 2525, y: 442 }],
    spikes: [{ x: 845, y: 438, w: 70 }, { x: 2495, y: 438, w: 70 }],
    enemies: [
      E(1240, 416, "chicken", 1120, 1500, 86),
      E(2020, 416, "duck", 1880, 2280, 98),
      E(2760, 416, "goose", 2640, 2920, 82),
    ],
    pickups: [
      C(435, 316, "egg"), C(800, 228, "egg"), C(1195, 304, "pierogi"),
      C(1565, 214, "egg"), C(1955, 300, "egg"), C(2325, 210, "heart"),
      C(2685, 300, "egg"),
    ],
    npcs: [
      { x: 560, y: 470, emoji: "🦆", name: "Kaczka-GPS", text: "Kaczka-GPS: „Przystanek Watykan. Nadal zupełny przypadek”." },
      { x: 2860, y: 470, emoji: "🐔", name: "Papież-kura", text: "Z bazyliki dobiega uroczyste: „Ko ko ko”. Piotr kiwa głową: „Wiedziałem”." },
    ],
    checkpoints: [120, 1760, 2600],
  },
];

let state;
let keys = new Set();
let touch = { left: false, right: false };
let lastTime = 0;
let animationId = null;
let audioContext = null;
let soundOn = true;

function cloneChapter(index) {
  const chapter = structuredClone(CHAPTERS[index]);
  chapter.platforms = chapter.platforms.map((platform) => ({
    ...platform,
    baseX: platform.x,
    baseY: platform.y,
    dx: 0,
    dy: 0,
  }));
  return chapter;
}

function freshState(chapterIndex = 0, carry = {}) {
  const chapter = cloneChapter(chapterIndex);
  return {
    mode: "intro",
    chapterIndex,
    chapter,
    heroIndex: 0,
    lives: carry.lives ?? 3,
    eggs: carry.eggs ?? 0,
    spoons: carry.spoons ?? 0,
    hasTicket: false,
    bossDefeated: false,
    player: {
      x: 120, y: 386, w: 46, h: 84, vx: 0, vy: 0,
      facing: 1, grounded: false, jumps: 0, invulnerable: 0,
      dashTimer: 0, abilityCooldown: 0, freezeTimer: 0,
    },
    checkpoint: { x: 120, y: 386 },
    cameraX: 0,
    trail: [],
    particles: [],
    dialogueQueue: [],
    dialogueTimer: 0,
    seenNpcs: new Set(),
    shake: 0,
    time: 0,
    finished: false,
  };
}

function loadSave() {
  try {
    const save = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (save && Number.isInteger(save.chapterIndex) && save.chapterIndex > 0 && save.chapterIndex < CHAPTERS.length) return save;
  } catch (_) {
    // Zapis jest opcjonalny; gra działa też bez niego.
  }
  return null;
}

function saveProgress() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      chapterIndex: state.chapterIndex,
      eggs: state.eggs,
      spoons: state.spoons,
      lives: Math.max(1, state.lives),
    }));
  } catch (_) {
    // Brak zapisu nie blokuje gry.
  }
}

function clearSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch (_) {}
}

function showIntro(chapterIndex, carry = {}) {
  state = freshState(chapterIndex, carry);
  const chapter = state.chapter;
  overlay.hidden = false;
  overlay.querySelector(".overlay-kicker").textContent = chapter.name.toUpperCase();
  overlayTitle.textContent = chapter.introTitle;
  overlayText.textContent = chapter.intro;
  startButton.textContent = chapterIndex === 0 ? "▶ Wyrusz w drogę" : `▶ Rozpocznij: ${chapter.short}`;
  const save = loadSave();
  newGameButton.hidden = !(chapterIndex === 0 && save);
  if (save && chapterIndex === 0) {
    startButton.textContent = `▶ Kontynuuj: ${CHAPTERS[save.chapterIndex].short}`;
  }
  setCaption(dialogueForChapter(chapterIndex));
  updateHud();
  draw(performance.now());
}

function dialogueForChapter(index) {
  return [
    "Piotr: „Znam skrót”. Marcin: „To nie jest skrót”.",
    "Marcin: „Zgubiłem bilet”. Gęś: „Wiedziałam”.",
    "Ogórczak patrzy na Księżyc. Księżyc jest pierogiem.",
    "Piotr: „Wiedziałem”. Marcin: „NIE WIEDZIAŁEŚ!”.",
  ][index];
}

function startGame() {
  ensureAudio();
  if (state.mode === "intro" && state.chapterIndex === 0) {
    const save = loadSave();
    if (save) {
      showIntro(save.chapterIndex, save);
      return;
    }
  }
  if (state.mode === "gameover" || state.mode === "win") {
    clearSave();
    showIntro(0);
    return;
  }
  state.mode = "playing";
  overlay.hidden = true;
  saveProgress();
  lastTime = performance.now();
  cancelAnimationFrame(animationId);
  animationId = requestAnimationFrame(loop);
  beep(523, 0.08, "triangle");
  setTimeout(() => beep(784, 0.1, "triangle"), 80);
}

function newGame() {
  clearSave();
  showIntro(0);
}

function completeChapter() {
  const carry = { eggs: state.eggs, spoons: state.spoons, lives: state.lives };
  if (state.chapterIndex >= CHAPTERS.length - 1) {
    winGame();
    return;
  }
  const next = state.chapterIndex + 1;
  saveProgressFor(next, carry);
  showIntro(next, carry);
  fanfare();
}

function saveProgressFor(chapterIndex, carry) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ chapterIndex, ...carry }));
  } catch (_) {}
}

function winGame() {
  state.mode = "win";
  state.finished = true;
  clearSave();
  overlay.hidden = false;
  overlay.querySelector(".overlay-kicker").textContent = "PASTERKA · BAZYLIKA ŚW. PIOTRA";
  overlayTitle.textContent = "Papież był kurą 🐔";
  overlayText.textContent = `Ogórczak, Piotr i Marcin dotarli na pasterkę. Zebrane jajka: ${state.eggs}. Piotr: „Wiedziałem”. Marcin: „NIE WIEDZIAŁEŚ!”. Ogórczak gdacze razem z chórem drobiu.`;
  startButton.textContent = "↻ Zagraj od nowa";
  newGameButton.hidden = true;
  burst(state.player.x + 30, state.player.y, ["🪶", "✨", "🐔", "🥄"], 52);
  fanfare();
  draw(performance.now());
}

function gameOver() {
  state.mode = "gameover";
  overlay.hidden = false;
  overlay.querySelector(".overlay-kicker").textContent = state.chapter.name.toUpperCase();
  overlayTitle.textContent = "Drób przejął drogę";
  overlayText.textContent = "Drużyna musi odpocząć, zjeść pieroga i spróbować jeszcze raz. Ogórczak nie traci nadziei. Marcin traci ją regularnie, ale wraca.";
  startButton.textContent = "↻ Zacznij od początku";
  newGameButton.hidden = true;
  draw(performance.now());
}

function togglePause() {
  if (state.mode === "playing") {
    state.mode = "paused";
    overlay.hidden = false;
    overlay.querySelector(".overlay-kicker").textContent = "PAUZA";
    overlayTitle.textContent = "Przerwa na pieroga";
    overlayText.textContent = "Ogórczak czeka. Piotr medytuje. Marcin sprawdza, czy gęś nadal patrzy.";
    startButton.textContent = "▶ Jedziemy dalej";
    newGameButton.hidden = true;
  } else if (state.mode === "paused") {
    state.mode = "playing";
    overlay.hidden = true;
    lastTime = performance.now();
    animationId = requestAnimationFrame(loop);
  }
}

function hero() {
  return HEROES[state.heroIndex];
}

function switchHero() {
  if (state.mode !== "playing") return;
  state.heroIndex = (state.heroIndex + 1) % HEROES.length;
  const current = hero();
  queueDialogue(`${current.name}: ${current.ability}`);
  burst(state.player.x + 23, state.player.y + 20, ["✨"], 10);
  beep(740, 0.07, "triangle");
  updateHud();
}

function jump() {
  if (state.mode !== "playing") return;
  const player = state.player;
  const maxJumps = hero().id === "ogorczak" ? 2 : 1;
  if (player.grounded || player.jumps < maxJumps) {
    player.vy = -hero().jump;
    player.grounded = false;
    player.jumps += 1;
    burst(player.x + 23, player.y + player.h, ["💨"], 5);
    beep(player.jumps > 1 ? 920 : 620, 0.07, "sine");
  }
}

function useAbility() {
  if (state.mode !== "playing") return;
  const player = state.player;
  if (player.abilityCooldown > 0) return;
  const current = hero();
  if (current.id === "ogorczak") {
    jump();
    return;
  }
  if (current.id === "piotr") {
    player.freezeTimer = 3;
    player.abilityCooldown = 7;
    queueDialogue("Piotr: „Spokojnie”. Drób zamiera z wrażenia.");
    burst(player.x + 23, player.y + 35, ["❄️", "✨"], 22);
    beep(1180, 0.16, "sine");
  }
  if (current.id === "marcin") {
    player.dashTimer = 0.34;
    player.abilityCooldown = 2.4;
    player.vx = player.facing * 760;
    queueDialogue("Marcin: „AAAAA!” (to jest technika sprintu)");
    burst(player.x + 23, player.y + 55, ["💨", "⚡"], 16);
    beep(980, 0.1, "sawtooth", 0.035);
  }
}

function queueDialogue(text) {
  state.dialogueQueue.push(text);
  if (state.dialogueTimer <= 0) nextDialogue();
}

function nextDialogue() {
  const text = state.dialogueQueue.shift();
  if (!text) return;
  setCaption(text);
  state.dialogueTimer = 3.2;
}

function setCaption(text) {
  captionEl.textContent = text;
}

function update(dt) {
  state.time += dt;
  updateParticles(dt);
  if (state.mode !== "playing") return;

  const chapter = state.chapter;
  const player = state.player;
  player.invulnerable = Math.max(0, player.invulnerable - dt);
  player.abilityCooldown = Math.max(0, player.abilityCooldown - dt);
  player.freezeTimer = Math.max(0, player.freezeTimer - dt);
  player.dashTimer = Math.max(0, player.dashTimer - dt);
  state.shake = Math.max(0, state.shake - dt * 26);
  state.dialogueTimer = Math.max(0, state.dialogueTimer - dt);
  if (state.dialogueTimer <= 0 && state.dialogueQueue.length) nextDialogue();

  updateMovingPlatforms(dt);
  updatePlayer(dt);
  updateEnemies(dt);
  updatePickups();
  updateNpcs();
  updateCheckpoints();
  updateCamera(dt);
  updateHud();

  if (player.y > H + 180) hurtPlayer(true);
  if (player.x >= chapter.goalX) tryGoal();
}

function updateMovingPlatforms(dt) {
  for (const platform of state.chapter.platforms) {
    const oldX = platform.x;
    const oldY = platform.y;
    if (platform.type === "moving") {
      const offset = Math.sin(state.time * platform.speed + platform.phase) * platform.range;
      if (platform.axis === "x") platform.x = platform.baseX + offset;
      else platform.y = platform.baseY + offset;
    }
    platform.dx = platform.x - oldX;
    platform.dy = platform.y - oldY;
  }
}

function solids() {
  const list = [...state.chapter.platforms];
  const gate = state.chapter.gate;
  if (gate && !state.hasTicket) list.push(gate);
  return list;
}

function updatePlayer(dt) {
  const player = state.player;
  const left = keys.has("arrowleft") || keys.has("a") || touch.left;
  const right = keys.has("arrowright") || keys.has("d") || touch.right;
  const direction = (right ? 1 : 0) - (left ? 1 : 0);
  const maxSpeed = hero().speed * (player.dashTimer > 0 ? 2.15 : 1);

  if (direction !== 0) {
    player.facing = direction;
    player.vx += direction * 2400 * dt;
  } else {
    player.vx *= Math.pow(0.0001, dt);
    if (Math.abs(player.vx) < 4) player.vx = 0;
  }
  player.vx = Math.max(-maxSpeed, Math.min(maxSpeed, player.vx));
  player.vy += state.chapter.gravity * dt;
  player.vy = Math.min(player.vy, 980);

  moveAxis("x", player.vx * dt);
  const wasGrounded = player.grounded;
  player.grounded = false;
  moveAxis("y", player.vy * dt);
  if (player.grounded) player.jumps = 0;
  else if (wasGrounded && player.vy > 0) player.jumps = Math.max(player.jumps, 1);

  player.x = Math.max(0, Math.min(state.chapter.width - player.w, player.x));

  for (const spring of state.chapter.springs || []) {
    if (overlap(player, { x: spring.x, y: spring.y, w: 54, h: 28 }) && player.vy >= -80) {
      player.vy = -1080;
      player.jumps = 1;
      burst(spring.x + 27, spring.y, ["✨", "💨"], 10);
      beep(1040, 0.1, "triangle");
    }
  }

  for (const spike of state.chapter.spikes || []) {
    if (overlap(player, { x: spike.x, y: spike.y, w: spike.w, h: 32 })) hurtPlayer(false);
  }

  state.trail.unshift({ x: player.x, y: player.y, facing: player.facing });
  if (state.trail.length > 90) state.trail.pop();
}

function moveAxis(axis, amount) {
  const player = state.player;
  player[axis] += amount;
  for (const solid of solids()) {
    if (!overlap(player, solid)) continue;
    if (axis === "x") {
      if (amount > 0) player.x = solid.x - player.w;
      else if (amount < 0) player.x = solid.x + solid.w;
      player.vx = 0;
    } else {
      if (amount > 0) {
        player.y = solid.y - player.h;
        player.grounded = true;
        if (solid.type === "moving") {
          player.x += solid.dx;
          player.y += solid.dy;
        }
      } else if (amount < 0) {
        player.y = solid.y + solid.h;
      }
      player.vy = 0;
    }
  }
}

function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function updateEnemies(dt) {
  const enemies = [...state.chapter.enemies];
  if (state.chapter.boss && state.chapter.boss.alive) enemies.push(state.chapter.boss);
  const frozen = state.player.freezeTimer > 0;

  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    enemy.phase += dt * 8;
    enemy.hurtTimer = Math.max(0, enemy.hurtTimer - dt);
    if (!frozen) {
      const speed = enemy.speed * (enemy.kind === "turkey" && enemy.hp === 1 ? 1.45 : 1);
      enemy.x += enemy.dir * speed * dt;
      if (enemy.x < enemy.min) { enemy.x = enemy.min; enemy.dir = 1; }
      if (enemy.x > enemy.max) { enemy.x = enemy.max; enemy.dir = -1; }
    }

    if (!overlap(state.player, enemy)) continue;
    const stomping = state.player.vy > 120 && state.player.y + state.player.h - enemy.y < 34;
    if (stomping) {
      enemy.hp -= 1;
      enemy.hurtTimer = 0.45;
      state.player.vy = -720;
      state.player.jumps = 1;
      burst(enemy.x + enemy.w / 2, enemy.y + 12, ["🪶", "💥"], 16);
      if (enemy.hp <= 0) {
        enemy.alive = false;
        state.eggs += enemy.kind === "turkey" ? 10 : 2;
        if (enemy.kind === "turkey") {
          state.bossDefeated = true;
          state.spoons = Math.max(state.spoons, 3);
          queueDialogue("Boss-indyk: „Dobra, ziarno może poczekać”. Zdobyto trzecią Łyżkę Legendy!");
          burst(enemy.x + 46, enemy.y + 30, ["🥄", "✨", "🪶"], 36);
          fanfare();
        } else {
          queueDialogue("Drób pokonany. Ogórczak nie mruga.");
          cluck();
        }
      } else {
        queueDialogue(`Boss-indyk ma jeszcze ${enemy.hp} HP. Skacz mu na głowę!`);
        cluck();
      }
      updateHud();
    } else {
      hurtPlayer(false, enemy.x + enemy.w / 2);
    }
  }
}

function updatePickups() {
  for (const pickup of state.chapter.pickups) {
    if (pickup.taken) continue;
    const box = { x: pickup.x - 24, y: pickup.y - 24, w: 48, h: 48 };
    if (!overlap(state.player, box)) continue;
    pickup.taken = true;
    if (pickup.kind === "egg") {
      state.eggs += 1;
      queueDialogue("🥚 Jajko zebrane");
      beep(880, 0.07, "triangle");
    } else if (pickup.kind === "pierogi") {
      state.eggs += 5;
      queueDialogue("🥟 Pieróg księżycowy: +5 jajek");
      beep(990, 0.1, "triangle");
    } else if (pickup.kind === "heart") {
      state.lives = Math.min(5, state.lives + 1);
      queueDialogue("❤️ Dodatkowe życie");
      beep(1180, 0.12, "sine");
    } else if (pickup.kind === "ticket") {
      state.hasTicket = true;
      queueDialogue("🎟️ Znalazłeś bilet Marcina! Pokaż go gęsi-kontrolerce.");
      fanfare();
    } else if (pickup.kind === "spoon") {
      state.spoons = Math.min(3, state.spoons + 1);
      queueDialogue(`🥄 Łyżka Legendy ${state.spoons}/3 zdobyta!`);
      fanfare();
    }
    burst(pickup.x, pickup.y, ["✨", pickupEmoji(pickup.kind)], 12);
    updateHud();
  }
}

function pickupEmoji(kind) {
  return { egg: "🥚", pierogi: "🥟", heart: "❤️", ticket: "🎟️", spoon: "🥄" }[kind] || "✨";
}

function updateNpcs() {
  for (const npc of state.chapter.npcs || []) {
    if (state.seenNpcs.has(npc.name)) continue;
    if (Math.abs(state.player.x - npc.x) < 120) {
      state.seenNpcs.add(npc.name);
      queueDialogue(npc.text);
    }
  }
}

function updateCheckpoints() {
  for (const x of state.chapter.checkpoints || []) {
    if (state.player.x >= x && x > state.checkpoint.x) {
      state.checkpoint = { x, y: 386 };
      queueDialogue("🚩 Punkt kontrolny");
      beep(660, 0.08, "triangle");
    }
  }
}

function hurtPlayer(fell, sourceX = null) {
  const player = state.player;
  if (player.invulnerable > 0 && !fell) return;
  state.lives -= 1;
  state.shake = 14;
  burst(player.x + 23, player.y + 35, ["💥", "🪶"], 16);
  cluck();
  updateHud();
  if (state.lives <= 0) {
    gameOver();
    return;
  }
  if (fell) {
    player.x = state.checkpoint.x;
    player.y = state.checkpoint.y;
    player.vx = 0;
    player.vy = 0;
    player.invulnerable = 1.4;
    queueDialogue("Marcin: „Mówiłem, że to nie skrót!”");
  } else {
    player.invulnerable = 1.25;
    player.vy = -520;
    player.vx = sourceX !== null && player.x + player.w / 2 < sourceX ? -330 : 330;
    queueDialogue("Auć. Drób nie bierze jeńców.");
  }
}

function tryGoal() {
  const index = state.chapterIndex;
  if (index < 2 && state.spoons < index + 1) {
    queueDialogue("Brakuje Łyżki Legendy z tego rozdziału. Wróć i poszukaj wyżej.");
    state.player.x = state.chapter.goalX - 90;
    return;
  }
  if (index === 2 && !state.bossDefeated) {
    queueDialogue("Boss-indyk nadal ma trzecią Łyżkę Legendy.");
    state.player.x = state.chapter.goalX - 90;
    return;
  }
  if (index === 3 && state.spoons < 3) {
    queueDialogue("Drzwi bazyliki potrzebują trzech Łyżek Legendy.");
    state.player.x = state.chapter.goalX - 90;
    return;
  }
  completeChapter();
}

function updateCamera(dt) {
  const target = state.player.x - W * 0.38;
  const max = state.chapter.width - W;
  state.cameraX += (Math.max(0, Math.min(max, target)) - state.cameraX) * Math.min(1, dt * 6);
}

function updateHud() {
  chapterEl.textContent = state.chapter.short;
  heroEl.textContent = `${hero().name} · ${hero().ability}`;
  spoonsEl.textContent = `🥄 ${state.spoons}/3`;
  eggsEl.textContent = `🥚 ${state.eggs}`;
  livesEl.textContent = "❤️".repeat(Math.max(0, state.lives)) || "💀";
  progressBar.style.width = `${Math.min(100, (state.player.x / state.chapter.goalX) * 100)}%`;
}

function burst(x, y, symbols, count) {
  for (let i = 0; i < count; i += 1) {
    state.particles.push({
      x, y,
      vx: (Math.random() - 0.5) * 360,
      vy: -80 - Math.random() * 260,
      life: 0.65 + Math.random() * 0.8,
      symbol: symbols[Math.floor(Math.random() * symbols.length)],
      size: 17 + Math.random() * 25,
      rotation: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 9,
    });
  }
}

function updateParticles(dt) {
  for (const particle of state.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 300 * dt;
    particle.life -= dt;
    particle.rotation += particle.spin * dt;
  }
  state.particles = state.particles.filter((particle) => particle.life > 0);
}

function draw(time) {
  if (!state) return;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  if (state.shake > 0) ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  drawBackground(time);
  ctx.save();
  ctx.translate(-state.cameraX, 0);
  drawWorldDecor(time);
  drawPlatforms();
  drawSpringsAndSpikes(time);
  drawPickups(time);
  drawNpcs(time);
  drawGoal(time);
  drawEnemies(time);
  drawTeam(time);
  drawParticles();
  ctx.restore();
  drawVignette();
  if (state.player.freezeTimer > 0) {
    ctx.fillStyle = "rgba(160,225,255,0.13)";
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

function themeColors() {
  return {
    farm: ["#79c7e3", "#cdeac0", "#f7d774", "#4d7c4d"],
    market: ["#2b2d5c", "#5b4b8a", "#f2a65a", "#3d348b"],
    moon: ["#171735", "#3d348b", "#8d6e9f", "#d9c7e7"],
    vatican: ["#1d2a5c", "#6d597a", "#f2a65a", "#3d348b"],
  }[state.chapter.theme];
}

function drawBackground(time) {
  const colors = themeColors();
  const gradient = ctx.createLinearGradient(0, 0, 0, H);
  gradient.addColorStop(0, colors[0]);
  gradient.addColorStop(0.62, colors[1]);
  gradient.addColorStop(1, colors[2]);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "58px serif";
  ctx.fillText(state.chapter.theme === "farm" ? "☀️" : "🌕", 858, 72);

  if (state.chapter.theme !== "farm") {
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    for (let i = 0; i < 70; i += 1) {
      const x = (i * 137 - state.cameraX * 0.08) % W;
      const y = 24 + ((i * 61) % 210);
      ctx.globalAlpha = 0.35 + ((i * 17) % 60) / 100;
      ctx.fillRect((x + W) % W, y, 2.5, 2.5);
    }
    ctx.globalAlpha = 1;
  }

  drawParallaxLayer(0.18, 300, colors[3], 0.38, time);
  drawParallaxLayer(0.42, 365, colors[3], 0.62, time);
}

function drawParallaxLayer(factor, baseY, color, alpha, time) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  const offset = -(state.cameraX * factor) % 240;
  for (let x = offset - 240; x < W + 240; x += 240) {
    if (state.chapter.theme === "market") {
      ctx.fillRect(x + 20, baseY - 150, 190, 150);
      ctx.fillStyle = "rgba(255,240,170,0.75)";
      for (let r = 0; r < 4; r += 1) for (let c = 0; c < 5; c += 1) ctx.fillRect(x + 42 + c * 34, baseY - 126 + r * 30, 18, 14);
      ctx.fillStyle = color;
    } else if (state.chapter.theme === "vatican") {
      ctx.fillRect(x + 30, baseY - 92, 180, 92);
      ctx.beginPath(); ctx.arc(x + 120, baseY - 92, 58, Math.PI, 0); ctx.fill();
      ctx.fillRect(x + 112, baseY - 178, 16, 34);
    } else if (state.chapter.theme === "moon") {
      ctx.beginPath(); ctx.ellipse(x + 120, baseY, 150, 72, 0, Math.PI, 0); ctx.fill();
      ctx.font = "42px serif"; ctx.fillText("🥟", x + 120, baseY - 58);
    } else {
      ctx.beginPath(); ctx.ellipse(x + 120, baseY + 30, 170, 95, 0, Math.PI, 0); ctx.fill();
      ctx.fillRect(x + 76, baseY - 92, 88, 72);
      ctx.beginPath(); ctx.moveTo(x + 62, baseY - 92); ctx.lineTo(x + 120, baseY - 138); ctx.lineTo(x + 178, baseY - 92); ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

function drawWorldDecor(time) {
  const chapter = state.chapter;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const signs = [
    [260, "KURNIK"], [1180, "SKRÓT PIOTRA →"], [2260, "ŁYŻKA LEGENDY ↑"],
  ];
  const marketSigns = [[300, "SUPERMARKET"], [1250, "JAJKA"], [2385, "KONTROLA BILETÓW"], [3150, "LODÓWKI"]];
  const moonSigns = [[300, "PIEROGOWY KSIĘŻYC"], [1500, "NISKA GRAWITACJA"], [2920, "ARENA BOSS-INYKA"]];
  const vaticanSigns = [[300, "PLAC ŚW. PIOTRA"], [1500, "PASTERKA"], [2860, "BAZYLIKA"]];
  const list = [signs, marketSigns, moonSigns, vaticanSigns][state.chapterIndex];
  for (const [x, label] of list) drawSign(x, 430, label);

  for (const x of chapter.checkpoints || []) {
    ctx.font = "38px serif";
    ctx.fillText(state.checkpoint.x >= x ? "🚩" : "🏳️", x + 18, 432);
  }
}

function drawSign(x, y, label) {
  ctx.save();
  ctx.fillStyle = "#5b3a29";
  ctx.fillRect(x - 4, y - 58, 8, 58);
  ctx.fillStyle = "#fff3c4";
  roundRect(x - 92, y - 104, 184, 48, 10, "#fff3c4", "#5b3a29", 3);
  ctx.fillStyle = "#34251d";
  ctx.font = "900 15px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, x, y - 80);
  ctx.restore();
}

function drawPlatforms() {
  for (const platform of state.chapter.platforms) {
    const colors = {
      ground: ["#7fb069", "#5b3a29"],
      floor: ["#f4c95d", "#4a4e69"],
      shelf: ["#f2a65a", "#6d597a"],
      moon: ["#e8dcc8", "#8d6e9f"],
      marble: ["#f4f1de", "#6d597a"],
      moving: ["#52e6ff", "#355070"],
    }[platform.type] || ["#7fb069", "#5b3a29"];
    roundRect(platform.x, platform.y, platform.w, platform.h, 10, colors[1], "rgba(0,0,0,0.28)", 2);
    roundRect(platform.x, platform.y, platform.w, Math.min(16, platform.h), 8, colors[0], null, 0);
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    for (let x = platform.x + 18; x < platform.x + platform.w - 10; x += 54) {
      ctx.fillRect(x, platform.y + 24, 24, 4);
    }
  }
  const gate = state.chapter.gate;
  if (gate && !state.hasTicket) {
    roundRect(gate.x, gate.y, gate.w, gate.h, 10, "#b56576", "#34251d", 3);
    ctx.save();
    ctx.translate(gate.x + gate.w / 2, gate.y + gate.h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = "#fff";
    ctx.font = "900 15px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(gate.label, 0, 0);
    ctx.restore();
  }
}

function drawSpringsAndSpikes(time) {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const spring of state.chapter.springs || []) {
    ctx.font = "42px serif";
    ctx.fillText("🍄", spring.x + 27, spring.y + 12 + Math.sin(time / 180) * 2);
  }
  for (const spike of state.chapter.spikes || []) {
    ctx.font = "34px serif";
    for (let x = spike.x + 18; x < spike.x + spike.w; x += 34) ctx.fillText("🪶", x, spike.y + 16);
  }
}

function drawPickups(time) {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const pickup of state.chapter.pickups) {
    if (pickup.taken) continue;
    const y = pickup.y + Math.sin(time / 260 + pickup.phase) * 6;
    ctx.save();
    ctx.shadowColor = pickup.kind === "spoon" || pickup.kind === "ticket" ? "#ffd23f" : "rgba(0,0,0,0.3)";
    ctx.shadowBlur = pickup.kind === "spoon" || pickup.kind === "ticket" ? 24 : 8;
    ctx.font = pickup.kind === "spoon" ? "52px serif" : "42px serif";
    ctx.fillText(pickupEmoji(pickup.kind), pickup.x, y);
    ctx.restore();
  }
}

function drawNpcs(time) {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const npc of state.chapter.npcs || []) {
    ctx.font = "58px serif";
    ctx.fillText(npc.emoji, npc.x, npc.y - 34 + Math.sin(time / 320 + npc.x) * 3);
    ctx.font = "800 13px system-ui, sans-serif";
    ctx.fillStyle = "rgba(10,10,25,0.72)";
    const width = ctx.measureText(npc.name).width + 18;
    roundRect(npc.x - width / 2, npc.y - 86, width, 24, 12, "rgba(10,10,25,0.72)", null, 0);
    ctx.fillStyle = "#fff";
    ctx.fillText(npc.name, npc.x, npc.y - 74);
  }
}

function drawGoal(time) {
  const x = state.chapter.goalX;
  ctx.save();
  ctx.translate(x, 470);
  if (state.chapterIndex === 3) {
    ctx.fillStyle = "#e9e4d8";
    ctx.fillRect(-20, -250, 190, 250);
    ctx.beginPath(); ctx.arc(75, -250, 82, Math.PI, 0); ctx.fill();
    ctx.fillRect(67, -382, 16, 58);
    ctx.font = "34px serif"; ctx.textAlign = "center"; ctx.fillText("✨", 75, -392);
    roundRect(28, -150, 94, 150, 42, state.spoons >= 3 ? "#ffd23f" : "#6d597a", "#34251d", 4);
    ctx.font = "54px serif"; ctx.fillText("🐔", 75, -92 + Math.sin(time / 300) * 3);
  } else if (state.chapterIndex === 0) {
    roundRect(-10, -150, 190, 150, 24, "#f4fbff", "#25213f", 5);
    roundRect(-10, -150, 190, 42, 20, "#52e6ff", "#25213f", 4);
    ctx.fillStyle = "#25213f"; ctx.font = "900 20px system-ui"; ctx.textAlign = "center";
    ctx.fillText("LODÓWKA 2137", 85, -128);
    ctx.font = "58px serif"; ctx.fillText("🚪", 85, -58);
  } else if (state.chapterIndex === 1) {
    roundRect(0, -190, 150, 190, 24, "#dff6ff", "#355070", 5);
    ctx.font = "72px serif"; ctx.textAlign = "center"; ctx.fillText("🌀", 75, -105 + Math.sin(time / 240) * 4);
    ctx.fillStyle = "#355070"; ctx.font = "900 18px system-ui"; ctx.fillText("PORTAL", 75, -28);
  } else {
    ctx.font = "120px serif"; ctx.textAlign = "center"; ctx.fillText("🚀", 75, -105);
    ctx.fillStyle = "#fff"; ctx.font = "900 18px system-ui"; ctx.fillText("RAKIETA", 75, -18);
  }
  ctx.restore();
  drawSign(x + 75, 470, state.chapter.goalLabel.toUpperCase());
}

function drawEnemies(time) {
  const enemies = [...state.chapter.enemies];
  if (state.chapter.boss && state.chapter.boss.alive) enemies.push(state.chapter.boss);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    const emoji = { chicken: "🐔", duck: "🦆", goose: "🪿", turkey: "🦃" }[enemy.kind];
    ctx.save();
    ctx.translate(enemy.x + enemy.w / 2, enemy.y + enemy.h / 2 + Math.sin(enemy.phase) * 3);
    ctx.scale(enemy.dir, 1);
    if (enemy.hurtTimer > 0) ctx.globalAlpha = 0.55;
    ctx.font = `${enemy.kind === "turkey" ? 96 : 58}px serif`;
    ctx.shadowColor = "rgba(0,0,0,0.3)";
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 5;
    ctx.fillText(emoji, 0, 0);
    ctx.restore();
    if (state.player.freezeTimer > 0) {
      ctx.font = "30px serif";
      ctx.fillText("❄️", enemy.x + enemy.w / 2, enemy.y - 14);
    }
    if (enemy.kind === "turkey") drawBossBar(enemy);
  }
}

function drawBossBar(enemy) {
  const x = enemy.x - 18;
  const y = enemy.y - 42;
  roundRect(x, y, 128, 16, 8, "rgba(0,0,0,0.55)", "#fff", 2);
  roundRect(x + 3, y + 3, 122 * (enemy.hp / 3), 10, 5, "#ff5d8f", null, 0);
  ctx.fillStyle = "#fff";
  ctx.font = "900 13px system-ui";
  ctx.textAlign = "center";
  ctx.fillText("BOSS-INDYK", x + 64, y - 14);
}

function drawTeam(time) {
  const order = [0, 1, 2].filter((index) => index !== state.heroIndex);
  order.forEach((heroIndex, i) => {
    const snapshot = state.trail[Math.min(state.trail.length - 1, 18 + i * 18)];
    if (snapshot) drawHero(heroIndex, snapshot.x, snapshot.y, snapshot.facing, time, 0.82);
  });
  drawHero(state.heroIndex, state.player.x, state.player.y, state.player.facing, time, 1);
}

function drawHero(heroIndex, x, y, facing, time, scale) {
  const current = HEROES[heroIndex];
  ctx.save();
  ctx.translate(x + 23, y + 84);
  ctx.scale(facing * scale, scale);
  if (state.player.invulnerable > 0 && heroIndex === state.heroIndex && Math.floor(time / 90) % 2 === 0) ctx.globalAlpha = 0.45;

  ctx.fillStyle = "rgba(0,0,0,0.24)";
  ctx.beginPath();
  ctx.ellipse(0, 3, 34, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  if (current.id === "ogorczak") {
    const image = images.ogorczak;
    if (image.complete && image.naturalWidth) {
      const height = 112;
      const width = height * (image.naturalWidth / image.naturalHeight);
      ctx.drawImage(image, -width / 2, -height, width, height);
    } else {
      ctx.font = "82px serif"; ctx.textAlign = "center"; ctx.fillText("🥒", 0, -42);
    }
  } else {
    const image = images[current.id];
    ctx.fillStyle = current.id === "piotr" ? "#666" : "#2878ff";
    roundRect(-25, -48, 50, 50, 17, ctx.fillStyle, "#25213f", 3);
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, -66, 27, 0, Math.PI * 2);
    ctx.clip();
    if (image.complete && image.naturalWidth) ctx.drawImage(image, -27, -93, 54, 54);
    else { ctx.fillStyle = "#f2c29b"; ctx.fillRect(-27, -93, 54, 54); }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(0, -66, 27, 0, Math.PI * 2);
    ctx.strokeStyle = current.color;
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  if (heroIndex === state.heroIndex) {
    ctx.font = "22px serif";
    ctx.textAlign = "center";
    ctx.fillText("▼", 0, -122 + Math.sin(time / 220) * 4);
  }
  ctx.restore();
}

function drawParticles() {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const particle of state.particles) {
    ctx.save();
    ctx.translate(particle.x, particle.y);
    ctx.rotate(particle.rotation);
    ctx.globalAlpha = Math.max(0, Math.min(1, particle.life));
    ctx.font = `${particle.size}px serif`;
    ctx.fillText(particle.symbol, 0, 0);
    ctx.restore();
  }
}

function drawVignette() {
  const gradient = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.72);
  gradient.addColorStop(0, "rgba(0,0,0,0)");
  gradient.addColorStop(1, "rgba(0,0,0,0.24)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);
}

function roundRect(x, y, width, height, radius, fill, stroke, lineWidth) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
}

function loop(now) {
  const dt = Math.min(0.033, (now - lastTime) / 1000 || 0);
  lastTime = now;
  update(dt);
  draw(now);
  if (state.mode === "playing") animationId = requestAnimationFrame(loop);
}

function ensureAudio() {
  if (!soundOn) return;
  const AudioConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioConstructor) return;
  if (!audioContext) audioContext = new AudioConstructor();
  if (audioContext.state === "suspended") audioContext.resume();
}

function beep(frequency, duration, type = "sine", volume = 0.05) {
  if (!soundOn) return;
  ensureAudio();
  if (!audioContext) return;
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + duration);
  oscillator.connect(gain).connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + duration);
}

function cluck() {
  beep(720, 0.07, "square", 0.04);
  setTimeout(() => beep(520, 0.09, "square", 0.045), 65);
}

function fanfare() {
  [523, 659, 784, 1047].forEach((frequency, index) => {
    setTimeout(() => beep(frequency, 0.18, "triangle", 0.07), index * 115);
  });
}

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (["arrowleft", "arrowright", "arrowup", "arrowdown", " "].includes(key)) event.preventDefault();
  if (!event.repeat && (key === "arrowup" || key === "w" || key === " ")) {
    if (state.mode === "playing") jump();
    else startGame();
  }
  if (!event.repeat && (key === "q" || key === "e")) switchHero();
  if (!event.repeat && ["1", "2", "3"].includes(key) && state.mode === "playing") {
    state.heroIndex = Number(key) - 1;
    queueDialogue(`${hero().name}: ${hero().ability}`);
    updateHud();
  }
  if (!event.repeat && (key === "shift" || key === "x")) useAbility();
  if (!event.repeat && (key === "p" || key === "escape")) togglePause();
  if (!event.repeat && key === "enter" && state.mode !== "playing") startGame();
  keys.add(key);
});

window.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));

function bindHold(id, property) {
  const button = document.querySelector(id);
  const on = (event) => { event.preventDefault(); touch[property] = true; };
  const off = (event) => { event.preventDefault(); touch[property] = false; };
  button.addEventListener("pointerdown", on);
  button.addEventListener("pointerup", off);
  button.addEventListener("pointerleave", off);
  button.addEventListener("pointercancel", off);
}

bindHold("#leftButton", "left");
bindHold("#rightButton", "right");
document.querySelector("#jumpButton").addEventListener("click", jump);
document.querySelector("#switchButton").addEventListener("click", switchHero);
document.querySelector("#abilityButton").addEventListener("click", useAbility);
document.querySelector("#pauseButton").addEventListener("click", togglePause);
document.querySelector("#soundButton").addEventListener("click", (event) => {
  soundOn = !soundOn;
  event.currentTarget.textContent = soundOn ? "🔊" : "🔇";
  if (soundOn) beep(880, 0.08, "triangle");
});
startButton.addEventListener("click", startGame);
newGameButton.addEventListener("click", newGame);

showIntro(0);
