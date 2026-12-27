"use strict";
/*
  Ogórczak: Droga do Watykanu — Ziarno Północy (wersja 5.0)
  Przygodowy otwarty świat 2.5D: 8 stref, swobodny ruch w 4 kierunkach,
  dialogi z wyborami, zadania, walka łyżką, opieka nad kotem Lucyferem,
  animacje proceduralne, żyjący NPC, pogoda i cykl światła, mini-gry,
  Brainrot Overdrive, losowe zdarzenia, tryb foto, sekrety i New Game+.
  Wydajność: limit DPR, culling, pre-render warstw statycznych, limit cząsteczek,
  brak shadowBlur, HUD tylko przy zmianie, adaptacyjna jakość.
*/
const $ = (s) => document.querySelector(s);
const canvas = $("#game"), ctx = canvas.getContext("2d");
const minimap = $("#minimap"), mctx = minimap.getContext("2d");
const SAVE_KEY = "ogorczak-ziarno-polnocy-v5";
const BEST_TIME_KEY = "ogorczak-best-time";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const TAU = Math.PI * 2;

/* ---------- Obrazy: cache skalowanych sprite'ów ---------- */
const IMG_SRC = {
  ogorczak: "assets/ogorczak-3d.png", piotr: "assets/piotr-sprite.png", marcin: "assets/marcin-sprite.png",
  piotrAnim: "assets/piotr-anim.png", marcinAnim: "assets/marcin-anim.png",
  lucyfer: "assets/lucyfer.png", lucyferSen: "assets/lucyfer-sen.png", lucyferJedzenie: "assets/lucyfer-jedzenie.png",
  lucyferZabawa: "assets/lucyfer-zabawa.png", lucyferSpacer: "assets/lucyfer-spacer.png",
  kura: "assets/kura.png", kaczka: "assets/kaczka.png", ges: "assets/ges.png", indyk: "assets/indyk.png",
  ryba: "assets/ryba.png", wloczka: "assets/wloczka.png", lyzka: "assets/lyzka.png", zloteJajko: "assets/zlote-jajko.png",
  lodowka: "assets/lodowka-tramwaj.png", drogowskaz: "assets/drogowskaz.png", domek: "assets/domek-lucyfera.png",
  stragan: "assets/stragan.png", portal: "assets/portal.png", biletomat: "assets/biletomat.png",
  pierog: "assets/pierog.png", fontanna: "assets/fontanna.png",
  bgFarm: "assets/bg-kurnik.jpg", bgForest: "assets/bg-las.jpg", bgMarket: "assets/bg-supermarket.jpg",
  bgMoon: "assets/bg-ksiezyc.jpg", bgTrain: "assets/bg-pociag.jpg", bgCatacombs: "assets/bg-katakumby.jpg",
  bgSquare: "assets/bg-watykan.jpg", bgBasilica: "assets/bg-bazylika.jpg",
};
const images = {};
for (const [key, src] of Object.entries(IMG_SRC)) {
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  img.onload = () => { images[key] = scaleSprite(img, key.startsWith("bg") || key.endsWith("Anim") ? 1600 : 384); staticDirty = true; };
  images[key] = img;
}
function scaleSprite(img, maxSide) {
  const s = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  if (s >= 1) return img;
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c;
}
const imgReady = (img) => img && (img.naturalWidth || img.width) > 0;
const imgW = (img) => img.naturalWidth || img.width;
const imgH = (img) => img.naturalHeight || img.height;

/* ---------- Dane świata ---------- */
const HEROES = [
  { id: "ogorczak", name: "Ogórczak", img: "ogorczak", speed: 315, ability: "Doskok", desc: "Serce drużyny" },
  { id: "piotr", name: "Piotr", img: "piotr", speed: 285, ability: "Aura spokoju", desc: "Zna skrót ze snu" },
  { id: "marcin", name: "Marcin", img: "marcin", speed: 330, ability: "Paniczny sprint", desc: "Słyszy kaczki-GPS" },
];
const ZW = 2400, ZH = 1100;
const P = (img, x, y, w, r = 46, label = "") => ({ img, x, y, w, r, label });
const NPC = (id, name, img, x, y, emoji = "") => ({ id, name, img, x, y, emoji, homeX: x, homeY: y, phase: Math.random() * TAU, tx: x, ty: y, wanderT: 1 + Math.random() * 3, pauseT: 0, facing: 1, moving: false, speech: "", speechT: 0, greetCd: 0 });
const PK = (kind, x, y) => ({ kind, x, y, taken: false, phase: Math.random() * TAU });
const EN = (kind, x, y) => ({ kind, x, y, homeX: x, homeY: y, hp: 0, maxHp: 0, alive: true, phase: Math.random() * TAU, hurt: 0, touchCd: 0, vx: 0, vy: 0, facing: 1, chargeT: 0, telegraphT: 0, chargeCd: 2 + Math.random() * 2, chargeDx: 0, chargeDy: 0, peckT: Math.random() * 3 });

function zoneEggs(n, seed) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(PK("egg", 220 + ((i * 613 + seed * 197) % 1960), 300 + ((i * 389 + seed * 131) % 640)));
  return out;
}
const ZONES = [
  { id: "farm", name: "🌅 Gospodarstwo i Kurnik", short: "Kurnik", bg: "bgFarm", ground: ["#8a6b42", "#5f7a3d"], weather: "petals", map: [16, 72],
    spawn: { x: 420, y: 760 },
    props: [P("lodowka", 1500, 430, 430, 150, "Lodówkowy tramwaj"), P("domek", 620, 560, 240, 80, "Domek Lucyfera"),
      P("drogowskaz", 1050, 700, 150, 34, "Drogowskaz skrótów"), P("stragan", 1960, 620, 300, 95, "Stragan Kaczki-GPS"),
      P("portal", 2180, 380, 230, 70, "Portal do Lasu Skrótów")],
    npcs: [NPC("lucyfer", "Lucyfer", "lucyfer", 820, 700), NPC("kaczkaGps", "Kaczka-GPS", "kaczka", 1900, 730), NPC("kogut", "Kogut Strażnik", "kura", 1250, 520)],
    enemies: [EN("kura", 1700, 880), EN("kura", 900, 920)],
    pickups: [...zoneEggs(8, 1), PK("fish", 700, 860), PK("yarn", 1150, 840), PK("note", 2050, 900)],
    portal: { x: 2180, y: 430, to: "forest", label: "Las Skrótów" } },
  { id: "forest", name: "🌲 Las Skrótów", short: "Las", bg: "bgForest", ground: ["#3d5a34", "#24381f"], weather: "fireflies", map: [30, 52],
    spawn: { x: 300, y: 780 },
    props: [P("drogowskaz", 1200, 640, 160, 36, "Drogowskaz"), P("portal", 2180, 380, 230, 70, "Portal do Supermarketu"), P("domek", 480, 520, 220, 75, "Chatka kruka")],
    npcs: [NPC("kruk", "Kruk Kartograf", "", 1500, 560, "🐦‍⬛"), NPC("lucyfer", "Lucyfer", "lucyfer", 700, 760)],
    enemies: [EN("kura", 1100, 850), EN("kaczka", 1750, 800), EN("kura", 2000, 920)],
    pickups: [...zoneEggs(9, 2), PK("fish", 900, 900), PK("yarn", 1650, 880), PK("note", 350, 380), PK("golden", 2250, 900)],
    portal: { x: 2180, y: 430, to: "market", label: "Supermarket" } },
  { id: "market", name: "🛒 Supermarket Północy", short: "Supermarket", bg: "bgMarket", ground: ["#6b6f8a", "#3d405c"], weather: "dust", map: [44, 66],
    spawn: { x: 320, y: 800 },
    props: [P("biletomat", 900, 520, 190, 60, "Biletomat"), P("stragan", 1650, 600, 320, 100, "Stragan"), P("portal", 2180, 380, 230, 70, "Portal na Księżyc")],
    npcs: [NPC("ges", "Gęś-kontrolerka", "ges", 1350, 700), NPC("kaczkaGps", "Kaczka-GPS", "kaczka", 1580, 760)],
    enemies: [EN("kaczka", 800, 900), EN("kura", 1900, 880), EN("kaczka", 2050, 760)],
    pickups: [...zoneEggs(9, 3), PK("ticketMarcin", 620, 420), PK("fish", 1200, 920), PK("note", 2250, 880)],
    portal: { x: 2180, y: 430, to: "moon", label: "Pierogowy Księżyc" } },
  { id: "moon", name: "🌕 Pierogowy Księżyc", short: "Księżyc", bg: "bgMoon", ground: ["#cbb894", "#8d7a5c"], weather: "stars", map: [58, 40],
    spawn: { x: 320, y: 800 },
    props: [P("pierog", 1100, 560, 380, 120, "Wielki pieróg"), P("portal", 2180, 380, 230, 70, "Portal do pociągu")],
    npcs: [NPC("lucyfer", "Lucyfer", "lucyfer", 650, 760), NPC("indykPokonany", "Pokonany boss-indyk", "indyk", 1800, 660)],
    enemies: [EN("kura", 900, 880), EN("kaczka", 1400, 900)],
    boss: EN("indyk", 1800, 640),
    pickups: [...zoneEggs(8, 4), PK("golden", 1200, 380), PK("yarn", 700, 920), PK("note", 400, 420)],
    portal: { x: 2180, y: 430, to: "train", label: "Nocny pociąg" } },
  { id: "train", name: "🚂 Nocny pociąg do Rzymu", short: "Pociąg", bg: "bgTrain", ground: ["#7a4a35", "#4a2c20"], weather: "snow", map: [66, 58],
    spawn: { x: 320, y: 800 },
    props: [P("biletomat", 1100, 540, 190, 60, "Biletomat"), P("stragan", 1750, 620, 300, 95, "Wagon restauracyjny"), P("portal", 2180, 380, 230, 70, "Portal do katakumb")],
    npcs: [NPC("ges", "Gęś-kontrolerka", "ges", 1450, 720), NPC("konduktor", "Konduktor Kaczor", "kaczka", 950, 700)],
    enemies: [EN("kura", 700, 900), EN("kaczka", 1950, 880)],
    pickups: [...zoneEggs(8, 5), PK("fish", 1300, 920), PK("fish", 2050, 900), PK("note", 500, 430)],
    portal: { x: 2180, y: 430, to: "catacombs", label: "Katakumby" } },
  { id: "catacombs", name: "🕯️ Katakumby pod Rzymem", short: "Katakumby", bg: "bgCatacombs", ground: ["#6e5a44", "#3c2f22"], weather: "dust", map: [76, 70], dark: true,
    spawn: { x: 320, y: 800 },
    props: [P("fontanna", 1200, 620, 320, 105, "Fontanna przebaczenia"), P("portal", 2180, 380, 230, 70, "Portal na Plac")],
    npcs: [NPC("indykDuch", "Boss-indyk", "indyk", 1650, 680), NPC("lucyfer", "Lucyfer", "lucyfer", 700, 780)],
    enemies: [EN("kura", 900, 900), EN("ges", 1950, 880), EN("kaczka", 600, 920)],
    pickups: [...zoneEggs(8, 6), PK("golden", 2250, 900), PK("yarn", 1400, 920), PK("note", 2050, 420)],
    portal: { x: 2180, y: 430, to: "square", label: "Plac św. Piotra" } },
  { id: "square", name: "⛪ Plac św. Piotra", short: "Plac", bg: "bgSquare", ground: ["#8a7f72", "#574e45"], weather: "snow", map: [86, 52],
    spawn: { x: 360, y: 820 },
    props: [P("fontanna", 1050, 600, 340, 110, "Fontanna"), P("drogowskaz", 1650, 700, 160, 36, "Drogowskaz"), P("stragan", 2050, 640, 300, 95, "Stragan"), P("portal", 2180, 360, 240, 72, "Drzwi Bazyliki")],
    npcs: [NPC("kaczkaGps", "Kaczka-GPS", "kaczka", 1400, 760), NPC("ges", "Gęś-kontrolerka", "ges", 1850, 780), NPC("kogut", "Kogut Chórzysta", "kura", 800, 700)],
    enemies: [EN("kura", 700, 920), EN("kaczka", 1750, 920)],
    candles: [{ x: 620, y: 520, lit: false }, { x: 1250, y: 460, lit: false }, { x: 1900, y: 520, lit: false }],
    pickups: [...zoneEggs(8, 7), PK("fish", 950, 930), PK("note", 300, 420)],
    portal: { x: 2180, y: 410, to: "basilica", label: "Bazylika" } },
  { id: "basilica", name: "✨ Bazylika św. Piotra", short: "Bazylika", bg: "bgBasilica", ground: ["#9a8468", "#5c4a34"], weather: "gold", map: [93, 34], dark: true,
    spawn: { x: 420, y: 840 },
    props: [P("portal", 1500, 420, 330, 95, "Drzwi Północy"), P("fontanna", 800, 640, 300, 100, "Fontanna")],
    npcs: [NPC("lucyfer", "Lucyfer", "lucyfer", 1250, 720), NPC("matkaKura", "Matka Kura", "kura", 1750, 620)],
    enemies: [],
    pickups: [...zoneEggs(5, 8), PK("golden", 2100, 880), PK("note", 500, 450)],
    portal: null },
];
const zoneById = (id) => ZONES.find((z) => z.id === id);

/* Zadania główne: jasny łańcuch przyczynowo-skutkowy */
const QUESTS = [
  { zone: "farm", title: "Porozmawiaj z Lucyferem", desc: "Czarny kot przy domku wie, dlaczego północ nie nadchodzi.", target: { x: 820, y: 700 } },
  { zone: "farm", title: "Odbierz bilet i 1. Łyżkę z tramwaju", desc: "Lodówkowy tramwaj wozi tylko Strażników. I tych z biletem.", target: { x: 1500, y: 520 } },
  { zone: "farm", title: "Przejdź portalem do Lasu Skrótów", desc: "Mapa skrótów zaginęła w lesie. Bez niej nie trafimy dalej.", target: { x: 2180, y: 430 } },
  { zone: "forest", title: "Odzyskaj mapę od Kruka Kartografa", desc: "Kruk zbiera błyskotki i cudze mapy. Porozmawiaj z nim.", target: { x: 1500, y: 560 } },
  { zone: "forest", title: "Portal do Supermarketu", desc: "Z mapą skróty znów działają. Następny przystanek: supermarket.", target: { x: 2180, y: 430 } },
  { zone: "market", title: "Znajdź zgubiony bilet Marcina", desc: "Marcin zgubił bilet. Oczywiście. Szukaj przy półkach na górze strefy.", target: { x: 620, y: 420 } },
  { zone: "market", title: "Pokaż bilet Gęsi-kontrolerce", desc: "Gęś pilnuje reguł, bo raz przepuściła boss-indyka. Okaż jej szacunek.", target: { x: 1350, y: 700 } },
  { zone: "market", title: "Portal na Pierogowy Księżyc", desc: "Tam ukrył się boss-indyk z Ziarnem Północy i 3. Łyżką.", target: { x: 2180, y: 430 } },
  { zone: "moon", title: "Skonfrontuj się z boss-indykiem", desc: "Walcz łyżką (J) i skacz mu na ambicję. Potem porozmawiaj.", target: { x: 1800, y: 640 } },
  { zone: "moon", title: "Porozmawiaj z pokonanym indykiem", desc: "Ziarno Północy wraca do drużyny. Indyk ma coś do powiedzenia.", target: { x: 1800, y: 640 } },
  { zone: "moon", title: "Portal do nocnego pociągu", desc: "Ziarno trzeba dowieźć do Rzymu przed północą.", target: { x: 2180, y: 430 } },
  { zone: "train", title: "Zamelduj Ziarno u konduktora", desc: "Konduktor Kaczor i Gęś-sojuszniczka zabezpieczą wagon.", target: { x: 950, y: 700 } },
  { zone: "train", title: "Portal do katakumb", desc: "Pod Rzymem czeka klucz do bazyliki. I ktoś, komu trzeba wybaczyć.", target: { x: 2180, y: 430 } },
  { zone: "catacombs", title: "Wybacz boss-indykowi", desc: "Przy fontannie przebaczenia indyk odda klucz do bazyliki.", target: { x: 1650, y: 680 } },
  { zone: "catacombs", title: "Portal na Plac św. Piotra", desc: "Pasterka tuż-tuż. Ziarno jest z nami, klucz też.", target: { x: 2180, y: 430 } },
  { zone: "square", title: "Przygotuj pasterkę: zapal 3 świece", desc: "Świece stoją na placu. Podejdź i naciśnij E przy każdej.", target: { x: 1250, y: 460 } },
  { zone: "square", title: "Wejdź do Bazyliki", desc: "Drzwi Północy czekają w środku. Lucyfer ma ostatnie zadanie.", target: { x: 2180, y: 410 } },
  { zone: "basilica", title: "Otwórz Drzwi Północy", desc: "Trzy Łyżki, Ziarno Północy i serce Strażnika. Podejdź do portalu.", target: { x: 1500, y: 470 } },
];
const ACHIEVEMENTS = [
  ["firstSteps", "🐾 Pierwsze kroki skrótu", "Rozpocznij przygodę"],
  ["feedCat", "🐟 Kucharz Lucyfera", "Nakarm Lucyfera"],
  ["bond3", "❤️ Więź poziomu 3", "Zbuduj silną więź z Lucyferem"],
  ["boss", "🦃 Rozmowa z bossem", "Pokonaj boss-indyka"],
  ["eggs100", "🥚 Setka jajek", "Zbierz łącznie 100 jajek"],
  ["notes", "🪶 Kronikarz skrótów", "Znajdź wszystkie notatki Lucyfera"],
  ["hardZone", "🔥 Hardkorowy strażnik", "Ukończ zadanie na poziomie Hardkor"],
  ["shopper", "🛒 Klient Kaczki-GPS", "Kup coś w sklepie"],
  ["traveler", "🗺️ Podróżnik skrótów", "Użyj szybkiej podróży z mapy"],
  ["midnight", "🌙 Strażnik Północy", "Ukończ grę"],
  ["race", "🦆 Szybszy niż GPS", "Ukończ wyścig z Kaczką-GPS"],
  ["feedHens", "🌾 Przyjaciel kurnika", "Nakarm co najmniej 10 kur w mini-grze"],
  ["fishing", "🎣 Rybak Lucyfera", "Złów rybę w mini-grze"],
  ["rhythm", "🎵 Chórzysta pasterki", "Zdobądź combo x8 w rytmie kolędy"],
  ["overdrive", "🌈 BRAINROT OVERDRIVE", "Aktywuj Overdrive klawiszem F"],
  ["feathers", "🪶 Łowca złotych piór", "Znajdź 3 ukryte złote pióra"],
  ["photo", "📸 Fotograf skrótów", "Zrób zdjęcie w trybie foto"],
  ["event", "🎉 Świadek cudu", "Przeżyj losowe zdarzenie"],
  ["ngplus", "🌙🌙 Północ po raz drugi", "Rozpocznij New Game+"],
];
const DIFF = {
  easy: { label: "Łatwy", enemySpeed: .7, enemyHp: .7, damage: 1, hearts: 5, chase: 240 },
  normal: { label: "Normalny", enemySpeed: 1, enemyHp: 1, damage: 1, hearts: 4, chase: 330 },
  hard: { label: "Hardkor", enemySpeed: 1.35, enemyHp: 1.6, damage: 2, hearts: 3, chase: 430 },
};
const NOTES = [
  "🪶 Notatka Lucyfera: „Skrót to obietnica, że istnieje krótsza droga do domu”.",
  "🪶 Notatka Lucyfera: „Kruk nie kradnie map. On je archiwizuje. Tak twierdzi”.",
  "🪶 Notatka Lucyfera: „Gęś liczy bilety, bo boi się liczyć lata”.",
  "🪶 Notatka Lucyfera: „Indyk co noc patrzy na Ziemię. Tęskni za kurnikiem”.",
  "🪶 Notatka Lucyfera: „Pociąg do Rzymu zawsze spóźnia się o jeden skrót”.",
  "🪶 Notatka Lucyfera: „Przebaczenie to też skrót. Najkrótszy”.",
  "🪶 Notatka Lucyfera: „Plac św. Piotra. Prawie północ. Prawie dom”.",
  "🪶 Notatka Lucyfera: „Jeśli to czytasz — dziękuję, że doszliśmy razem”.",
];

/* ---------- Stan gry ---------- */
let state = null;
let view = { w: 960, h: 540, dpr: 1 };
let cam = { x: 0, y: 0 };
let keys = new Set();
let joy = { x: 0, y: 0, active: false };
let particles = [], floaters = [];
let staticCanvas = null, staticDirty = true, vignetteCanvas = null;
let settings = { difficulty: "normal", quality: "high", music: true, sound: true, fps: false, shake: true };
try { Object.assign(settings, JSON.parse(localStorage.getItem("ogorczak-settings") || "{}")); } catch (_) {}
const saveSettings = () => { try { localStorage.setItem("ogorczak-settings", JSON.stringify(settings)); } catch (_) {} };

function freshState() {
  return {
    mode: "title", zoneId: "farm", questIdx: 0, heroIdx: 0,
    player: { x: 420, y: 760, vx: 0, vy: 0, facing: 1, moving: false, invuln: 0, attackCd: 0, attackT: 0, abilityCd: 0, freezeT: 0, dashT: 0, animPhase: 0, stepT: 0, slipX: 0, slipY: 0 },
    trail: [], heading: { x: 1, y: 0 },
    companions: [
      { x: 350, y: 800, vx: 0, vy: 0, facing: 1, moving: false, phase: 0, wanderT: 2, wx: 0, wy: 0 },
      { x: 300, y: 720, vx: 0, vy: 0, facing: 1, moving: false, phase: 2.1, wanderT: 3, wx: 0, wy: 0 },
      { x: 490, y: 720, vx: 0, vy: 0, facing: 1, moving: false, phase: 4.2, wanderT: 1.4, wx: 0, wy: 0 },
    ],
    cat: { x: 540, y: 820, vx: 0, vy: 0, facing: 1, moving: false, phase: 1.2, wanderT: 2.5, wx: 90, wy: 40, sitT: 0 },
    hearts: DIFF[settings.difficulty].hearts, maxHearts: DIFF[settings.difficulty].hearts,
    eggs: 0, eggsTotal: 0, spoons: 0, score: 0, combo: 0, comboT: 0, time: 0,
    fish: 1, yarn: 1, tickets: 0, shield: 0, magnet: false, hasMap: false, hasSeed: false, hasKey: false,
    care: { hunger: 78, happy: 72, energy: 85, bond: 12, pose: "", poseT: 0, warnT: 0 },
    unlocked: ["farm"], notes: 0, candlesLit: 0, bossTalked: false, finished: false,
    achievements: {}, interactTarget: null,
    // --- Wersja 5.0 ---
    overdrive: { meter: 0, t: 0 },
    weather: { kind: "sun", t: 42 },
    event: { t: 80, kind: "", activeT: 0 },
    mini: null, photo: false, ngPlus: 0,
    feathersFound: [], hitStop: 0, slowmoT: 0, shake: 0,
    footprints: [], ambient: [], catGiftT: 55, cluckT: 14, bannerT: 0,
  };
}
function zone() { return zoneById(state.zoneId); }
function quest() { return QUESTS[Math.min(state.questIdx, QUESTS.length - 1)]; }
function bondLevel() { return state.care.bond >= 80 ? 4 : state.care.bond >= 55 ? 3 : state.care.bond >= 30 ? 2 : 1; }

function saveGame(silent) {
  if (!state || state.mode === "title") return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      zoneId: state.zoneId, questIdx: state.questIdx, heroIdx: state.heroIdx,
      hearts: state.hearts, maxHearts: state.maxHearts, eggs: state.eggs, eggsTotal: state.eggsTotal,
      spoons: state.spoons, score: state.score, time: state.time, fish: state.fish, yarn: state.yarn,
      tickets: state.tickets, shield: state.shield, magnet: state.magnet, hasMap: state.hasMap,
      hasSeed: state.hasSeed, hasKey: state.hasKey, care: state.care, unlocked: state.unlocked,
      notes: state.notes, candlesLit: state.candlesLit, achievements: state.achievements,
      ngPlus: state.ngPlus, feathersFound: state.feathersFound, overdriveMeter: state.overdrive.meter,
      x: state.player.x, y: state.player.y,
    }));
    if (!silent) toast("💾 Zapisano przygodę");
  } catch (_) {}
}
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem("ogorczak-ziarno-polnocy-v4");
    if (raw) return JSON.parse(raw);
    // Migracja zapisów v2/v3: nie wywalamy gry, przenosimy jajka/łyżki.
    for (const key of ["ogorczak-droga-do-watykanu-save-v2", "ogorczak-droga-do-watykanu-save-v1"]) {
      const old = localStorage.getItem(key);
      if (old) { const o = JSON.parse(old); return { eggs: o.eggs || 0, spoons: Math.min(3, o.spoons || 0), migrated: true }; }
    }
  } catch (_) {}
  return null;
}
function applySave(save) {
  state = freshState();
  if (!save) return;
  Object.assign(state, {
    zoneId: zoneById(save.zoneId) ? save.zoneId : "farm", questIdx: clamp(save.questIdx || 0, 0, QUESTS.length - 1),
    heroIdx: save.heroIdx || 0, hearts: save.hearts ?? state.hearts, maxHearts: save.maxHearts ?? state.maxHearts,
    eggs: save.eggs || 0, eggsTotal: save.eggsTotal || save.eggs || 0, spoons: save.spoons || 0,
    score: save.score || 0, time: save.time || 0, fish: save.fish ?? 1, yarn: save.yarn ?? 1,
    tickets: save.tickets || 0, shield: save.shield || 0, magnet: !!save.magnet, hasMap: !!save.hasMap,
    hasSeed: !!save.hasSeed, hasKey: !!save.hasKey, unlocked: save.unlocked?.length ? save.unlocked : ["farm"],
    notes: save.notes || 0, candlesLit: save.candlesLit || 0, achievements: save.achievements || {},
    ngPlus: save.ngPlus || 0, feathersFound: save.feathersFound || [],
  });
  state.overdrive.meter = clamp(save.overdriveMeter || 0, 0, 100);
  if (save.care) Object.assign(state.care, save.care);
  if (save.x) { state.player.x = save.x; state.player.y = save.y; }
  else { state.player.x = zone().spawn.x; state.player.y = zone().spawn.y; }
  resetZoneEntities();
}
function resetZoneEntities() {
  for (const z of ZONES) {
    for (const e of z.enemies) { e.alive = true; e.x = e.homeX; e.y = e.homeY; e.hp = 0; e.chargeT = 0; e.telegraphT = 0; }
    for (const n of z.npcs) { n.x = n.homeX; n.y = n.homeY; n.tx = n.homeX; n.ty = n.homeY; n.speechT = 0; }
    if (z.boss) { z.boss.alive = state.questIdx <= 8; z.boss.x = z.boss.homeX; z.boss.y = z.boss.homeY; z.boss.hp = 0; }
  }
  staticDirty = true;
}

/* ---------- UI pomocnicze ---------- */
const hudCache = {};
function setText(id, value) { if (hudCache[id] !== value) { hudCache[id] = value; document.getElementById(id).textContent = value; } }
function setBar(id, value) {
  const v = Math.round(clamp(value, 0, 100)) + "%";
  if (hudCache[id] !== v) { hudCache[id] = v; document.getElementById(id).style.width = v; }
}
function toast(text) {
  const box = $("#toasts");
  const el = document.createElement("div");
  el.className = "toast"; el.textContent = text;
  box.appendChild(el);
  while (box.children.length > 4) box.firstChild.remove();
  setTimeout(() => el.remove(), 4200);
}
function unlockAchievement(id) {
  if (state.achievements[id]) return;
  state.achievements[id] = true;
  const a = ACHIEVEMENTS.find((x) => x[0] === id);
  if (a) toast(`🏆 Osiągnięcie: ${a[1]}`);
  beep(1180, .16, "triangle", .06);
  saveGame(true);
}
function addScore(n, x, y, label) {
  state.score += n;
  if (x !== undefined) floaters.push({ x, y, text: label || `+${n}`, life: 1.1, color: "#ffd23f" });
  if (floaters.length > 24) floaters.shift();
}
function featherBurst(x, y, count) {
  const cap = settings.quality === "low" ? 50 : settings.quality === "medium" ? 85 : 120;
  for (let i = 0; i < count && particles.length < cap; i++) {
    const a = Math.random() * TAU, sp = 50 + Math.random() * 170;
    particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 110, life: .8 + Math.random() * .8, color: i % 3 ? "#ffffff" : "#ffd98a", size: 4 + Math.random() * 4, feather: true, rot: Math.random() * TAU });
  }
}
function burst(x, y, color, count) {
  const cap = settings.quality === "low" ? 50 : settings.quality === "medium" ? 85 : 120;
  for (let i = 0; i < count && particles.length < cap; i++) {
    const a = Math.random() * TAU, sp = 40 + Math.random() * 190;
    particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: .5 + Math.random() * .7, color, size: 2 + Math.random() * 4 });
  }
}

/* ---------- Dialogi z wyborami ---------- */
let dialogQueue = [], dialogCurrent = null, dialogCallback = null;
function say(speaker, img, text, choices) { dialogQueue.push({ speaker, img, text, choices }); }
function startDialog(lines, callback) {
  dialogQueue = lines.slice(); dialogCallback = callback || null;
  state.mode = "dialog"; nextDialog();
}
function nextDialog() {
  dialogCurrent = dialogQueue.shift() || null;
  const box = $("#dialog");
  if (!dialogCurrent) {
    box.hidden = true;
    if (state.mode === "dialog") state.mode = "playing";
    const cb = dialogCallback; dialogCallback = null;
    if (cb) cb();
    return;
  }
  box.hidden = false;
  $("#dialogSpeaker").textContent = dialogCurrent.speaker;
  $("#dialogText").textContent = dialogCurrent.text;
  const img = $("#dialogPortrait");
  img.src = IMG_SRC[dialogCurrent.img] || IMG_SRC.lucyfer;
  const choices = $("#dialogChoices");
  choices.innerHTML = "";
  $("#dialogNext").hidden = !!dialogCurrent.choices;
  if (dialogCurrent.choices) {
    for (const choice of dialogCurrent.choices) {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = choice.label;
      b.onclick = () => { if (choice.effect) choice.effect(); nextDialog(); };
      choices.appendChild(b);
    }
  }
}
function advanceDialog() { if (dialogCurrent && !dialogCurrent.choices) nextDialog(); }

/* ---------- Zadania i fabuła ---------- */
function advanceQuest() {
  state.questIdx = Math.min(state.questIdx + 1, QUESTS.length - 1);
  addScore(250);
  toast(`🎯 Nowe zadanie: ${quest().title}`);
  if (settings.difficulty === "hard") unlockAchievement("hardZone");
  updateHud(true); saveGame(true);
}
function bond(n) {
  state.care.bond = clamp(state.care.bond + n, 0, 100);
  if (bondLevel() >= 3) unlockAchievement("bond3");
}
function talkLucyfer() {
  const q = state.questIdx;
  if (q === 0) {
    startDialog([
      { speaker: "Lucyfer 🐈‍⬛", img: "lucyfer", text: "Jestem Lucyfer. Najstarszy Strażnik Skrótów. Sto lat służby, dziewięć żyć, zero urlopu. Tak, kot. Nie, nie tłumaczę się." },
      { speaker: "Lucyfer", img: "lucyfer", text: "Boss-indyk ukradł Ziarno Północy. Były strażnik. Bał się, że po stu latach Matka Kura o nim zapomni — więc zatrzymał czas. Dramatyczne. Kocie by to nie było." },
      { speaker: "Piotr", img: "piotr", text: "Wiedziałem. Sen o skrócie. To byłeś ty. Spokojnie, znam skrót." },
      { speaker: "Lucyfer", img: "lucyfer", text: "Zasada jest prosta: strażnik nie otwiera własnych Drzwi. Dlatego wybieram was. Ogórczak ma serce, Piotr spokój, a Marcin słyszy kaczki-GPS. Dar. Albo klątwa. Zobaczymy.",
        choices: [
          { label: "🐈‍⬛ „Idziemy. Północ sama się nie uratuje”", effect: () => bond(6) },
          { label: "🥚 „A co z tego będziemy mieć?”", effect: () => { state.eggs += 10; toast("+10🥚 Lucyfer: „Płacę z góry. Kot, ale uczciwy”"); } },
        ] },
      { speaker: "Marcin", img: "marcin", text: "KOT MÓWI. Tramwaj jest LODÓWKĄ. A ja mam ratować CZAS?! Normalny wtorek, nie ma co!" },
      { speaker: "Lucyfer", img: "lucyfer", text: "Odbierzcie bilet i pierwszą Łyżkę Legendy z tramwaju. Będę waszym cieniem. I karmcie mnie czasem — strażnicy też głodnieją. Zwłaszcza stuletni." },
    ], advanceQuest);
  } else {
    startDialog([{ speaker: "Lucyfer 🐈‍⬛", img: "lucyfer", text: `Cel: ${quest().title}. ${quest().desc}` }]);
  }
}
function interactProp(prop) {
  const q = state.questIdx;
  if (prop.img === "lodowka" && q === 1) {
    state.tickets += 1; state.spoons = Math.max(state.spoons, 1);
    startDialog([
      { speaker: "Kaczka-GPS", img: "kaczka", text: "Przeliczam trasę… kurnik, las, supermarket, Księżyc, pociąg, katakumby, Watykan. Za 200 metrów skręć w absurd. To zupełny przypadek." },
      { speaker: "Ogórczak", img: "ogorczak", text: "Bilet jest! Łyżka też! Jedziemy jak ogórki do słoika — razem i bez paniki!" },
    ], advanceQuest);
    fanfare(); return;
  }
  if (prop.img === "stragan") { openShop(); return; }
  if (prop.img === "domek") { careSleep(true); return; }
  if (prop.img === "biletomat") {
    if (state.eggs >= 5) { state.eggs -= 5; state.tickets += 1; toast("🎟️ Kupiono bilet za 5🥚"); }
    else toast("Biletomat: bilet kosztuje 5🥚");
    beep(880, .1, "triangle"); return;
  }
  if (prop.img === "portal" && state.zoneId === "basilica") { finale(); return; }
  if (prop.img === "fontanna") {
    state.hearts = Math.min(state.maxHearts, state.hearts + 1);
    toast("💧 Fontanna przywraca serce. Marcin: „WODA! ŻYCIE! DZIĘKUJĘ!”"); burst(prop.x, prop.y - 60, "#7fd4ff", 18); return;
  }
  if (prop.img === "drogowskaz") { toast(`🧭 ${quest().title}`); return; }
  toast(prop.label || "Nic tu nie ma. Prawie.");
}
function talkNpc(npc) {
  const q = state.questIdx;
  if (npc.id === "lucyfer") return talkLucyfer();
  if (npc.id === "kruk" && q === 3) {
    startDialog([
      { speaker: "Kruk Kartograf", img: "kaczka", text: "Mapa skrótów? Archiwizuję ją. Dla bezpieczeństwa. Mojego. I błysku. Głównie błysku." },
      { speaker: "Marcin", img: "marcin", text: "Bez mapy północ NIE NADEJDZIE! Będziesz archiwistą wieczoru! NA ZAWSZE! …Przepraszam, poniosło mnie." },
      { speaker: "Kruk Kartograf", img: "kaczka", text: "…Dobrze. Ale Lucyfer ma mi oddać błyszczącą zawieszkę. Kiedyś. Zapisałem w archiwum. Pod „długi”.",
        choices: [
          { label: "🗺️ „Umowa stoi”", effect: () => bond(4) },
          { label: "🥚 Daj krukowi 10 jajek", effect: () => { if (state.eggs >= 10) state.eggs -= 10; addScore(150); } },
        ] },
    ], () => { state.hasMap = true; toast("🗺️ Odzyskano mapę skrótów (M)"); advanceQuest(); });
    return;
  }
  if (npc.id === "ges" && state.zoneId === "market" && q === 6) {
    startDialog([
      { speaker: "Gęś-kontrolerka", img: "ges", text: "Bileciki do kontroli. Paragraf trzeci… …To wy. Drużyna Lucyfera. Bileciki. Proszę. Spokojnie." },
      { speaker: "Piotr", img: "piotr", text: "Mamy bilet Marcina. Pretensji nie mamy. Sto lat to długo. Spokojnie." },
      { speaker: "Gęś-kontrolerka", img: "ges", text: "Przepuściłam indyka bez biletu, bo płakał. Urzędowo: błąd. Po ludzku… po gęsiu: serce. Od tej pory liczę bilety, żeby nie liczyć lat. Weźcie drugą Łyżkę. I powodzenia, drużyno." },
    ], () => { state.spoons = Math.max(state.spoons, 2); fanfare(); advanceQuest(); });
    return;
  }
  if (npc.id === "konduktor" && q === 11) {
    startDialog([
      { speaker: "Konduktor Kaczor", img: "kaczka", text: "Ziarno Północy w wagonie?! Zabezpieczam przedział! Gęś, ty pilnujesz drzwi! Kaczor, ty… też jesteś kaczką. Pilnuj siebie." },
      { speaker: "Gęś-kontrolerka", img: "ges", text: "Tym razem nikt nie przejdzie bez biletu. Nawet północ. Zwłaszcza północ. Bileciki do kontroli, wieczności." },
    ], advanceQuest);
    return;
  }
  if (npc.id === "indykPokonany" && q === 9) {
    startDialog([
      { speaker: "Boss-indyk", img: "indyk", text: "…Pamiętaliście o mnie? Sto lat strażnikiem, a potem tylko strach. Ziarno jest wasze. Łyżka też. Ja… posiedzę tu chwilę. Na pierogu." },
      { speaker: "Ogórczak", img: "ogorczak", text: "Matka Kura nie zapomina swoich dzieci, indyku. Nawet tych, co ukradli północ. Jedź z nami pociągiem — tam jest ciepło." },
      { speaker: "Marcin", img: "marcin", text: "On PŁACZE. Indyk płacze, ja płaczę, wszyscy płaczą! …To przez księżycowy pył. Na pewno." },
      { speaker: "Lucyfer", img: "lucyfer", text: "Do pociągu. Ziarno trzeba dowieźć do Rzymu. Indyk… do zobaczenia w katakumbach. Mamy tam sprawę. I klucz." },
    ], advanceQuest);
    return;
  }
  if (npc.id === "indykDuch" && q === 13) {
    startDialog([
      { speaker: "Boss-indyk", img: "indyk", text: "Przyszliście po klucz. I po przeprosiny, które grzęzną mi w gardle jak ziarno. Sto lat byłem strażnikiem. Potem… tylko indykiem, który się bał." },
      { speaker: "Ogórczak", img: "ogorczak", text: "Matka Kura nie zapomina swoich dzieci. Nawet tych, co zbłądzili na Księżyc i ukradli północ. Wracaj do kurnika, indyku. Tam jest ciepło.",
        choices: [
          { label: "❤️ „Wybaczamy. Wracaj do domu”", effect: () => bond(8) },
          { label: "🥄 „Klucz. I obiecaj: zero kradzieży czasu”", effect: () => addScore(200) },
        ] },
      { speaker: "Boss-indyk", img: "indyk", text: "Klucz do bazyliki jest wasz. A ja… wracam do kurnika. Może ktoś jeszcze pamięta moje imię. Może Matka Kura." },
    ], () => { state.hasKey = true; toast("🗝️ Klucz do bazyliki"); advanceQuest(); });
    return;
  }
  if (npc.id === "matkaKura") {
    startDialog([{ speaker: "Matka Kura", img: "kura", text: "Ko ko ko, ko. (Tłumaczenie Lucyfera: „Moje dzieci. Drzwi Północy czekają, a ja czekam z nimi”.)" }]);
    return;
  }
  const lines = {
    kaczkaGps: "Kaczka-GPS: „Przeliczam trasę… Watykan. Nadal zupełny przypadek. Za 0 metrów: sklep. Polecam jajka”.",
    kogut: "Kogut: „Pianie o północy? Przy pasterce? Czasy się zmieniają, drużyno. Grzbiety proste!”",
    ges: "Gęś-kontrolerka: „Bilet ważny do północy. Łyżka też. Serce — bezterminowo. To nie regulamin. To ja”.",
    kruk: "Kruk: „Archiwum zamknięte. Mapa już wasza. Błyskotki nadal moje”.",
    konduktor: "Konduktor: „Następna stacja: Rzym. A potem skrót. Proszę nie karmić północy”.",
    indykDuch: "Boss-indyk: „Dziękuję. Za przebaczenie. I za to, że ktoś jeszcze pamięta”.",
  };
  startDialog([{ speaker: npc.name, img: npc.img || "kaczka", text: lines[npc.id] || "…" }]);
}
function finale() {
  if (state.questIdx < 17) { toast("Drzwi Północy jeszcze śpią. Dokończ zadanie."); return; }
  startDialog([
    { speaker: "Lucyfer 🐈‍⬛", img: "lucyfer", text: "Trzy Łyżki. Ziarno Północy. Zostaje serce Strażnika — moja złota zawieszka. Nosiłem ją sto lat. Koty nie płaczą. To kurz z bazyliki." },
    { speaker: "Marcin", img: "marcin", text: "Lucyfer… nie musisz. Serio. Znajdziemy inny sposób! Zawsze jest inny sposób!" },
    { speaker: "Lucyfer", img: "lucyfer", text: "Muszę. I chcę. Dom to nie miejsce, Marcin. Dom to drużyna. Nawet taka, która słyszy kaczki-GPS.",
      choices: [
        { label: "🌙 „Otwieramy Drzwi Północy”", effect: () => bond(10) },
        { label: "🐾 Pogłaszcz Lucyfera jeszcze raz", effect: () => { bond(10); state.care.happy = 100; } },
      ] },
    { speaker: "Matka Kura", img: "kura", text: "Ko ko ko! Ko! (Zegar bije północ. Pasterka się zaczyna. Moje dzieci wróciły do domu.)" },
    { speaker: "Piotr", img: "piotr", text: "Wiedziałem." },
    { speaker: "Marcin", img: "marcin", text: "NIE WIEDZIAŁEŚ!" },
    { speaker: "Lucyfer", img: "lucyfer", text: "Wiedział. Tylko trochę. Nowi Strażnicy Skrótów: Ogórczak, Piotr i Marcin. A ja zostaję. Ktoś musi was karmić rybą. Znaczy… wy mnie. Strażnicy też głodnieją." },
  ], winGame);
}
function bestTime() {
  try { const v = parseFloat(localStorage.getItem(BEST_TIME_KEY)); return Number.isFinite(v) && v > 0 ? v : null; } catch (_) { return null; }
}
function winGame() {
  state.finished = true; state.mode = "win";
  unlockAchievement("midnight");
  bellSound();
  const prevBest = bestTime();
  const isRecord = !prevBest || state.time < prevBest;
  if (isRecord) { try { localStorage.setItem(BEST_TIME_KEY, String(state.time)); } catch (_) {} }
  burst(state.player.x, state.player.y - 80, "#ffd23f", 60);
  fanfare();
  $("#pauseTitle").textContent = "🌙 Północ uratowana!";
  $("#pauseText").textContent = `Matka Kura wybrała nowych Strażników Skrótów. Czas: ${fmtTime(state.time)}${isRecord ? " (nowy rekord!)" : ` · Rekord: ${fmtTime(bestTime() || state.time)}`} · Wynik: ${state.score} · Więź z Lucyferem: poziom ${bondLevel()} · Notatki: ${state.notes}/8 · Złote pióra: ${state.feathersFound.length}/3${state.ngPlus ? ` · New Game+ x${state.ngPlus}` : ""}. Piotr: „Wiedziałem”. Marcin: „NIE WIEDZIAŁEŚ!”.`;
  $("#ngPlusButton").hidden = false;
  $("#pauseMenu").hidden = false;
  renderAchievements(); saveGame(true);
}
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/* ---------- Opieka nad Lucyferem ---------- */
function carePose(pose, seconds) { state.care.pose = pose; state.care.poseT = seconds; }
function careFeed() {
  if (state.fish <= 0) { toast("🐟 Brak ryby — kup u Kaczki-GPS albo znajdź w świecie"); return; }
  state.fish--; state.care.hunger = clamp(state.care.hunger + 42, 0, 100);
  state.care.happy = clamp(state.care.happy + 8, 0, 100); bond(5);
  carePose("lucyferJedzenie", 2.4); unlockAchievement("feedCat");
  toast("🐟 Lucyfer je. Godnie. „Akceptowalne. Bardzo akceptowalne”"); beep(660, .12, "sine"); updateHud(true);
}
function carePet() {
  state.care.happy = clamp(state.care.happy + 16, 0, 100); bond(4);
  carePose("lucyferZabawa", 1.6);
  burst(lucyferPos.x, lucyferPos.y - 70, "#ff8fb3", 14);
  toast("🐾 Mruczenie na poziomie legendy"); meowSound(); updateHud(true);
}
function carePlay() {
  if (state.yarn <= 0) { toast("🧶 Brak włóczki — kup w sklepie"); return; }
  state.yarn--; state.care.happy = clamp(state.care.happy + 30, 0, 100);
  state.care.energy = clamp(state.care.energy - 12, 0, 100); bond(6);
  carePose("lucyferZabawa", 2.6); toast("🧶 Lucyfer poluje na włóczkę. „Skrót pokonany. Włóczka też”"); updateHud(true);
}
function careSleep(atHome) {
  state.care.energy = 100; state.care.hunger = clamp(state.care.hunger - 10, 0, 100); bond(3);
  carePose("lucyferSen", 3);
  if (bondLevel() >= 3) state.hearts = Math.min(state.maxHearts, state.hearts + 1);
  toast(atHome ? "💤 Lucyfer śpi w domku. „Strażnik ładuje baterie. Cicho”" : "💤 Drzemka Strażnika. Energia wraca.");
  saveGame(true); updateHud(true);
}
function updateCare(dt) {
  const c = state.care;
  c.hunger = clamp(c.hunger - dt * .55, 0, 100);
  c.happy = clamp(c.happy - dt * .4, 0, 100);
  c.energy = clamp(c.energy - dt * .45, 0, 100);
  c.poseT = Math.max(0, c.poseT - dt);
  c.warnT -= dt;
  if (c.warnT <= 0 && state.mode === "playing") {
    if (c.hunger < 25) { toast("🐈‍⬛ Lucyfer: „Strażnik głodny. Ryba. Klawisz V. Godnie, ale szybko”"); c.warnT = 45; }
    else if (c.happy < 25) { toast("🐈‍⬛ Lucyfer domaga się głaskania (C). „To nie prośba. To dekret”"); c.warnT = 45; }
    else if (c.energy < 20) { toast("🐈‍⬛ Lucyfer ziewa. „Sto lat służby. Jedna drzemka. N”"); c.warnT = 45; }
  }
  if (bondLevel() >= 2) { // Lucyfer zbiera pobliskie jajka
    for (const pk of zone().pickups) {
      if (!pk.taken && pk.kind === "egg" && Math.hypot(pk.x - lucyferPos.x, pk.y - lucyferPos.y) < 150) collectPickup(pk);
    }
  }
}

/* ---------- Sklep ---------- */
function openShop() { state.mode = "shop"; $("#shop").hidden = false; updateHud(true); }
function closeShop() { $("#shop").hidden = true; if (state.mode === "shop") state.mode = "playing"; }
function buy(kind) {
  const prices = { heart: 15, shield: 20, magnet: 25, fish: 5, yarn: 5 };
  if (state.eggs < prices[kind]) { toast("🥚 Za mało jajek"); return; }
  state.eggs -= prices[kind];
  if (kind === "heart") state.hearts = Math.min(state.maxHearts + 2, state.hearts + 1);
  if (kind === "shield") state.shield++;
  if (kind === "magnet") state.magnet = true;
  if (kind === "fish") state.fish++;
  if (kind === "yarn") state.yarn++;
  unlockAchievement("shopper"); toast("🛒 Kupiono! Kaczka-GPS dziękuje."); beep(990, .12, "triangle"); updateHud(true);
}

/* ---------- Ruch, walka, interakcje ---------- */
let lucyferPos = { x: 500, y: 760, facing: 1, moving: false };
function enemyStats(kind) {
  const d = DIFF[settings.difficulty];
  const base = { kura: [2, 78], kaczka: [3, 96], ges: [5, 88], indyk: [14, 105] }[kind] || [2, 80];
  const ng = state ? state.ngPlus : 0;
  return { hp: Math.max(1, Math.round(base[0] * d.enemyHp * (1 + ng * .45))), speed: base[1] * d.enemySpeed * (1 + ng * .12) };
}
function ensureEnemy(e) { if (!e.hp) { const s = enemyStats(e.kind); e.hp = s.hp; e.maxHp = s.hp; e.speed = s.speed; } }
function colliders() {
  const list = [];
  for (const p of zone().props) if (p.r) list.push({ x: p.x, y: p.y - 10, r: p.r * .62 });
  return list;
}
function movePlayer(dt) {
  const p = state.player, hero = HEROES[state.heroIdx];
  let dx = (keys.has("arrowright") || keys.has("d") ? 1 : 0) - (keys.has("arrowleft") || keys.has("a") ? 1 : 0) + joy.x;
  let dy = (keys.has("arrowdown") || keys.has("s") ? 1 : 0) - (keys.has("arrowup") || keys.has("w") ? 1 : 0) + joy.y;
  const len = Math.hypot(dx, dy);
  if (len > 1) { dx /= len; dy /= len; }
  let speed = hero.speed * (p.dashT > 0 ? 2.1 : 1);
  if (state.care.energy < 15) speed *= .92;
  const wantVx = dx * speed, wantVy = dy * speed * .82;
  if (state.weather.kind === "rain") {
    // Deszcz: śliska ziemia — drużyna lekko się ślizga i trudniej hamuje.
    const k = Math.min(1, dt * 4.2);
    p.slipX += (wantVx - p.slipX) * k; p.slipY += (wantVy - p.slipY) * k;
    p.vx = p.slipX; p.vy = p.slipY;
  } else { p.vx = wantVx; p.vy = wantVy; p.slipX = wantVx; p.slipY = wantVy; }
  if (state.weather.kind === "wind") p.vx += 34; // wiatr znosi drużynę i pióra
  p.moving = len > .12 || Math.hypot(p.vx, p.vy) > 60;
  if (dx) p.facing = dx > 0 ? 1 : -1;
  p.x = clamp(p.x + p.vx * dt, 90, ZW - 90);
  p.y = clamp(p.y + p.vy * dt, 300, ZH - 70);
  const spd = Math.hypot(p.vx, p.vy);
  p.animPhase += dt * (2 + spd / 26);
  if (spd > 70) {
    p.stepT -= dt * spd / 150;
    if (p.stepT <= 0) { p.stepT = .42; footstep(p.x, p.y, p.facing, true); }
  }
  for (const c of colliders()) {
    const d = Math.hypot(p.x - c.x, (p.y - c.y) * 1.6);
    const min = c.r + 26;
    if (d > 0 && d < min) {
      const push = (min - d) / d;
      p.x += (p.x - c.x) * push;
      p.y += (p.y - c.y) * push * .6;
    }
  }
  p.invuln = Math.max(0, p.invuln - dt);
  p.attackCd = Math.max(0, p.attackCd - dt);
  p.attackT = Math.max(0, p.attackT - dt);
  p.abilityCd = Math.max(0, p.abilityCd - dt);
  p.freezeT = Math.max(0, p.freezeT - dt);
  p.dashT = Math.max(0, p.dashT - dt);
  state.comboT -= dt;
  if (state.comboT <= 0) state.combo = 0;
  if (p.moving && len > .12) {
    // Wygładzony kierunek marszu lidera — formacja obraca się za nim powoli, nie skacze.
    state.heading.x += (dx / (len || 1) - state.heading.x) * Math.min(1, dt * 2.2);
    state.heading.y += (dy / (len || 1) - state.heading.y) * Math.min(1, dt * 2.2);
    const hl = Math.hypot(state.heading.x, state.heading.y) || 1;
    state.heading.x /= hl; state.heading.y /= hl;
  }
  updateCompanions(dt);
}
/* Towarzysze NIE idą krok w krok po śladzie lidera. Każdy ma własne miejsce
   w formacji (po bokach i z tyłu), własną prędkość, osobowość i drobne
   wędrówki, gdy drużyna stoi. Separacja pilnuje, by nikt nie stał w kupie. */
function updateCompanions(dt) {
  const p = state.player;
  const hx = state.heading.x, hy = state.heading.y;
  const px = -hy, py = hx; // prostopadle do kierunku marszu
  const slots = [
    { back: 86, side: -78 },  // lewe skrzydło
    { back: 86, side: 78 },   // prawe skrzydło
  ];
  const personalities = [
    { speed: 300, accel: 5.2, wander: 26 },  // Ogórczak: sprężyście
    { speed: 262, accel: 3.4, wander: 12 },  // Piotr: spokojnie, bez pośpiechu
    { speed: 348, accel: 7.5, wander: 44 },  // Marcin: nerwowo, z nadbiegiem
  ];
  const others = [0, 1, 2].filter((i) => i !== state.heroIdx);
  const agents = [];
  others.forEach((hi, i) => {
    const c = state.companions[hi];
    const pers = personalities[hi];
    c.wanderT -= dt;
    if (c.wanderT <= 0) {
      c.wanderT = 2.4 + Math.random() * 3.4;
      c.wx = (Math.random() - .5) * 2 * pers.wander;
      c.wy = (Math.random() - .5) * 2 * pers.wander * .6;
    }
    const tx = p.x - hx * slots[i].back + px * slots[i].side + c.wx;
    const ty = p.y - hy * slots[i].back * .82 + py * slots[i].side * .82 + c.wy;
    steerAgent(c, tx, ty, pers.speed, pers.accel, dt, 26);
    agents.push(c);
  });
  // Lucyfer: chodzi własnymi ścieżkami — czasem wyprzedza, czasem zostaje,
  // czasem siada i patrzy. Cel zmienia co kilka sekund w szerokim promieniu.
  const cat = state.cat;
  cat.wanderT -= dt;
  if (cat.wanderT <= 0) {
    cat.wanderT = 3 + Math.random() * 4;
    const ang = Math.random() * TAU;
    const dist = 90 + Math.random() * 190;
    cat.wx = Math.cos(ang) * dist;
    cat.wy = Math.sin(ang) * dist * .55;
    cat.sitT = Math.random() < .3 ? 1.6 + Math.random() * 2 : 0;
  }
  if (cat.sitT > 0) {
    cat.sitT -= dt;
    cat.vx *= Math.pow(.001, dt); cat.vy *= Math.pow(.001, dt);
    cat.moving = false;
  } else {
    steerAgent(cat, p.x + cat.wx, p.y + 24 + cat.wy, 380, 6.5, dt, 18);
  }
  agents.push(cat);
  // Separacja: nikt nie stoi na nikim (min. odstęp od lidera i siebie nawzajem)
  const everyone = [{ x: p.x, y: p.y, fixed: true }, ...agents];
  for (let i = 0; i < agents.length; i++) {
    for (let j = 0; j < everyone.length; j++) {
      if (everyone[j] === agents[i]) continue;
      const a = agents[i], b = everyone[j];
      const dx = a.x - b.x, dy = (a.y - b.y) * 1.5;
      const d = Math.hypot(dx, dy), min = a === cat ? 58 : 74;
      if (d > .01 && d < min) {
        const push = (min - d) / d * .5;
        a.x += dx * push; a.y += (a.y - b.y) * push * .66;
      }
    }
    agents[i].x = clamp(agents[i].x, 70, ZW - 70);
    agents[i].y = clamp(agents[i].y, 300, ZH - 60);
  }
  lucyferPos = { x: cat.x, y: cat.y, facing: cat.facing, moving: cat.moving };
}
function steerAgent(a, tx, ty, maxSpeed, accel, dt, deadzone) {
  const dx = tx - a.x, dy = ty - a.y;
  const dist = Math.hypot(dx, dy);
  let wantX = 0, wantY = 0;
  if (dist > deadzone) {
    // Prędkość rośnie z odległością: blisko celu zwalnia i zatrzymuje się miękko.
    const speed = Math.min(maxSpeed * (dist > 340 ? 1.55 : 1), 60 + dist * 2.1);
    wantX = dx / dist * speed;
    wantY = dy / dist * speed * .85;
  }
  const k = Math.min(1, dt * accel);
  a.vx += (wantX - a.vx) * k;
  a.vy += (wantY - a.vy) * k;
  a.x += a.vx * dt;
  a.y += a.vy * dt;
  a.moving = Math.hypot(a.vx, a.vy) > 26;
  if (Math.abs(a.vx) > 18) a.facing = a.vx > 0 ? 1 : -1;
  // Za daleko (np. po portalu) — ciche dołączenie do drużyny
  if (dist > 900) { a.x = tx; a.y = ty; a.vx = 0; a.vy = 0; }
}
function switchHero() {
  if (state.mode !== "playing") return;
  const oldLeader = state.heroIdx;
  state.heroIdx = (state.heroIdx + 1) % HEROES.length;
  // Nowy lider przejmuje sterowanie tam, gdzie stał; poprzedni zostaje w miejscu gracza.
  const nc = state.companions[state.heroIdx];
  const oc = state.companions[oldLeader];
  oc.x = state.player.x; oc.y = state.player.y; oc.vx = 0; oc.vy = 0; oc.facing = state.player.facing;
  state.player.x = nc.x; state.player.y = nc.y; state.player.facing = nc.facing;
  toast(`${HEROES[state.heroIdx].name} prowadzi drużynę · ${HEROES[state.heroIdx].ability}`);
  burst(state.player.x, state.player.y - 70, "#ffd23f", 12);
  renderParty(); beep(740, .08, "triangle");
}
function useAbility() {
  const p = state.player;
  if (state.mode !== "playing" || p.abilityCd > 0) return;
  const hero = HEROES[state.heroIdx];
  if (hero.id === "ogorczak") { p.dashT = .32; p.abilityCd = 1.6; burst(p.x, p.y - 40, "#9fe870", 14); }
  if (hero.id === "piotr") { p.freezeT = 3; p.abilityCd = 8; toast("🧘 Piotr: „Spokojnie”. Drób zamiera. Nawet gęś. Zwłaszcza gęś."); burst(p.x, p.y - 60, "#aee7ff", 22); }
  if (hero.id === "marcin") { p.dashT = .55; p.abilityCd = 2.6; toast("😱 Marcin: „AAAAA! TO JEST TEN SKRÓT?!” (technika sprintu)"); burst(p.x, p.y - 40, "#7fb2ff", 16); }
  beep(920, .1, "sine");
}
function attack() {
  const p = state.player;
  if (state.mode !== "playing" || p.attackCd > 0) return;
  p.attackCd = .34; p.attackT = .22;
  beep(520, .06, "square", .03);
  const reach = { x: p.x + p.facing * 78, y: p.y - 34 };
  let hit = false;
  for (const e of allEnemies()) {
    if (!e.alive) continue;
    ensureEnemy(e);
    if (Math.hypot(e.x - reach.x, (e.y - reach.y) * 1.4) < 96) {
      hit = true;
      const dmg = state.combo >= 8 ? 2 : 1;
      e.hp -= dmg; e.hurt = .35;
      e.x += p.facing * (e.kind === "indyk" ? 18 : 52); // odrzut
      e.y += (Math.random() - .5) * 14;
      state.combo++; state.comboT = 2.2;
      gainOverdrive(4 + state.combo * .35);
      comicFloater(e.x, e.y - 130, ["ŁUP!", "GDZIE JEST ZIARNO?!", "ŁYŻKA!", "KO KO… AU!"][Math.floor(Math.random() * 4)]);
      floaters.push({ x: e.x, y: e.y - 104, text: `-${dmg}`, life: .9, color: "#ff8fb3" });
      featherBurst(e.x, e.y - 60, 7);
      burst(e.x, e.y - 60, "#ffffff", 6);
      addShake(e.kind === "indyk" ? 5 : 2.5);
      if (e.hp <= 0) defeatEnemy(e);
    }
  }
  if (hit) updateHud(true);
}
function allEnemies() {
  const list = zone().enemies.slice();
  if (zone().boss) list.push(zone().boss);
  return list;
}
function defeatEnemy(e) {
  e.alive = false;
  burst(e.x, e.y - 60, "#ffd23f", 24);
  featherBurst(e.x, e.y - 70, 14);
  state.hitStop = .055; state.slowmoT = .45; addShake(6);
  comicFloater(e.x, e.y - 150, e.kind === "indyk" ? "BOSS POKONANY!" : "DRÓB UCIEKA!");
  gainOverdrive(9);
  if (e.kind === "indyk" && state.zoneId === "moon") {
    state.spoons = Math.max(state.spoons, 3); state.hasSeed = true;
    unlockAchievement("boss"); addScore(1000, e.x, e.y - 140, "BOSS POKONANY +1000");
    fanfare();
    if (state.questIdx === 8) advanceQuest();
    toast("🌙 Ziarno Północy i 3. Łyżka odzyskane! Indyk: „…Pamiętaliście o mnie?”");
  } else {
    const loot = (e.kind === "ges" ? 6 : 3) * eggMultiplier();
    state.eggs += loot; state.eggsTotal += loot;
    addScore(120, e.x, e.y - 120, `+${loot}🥚`);
    cluck();
  }
  if (state.eggsTotal >= 100) unlockAchievement("eggs100");
  updateHud(true);
}
function hurtPlayer(fromX) {
  const p = state.player;
  if (p.invuln > 0 || state.mode !== "playing") return;
  if (state.shield > 0) {
    state.shield--; p.invuln = 1.4;
    toast("🛡️ Tarcza przyjęła cios drobiu"); burst(p.x, p.y - 70, "#7fd4ff", 18); updateHud(true); return;
  }
  state.hearts -= DIFF[settings.difficulty].damage;
  p.invuln = 1.3; state.combo = 0;
  burst(p.x, p.y - 70, "#ff5d8f", 18); cluck();
  p.x += (p.x < fromX ? -70 : 70);
  if (state.hearts <= 0) {
    state.hearts = state.maxHearts;
    state.eggs = Math.max(0, state.eggs - 10);
    state.player.x = zone().spawn.x; state.player.y = zone().spawn.y;
    toast("💫 Drużyna budzi się przy wejściu. Piotr: „Spokojnie. Jeszcze raz”. Marcin: „JESZCZE RAZ?!”");
    bond(2);
  }
  updateHud(true);
}
function updateEnemies(dt) {
  const p = state.player, d = DIFF[settings.difficulty];
  for (const e of allEnemies()) {
    if (!e.alive) continue;
    ensureEnemy(e);
    e.phase += dt * 6; e.hurt = Math.max(0, e.hurt - dt); e.touchCd = Math.max(0, e.touchCd - dt);
    e.peckT -= dt; if (e.peckT <= -0.7) e.peckT = 1.6 + Math.random() * 2.6;
    e.chargeCd = Math.max(0, e.chargeCd - dt);
    if (state.overdrive.t > 0) {
      // OVERDRIVE: drób tańczy zamiast walczyć (slow-motion + taniec)
      e.x += Math.sin(e.phase * 1.7) * 26 * dt;
      e.y += Math.cos(e.phase * 1.3) * 14 * dt;
    } else if (p.freezeT <= 0) {
      const dp = Math.hypot(p.x - e.x, p.y - e.y);
      // Gęś i boss: telegrafowana szarża (wyciągnięta szyja + „!”)
      if ((e.kind === "ges" || e.kind === "indyk") && e.telegraphT <= 0 && e.chargeT <= 0 && e.chargeCd <= 0 && dp > 150 && dp < 430) {
        e.telegraphT = .65; e.chargeCd = 3.4 + Math.random() * 1.6;
        e.chargeDx = (p.x - e.x) / (dp || 1); e.chargeDy = (p.y - e.y) / (dp || 1);
        beep(392, .16, "square", .035);
      }
      if (e.telegraphT > 0) {
        e.telegraphT -= dt;
        e.facing = e.chargeDx >= 0 ? 1 : -1;
        if (e.telegraphT <= 0) e.chargeT = .55;
      } else if (e.chargeT > 0) {
        e.chargeT -= dt;
        const chargeSpeed = e.kind === "indyk" ? 430 : 390;
        e.x += e.chargeDx * chargeSpeed * dt;
        e.y += e.chargeDy * chargeSpeed * .72 * dt;
        if (Math.random() < .5) featherBurst(e.x, e.y - 30, 1);
      } else {
        let tx, ty;
        if (dp < d.chase) { tx = p.x; ty = p.y; }
        else { tx = e.homeX + Math.sin(e.phase * .35) * 150; ty = e.homeY + Math.cos(e.phase * .27) * 60; }
        const dd = Math.hypot(tx - e.x, ty - e.y) || 1;
        let sp = e.speed * (e.kind === "indyk" && e.hp <= e.maxHp / 3 ? 1.45 : 1);
        if (state.weather.kind === "rain" && e.kind === "kaczka") sp *= 1.3; // kaczki kochają deszcz
        e.x += (tx - e.x) / dd * sp * dt;
        e.y += (ty - e.y) / dd * sp * .72 * dt;
        e.facing = tx >= e.x ? 1 : -1;
      }
      if (e.kind === "indyk" && e.hp <= e.maxHp * .66 && !e.summoned) {
        e.summoned = true;
        zone().enemies.push(EN("kura", e.x - 180, e.y + 80), EN("kura", e.x + 180, e.y + 80));
        toast("🦃 Boss-indyk przyzywa kury!");
      }
    }
    if (e.touchCd <= 0 && Math.hypot(p.x - e.x, (p.y - e.y) * 1.5) < 62) {
      e.touchCd = 1; hurtPlayer(e.x);
    }
  }
}
function collectPickup(pk) {
  if (pk.taken) return;
  pk.taken = true;
  if (pk.kind === "egg") { const n = eggMultiplier(); state.eggs += n; state.eggsTotal += n; addScore(25, pk.x, pk.y - 40, `+${n}🥚`); beep(880, .06, "triangle", .03); gainOverdrive(2); }
  if (pk.kind === "golden") { const n = 10 * eggMultiplier(); state.eggs += n; state.eggsTotal += n; addScore(300, pk.x, pk.y - 50, `ZŁOTE JAJKO +${n}🥚`); fanfare(); gainOverdrive(12); }
  if (pk.kind === "pierog") { state.eggs += 5; state.eggsTotal += 5; addScore(120, pk.x, pk.y - 50, "🥟 PIERÓG +5🥚"); beep(1047, .12, "triangle", .05); gainOverdrive(5); }
  if (pk.kind === "gift") { state.fish++; state.eggs += 8; state.eggsTotal += 8; toast("🎁 Prezent od Kaczki-GPS: ryba i 8🥚"); fanfare(); }
  if (pk.kind === "fish") { state.fish++; toast("🐟 Ryba dla Lucyfera"); }
  if (pk.kind === "yarn") { state.yarn++; toast("🧶 Włóczka dla Lucyfera"); }
  if (pk.kind === "note") {
    state.notes++;
    toast(NOTES[Math.min(state.notes - 1, NOTES.length - 1)]);
    if (state.notes >= 8) unlockAchievement("notes");
    addScore(200);
  }
  if (pk.kind === "ticketMarcin") {
    state.tickets++;
    toast("🎟️ Znalazłeś bilet Marcina!");
    if (state.questIdx === 5) advanceQuest();
  }
  if (state.eggsTotal >= 100) unlockAchievement("eggs100");
  burst(pk.x, pk.y - 30, "#ffd23f", 10);
  updateHud(true);
}
function updatePickups(dt) {
  const p = state.player;
  for (const pk of zone().pickups) {
    if (pk.taken) continue;
    pk.phase += dt * 3;
    const d = Math.hypot(p.x - pk.x, p.y - pk.y);
    if (state.magnet && pk.kind === "egg" && d < 260 && d > 8) {
      pk.x += (p.x - pk.x) / d * 340 * dt;
      pk.y += (p.y - pk.y) / d * 340 * dt;
    }
    if (d < 58) collectPickup(pk);
  }
}
function npcVisible(npc) {
  // Pokonany indyk pojawia się na Księżycu dopiero po walce i zostaje do rozmowy
  if (npc.id === "indykPokonany") return state.hasSeed || state.questIdx >= 9;
  return true;
}
function nearestInteract() {
  const p = state.player;
  let best = null, bestD = 300;
  for (const npc of zone().npcs) {
    if (!npcVisible(npc)) continue;
    const d = Math.hypot(p.x - npc.x, p.y - npc.y);
    if (d < bestD) { bestD = d; best = { type: "npc", npc, label: `Porozmawiaj: ${npc.name}` }; }
  }
  for (const prop of zone().props) {
    const d = Math.hypot(p.x - prop.x, p.y - (prop.y + 30));
    if (d < Math.max(bestD, prop.r + 70)) {
      if (d < bestD + 40) { best = { type: "prop", prop, label: prop.label }; bestD = d; }
    }
  }
  if (zone().candles) for (const c of zone().candles) {
    if (!c.lit && Math.hypot(p.x - c.x, p.y - c.y) < 130) best = { type: "candle", candle: c, label: "Zapal świecę pasterki" };
  }
  const portal = zone().portal;
  if (portal && Math.hypot(p.x - portal.x, p.y - (portal.y + 60)) < 195)
    best = { type: "portal", portal, label: `Portal: ${portal.label}` };
  return best;
}
function doInteract() {
  if (state.mode === "dialog") return advanceDialog();
  if (state.mode !== "playing") return;
  if (!state.interactTarget) {
    // Łatwiejszy dialog: E w pobliżu celu zadania też działa
    const q = quest();
    if (q.zone === state.zoneId && Math.hypot(state.player.x - q.target.x, state.player.y - q.target.y) < 460) {
      let npc = null, nd = 1e9;
      for (const n of zone().npcs) { if (!npcVisible(n)) continue; const d = Math.hypot(n.x - q.target.x, n.y - q.target.y); if (d < nd) { nd = d; npc = n; } }
      if (npc && nd < 320) return talkNpc(npc);
    }
    return;
  }
  const t = state.interactTarget;
  if (t.type === "npc") talkNpc(t.npc);
  else if (t.type === "prop") interactProp(t.prop);
  else if (t.type === "candle") {
    t.candle.lit = true; state.candlesLit++;
    burst(t.candle.x, t.candle.y - 60, "#ffb347", 20);
    toast(`🕯️ Świeca ${state.candlesLit}/3 zapalona`);
    if (state.candlesLit >= 3 && state.questIdx === 15) advanceQuest();
  } else if (t.type === "portal") usePortal(t.portal);
}
function portalUnlocked(to) {
  const order = ZONES.map((z) => z.id);
  const needQuest = { forest: 2, market: 4, moon: 7, train: 10, catacombs: 12, square: 14, basilica: 16 };
  return state.unlocked.includes(to) || state.questIdx >= (needQuest[to] ?? 99);
}
function usePortal(portal) {
  if (!portalUnlocked(portal.to)) {
    toast(`🔒 Portal śpi. Najpierw: ${quest().title}`);
    return;
  }
  travelTo(portal.to, true);
  // Postęp fabuły po przejściu portalu zgodnego z zadaniem
  const advanceOn = { forest: 2, market: 4, moon: 7, train: 10, catacombs: 12, square: 14, basilica: 16 };
  if (state.questIdx === advanceOn[portal.to]) advanceQuest();
}
function travelTo(zoneId, viaPortal) {
  state.zoneId = zoneId;
  if (!state.unlocked.includes(zoneId)) state.unlocked.push(zoneId);
  state.player.x = zone().spawn.x; state.player.y = zone().spawn.y;
  state.trail.length = 0;
  state.heading = { x: 1, y: 0 };
  state.companions.forEach((c, i) => {
    c.x = state.player.x - 90 + (i - 1) * 84;
    c.y = state.player.y + 34 + (i % 2) * 30;
    c.vx = 0; c.vy = 0; c.moving = false;
  });
  state.cat.x = state.player.x + 130; state.cat.y = state.player.y + 52;
  state.cat.vx = 0; state.cat.vy = 0; state.cat.moving = false;
  lucyferPos = { x: state.cat.x, y: state.cat.y, facing: 1, moving: false };
  staticDirty = true;
  state.footprints.length = 0;
  rollWeather(true);
  initAmbient();
  if (zoneId === "basilica") bellSound();
  burst(state.player.x, state.player.y - 70, "#b18cff", 26);
  toast(`✨ ${zone().name}`);
  if (bondLevel() >= 3 && state.shield === 0) { state.shield = 1; toast("🐈‍⬛ Więź z Lucyferem: tarcza na tę strefę"); }
  if (bondLevel() >= 4) state.hearts = Math.min(state.maxHearts + 1, state.hearts + 1);
  updateHud(true); saveGame(true);
  if (viaPortal) beep(620, .18, "sine");
}


/* ================================================================
   WERSJA 5.0 — animacje, żyjący świat, mini-gry, Overdrive,
   losowe zdarzenia, tryb foto, sekrety, New Game+
   ================================================================ */
const WEATHER_BY_ZONE = {
  farm: ["sun", "rain", "wind", "sun"], forest: ["sun", "rain", "wind"],
  market: ["sun", "wind"], moon: ["sun", "wind", "snow"],
  train: ["snow", "wind", "sun"], catacombs: ["sun", "wind"],
  square: ["snow", "sun", "rain"], basilica: ["sun", "sun", "wind"],
};
const WEATHER_LABEL = { sun: "☀️ słonecznie", rain: "🌧️ deszcz (ślisko!)", wind: "💨 wiatr", snow: "❄️ śnieg" };
const SECRET_FEATHERS = [
  { id: "feather-forest", zone: "forest", x: 2280, y: 330 },
  { id: "feather-moon", zone: "moon", x: 180, y: 330 },
  { id: "feather-catacombs", zone: "catacombs", x: 2280, y: 340 },
];
const NPC_LINES = {
  lucyfer: ["Strażnik obserwuje. I ocenia.", "Sto lat służby. Zero podwyżek. Jedna ryba by pomogła.", "Skrót istnieje. Zawsze istnieje."],
  kaczkaGps: ["Przeliczam trasę…", "Za 200 metrów skręć w absurd.", "Wykryto objazd przez kurnik. Zalecam.", "Cel po lewej. Albo prawej. Przeliczam."],
  kogut: ["Pianie o północy? Przy pasterce? Czasy się zmieniają.", "Grzbiet prosty, dziób w górę. Tak się stoi na warcie.", "Ktoś widział moje ziarno? Było tu. Przed chwilą."],
  kruk: ["Archiwizuję. Wszystko. Nawet tę rozmowę.", "Błyskotka? Gdzie? …Fałszywy alarm.", "Mapa była moja. Znaczy: archiwalna."],
  ges: ["Bileciki do kontroli.", "Regulamin, paragraf trzeci: drób też ma zasady.", "…Czasem śni mi się ten jeden bilet. Ten jeden."],
  konduktor: ["Następna stacja: Rzym. A potem skrót.", "Wagon restauracyjny serwuje ziarno. Tylko ziarno.", "Proszę nie karmić północy."],
  indykDuch: ["Sto lat służby… i jeden błąd.", "Czy Matka Kura jeszcze o mnie pamięta?", "Duma boli bardziej niż łyżka."],
  matkaKura: ["Ko ko ko. (Ciepło. Bardzo ciepło.)", "Ko… ko. (Wszystkie moje dzieci wracają do domu.)"],
};
const NPC_GREET = {
  lucyfer: "Idziemy. Północ nie poczeka. Znaczy — poczeka. Na tym polega problem.",
  kaczkaGps: "Przeliczam trasę… Watykan. Nadal zupełny przypadek.",
  kogut: "Drużyna! Grzbiety proste!",
  kruk: "Archiwum zamknięte. Ale wy… wy możecie.",
  ges: "Bileciki… ach, to wy. Przechodźcie. Z sercem.",
  konduktor: "Ziarno zabezpieczone, drużyno!",
  indykDuch: "…Dziękuję, że przyszliście.",
  matkaKura: "Ko ko ko! (Dzieci! Wreszcie!)",
};
const PARTY_BANTER = [
  { who: 1, text: "Spokojnie. Znam skrót." },
  { who: 2, text: "TO JEST TEN SKRÓT?!" },
  { who: 0, text: "Idziemy jak kury do ziarna. Razem!" },
  { who: 1, text: "Wiedziałem." },
  { who: 2, text: "NIE WIEDZIAŁEŚ!" },
  { who: 0, text: "Ogórek się nie poddaje. Ogórek rośnie." },
  { who: 2, text: "Czy ten kot właśnie nas ocenia?!" },
  { who: 1, text: "Tak. I ma rację." },
  { who: 0, text: "Północ jest jak jajko. Trzeba ją wysiedzieć." },
  { who: 2, text: "Ja tylko chciałem normalny wtorek!" },
];
let banterT = 26, banterBubble = null;

function eggMultiplier() {
  if (!state) return 1;
  return (state.overdrive.t > 0 ? 2 : 1) * (state.event.kind === "golden" && state.event.activeT > 0 ? 2 : 1);
}
function gainOverdrive(n) {
  if (!state || state.overdrive.t > 0) return;
  const was = state.overdrive.meter;
  state.overdrive.meter = clamp(state.overdrive.meter + n, 0, 100);
  if (was < 100 && state.overdrive.meter >= 100) toast("🌈 OVERDRIVE GOTOWY — naciśnij F!");
}
function comicFloater(x, y, text) {
  floaters.push({ x, y, text, life: 1.15, color: "#ffffff", comic: true });
  if (floaters.length > 26) floaters.shift();
}
function addShake(n) { if (settings.shake && state) state.shake = Math.min(14, state.shake + n); }
function bigBanner(text, seconds = 2.2) {
  const el = $("#bigBanner");
  el.textContent = text; el.hidden = false;
  if (state) state.bannerT = seconds;
}
function partySay(who, text) {
  banterBubble = { who, text, t: 2.6 };
}

/* ---------- Dźwięki 5.0 (synteza, szanują ustawienia) ---------- */
function beepSlide(f0, f1, dur, type = "sine", vol = .05) {
  if (!settings.sound) return;
  ensureAudio(); if (!audioCtx) return;
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, audioCtx.currentTime);
  o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), audioCtx.currentTime + dur);
  g.gain.setValueAtTime(vol, audioCtx.currentTime);
  g.gain.exponentialRampToValueAtTime(.0001, audioCtx.currentTime + dur);
  o.connect(g).connect(audioCtx.destination);
  o.start(); o.stop(audioCtx.currentTime + dur);
}
function meowSound() { beepSlide(620, 980, .16, "sine", .05); setTimeout(() => beepSlide(980, 540, .22, "sine", .045), 140); }
function bellSound() {
  [196, 294, 392].forEach((f, i) => setTimeout(() => beep(f, 1.6, "sine", .07), i * 420));
}
const STEP_FREQ = { farm: 130, forest: 105, market: 210, moon: 90, train: 170, catacombs: 150, square: 190, basilica: 230 };
function stepSound() {
  const f = (STEP_FREQ[state.zoneId] || 140) * (0.9 + Math.random() * .25);
  beep(f, .05, "triangle", .016);
}
function footstep(x, y, facing, isLeader) {
  state.footprints.push({ x: x + (Math.random() - .5) * 16, y: y + 4, life: 2.6, facing, rainbow: state.overdrive.t > 0, hue: Math.floor(Math.random() * 360) });
  if (state.footprints.length > 90) state.footprints.shift();
  if (isLeader) stepSound();
  if (Math.random() < .55) { // kurz spod stóp
    const cap = settings.quality === "low" ? 50 : settings.quality === "medium" ? 85 : 120;
    if (particles.length < cap) particles.push({ x, y: y + 2, vx: -facing * (20 + Math.random() * 40), vy: -14 - Math.random() * 26, life: .45, color: "rgba(220,200,170,.8)", size: 2.5 + Math.random() * 2.5 });
  }
  if (state.overdrive.t > 0) burst(x, y - 16, `hsl(${Math.floor(Math.random() * 360)},95%,65%)`, 2);
}

/* ---------- Pogoda i ambient ---------- */
function rollWeather(silent) {
  const list = WEATHER_BY_ZONE[state.zoneId] || ["sun"];
  const next = list[Math.floor(Math.random() * list.length)];
  const changed = next !== state.weather.kind;
  state.weather.kind = next;
  state.weather.t = 42 + Math.random() * 34;
  if (changed && !silent && state.mode === "playing") {
    toast(`🌦️ Pogoda: ${WEATHER_LABEL[next]}`);
    if (next === "rain") partySay(2, "DESZCZ! Moja bluza! Moja godność!");
    if (next === "wind") partySay(1, "Wiatr. Skrót też wieje. Spokojnie.");
    if (next === "snow") partySay(0, "Śnieg! Jak pierze z nieba!");
  }
}
function initAmbient() {
  state.ambient = [];
  const kinds = ["butterfly", "butterfly", "firefly", "firefly", "feather", "feather"];
  for (const kind of kinds) {
    state.ambient.push({
      kind, x: 200 + Math.random() * 2000, y: 380 + Math.random() * 560,
      phase: Math.random() * TAU, vx: 0, vy: 0, t: Math.random() * 4,
    });
  }
  state.ambient.push({ kind: "bird", x: -120, y: 240, phase: 0, vx: 130, vy: 0, t: 6 + Math.random() * 10 });
}
function updateAmbient(dt) {
  const p = state.player;
  for (const a of state.ambient) {
    a.phase += dt * 3; a.t -= dt;
    if (a.kind === "butterfly") {
      a.x += Math.sin(a.phase * 1.7) * 46 * dt + (state.weather.kind === "wind" ? 60 * dt : 0);
      a.y += Math.cos(a.phase * 2.3) * 30 * dt;
      // Lucyfer czasem poluje na motyla
      if (a.t <= 0) {
        a.t = 7 + Math.random() * 8;
        if (Math.hypot(a.x - p.x, a.y - p.y) < 620 && Math.random() < .6) {
          state.cat.wx = a.x - p.x; state.cat.wy = a.y - p.y; state.cat.wanderT = 1.6; state.cat.sitT = 0;
          if (Math.random() < .4) partySay(2, "Lucyfer poluje na motyla. Strażnik. Sto lat. Motyl.");
        }
      }
    } else if (a.kind === "firefly") {
      a.x += Math.sin(a.phase) * 22 * dt; a.y += Math.cos(a.phase * 1.4) * 16 * dt;
    } else if (a.kind === "feather") {
      a.x += (26 + (state.weather.kind === "wind" ? 130 : 0)) * dt;
      a.y += Math.sin(a.phase * 2) * 26 * dt + 9 * dt;
      if (a.x > ZW + 60 || a.y > ZH) { a.x = Math.random() * 500; a.y = 340 + Math.random() * 200; }
    } else if (a.kind === "bird") {
      if (a.t > 0) { a.x = -160; }
      else {
        a.x += a.vx * dt; a.y += Math.sin(a.phase * 2) * 18 * dt;
        if (a.x > ZW + 160) { a.t = 9 + Math.random() * 14; a.y = 200 + Math.random() * 160; }
      }
    }
    a.x = clamp(a.x, -180, ZW + 180); a.y = clamp(a.y, 180, ZH - 40);
  }
}

/* ---------- Żyjący NPC ---------- */
function updateNpcs(dt) {
  const p = state.player;
  for (const npc of zone().npcs) {
    if (!npcVisible(npc)) continue;
    npc.phase += dt * 2.4;
    if (npc.id === "indykPokonany") { npc.moving = false; npc.speech = state.questIdx === 9 ? "…Pamiętaliście o mnie?" : ""; npc.speechT = 1; continue; }
    npc.speechT = Math.max(0, npc.speechT - dt);
    npc.greetCd = Math.max(0, npc.greetCd - dt);
    const dp = Math.hypot(p.x - npc.x, p.y - npc.y);
    if (dp < 240) {
      npc.moving = false;
      npc.facing = p.x >= npc.x ? 1 : -1; // patrzy na gracza
      if (npc.greetCd <= 0 && state.mode === "playing") {
        npc.speech = NPC_GREET[npc.id] || "…";
        npc.speechT = 3.2; npc.greetCd = 26;
      }
      continue;
    }
    npc.wanderT -= dt;
    if (npc.pauseT > 0) {
      npc.pauseT -= dt; npc.moving = false;
      if (npc.pauseT <= 0 && Math.random() < .55) {
        const lines = NPC_LINES[npc.id] || ["…"];
        npc.speech = lines[Math.floor(Math.random() * lines.length)];
        npc.speechT = 3;
      }
    } else if (npc.wanderT <= 0) {
      npc.wanderT = 2.5 + Math.random() * 4;
      const r = npc.id === "lucyfer" || npc.id === "matkaKura" ? 55 : 150;
      npc.tx = clamp(npc.homeX + (Math.random() - .5) * 2 * r, 120, ZW - 120);
      npc.ty = clamp(npc.homeY + (Math.random() - .5) * r, 330, ZH - 80);
      npc.pauseT = .8 + Math.random() * 2.2;
    } else {
      const dx = npc.tx - npc.x, dy = npc.ty - npc.y, d = Math.hypot(dx, dy);
      if (d > 14) {
        const sp = 52;
        npc.x += dx / d * sp * dt; npc.y += dy / d * sp * .75 * dt;
        npc.moving = true; npc.facing = dx >= 0 ? 1 : -1;
      } else npc.moving = false;
    }
  }
}

/* ---------- Overdrive ---------- */
function activateOverdrive() {
  if (!state || state.mode !== "playing") return false;
  if (state.overdrive.t > 0) return false;
  if (state.overdrive.meter < 100) { toast(`🌈 Overdrive: ${Math.floor(state.overdrive.meter)}% — walcz i zbieraj, by napełnić pasek`); return false; }
  state.overdrive.t = 8;
  unlockAchievement("overdrive");
  bigBanner("🌈 BRAINROT OVERDRIVE 🌈", 2.4);
  partySay(2, "CO SIĘ DZIEJE?! DRÓB TAŃCZY!");
  setTimeout(() => partySay(1, "Spokojnie. To tylko overdrive."), 2600);
  fanfare(); addShake(7);
  burst(state.player.x, state.player.y - 80, "#ff5d8f", 26);
  burst(state.player.x, state.player.y - 80, "#7fd4ff", 26);
  updateHud(true);
  return true;
}

/* ---------- Losowe zdarzenia ---------- */
function triggerEvent(kind) {
  const kinds = ["pierogi", "golden", "chicks", "duckGift"];
  const k = kind || kinds[Math.floor(Math.random() * kinds.length)];
  const p = state.player;
  state.event.kind = k;
  state.event.t = 85 + Math.random() * 25;
  unlockAchievement("event");
  if (k === "pierogi") {
    state.event.activeT = 0;
    toast("🥟 ZDARZENIE: deszcz pierogów! Zbieraj, zanim wystygną!");
    bigBanner("🥟 DESZCZ PIEROGÓW 🥟", 2);
    partySay(0, "Pierogi z nieba! Księżyc nas pamięta!");
    for (let i = 0; i < 10; i++) {
      zone().pickups.push(PK("pierog", clamp(p.x + (Math.random() - .5) * 900, 140, ZW - 140), clamp(p.y + (Math.random() - .5) * 420, 340, ZH - 90)));
    }
  } else if (k === "golden") {
    state.event.activeT = 30;
    toast("🌟 ZDARZENIE: złota godzina jajek — podwójne jajka przez 30 s!");
    bigBanner("🌟 ZŁOTA GODZINA JAJEK 🌟", 2);
    partySay(2, "JAJKA! WSZĘDZIE JAJKA! …To dobrze, prawda?!");
  } else if (k === "chicks") {
    state.event.activeT = 0;
    toast("🐤 ZDARZENIE: inwazja kurczaków! Pokonaj falę, zgarnij nagrodę!");
    bigBanner("🐤 INWAZJA KURCZAKÓW 🐤", 2);
    partySay(1, "Kurczaki. Spokojnie. Łyżka w dłoń.");
    for (let i = 0; i < 6; i++) {
      const e = EN("kura", clamp(p.x + (i - 2.5) * 150, 160, ZW - 160), clamp(p.y - 260 + (i % 2) * 90, 340, ZH - 90));
      e.eventChick = true; e.hp = 1; e.maxHp = 1;
      zone().enemies.push(e);
    }
  } else if (k === "duckGift") {
    state.event.activeT = 0;
    toast("🦆 ZDARZENIE: Kaczka-GPS zostawiła prezent! „Za 0 metrów: niespodzianka”");
    partySay(2, "Kaczka zostawiła prezent. NAWIGACJA MA SERCE!");
    zone().pickups.push(PK("gift", clamp(p.x + 160, 140, ZW - 140), clamp(p.y + 40, 340, ZH - 90)));
    cluck();
  }
  updateHud(true);
  return k;
}

/* ---------- Prezenty Lucyfera ---------- */
function catGift() {
  const roll = Math.random();
  if (roll < .45) { state.fish++; toast("🐈‍⬛ Lucyfer przyniósł rybę. „Strażnicy też karmią. Czasem”"); }
  else if (roll < .8) { state.eggs += 6; state.eggsTotal += 6; toast("🐈‍⬛ Lucyfer przyniósł 6🥚. Skąd? Nie pytaj strażnika."); }
  else { state.yarn++; toast("🐈‍⬛ Lucyfer przyniósł włóczkę. „To nie prezent. To wyzwanie”"); }
  bond(3); meowSound();
  burst(lucyferPos.x, lucyferPos.y - 60, "#ffd23f", 16);
  partySay(0, "Lucyfer nas kocha. Po kociemu, ale kocha.");
  updateHud(true);
}

/* ---------- Sekrety: złote pióra ---------- */
function updateSecrets() {
  const p = state.player;
  for (const f of SECRET_FEATHERS) {
    if (f.zone !== state.zoneId || state.feathersFound.includes(f.id)) continue;
    if (Math.hypot(p.x - f.x, p.y - f.y) < 64) {
      state.feathersFound.push(f.id);
      addScore(500, f.x, f.y - 70, "🪶 ZŁOTE PIÓRO +500");
      toast(`🪶 Ukryte złote pióro ${state.feathersFound.length}/3! Lucyfer: „Znalazłeś. Nieźle, strażniku”`);
      fanfare(); gainOverdrive(20);
      if (state.feathersFound.length >= 3) unlockAchievement("feathers");
      updateHud(true); saveGame(true);
    }
  }
}

/* ---------- Mini-gry ---------- */
function openActivities() {
  if (!state || state.mode !== "playing") return;
  state.mode = "activities";
  $("#activities").hidden = false;
}
function closeActivities() {
  $("#activities").hidden = true;
  if (state && state.mode === "activities") state.mode = "playing";
}
function miniBanner(text) {
  const el = $("#miniBanner");
  if (!text) { el.hidden = true; return; }
  el.textContent = text; el.hidden = false;
}
function startMini(kind) {
  if (!state || (state.mode !== "playing" && state.mode !== "activities")) return false;
  closeActivities();
  const p = state.player;
  if (kind === "race") {
    const pts = [];
    let x = p.x, y = p.y;
    for (let i = 0; i < 6; i++) {
      x = clamp(x + (Math.random() - .35) * 950, 220, ZW - 220);
      y = clamp(y + (Math.random() - .5) * 460, 360, ZH - 120);
      pts.push({ x, y });
    }
    state.mini = { kind, t: 0, limit: 50, idx: 0, pts, comments: 0 };
    state.mode = "playing";
    toast("🦆 Kaczka-GPS: „Wyścig! Przeliczam trasę… biegnij za znacznikami!”");
    partySay(2, "Wyścig z nawigacją. TO SIĘ NIE MOŻE UDAĆ!");
  } else if (kind === "feed") {
    const hens = [];
    for (let i = 0; i < 9; i++) hens.push({ x: clamp(p.x + (Math.random() - .5) * 700, 160, ZW - 160), y: clamp(p.y + (Math.random() - .5) * 380, 350, ZH - 90), phase: Math.random() * TAU, fedCd: 0, facing: 1 });
    state.mini = { kind, t: 0, limit: 32, hens, grains: [], fed: 0, throws: 0 };
    state.mode = "playing";
    toast("🌾 Karmienie kur: rzucaj ziarno klawiszem G albo klikiem!");
    partySay(0, "Kury! Ziarno! Szczęście!");
  } else if (kind === "fishing") {
    state.mini = { kind, t: 0, pos: 0, dir: 1, speed: 68, attempts: 3, caught: 0 };
    state.mode = "mini";
    $("#miniPanel").hidden = false;
    $("#miniTitle").textContent = "🎣 Łowienie ryb dla Lucyfera";
    $("#miniInfo").textContent = "Lucyfer patrzy. Bez presji. (Presja jest ogromna.) Zatrzymaj znacznik w zielonej strefie — Spacja albo przycisk.";
    $("#fishingBox").hidden = false; $("#rhythmBox").hidden = true;
    $("#miniStatus").textContent = "Próby: 3 · Złowione: 0";
  } else if (kind === "rhythm") {
    state.mini = { kind, t: 0, notes: [], spawnT: .4, spawned: 0, total: 24, combo: 0, bestCombo: 0, hits: 0, score: 0 };
    state.mode = "mini";
    $("#miniPanel").hidden = false;
    $("#miniTitle").textContent = "🎵 Rytm kolędy z chórem drobiu";
    $("#miniInfo").textContent = "Kury śpiewają, gęś dyryguje, indyk udaje, że nie płacze. Naciskaj strzałki ← ↓ ↑ →, gdy nuta dotknie złotej linii.";
    $("#fishingBox").hidden = true; $("#rhythmBox").hidden = false;
    $("#miniStatus").textContent = "Combo: 0 · Trafienia: 0";
    document.querySelectorAll(".rhythm-note").forEach((n) => n.remove());
  } else return false;
  beep(880, .1, "triangle", .05);
  return true;
}
function endMini(rewarded) {
  const m = state.mini;
  state.mini = null;
  miniBanner("");
  $("#miniPanel").hidden = true;
  if (state.mode === "mini") state.mode = "playing";
  if (m && rewarded) updateHud(true);
  saveGame(true);
}
function cancelMini() {
  if (!state.mini) return false;
  toast("🎮 Mini-gra przerwana. Kaczka-GPS: „Trasa anulowana. Bez urazy”");
  endMini(false);
  return true;
}
function throwGrain(tx, ty) {
  const m = state.mini;
  if (!m || m.kind !== "feed") return false;
  const p = state.player;
  const gx = tx !== undefined ? clamp(tx, 120, ZW - 120) : clamp(p.x + p.facing * 170 + (Math.random() - .5) * 90, 120, ZW - 120);
  const gy = ty !== undefined ? clamp(ty, 330, ZH - 80) : clamp(p.y + (Math.random() - .5) * 130, 330, ZH - 80);
  m.grains.push({ x: gx, y: gy, amount: 5 });
  m.throws++;
  burst(gx, gy - 12, "#ffd98a", 8);
  beep(700, .07, "triangle", .04);
  return true;
}
function miniAction(input) {
  const m = state.mini;
  if (!m) return false;
  if (m.kind === "fishing") {
    if (m.pos >= 42 && m.pos <= 58) {
      m.caught++; state.fish++;
      $("#miniStatus").textContent = `🐟 Złowiona! Próby: ${m.attempts - 1} · Złowione: ${m.caught}. Lucyfer: „Akceptowalne. Bardzo akceptowalne”`;
      beep(1047, .16, "triangle", .06); unlockAchievement("fishing"); bond(2);
    } else {
      $("#miniStatus").textContent = `💦 Plusk! Ryba uciekła. Próby: ${m.attempts - 1} · Złowione: ${m.caught}. Marcin: „RYBA MIAŁA PLAN!”`;
      beepSlide(500, 220, .2, "sine", .05);
    }
    m.attempts--;
    m.speed += 14;
    if (m.attempts <= 0) {
      const eggs = m.caught * 6;
      state.eggs += eggs; state.eggsTotal += eggs;
      toast(`🎣 Koniec łowienia: ${m.caught} ryb i +${eggs}🥚 od zachwyconej Kaczki-GPS`);
      if (m.caught >= 2) partySay(1, "Wiedziałem. Ryby lubią spokój.");
      endMini(true);
    }
    return true;
  }
  if (m.kind === "rhythm") {
    const lane = { arrowleft: 0, arrowdown: 1, arrowup: 2, arrowright: 3 }[input];
    if (lane === undefined) return false;
    let best = null, bestD = 999;
    for (const n of m.notes) {
      if (n.lane !== lane || n.hit) continue;
      const d = Math.abs(n.y - 88);
      if (d < bestD) { bestD = d; best = n; }
    }
    if (best && bestD < 13) {
      best.hit = true;
      m.combo++; m.bestCombo = Math.max(m.bestCombo, m.combo); m.hits++;
      m.score += bestD < 6 ? 100 : 60;
      beep([523, 587, 659, 784][lane], .14, "triangle", .055);
      if (m.combo >= 8) unlockAchievement("rhythm");
      if (best.el) best.el.remove();
    } else {
      m.combo = 0;
      beep(196, .12, "square", .03);
    }
    $("#miniStatus").textContent = `Combo: x${m.combo} · Trafienia: ${m.hits}/${m.total} · Punkty: ${m.score}`;
    return true;
  }
  if (m.kind === "feed") return throwGrain();
  return false;
}
function updateMini(dt) {
  const m = state.mini;
  if (!m) return;
  m.t += dt;
  const p = state.player;
  if (m.kind === "race") {
    const target = m.pts[m.idx];
    const left = Math.max(0, m.limit - m.t);
    miniBanner(`🦆 Wyścig z Kaczką-GPS · punkt ${m.idx + 1}/${m.pts.length} · ⏱️ ${left.toFixed(0)} s`);
    if (target && Math.hypot(p.x - target.x, p.y - target.y) < 78) {
      m.idx++; gainOverdrive(6); beep(990, .12, "triangle", .055);
      burst(target.x, target.y - 40, "#7fd4ff", 16);
      const lines = ["„Przeliczam trasę… dobrze, dobrze!”", "„Za 200 metrów skręć w absurd!”", "„Wykryto skrót. Piotr miał rację. Nie mów mu”", "„Ostatni punkt! Nie zwalniaj, strażniku!”"];
      if (m.idx < m.pts.length) toast(`🦆 Kaczka-GPS: ${lines[Math.min(m.comments++, lines.length - 1)]}`);
    }
    if (m.idx >= m.pts.length) {
      const reward = Math.max(10, Math.round(left * 1.4));
      state.eggs += reward; state.eggsTotal += reward;
      unlockAchievement("race"); addScore(400);
      toast(`🏆 Wyścig ukończony w ${m.t.toFixed(1)} s! Nagroda +${reward}🥚. Kaczka-GPS: „Trasa przeliczona. Jesteś szybszy niż absurd”`);
      partySay(2, "WYGRALIŚMY Z NAWIGACJĄ?!");
      endMini(true);
    } else if (m.t >= m.limit) {
      toast("🦆 Kaczka-GPS: „Czas minął. Przeliczam… porażkę. Spróbuj jeszcze raz”");
      endMini(false);
    }
  } else if (m.kind === "feed") {
    const left = Math.max(0, m.limit - m.t);
    miniBanner(`🌾 Karmienie kur · nakarmione: ${m.fed} · ⏱️ ${left.toFixed(0)} s · rzucaj: G / klik`);
    for (const hen of m.hens) {
      hen.phase += dt * 7; hen.fedCd = Math.max(0, hen.fedCd - dt);
      let g = null, gd = 1e9;
      for (const grain of m.grains) {
        if (grain.amount <= 0) continue;
        const d = Math.hypot(grain.x - hen.x, grain.y - hen.y);
        if (d < gd) { gd = d; g = grain; }
      }
      if (g) {
        if (gd > 26) {
          hen.x += (g.x - hen.x) / gd * 165 * dt;
          hen.y += (g.y - hen.y) / gd * 120 * dt;
          hen.facing = g.x >= hen.x ? 1 : -1;
        } else if (hen.fedCd <= 0) {
          hen.fedCd = 1.1; g.amount--; m.fed++; gainOverdrive(2);
          floaters.push({ x: hen.x, y: hen.y - 76, text: "🌾 ko!", life: .8, color: "#ffd98a" });
          if (Math.random() < .35) cluck();
        }
      } else {
        hen.x += Math.sin(hen.phase * .6) * 26 * dt;
        hen.y += Math.cos(hen.phase * .5) * 14 * dt;
      }
      hen.x = clamp(hen.x, 120, ZW - 120); hen.y = clamp(hen.y, 340, ZH - 80);
    }
    m.grains = m.grains.filter((g) => g.amount > 0);
    if (m.t >= m.limit) {
      const reward = m.fed * 2;
      state.eggs += reward; state.eggsTotal += reward;
      if (m.fed >= 10) unlockAchievement("feedHens");
      bond(m.fed >= 10 ? 5 : 2);
      toast(`🌾 Koniec karmienia: ${m.fed} kur nakarmionych, +${reward}🥚. Matka Kura byłaby dumna.`);
      partySay(0, "Kury szczęśliwe, ja szczęśliwy. Prosta matematyka.");
      endMini(true);
    }
  } else if (m.kind === "fishing") {
    m.pos += m.dir * m.speed * dt;
    if (m.pos > 100) { m.pos = 100; m.dir = -1; }
    if (m.pos < 0) { m.pos = 0; m.dir = 1; }
    $("#fishMarker").style.left = `calc(${m.pos}% - 4px)`;
  } else if (m.kind === "rhythm") {
    m.spawnT -= dt;
    if (m.spawned < m.total && m.spawnT <= 0) {
      m.spawnT = .78;
      const lane = Math.floor(Math.random() * 4);
      const note = { lane, y: -6, hit: false, el: null };
      const laneEl = document.querySelectorAll(".lane")[lane];
      if (laneEl && document.createElement) {
        const el = document.createElement("div");
        el.className = "rhythm-note";
        el.textContent = ["🥚", "🐔", "🦆", "🪿"][lane];
        laneEl.appendChild(el);
        note.el = el;
      }
      m.notes.push(note);
      m.spawned++;
    }
    for (const n of m.notes) {
      if (n.hit) continue;
      n.y += dt * 46;
      if (n.el) n.el.style.top = n.y + "%";
      if (n.y > 104) {
        n.hit = true; m.combo = 0;
        if (n.el) n.el.remove();
        $("#miniStatus").textContent = `Combo: x0 · Trafienia: ${m.hits}/${m.total} · Punkty: ${m.score} · Gęś: „Tempo, drużyno, tempo!”`;
      }
    }
    m.notes = m.notes.filter((n) => !n.hit);
    if (m.spawned >= m.total && m.notes.length === 0) {
      const reward = Math.round(m.score / 25);
      state.eggs += reward; state.eggsTotal += reward;
      bond(m.bestCombo >= 8 ? 6 : 3);
      toast(`🎵 Kolęda skończona: ${m.hits}/${m.total} trafień, najlepsze combo x${m.bestCombo}, +${reward}🥚. Chór drobiu kłania się.`);
      partySay(2, "ŚPIEWAŁEM Z KURAMI. I BYŁO PIĘKNIE.");
      endMini(true);
    }
  }
}

/* ---------- Tryb foto ---------- */
function togglePhoto(force) {
  if (!state || state.mode === "title") return false;
  const on = force !== undefined ? force : !state.photo;
  state.photo = on;
  $("#photoFrame").hidden = !on;
  if (document.body && document.body.classList) document.body.classList.toggle("photo-mode", on);
  if (on) {
    if (state.mode === "playing") state.mode = "photo";
    partySay(2, "Zdjęcie! Czy wyglądam jak strażnik?!");
  } else if (state.mode === "photo") state.mode = "playing";
  return on;
}
function downloadPhoto() {
  try {
    if (typeof canvas.toDataURL !== "function") return false;
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = "ogorczak-droga-do-watykanu.png";
    if (typeof a.click === "function") a.click();
    unlockAchievement("photo");
    toast("📸 Zdjęcie zapisane. Lucyfer twierdzi, że wyszedł najlepiej.");
    return true;
  } catch (_) { return false; }
}

/* ---------- New Game+ ---------- */
function startNewGamePlus() {
  if (!state) return false;
  const keep = {
    eggs: state.eggs, eggsTotal: state.eggsTotal, bond: state.care.bond,
    achievements: state.achievements, feathersFound: state.feathersFound,
    ngPlus: state.ngPlus + 1, score: state.score,
  };
  state = freshState();
  state.eggs = keep.eggs; state.eggsTotal = keep.eggsTotal;
  state.care.bond = keep.bond; state.achievements = keep.achievements;
  state.feathersFound = keep.feathersFound; state.ngPlus = keep.ngPlus;
  state.score = keep.score;
  state.mode = "playing";
  resetZoneEntities();
  // reset pickups/candles
  for (const z of ZONES) {
    for (const pk of z.pickups) pk.taken = false;
    if (z.candles) for (const c of z.candles) c.lit = false;
    z.enemies = z.enemies.filter((e) => !e.eventChick);
  }
  $("#pauseMenu").hidden = true;
  $("#ngPlusButton").hidden = true;
  $("#titleScreen").hidden = true;
  $("#hud").hidden = false;
  unlockAchievement("ngplus");
  travelTo("farm", false);
  bigBanner(`🌙 NEW GAME+ x${state.ngPlus} 🌙`, 2.4);
  toast(`🌙 New Game+ x${state.ngPlus}: drób silniejszy i szybszy, ale jajka, więź i pióra zostają. Piotr: „Spokojnie. Znam skrót. Jeszcze raz”`);
  updateHud(true); saveGame(true);
  return true;
}

/* ---------- Aktualizacje 5.0 w pętli ---------- */
function updateV5(dt) {
  // Overdrive
  if (state.overdrive.t > 0) {
    state.overdrive.t = Math.max(0, state.overdrive.t - dt);
    state.overdrive.meter = clamp(state.overdrive.t / 8 * 100, 0, 100);
    if (state.overdrive.t <= 0) { state.overdrive.meter = 0; toast("🌈 Overdrive się skończył. Drób wraca do normy. Prawie."); }
  }
  // Pogoda
  state.weather.t -= dt;
  if (state.weather.t <= 0) rollWeather(false);
  // Losowe zdarzenia
  state.event.t -= dt;
  if (state.event.activeT > 0) state.event.activeT = Math.max(0, state.event.activeT - dt);
  if (state.event.t <= 0 && !state.mini) triggerEvent();
  // Prezenty Lucyfera
  state.catGiftT -= dt;
  if (state.catGiftT <= 0) { state.catGiftT = 55 + Math.random() * 45; catGift(); }
  // Ambient gdakanie
  state.cluckT -= dt;
  if (state.cluckT <= 0) { state.cluckT = 12 + Math.random() * 16; cluck(); }
  // Odzywki drużyny
  banterT -= dt;
  if (banterBubble) { banterBubble.t -= dt; if (banterBubble.t <= 0) banterBubble = null; }
  if (banterT <= 0) {
    banterT = 30 + Math.random() * 26;
    if (state.hearts <= 1) partySay(2, "MAŁO SERC! MAŁO SERC! FONTANNA, GDZIE JEST FONTANNA?!");
    else if (state.care.hunger < 25) partySay(1, "Lucyfer głodny. Ryba. Spokojnie, ale szybko.");
    else {
      const line = PARTY_BANTER[Math.floor(Math.random() * PARTY_BANTER.length)];
      partySay(line.who, line.text);
    }
  }
  updateNpcs(dt);
  updateAmbient(dt);
  updateSecrets();
  // Ślady kroków zanikają
  for (const f of state.footprints) f.life -= dt;
  state.footprints = state.footprints.filter((f) => f.life > 0);
  // Towarzysze i kot też zostawiają ślady
  if (Math.random() < dt * 7) {
    for (let i = 0; i < 3; i++) {
      if (i === state.heroIdx) continue;
      const c = state.companions[i];
      if (c.moving) footstep(c.x, c.y, c.facing, false);
    }
    if (state.cat.moving) footstep(state.cat.x, state.cat.y, state.cat.facing, false);
  }
  if (state.bannerT > 0) {
    state.bannerT -= dt;
    if (state.bannerT <= 0) $("#bigBanner").hidden = true;
  }
  state.shake = Math.max(0, state.shake - dt * 26);
}

/* ---------- Renderowanie (bez shadowBlur) ---------- */
function resize() {
  const maxDpr = settings.quality === "low" ? 1 : settings.quality === "medium" ? 1.25 : 1.5;
  view.dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  view.w = window.innerWidth; view.h = window.innerHeight;
  canvas.width = Math.round(view.w * view.dpr);
  canvas.height = Math.round(view.h * view.dpr);
  vignetteCanvas = null;
}
window.addEventListener("resize", resize);

function buildStaticLayer() {
  const z = zone();
  staticCanvas = document.createElement("canvas");
  staticCanvas.width = ZW; staticCanvas.height = ZH;
  const g = staticCanvas.getContext("2d");
  const bg = images[z.bg];
  if (imgReady(bg)) {
    // Tło fotograficzne jako daleka scena + przyciemnienie ku ziemi
    g.drawImage(bg, 0, 0, ZW, 620);
    const fade = g.createLinearGradient(0, 380, 0, 700);
    fade.addColorStop(0, "rgba(10,12,28,0)");
    fade.addColorStop(1, "rgba(10,12,28,.55)");
    g.fillStyle = fade; g.fillRect(0, 380, ZW, 320);
  }
  // Ziemia proceduralna
  const ground = g.createLinearGradient(0, 520, 0, ZH);
  ground.addColorStop(0, z.ground[0]); ground.addColorStop(1, z.ground[1]);
  g.fillStyle = ground; g.fillRect(0, 540, ZW, ZH - 540);
  // Ścieżki
  g.strokeStyle = "rgba(240,220,180,.35)"; g.lineCap = "round";
  g.lineWidth = 92;
  g.beginPath(); g.moveTo(120, 860);
  g.bezierCurveTo(700, 720, 1300, 900, 1850, 760);
  g.bezierCurveTo(2050, 700, 2200, 560, 2220, 470); g.stroke();
  g.lineWidth = 54; g.strokeStyle = "rgba(240,220,180,.22)";
  g.beginPath(); g.moveTo(420, 1000); g.bezierCurveTo(900, 860, 1500, 980, 2150, 900); g.stroke();
  // Detale ziemi: tanie plamki, raz na strefę
  let seed = z.id.length * 977 + 12345;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let i = 0; i < 420; i++) {
    g.fillStyle = rnd() > .5 ? "rgba(255,255,255,.07)" : "rgba(0,0,0,.13)";
    g.beginPath();
    g.ellipse(rnd() * ZW, 560 + rnd() * (ZH - 580), 8 + rnd() * 42, 3 + rnd() * 9, 0, 0, TAU);
    g.fill();
  }
  // Winieta strefy na brzegach
  const edge = g.createLinearGradient(0, 0, 0, ZH);
  edge.addColorStop(0, "rgba(5,8,20,.35)"); edge.addColorStop(.25, "rgba(5,8,20,0)");
  edge.addColorStop(1, "rgba(5,8,20,.4)");
  g.fillStyle = edge; g.fillRect(0, 0, ZW, ZH);
  staticDirty = false;
}
function depthScale(y) { return .72 + (y / ZH) * .58; }
function drawSprite(img, x, y, h, facing, alpha) {
  if (!imgReady(img)) return;
  const w = h * (imgW(img) / imgH(img));
  ctx.save();
  ctx.globalAlpha = alpha ?? 1;
  ctx.translate(x, y);
  if (facing < 0) ctx.scale(-1, 1);
  ctx.drawImage(img, -w / 2, -h, w, h);
  ctx.restore();
}
function drawSpriteEx(img, x, y, h, facing, alpha, rot = 0, scaleX = 1, scaleY = 1) {
  if (!imgReady(img)) return;
  const w = h * (imgW(img) / imgH(img));
  ctx.save();
  ctx.globalAlpha = alpha ?? 1;
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale((facing < 0 ? -1 : 1) * scaleX, scaleY);
  ctx.drawImage(img, -w / 2, -h, w, h);
  ctx.restore();
}
/* Arkusz animacji 4x3: wiersz 0 stanie, 1 chód, 2 bieg; kolumny = klatki nóg */
function drawAnimFrame(sheet, row, col, x, y, h, facing, alpha, rot = 0) {
  if (!imgReady(sheet)) return false;
  const cw = imgW(sheet) / 4, ch = imgH(sheet) / 3;
  const w = h * (cw / ch);
  ctx.save();
  ctx.globalAlpha = alpha ?? 1;
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(facing < 0 ? -1 : 1, 1);
  ctx.drawImage(sheet, col * cw, row * ch, cw, ch, -w / 2, -h, w, h);
  ctx.restore();
  return true;
}
function drawShadow(x, y, rx) {
  ctx.fillStyle = "rgba(0,0,0,.34)";
  ctx.beginPath(); ctx.ellipse(x, y + 4, rx, rx * .28, 0, 0, TAU); ctx.fill();
}
let weatherPts = [];
function drawWeather(time, dt) {
  const kind = state.weather.kind;
  const zoneKind = zone().weather;
  const max = settings.quality === "low" ? 30 : settings.quality === "medium" ? 60 : 100;
  while (weatherPts.length < max) weatherPts.push({ x: Math.random() * view.w, y: Math.random() * view.h, s: .4 + Math.random(), ph: Math.random() * TAU });
  if (weatherPts.length > max) weatherPts.length = max;
  if (kind === "rain") {
    ctx.strokeStyle = "rgba(160,205,255,.55)"; ctx.lineWidth = 1.6; ctx.beginPath();
    for (const pt of weatherPts) {
      pt.y += 520 * pt.s * dt; pt.x += 90 * dt;
      if (pt.y > view.h + 14) { pt.y = -14; pt.x = Math.random() * view.w; }
      ctx.moveTo(pt.x, pt.y); ctx.lineTo(pt.x - 4, pt.y + 15 * pt.s);
    }
    ctx.stroke();
    return;
  }
  if (kind === "wind") {
    // liście i pióra niesione wiatrem
    for (const pt of weatherPts) {
      pt.x += (190 + 90 * pt.s) * dt;
      pt.y += Math.sin(time / 500 + pt.ph) * 46 * dt;
      if (pt.x > view.w + 16) { pt.x = -16; pt.y = Math.random() * view.h; }
      ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(time / 420 + pt.ph);
      ctx.globalAlpha = .75;
      ctx.fillStyle = pt.s > .85 ? "#ffffff" : "#9fe870";
      ctx.beginPath(); ctx.ellipse(0, 0, 7 * pt.s, 3 * pt.s, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    return;
  }
  const colors = { fireflies: "#d8ff8a", snow: "#ffffff", dust: "#d8c9a8", gold: "#ffd98a", petals: "#ffc7dd", stars: "#cfe3ff" };
  const drawKind = kind === "snow" ? "snow" : zoneKind;
  ctx.fillStyle = colors[drawKind] || "#fff";
  for (const pt of weatherPts) {
    pt.y += (drawKind === "snow" ? 34 : 10) * pt.s * dt;
    pt.x += Math.sin(time / 900 + pt.ph) * 16 * dt;
    if (pt.y > view.h + 6) { pt.y = -6; pt.x = Math.random() * view.w; }
    const tw = drawKind === "fireflies" || drawKind === "gold" ? .45 + .55 * Math.abs(Math.sin(time / 420 + pt.ph)) : .8;
    ctx.globalAlpha = tw * .85;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, drawKind === "snow" ? 2.8 * pt.s : 2 * pt.s, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (kind === "sun") { // miękkie promienie
    ctx.fillStyle = "rgba(255,214,120,.07)";
    ctx.beginPath(); ctx.moveTo(view.w * .72, 0); ctx.lineTo(view.w, 0); ctx.lineTo(view.w * .55, view.h); ctx.lineTo(view.w * .3, view.h); ctx.closePath(); ctx.fill();
  }
}
function darknessFactor() {
  // 18:00 (start) -> 24:00 (finał): dzień, zmierzch, noc
  const t = clamp(state.questIdx / (QUESTS.length - 1), 0, 1);
  return t;
}
function drawDayCycle(time) {
  const t = darknessFactor();
  if (t > .12) {
    const dusk = clamp((t - .12) / .4, 0, 1);
    ctx.fillStyle = `rgba(255,122,60,${.14 * dusk * (1 - clamp((t - .55) / .45, 0, 1))})`;
    ctx.fillRect(0, 0, view.w, view.h);
  }
  const night = clamp((t - .45) / .55, 0, 1);
  if (night > 0) {
    ctx.fillStyle = `rgba(8,12,42,${.34 * night})`;
    ctx.fillRect(0, 0, view.w, view.h);
    // gwiazdy (deterministyczne, tanie)
    ctx.fillStyle = "#ffffff";
    for (let i = 0; i < 70; i++) {
      const x = (i * 173.3) % view.w, y = (i * 97.7) % (view.h * .55);
      ctx.globalAlpha = night * (.35 + .65 * Math.abs(Math.sin(time / 700 + i)));
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;
    // latarnie przy rekwizytach
    for (const prop of zone().props) {
      const lx = prop.x - cam.x, ly = prop.y - 120 * depthScale(prop.y) - cam.y;
      if (lx < -180 || lx > view.w + 180 || ly < -180 || ly > view.h + 180) continue;
      const g = ctx.createRadialGradient(lx, ly, 6, lx, ly, 150);
      g.addColorStop(0, `rgba(255,196,96,${.30 * night})`);
      g.addColorStop(1, "rgba(255,196,96,0)");
      ctx.fillStyle = g; ctx.fillRect(lx - 150, ly - 150, 300, 300);
      ctx.fillStyle = `rgba(255,220,150,${.9 * night})`;
      ctx.beginPath(); ctx.arc(lx, ly, 4.5, 0, TAU); ctx.fill();
    }
  }
}
function speechBubble(x, y, text) {
  ctx.font = "800 14px system-ui";
  const w = Math.min(320, ctx.measureText(text).width + 26);
  ctx.fillStyle = "rgba(255,248,231,.94)";
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - 34, w, 34, 14); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - 7, y - 2); ctx.lineTo(x + 7, y - 2); ctx.lineTo(x, y + 9); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#2a1a00"; ctx.textAlign = "center";
  ctx.fillText(text, x, y - 12, w - 16);
}
function draw(time, dt) {
  if (!state) return;
  if (staticDirty || !staticCanvas) buildStaticLayer();
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  // Kamera
  const p = state.player;
  cam.x = clamp(p.x - view.w / 2, 0, Math.max(0, ZW - view.w));
  cam.y = clamp(p.y - view.h * .58, 0, Math.max(0, ZH - view.h));
  if (ZW < view.w) cam.x = (ZW - view.w) / 2;
  if (ZH < view.h) cam.y = (ZH - view.h) / 2;
  ctx.fillStyle = "#0a1024"; ctx.fillRect(0, 0, view.w, view.h);
  ctx.save();
  const shakeX = settings.shake && state.shake > 0 ? (Math.random() - .5) * state.shake * 2 : 0;
  const shakeY = settings.shake && state.shake > 0 ? (Math.random() - .5) * state.shake * 1.4 : 0;
  ctx.translate(-cam.x + shakeX, -cam.y + shakeY);
  ctx.drawImage(staticCanvas, 0, 0);
  const vx0 = cam.x - 220, vx1 = cam.x + view.w + 220, vy0 = cam.y - 260, vy1 = cam.y + view.h + 160;
  const visible = (x, y) => x > vx0 && x < vx1 && y > vy0 && y < vy1;

  // Znacznik celu zadania
  const q = quest();
  if (q.zone === state.zoneId && state.mode !== "win") {
    const pulse = 1 + Math.sin(time / 260) * .16;
    ctx.strokeStyle = "rgba(255,210,63,.9)"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(q.target.x, q.target.y + 8, 54 * pulse, 18 * pulse, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = "#ffd23f"; ctx.font = "900 34px system-ui"; ctx.textAlign = "center";
    ctx.fillText("▼", q.target.x, q.target.y - 118 + Math.sin(time / 300) * 8);
  }

  // Obiekty sortowane po Y (głębia 2.5D) — tylko widoczne
  const drawables = [];
  for (const prop of zone().props) if (visible(prop.x, prop.y)) drawables.push({ y: prop.y, kind: "prop", o: prop });
  for (const npc of zone().npcs) if (npcVisible(npc) && visible(npc.x, npc.y)) drawables.push({ y: npc.y, kind: "npc", o: npc });
  for (const e of allEnemies()) if (e.alive && visible(e.x, e.y)) drawables.push({ y: e.y, kind: "enemy", o: e });
  if (zone().candles) for (const c of zone().candles) if (visible(c.x, c.y)) drawables.push({ y: c.y, kind: "candle", o: c });
  // Drużyna: lider + towarzysze z własnym AI formacji
  for (let hi = 0; hi < 3; hi++) {
    if (hi === state.heroIdx) continue;
    const c = state.companions[hi];
    drawables.push({ y: c.y, kind: "hero", o: { hi, x: c.x, y: c.y, facing: c.facing, moving: c.moving, leader: false, vx: c.vx, vy: c.vy, phase: c.phase } });
  }
  drawables.push({ y: lucyferPos.y, kind: "lucyfer", o: lucyferPos });
  drawables.push({ y: p.y, kind: "hero", o: { hi: state.heroIdx, x: p.x, y: p.y, facing: p.facing, moving: p.moving, leader: true, vx: p.vx, vy: p.vy, phase: p.animPhase, dash: p.dashT > 0 } });
  drawables.sort((a, b) => a.y - b.y);

  // Pickupy pod postaciami
  for (const pk of zone().pickups) {
    if (pk.taken || !visible(pk.x, pk.y)) continue;
    const bob = Math.sin(pk.phase) * 5, s = depthScale(pk.y);
    drawShadow(pk.x, pk.y + 8, 20 * s);
    if (pk.kind === "egg") { ctx.font = `${30 * s}px serif`; ctx.textAlign = "center"; ctx.fillText("🥚", pk.x, pk.y + bob); }
    else if (pk.kind === "note") { ctx.font = `${30 * s}px serif`; ctx.textAlign = "center"; ctx.fillText("🪶", pk.x, pk.y + bob); }
    else if (pk.kind === "ticketMarcin") { ctx.font = `${38 * s}px serif`; ctx.textAlign = "center"; ctx.fillText("🎟️", pk.x, pk.y + bob); }
    else if (pk.kind === "pierog") drawSprite(images.pierog, pk.x, pk.y + 16 + bob, 56 * s, 1);
    else if (pk.kind === "gift") { ctx.font = `${40 * s}px serif`; ctx.textAlign = "center"; ctx.fillText("🎁", pk.x, pk.y + bob); }
    else drawSprite(images[pk.kind === "golden" ? "zloteJajko" : pk.kind], pk.x, pk.y + 14 + bob, 52 * s, 1);
  }

  // Ślady kroków (tęczowe w Overdrive)
  for (const f of state.footprints) {
    if (!visible(f.x, f.y)) continue;
    ctx.globalAlpha = clamp(f.life / 2.6, 0, 1) * .5;
    ctx.fillStyle = f.rainbow ? `hsl(${f.hue},95%,62%)` : "rgba(40,28,16,.8)";
    ctx.beginPath(); ctx.ellipse(f.x, f.y, 11, 4.5, f.facing * .4, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Ukryte złote pióro
  for (const f of SECRET_FEATHERS) {
    if (f.zone !== state.zoneId || state.feathersFound.includes(f.id) || !visible(f.x, f.y)) continue;
    const bob = Math.sin(time / 360) * 7;
    const g = ctx.createRadialGradient(f.x, f.y - 40 + bob, 4, f.x, f.y - 40 + bob, 70);
    g.addColorStop(0, "rgba(255,210,63,.5)"); g.addColorStop(1, "rgba(255,210,63,0)");
    ctx.fillStyle = g; ctx.fillRect(f.x - 70, f.y - 110 + bob, 140, 140);
    ctx.font = "46px serif"; ctx.textAlign = "center";
    ctx.fillText("🪶", f.x, f.y + bob);
  }
  // Mini-gry w świecie: checkpointy wyścigu, ziarno i kury
  if (state.mini && state.mini.kind === "race") {
    state.mini.pts.forEach((pt, i) => {
      if (i < state.mini.idx) return;
      const active = i === state.mini.idx;
      const pulse = active ? 1 + Math.sin(time / 200) * .18 : 1;
      ctx.strokeStyle = active ? "rgba(127,212,255,.95)" : "rgba(127,212,255,.35)";
      ctx.lineWidth = active ? 5 : 3;
      ctx.beginPath(); ctx.ellipse(pt.x, pt.y + 8, 62 * pulse, 21 * pulse, 0, 0, TAU); ctx.stroke();
      ctx.font = `${active ? 40 : 28}px serif`; ctx.textAlign = "center";
      ctx.fillText(active ? "🦆" : "📍", pt.x, pt.y - 54 + Math.sin(time / 300 + i) * 6);
    });
  }
  if (state.mini && state.mini.kind === "feed") {
    for (const grain of state.mini.grains) {
      ctx.font = "26px serif"; ctx.textAlign = "center";
      ctx.fillText("🌾", grain.x, grain.y);
    }
    for (const hen of state.mini.hens) {
      const s2 = depthScale(hen.y);
      drawShadow(hen.x, hen.y + 6, 36 * s2);
      const peck = Math.max(0, Math.sin(hen.phase * 1.6)) * .16;
      drawSpriteEx(images.kura, hen.x, hen.y + Math.abs(Math.sin(hen.phase)) * -4, 96 * s2, hen.facing, 1, peck * hen.facing, 1, 1 - peck * .5);
    }
  }
  // Ambient: motyle, świetliki, pióra, ptaki
  for (const a of state.ambient) {
    if (!visible(a.x, a.y)) continue;
    if (a.kind === "butterfly") {
      const flap = Math.abs(Math.sin(time / 90 + a.phase));
      ctx.font = `${20 + flap * 8}px serif`; ctx.textAlign = "center";
      ctx.fillText("🦋", a.x, a.y - 30 + Math.sin(time / 300 + a.phase) * 8);
    } else if (a.kind === "firefly") {
      ctx.globalAlpha = .35 + .65 * Math.abs(Math.sin(time / 480 + a.phase));
      ctx.fillStyle = "#e6ff9a";
      ctx.beginPath(); ctx.arc(a.x, a.y - 36, 3.2, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    } else if (a.kind === "feather") {
      ctx.save(); ctx.translate(a.x, a.y - 40); ctx.rotate(Math.sin(time / 600 + a.phase) * .8);
      ctx.font = "24px serif"; ctx.textAlign = "center"; ctx.fillText("🪶", 0, 0);
      ctx.restore();
    } else if (a.kind === "bird" && a.t <= 0) {
      ctx.font = "34px serif"; ctx.textAlign = "center";
      ctx.fillText("🕊️", a.x, a.y);
    }
  }

  for (const d of drawables) {
    const o = d.o, s = depthScale(d.y);
    if (d.kind === "prop") {
      drawShadow(o.x, o.y + 8, o.w * .34 * s);
      const glow = o.img === "portal" ? .92 + Math.sin(time / 380) * .08 : 1;
      drawSprite(images[o.img], o.x, o.y + 16, o.w * s * glow, 1);
    } else if (d.kind === "npc") {
      const bob = o.moving ? Math.abs(Math.sin(o.phase * 2.6)) * -6 : Math.sin(time / 520 + o.phase) * 2.4;
      drawShadow(o.x, o.y + 6, 34 * s * (1 + bob / 60));
      const tilt = o.moving ? Math.sin(o.phase * 2.6) * .055 : Math.sin(time / 900 + o.phase) * .02;
      if (o.img) drawSpriteEx(images[o.img], o.x, o.y + bob, (o.id === "indykDuch" || o.id === "indykPokonany" ? 190 : 128) * s, o.facing || 1, 1, tilt);
      else { ctx.font = `${84 * s}px serif`; ctx.textAlign = "center"; ctx.fillText(o.emoji, o.x, o.y - 40 + bob); }
      label(o.x, o.y - 148 * s, o.name);
      if (o.speechT > 0 && o.speech) speechBubble(o.x, o.y - 168 * s, o.speech);
    } else if (d.kind === "enemy") {
      drawShadow(o.x, o.y + 6, (o.kind === "indyk" ? 74 : 42) * s);
      const h = (o.kind === "indyk" ? 215 : o.kind === "ges" ? 132 : 112) * s;
      const dancing = state.overdrive.t > 0;
      const peck = o.peckT < 0 ? Math.sin((o.peckT + .7) / .7 * Math.PI) : 0; // dziobanie
      const telegraph = o.telegraphT > 0;
      const charging = o.chargeT > 0;
      const wob = dancing ? Math.abs(Math.sin(o.phase * 1.8)) * -16 : Math.sin(o.phase) * 4 - peck * 6;
      const rot = dancing ? Math.sin(o.phase * 1.8) * .22
        : o.hurt > 0 ? Math.sin(time / 36) * .3 // trzepot po trafieniu
        : telegraph ? -.16 * (o.facing || 1) // wyciągnięta szyja przed szarżą
        : charging ? .2 * (o.facing || 1)
        : peck * .34 * (o.facing || 1);
      const stretchY = telegraph ? 1.14 : 1 - peck * .12;
      drawSpriteEx(images[o.kind], o.x, o.y + wob, h, o.facing || 1, o.hurt > 0 ? .55 : 1, rot, telegraph ? 1.06 : 1, stretchY);
      if (telegraph) { ctx.font = "900 34px system-ui"; ctx.textAlign = "center"; ctx.fillStyle = "#ff5d8f"; ctx.fillText("!", o.x, o.y - h - 30); }
      if (dancing) { ctx.font = "24px serif"; ctx.textAlign = "center"; ctx.fillText("🎵", o.x + 34 * s, o.y - h - 18 + Math.sin(time / 240 + o.phase) * 6); }
      if (o.maxHp > 1) {
        const w = 76 * s;
        ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(o.x - w / 2, o.y - h - 16, w, 9);
        ctx.fillStyle = "#ff5d8f"; ctx.fillRect(o.x - w / 2 + 1, o.y - h - 15, (w - 2) * clamp(o.hp / o.maxHp, 0, 1), 7);
      }
      if (p.freezeT > 0) { ctx.font = "26px serif"; ctx.textAlign = "center"; ctx.fillText("❄️", o.x, o.y - h - 26); }
    } else if (d.kind === "candle") {
      ctx.font = `${52 * s}px serif`; ctx.textAlign = "center";
      ctx.fillText(o.lit ? "🕯️" : "🕯", o.x, o.y);
      if (o.lit) { ctx.fillStyle = "rgba(255,180,80,.20)"; ctx.beginPath(); ctx.arc(o.x, o.y - 34, 66 * s, 0, TAU); ctx.fill(); }
    } else if (d.kind === "lucyfer") {
      const catSpeed = Math.hypot(state.cat.vx, state.cat.vy);
      const sleeping = state.care.poseT > 0 && state.care.pose === "lucyferSen";
      const stretching = !o.moving && !sleeping && Math.sin(time / 2600) > .86;
      const bob = o.moving ? Math.abs(Math.sin(time / 130)) * -5 : Math.sin(time / 640) * 1.8;
      drawShadow(o.x, o.y + 6, 34 * s * (1 + bob / 50));
      const pose = state.care.poseT > 0 ? state.care.pose : o.moving ? "lucyferSpacer" : "lucyfer";
      drawSpriteEx(images[pose] || images.lucyfer, o.x, o.y + bob, 92 * s, o.facing, 1,
        o.moving ? Math.sin(time / 150) * .05 : 0,
        stretching ? 1.22 : 1, stretching ? .82 : 1 + Math.sin(time / 640) * .015);
      // machający ogon
      ctx.strokeStyle = "#14141c"; ctx.lineWidth = 6 * s; ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(o.x - o.facing * 34 * s, o.y - 34 * s + bob);
      ctx.quadraticCurveTo(o.x - o.facing * 58 * s, o.y - 62 * s + Math.sin(time / 210) * 10, o.x - o.facing * 50 * s, o.y - 88 * s + Math.sin(time / 210 + 1) * 12);
      ctx.stroke();
      if (sleeping) {
        ctx.font = `900 ${20 + Math.sin(time / 400) * 4}px system-ui`; ctx.textAlign = "center"; ctx.fillStyle = "#cfe3ff";
        ctx.fillText("Z z z", o.x + 42 * s, o.y - 96 * s + Math.sin(time / 500) * 5);
      }
    } else if (d.kind === "hero") {
      const hero = HEROES[o.hi];
      const spd = Math.hypot(o.vx || 0, o.vy || 0);
      const runF = clamp(spd / 320, 0, 1.6);
      const phase = (o.phase || 0) + o.hi * 2.1;
      let bob, tilt, squashX = 1, squashY = 1;
      if (o.moving && spd > 30) {
        // cykl chodzenia/biegu: podskok, przechył, squash&stretch
        bob = Math.abs(Math.sin(phase)) * -(5 + runF * 8);
        tilt = Math.sin(phase) * (.05 + runF * .05) + (o.dash ? .24 * o.facing : runF * .07 * o.facing);
        const sq = Math.sin(phase * 2) * .045 * (0.5 + runF);
        squashX = 1 + sq; squashY = 1 - sq;
      } else if (o.hi === 2) { // Marcin idle: nerwowe podskoki
        bob = Math.abs(Math.sin(time / 210)) * -6;
        tilt = Math.sin(time / 170) * .045;
      } else if (o.hi === 1) { // Piotr idle: kamienny spokój, tylko oddech
        bob = Math.sin(time / 900) * 1.2;
        tilt = 0; squashY = 1 + Math.sin(time / 900) * .012;
      } else { // Ogórczak idle: ciepłe kołysanie
        bob = Math.sin(time / 430) * 2.6;
        tilt = Math.sin(time / 520) * .04;
        squashY = 1 + Math.sin(time / 430) * .02;
      }
      drawShadow(o.x, o.y + 6, 38 * s * (1 + bob / 70));
      const alpha = o.leader && p.invuln > 0 && Math.floor(time / 90) % 2 === 0 ? .45 : 1;
      const animSheet = o.hi === 1 ? images.piotrAnim : o.hi === 2 ? images.marcinAnim : null;
      let drewAnim = false;
      if (animSheet && imgReady(animSheet)) {
        // Prawdziwe klatki nóg: stanie / chód / bieg zależnie od prędkości
        const row = (!o.moving || spd < 35) ? 0 : (o.dash || spd >= 335) ? 2 : 1;
        const fps = row === 0 ? 2.2 : row === 1 ? 5 + spd / 45 : 11;
        const col = Math.floor(time / 1000 * fps + o.hi * 1.7) % 4;
        drewAnim = drawAnimFrame(animSheet, row, col, o.x, o.y + bob * .45, 150 * s, o.facing, alpha, tilt * .4);
      }
      if (!drewAnim) drawSpriteEx(images[hero.img], o.x, o.y + bob, 142 * s, o.facing, alpha, tilt, squashX, squashY);
      if (banterBubble && banterBubble.who === o.hi) speechBubble(o.x, o.y - 168 * s, banterBubble.text);
      if (o.leader) {
        ctx.fillStyle = "#ffd23f"; ctx.font = "900 20px system-ui"; ctx.textAlign = "center";
        ctx.fillText("▼", o.x, o.y - 158 * s + Math.sin(time / 240) * 4);
        if (state.shield > 0) { ctx.strokeStyle = "rgba(127,212,255,.75)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(o.x, o.y - 70 * s, 62 * s, 0, TAU); ctx.stroke(); }
        if (p.attackT > 0) { // zamach łyżką
          const a = -1.1 + (0.22 - p.attackT) / 0.22 * 2;
          ctx.save(); ctx.translate(o.x + o.facing * 34, o.y - 78 * s); ctx.rotate(o.facing * a);
          drawSprite(images.lyzka, o.facing * 44, 26, 84 * s, o.facing);
          ctx.restore();
        }
      }
    }
  }
  // Cząsteczki i floatery
  for (const pt of particles) {
    ctx.globalAlpha = clamp(pt.life, 0, 1);
    ctx.fillStyle = pt.color;
    if (pt.feather) {
      ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate((pt.rot || 0) + time / 300);
      ctx.beginPath(); ctx.ellipse(0, 0, pt.size * 1.7, pt.size * .62, 0, 0, TAU); ctx.fill();
      ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, TAU); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = "center";
  for (const f of floaters) {
    ctx.globalAlpha = clamp(f.life, 0, 1);
    if (f.comic) {
      ctx.font = "1000 30px system-ui";
      ctx.lineWidth = 6; ctx.strokeStyle = "rgba(42,26,0,.9)";
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = "#ffd23f";
    } else {
      ctx.font = "900 19px system-ui";
      ctx.fillStyle = f.color;
    }
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // Dynamiczne światło w ciemnych strefach (pre-renderowany gradient)
  if (zone().dark && settings.quality !== "low") {
    const lx = p.x - cam.x, ly = p.y - 70 - cam.y;
    const grad = ctx.createRadialGradient(lx, ly, 60, lx, ly, 460);
    grad.addColorStop(0, "rgba(0,0,0,0)"); grad.addColorStop(1, "rgba(2,4,14,.62)");
    ctx.fillStyle = grad; ctx.fillRect(0, 0, view.w, view.h);
    const cx = lucyferPos.x - cam.x, cy = lucyferPos.y - 40 - cam.y;
    const cg = ctx.createRadialGradient(cx, cy, 8, cx, cy, 150);
    cg.addColorStop(0, "rgba(255,190,90,.20)"); cg.addColorStop(1, "rgba(255,190,90,0)");
    ctx.fillStyle = cg; ctx.fillRect(cx - 150, cy - 150, 300, 300);
  }
  if (p.freezeT > 0) { ctx.fillStyle = "rgba(160,225,255,.10)"; ctx.fillRect(0, 0, view.w, view.h); }
  if (state.overdrive.t > 0) { ctx.fillStyle = `hsla(${Math.floor(time / 14) % 360},95%,62%,.10)`; ctx.fillRect(0, 0, view.w, view.h); }
  drawDayCycle(time);
  drawWeather(time, dt);
  // Winieta z cache
  if (!vignetteCanvas) {
    vignetteCanvas = document.createElement("canvas");
    vignetteCanvas.width = Math.max(2, view.w >> 1); vignetteCanvas.height = Math.max(2, view.h >> 1);
    const g = vignetteCanvas.getContext("2d");
    const grad = g.createRadialGradient(vignetteCanvas.width / 2, vignetteCanvas.height / 2, vignetteCanvas.height * .42, vignetteCanvas.width / 2, vignetteCanvas.height / 2, vignetteCanvas.width * .72);
    grad.addColorStop(0, "rgba(0,0,0,0)"); grad.addColorStop(1, "rgba(0,0,0,.34)");
    g.fillStyle = grad; g.fillRect(0, 0, vignetteCanvas.width, vignetteCanvas.height);
  }
  ctx.drawImage(vignetteCanvas, 0, 0, view.w, view.h);
  drawQuestArrow();
}
function label(x, y, text) {
  ctx.font = "800 15px system-ui";
  const w = ctx.measureText(text).width + 20;
  ctx.fillStyle = "rgba(8,10,26,.72)";
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - 15, w, 28, 14); ctx.fill();
  ctx.fillStyle = "#fff8e7"; ctx.textAlign = "center"; ctx.fillText(text, x, y + 5);
}
function drawQuestArrow() {
  const q = quest();
  if (q.zone !== state.zoneId || state.mode !== "playing") return;
  const sx = q.target.x - cam.x, sy = q.target.y - cam.y;
  if (sx > 60 && sx < view.w - 60 && sy > 60 && sy < view.h - 60) return;
  const cx = view.w / 2, cy = view.h / 2;
  const a = Math.atan2(sy - cy, sx - cx);
  const ex = clamp(sx, 56, view.w - 56), ey = clamp(sy, 96, view.h - 120);
  ctx.save(); ctx.translate(ex, ey); ctx.rotate(a);
  ctx.fillStyle = "#ffd23f";
  ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(-12, -13); ctx.lineTo(-12, 13); ctx.closePath(); ctx.fill();
  ctx.restore();
}
let minimapT = 0;
function drawMinimap(dt) {
  minimapT -= dt;
  if (minimapT > 0) return;
  minimapT = .18;
  const w = minimap.width, h = minimap.height;
  mctx.clearRect(0, 0, w, h);
  mctx.fillStyle = "rgba(20,28,52,.9)"; mctx.fillRect(0, 0, w, h);
  const sx = (x) => x / ZW * w, sy = (y) => y / ZH * h;
  mctx.fillStyle = "rgba(255,210,63,.85)";
  if (zone().portal) { mctx.beginPath(); mctx.arc(sx(zone().portal.x), sy(zone().portal.y), 5, 0, TAU); mctx.fill(); }
  mctx.fillStyle = "#ff8fb3";
  for (const e of allEnemies()) if (e.alive) mctx.fillRect(sx(e.x) - 2, sy(e.y) - 2, 4, 4);
  const q = quest();
  if (q.zone === state.zoneId) {
    mctx.fillStyle = "#ffd23f"; mctx.font = "900 13px system-ui"; mctx.textAlign = "center";
    mctx.fillText("★", sx(q.target.x), sy(q.target.y) + 4);
  }
  mctx.fillStyle = "#9fe870";
  mctx.beginPath(); mctx.arc(sx(state.player.x), sy(state.player.y), 5, 0, TAU); mctx.fill();
  mctx.strokeStyle = "#fff"; mctx.lineWidth = 2; mctx.stroke();
}

/* ---------- HUD ---------- */
function renderParty() {
  $("#partyPortraits").innerHTML = HEROES.map((h, i) =>
    `<figure class="${i === state.heroIdx ? "leader" : ""}"><img src="${IMG_SRC[h.img]}" alt="${h.name}" /><figcaption>${h.name}</figcaption></figure>`).join("");
}
function updateHud(force) {
  if (!state) return;
  setText("hearts", "❤️".repeat(clamp(state.hearts, 0, 8)) || "💀");
  setText("eggs", `🥚 ${state.eggs}`);
  setText("spoons", `🥄 ${state.spoons}/3`);
  setText("score", `⭐ ${state.score}`);
  setText("zoneName", `${zone().name} · ${WEATHER_LABEL[state.weather.kind]}`);
  const mins = 18 * 60 + (state.questIdx / (QUESTS.length - 1)) * 360;
  setText("clock", `🕛 ${String(Math.floor(mins / 60) % 24).padStart(2, "0")}:${String(Math.floor(mins % 60)).padStart(2, "0")} · do północy ${fmtTime(Math.max(0, (24 * 60 - mins) * 10))}`);
  setText("questTitle", quest().title);
  setText("questDesc", quest().desc);
  const q = quest();
  setText("questDist", q.zone === state.zoneId
    ? `📍 ${Math.round(Math.hypot(state.player.x - q.target.x, state.player.y - q.target.y) / 10)} m`
    : `📍 Strefa: ${zoneById(q.zone).short} (mapa M)`);
  setBar("careHunger", state.care.hunger);
  setBar("careHappy", state.care.happy);
  setBar("careEnergy", state.care.energy);
  setText("careBond", "❤️".repeat(bondLevel()) + ` poz. ${bondLevel()}`);
  setText("feathers", `🪶 ${state.feathersFound.length}/3`);
  setText("runTimer", `⏱️ ${fmtTime(state.time)}${state.ngPlus ? ` · NG+${state.ngPlus}` : ""}`);
  setBar("overdriveBar", state.overdrive.meter);
  const od = document.querySelector(".overdrive");
  if (od && od.classList) od.classList.toggle("ready", state.overdrive.meter >= 100 || state.overdrive.t > 0);
  setText("fishCount", String(state.fish));
  setText("yarnCount", String(state.yarn));
  setText("ticketCount", String(state.tickets));
  setText("shieldCount", String(state.shield));
  if (force) renderParty();
}
function renderAchievements() {
  $("#achievementsList").innerHTML = "<strong>🏆 Osiągnięcia</strong>" + ACHIEVEMENTS.map(([id, name, desc]) =>
    `<div class="${state.achievements[id] ? "" : "locked"}">${state.achievements[id] ? "✅" : "🔒"} <b>${name}</b> — ${desc}</div>`).join("");
}
function renderMap() {
  $("#mapNodes").innerHTML = "";
  for (const z of ZONES) {
    const b = document.createElement("button");
    const unlocked = state.unlocked.includes(z.id) || portalUnlocked(z.id);
    b.type = "button";
    b.className = "map-node " + (z.id === state.zoneId ? "current" : unlocked ? "unlocked" : "locked");
    b.style.left = z.map[0] + "%"; b.style.top = z.map[1] + "%";
    b.innerHTML = `${unlocked ? "✦" : "🔒"}<small>${z.short}</small>`;
    b.title = z.name;
    b.onclick = () => {
      if (!unlocked) { toast("🔒 Strefa jeszcze śpi. Idź za zadaniem."); return; }
      $("#worldMap").hidden = true;
      if (state.mode === "map") state.mode = "playing";
      travelTo(z.id, false);
      unlockAchievement("traveler");
    };
    $("#mapNodes").appendChild(b);
  }
}
function openMap() {
  if (!state.hasMap && state.questIdx < 4) toast("🗺️ Mapa skrótów jest w Lesie. Ale podglądnąć można.");
  renderMap(); $("#worldMap").hidden = false; state.mode = "map";
}
function closeMap() { $("#worldMap").hidden = true; if (state.mode === "map") state.mode = "playing"; }

/* ---------- Audio: efekty + muzyka proceduralna ---------- */
let audioCtx = null, musicTimer = null, musicStep = 0;
function ensureAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  if (!audioCtx) audioCtx = new AC();
  if (audioCtx.state === "suspended") audioCtx.resume();
}
function beep(freq, dur = .1, type = "sine", vol = .045) {
  if (!settings.sound) return;
  ensureAudio(); if (!audioCtx) return;
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, audioCtx.currentTime);
  g.gain.exponentialRampToValueAtTime(.0001, audioCtx.currentTime + dur);
  o.connect(g).connect(audioCtx.destination);
  o.start(); o.stop(audioCtx.currentTime + dur);
}
function cluck() { beep(720, .07, "square", .035); setTimeout(() => beep(520, .09, "square", .04), 65); }
function fanfare() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, .18, "triangle", .06), i * 115)); }
const SCALES = {
  farm: [262, 330, 392, 523], forest: [220, 262, 330, 440], market: [294, 370, 440, 587],
  moon: [196, 247, 294, 392], train: [247, 311, 370, 494], catacombs: [175, 220, 262, 349],
  square: [262, 349, 440, 523], basilica: [262, 330, 440, 659],
};
function musicTick() {
  if (!settings.music || !state || state.mode === "title") return;
  const scale = SCALES[state.zoneId] || SCALES.farm;
  const note = scale[[0, 2, 1, 3, 2, 1, 2, 0][musicStep % 8]];
  musicStep++;
  const wasSound = settings.sound; settings.sound = true;
  beep(note, .55, "triangle", .018);
  if (musicStep % 4 === 0) beep(note / 2, .9, "sine", .022);
  settings.sound = wasSound;
}

/* ---------- Pętla gry: stały krok + adaptacyjna jakość ---------- */
let lastTime = 0, accumulator = 0, fpsFrames = 0, fpsTime = 0, fpsValue = 60, lowFpsTime = 0;
const STEP = 1 / 60;
function update(dt) {
  if (!state) return;
  if (state.hitStop > 0) {
    // hit-stop: świat na moment zamiera, cząsteczki żyją dalej
    state.hitStop = Math.max(0, state.hitStop - dt);
  } else if (state.mode === "playing") {
    const worldDt = state.slowmoT > 0 ? dt * .38 : dt;
    state.slowmoT = Math.max(0, state.slowmoT - dt);
    state.time += dt;
    movePlayer(worldDt);
    updateEnemies(worldDt);
    updatePickups(worldDt);
    updateCare(worldDt);
    updateV5(worldDt);
    updateMini(worldDt);
    state.interactTarget = nearestInteract();
    const prompt = $("#interactPrompt");
    if (state.interactTarget) {
      prompt.hidden = false;
      setText("interactText", state.interactTarget.label);
    } else prompt.hidden = true;
  } else if (state.mode === "mini") {
    state.time += dt;
    updateMini(dt);
  }
  for (const pt of particles) {
    pt.x += pt.vx * dt + (state.weather.kind === "wind" ? 60 * dt : 0);
    pt.y += pt.vy * dt;
    pt.vy += (pt.feather ? 55 : 260) * dt;
    if (pt.feather) { pt.vx *= Math.pow(.35, dt); pt.rot = (pt.rot || 0) + dt * 3; }
    pt.life -= dt;
  }
  particles = particles.filter((pt) => pt.life > 0);
  for (const f of floaters) { f.y -= 42 * dt; f.life -= dt; }
  floaters = floaters.filter((f) => f.life > 0);
}
function loop(now) {
  requestAnimationFrame(loop);
  if (!lastTime) lastTime = now;
  let frame = Math.min(.1, (now - lastTime) / 1000);
  lastTime = now;
  // FPS + adaptacyjna jakość
  fpsFrames++; fpsTime += frame;
  if (fpsTime >= .5) {
    fpsValue = Math.round(fpsFrames / fpsTime);
    fpsFrames = 0; fpsTime = 0;
    if (settings.fps) setText("fps", `${fpsValue} FPS · ${settings.quality}`);
    if (fpsValue < 45 && state && state.mode === "playing") {
      lowFpsTime += .5;
      if (lowFpsTime >= 3 && settings.quality !== "low") {
        settings.quality = settings.quality === "high" ? "medium" : "low";
        saveSettings(); resize(); syncSettingsUi();
        toast("⚙️ Obniżono jakość grafiki dla płynności");
        lowFpsTime = 0;
      }
    } else lowFpsTime = 0;
  }
  if (document.hidden) return;
  accumulator += frame;
  let steps = 0;
  while (accumulator >= STEP && steps < 4) { update(STEP); accumulator -= STEP; steps++; }
  if (steps === 4) accumulator = 0;
  draw(now, frame);
  if (state && state.mode !== "title") { drawMinimap(frame); updateHud(); }
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { saveGame(true); accumulator = 0; lastTime = 0; }
});

/* ---------- Start / pauza / ustawienia ---------- */
function startGame(continueSave) {
  ensureAudio();
  const save = continueSave ? loadSave() : null;
  applySave(save);
  state.mode = "playing";
  $("#titleScreen").hidden = true;
  $("#hud").hidden = false;
  $("#pauseMenu").hidden = true;
  unlockAchievement("firstSteps");
  if (bondLevel() >= 3) state.shield = Math.max(state.shield, 1);
  initAmbient();
  rollWeather(true);
  updateHud(true);
  toast(save?.migrated ? "💾 Przeniesiono jajka i łyżki ze starego zapisu" : `✨ ${zone().name} · ${WEATHER_LABEL[state.weather.kind]}`);
  if (!musicTimer) musicTimer = setInterval(musicTick, 460);
}
function togglePause(force) {
  if (!state || state.mode === "title") return;
  const open = force !== undefined ? force : $("#pauseMenu").hidden;
  $("#pauseMenu").hidden = !open;
  if (open) {
    if (state.mode === "playing") state.mode = "paused";
    $("#pauseTitle").textContent = "⏸️ Pauza";
    $("#ngPlusButton").hidden = state.mode !== "win" && !state.finished;
    $("#pauseText").textContent = `Czas: ${fmtTime(state.time)} · Wynik: ${state.score} · Zadanie: ${quest().title}`;
    renderAchievements(); syncSettingsUi();
  } else if (state.mode === "paused") state.mode = "playing";
}
function syncSettingsUi() {
  document.querySelectorAll("#difficultySeg button").forEach((b) => b.classList.toggle("active", b.dataset.diff === settings.difficulty));
  document.querySelectorAll("#qualitySeg button").forEach((b) => b.classList.toggle("active", b.dataset.quality === settings.quality));
  $("#musicToggle").checked = settings.music;
  $("#soundToggle").checked = settings.sound;
  $("#fpsToggle").checked = settings.fps;
  $("#shakeToggle").checked = settings.shake !== false;
  $("#fps").hidden = !settings.fps;
  $("#musicButton").textContent = settings.music ? "🎵" : "🔇";
  $("#soundButton").textContent = settings.sound ? "🔊" : "🔇";
}

/* ---------- Wejście ---------- */
window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (["arrowleft", "arrowright", "arrowup", "arrowdown", " "].includes(key)) event.preventDefault();
  if (!event.repeat && state) {
    if (state.mini && state.mini.kind === "rhythm" && key.startsWith("arrow")) miniAction(key);
    else if (state.mini && state.mini.kind === "fishing" && key === " ") miniAction("space");
    else if (state.mini && state.mini.kind === "feed" && key === "g") throwGrain();
    else if (key === "e" || key === "enter") doInteract();
    else if (key === "j") attack();
    else if (key === "f") activateOverdrive();
    else if (key === "g") { if ($("#activities").hidden) openActivities(); else closeActivities(); }
    else if (key === "p") togglePhoto();
    else if (key === "q") switchHero();
    else if (key === "shift" || key === "x") useAbility();
    else if (key === "v") careFeed();
    else if (key === "c") carePet();
    else if (key === "b") carePlay();
    else if (key === "n") careSleep(false);
    else if (key === "l") toast(`🐈‍⬛ Lucyfer: „${quest().title}. ${quest().desc}”`);
    else if (key === "m") { if ($("#worldMap").hidden) openMap(); else closeMap(); }
    else if (key === "escape") {
      if (state.photo) togglePhoto(false);
      else if (state.mini) cancelMini();
      else if (!$("#activities").hidden) closeActivities();
      else if (!$("#worldMap").hidden) closeMap();
      else if (!$("#shop").hidden) closeShop();
      else togglePause();
    }
  }
  keys.add(key);
});
window.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
canvas.addEventListener("pointerdown", (e) => {
  ensureAudio();
  if (!state || state.mode !== "playing") return;
  if (state.mini && state.mini.kind === "feed") {
    const r = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0 };
    throwGrain(cam.x + (e.clientX - r.left), cam.y + (e.clientY - r.top));
  } else attack();
});

/* Joystick mobilny */
const joystick = $("#joystick"), knob = $("#joystickKnob");
let joyId = null;
joystick.addEventListener("pointerdown", (e) => { joyId = e.pointerId; joystick.setPointerCapture(joyId); moveJoy(e); });
joystick.addEventListener("pointermove", (e) => { if (e.pointerId === joyId) moveJoy(e); });
const endJoy = () => { joyId = null; joy.x = 0; joy.y = 0; knob.style.transform = "translate(-50%,-50%)"; };
joystick.addEventListener("pointerup", endJoy);
joystick.addEventListener("pointercancel", endJoy);
function moveJoy(e) {
  const r = joystick.getBoundingClientRect();
  let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
  let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
  const len = Math.hypot(dx, dy);
  if (len > 1) { dx /= len; dy /= len; }
  joy.x = dx; joy.y = dy;
  knob.style.transform = `translate(calc(-50% + ${dx * 34}px), calc(-50% + ${dy * 34}px))`;
}

/* Przyciski */
$("#startButton").onclick = () => startGame(false);
$("#continueButton").onclick = () => startGame(true);
$("#howButton").onclick = () => { $("#howTo").hidden = !$("#howTo").hidden; };
$("#dialogNext").onclick = advanceDialog;
$("#feedButton").onclick = careFeed;
$("#petButton").onclick = carePet;
$("#playButton").onclick = carePlay;
$("#sleepButton").onclick = () => careSleep(false);
$("#slotFish").onclick = careFeed;
$("#slotYarn").onclick = carePlay;
$("#slotSpoon").onclick = attack;
$("#mapButton").onclick = openMap;
$("#mapClose").onclick = closeMap;
$("#pauseButton").onclick = () => togglePause();
$("#resumeButton").onclick = () => togglePause(false);
$("#saveButton").onclick = () => saveGame(false);
$("#quitButton").onclick = () => { saveGame(true); location.reload(); };
$("#shopClose").onclick = closeShop;
document.querySelectorAll("[data-buy]").forEach((b) => { b.onclick = () => buy(b.dataset.buy); });
$("#musicButton").onclick = () => { settings.music = !settings.music; saveSettings(); syncSettingsUi(); };
$("#soundButton").onclick = () => { settings.sound = !settings.sound; saveSettings(); syncSettingsUi(); };
$("#fullscreenButton").onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
};
document.querySelectorAll("#difficultySeg button").forEach((b) => {
  b.onclick = () => {
    settings.difficulty = b.dataset.diff; saveSettings(); syncSettingsUi();
    if (state) { state.maxHearts = DIFF[settings.difficulty].hearts; state.hearts = Math.min(state.hearts, state.maxHearts); updateHud(true); }
    toast(`⚔️ Trudność: ${DIFF[settings.difficulty].label}`);
  };
});
document.querySelectorAll("#qualitySeg button").forEach((b) => {
  b.onclick = () => { settings.quality = b.dataset.quality; saveSettings(); resize(); syncSettingsUi(); };
});
$("#musicToggle").onchange = (e) => { settings.music = e.target.checked; saveSettings(); syncSettingsUi(); };
$("#soundToggle").onchange = (e) => { settings.sound = e.target.checked; saveSettings(); syncSettingsUi(); };
$("#fpsToggle").onchange = (e) => { settings.fps = e.target.checked; saveSettings(); syncSettingsUi(); };
$("#activitiesButton").onclick = () => { if ($("#activities").hidden) openActivities(); else closeActivities(); };
$("#activitiesClose").onclick = closeActivities;
document.querySelectorAll("[data-mini]").forEach((b) => { b.onclick = () => startMini(b.dataset.mini); });
$("#miniClose").onclick = cancelMini;
$("#fishButton").onclick = () => miniAction("space");
$("#photoButton").onclick = () => togglePhoto();
$("#photoClose").onclick = () => togglePhoto(false);
$("#photoDownload").onclick = downloadPhoto;
$("#ngPlusButton").onclick = startNewGamePlus;
$("#shakeToggle").onchange = (e) => { settings.shake = e.target.checked; saveSettings(); };
$("#touchInteract").onclick = doInteract;
$("#touchAttack").onclick = attack;
$("#touchPet").onclick = carePet;
$("#touchSwitch").onclick = switchHero;

/* ---------- Inicjalizacja ---------- */
state = freshState();
state.mode = "title";
resize();
syncSettingsUi();
if (loadSave()) $("#continueButton").hidden = false;
{ const bt = bestTime(); if (bt) $("#bestTime").textContent = `⏱️ Najlepszy czas przejścia: ${fmtTime(bt)} — pobijesz go?`; }
renderParty();
requestAnimationFrame(loop);

/* Hak testowy / debug */
window.__game = {
  get state() { return state; }, ZONES, QUESTS, startGame, doInteract, attack, careFeed, carePet,
  travelTo, usePortal, advanceQuest, finale, saveGame, loadSave, update, quest, zone,
  setQuest(i) { state.questIdx = i; }, nearestInteract, keys, joy,
  // wersja 5.0
  activateOverdrive, gainOverdrive, startMini, miniAction, cancelMini, throwGrain,
  triggerEvent, togglePhoto, downloadPhoto, startNewGamePlus, bestTime,
  openActivities, closeActivities, rollWeather, catGift, SECRET_FEATHERS, draw,
};
