"use strict";
/*
  Ogórczak: Droga do Watykanu — Ziarno Północy (wersja 8.4)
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
const SAVE_KEY = "ogorczak-ziarno-polnocy-v6";
const SLOT_KEY = (n) => `ogorczak-slot-${n}`;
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
  brainrotTungtung: "assets/brainrot-tungtung.png", brainrotTralalero: "assets/brainrot-tralalero.png",
  brainrotBallerina: "assets/brainrot-ballerina.png", brainrotCappuccino: "assets/brainrot-cappuccino.png",
  brainrotPatapim: "assets/brainrot-patapim.png", brainrotBombardiro: "assets/brainrot-bombardiro.png",
  bgPort: "assets/akt2-port.jpg", bgJungle: "assets/akt2-jungle.jpg", bgDesert: "assets/akt2-desert.jpg",
  bgToasttown: "assets/akt2-toasttown.jpg", bgPineapple: "assets/akt2-pineapple.jpg", bgDeep: "assets/akt2-deep.jpg",
  bgArk: "assets/akt2-ark.jpg", bgKitchen: "assets/akt2-kitchen.jpg",
  brainrotChimpanzini: "assets/brainrot-chimpanzini.png", brainrotLirili: "assets/brainrot-lirili.png",
  brainrotFrigo: "assets/brainrot-frigo.png", brainrotBlueberrinni: "assets/brainrot-blueberrinni.png",
  brainrotOrangutini: "assets/brainrot-orangutini.png", brainrotRhino: "assets/brainrot-rhino.png",
  brainrotGiraffa: "assets/brainrot-giraffa.png",
  mapAct1: "assets/mapa-swiata.jpg", mapAct2: "assets/mapa-akt2.jpg",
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
const EN = (kind, x, y) => ({ kind, x, y, homeX: x, homeY: y, hp: 0, maxHp: 0, alive: true, phase: Math.random() * TAU, hurt: 0, touchCd: 0, vx: 0, vy: 0, facing: 1, chargeT: 0, telegraphT: 0, chargeCd: 2 + Math.random() * 2, chargeDx: 0, chargeDy: 0, peckT: Math.random() * 3, powerCd: 2.2 + Math.random() * 2.4, powerT: 0, powerKind: "", powerX: x, powerY: y, powerDx: 1, powerDy: 0, stunT: 0, rootT: 0, slowT: 0, alpha: 1 });

function zoneEggs(n, seed) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(PK("egg", 220 + ((i * 613 + seed * 197) % 1960), 300 + ((i * 389 + seed * 131) % 640)));
  return out;
}
const ZONES = [
  { id: "farm", name: "🌅 Gospodarstwo i Kurnik", short: "Kurnik", bg: "bgFarm", ground: ["#8a6b42", "#5f7a3d"], weather: "petals", map: [14, 48],
    spawn: { x: 420, y: 760 },
    props: [P("lodowka", 1500, 430, 430, 150, "Lodówkowy tramwaj"), P("domek", 620, 560, 240, 80, "Domek Lucyfera"),
      P("drogowskaz", 1050, 700, 150, 34, "Drogowskaz skrótów"), P("stragan", 1960, 620, 300, 95, "Stragan Kaczki-GPS"),
      P("portal", 2180, 380, 230, 70, "Portal do Lasu Skrótów"),
      { ...P("portal", 260, 430, 190, 60, "Portal do Wioski Skrótów"), to: "village" }],
    npcs: [NPC("lucyfer", "Lucyfer", "lucyfer", 820, 700), NPC("kaczkaGps", "Kaczka-GPS", "kaczka", 1900, 730), NPC("kogut", "Kogut Strażnik", "kura", 1250, 520)],
    enemies: [EN("kura", 1700, 880), EN("kura", 900, 920)],
    pickups: [...zoneEggs(8, 1), PK("fish", 700, 860), PK("yarn", 1150, 840), PK("note", 2050, 900)],
    portal: { x: 2180, y: 430, to: "forest", label: "Las Skrótów" } },
  { id: "forest", name: "🌲 Las Skrótów", short: "Las", bg: "bgForest", ground: ["#3d5a34", "#24381f"], weather: "fireflies", map: [34, 38],
    spawn: { x: 300, y: 780 },
    props: [P("drogowskaz", 1200, 640, 160, 36, "Drogowskaz"), P("portal", 2180, 380, 230, 70, "Portal do Supermarketu"), P("domek", 480, 520, 220, 75, "Chatka kruka")],
    npcs: [NPC("kruk", "Kruk Kartograf", "", 1500, 560, "🐦‍⬛"), NPC("lucyfer", "Lucyfer", "lucyfer", 700, 760), NPC("tungtung", "Tung Tung Tung Sahur", "brainrotTungtung", 1050, 820, "🪵")],
    enemies: [EN("kura", 1100, 850), EN("kaczka", 1750, 800), EN("kura", 2000, 920)],
    pickups: [...zoneEggs(9, 2), PK("fish", 900, 900), PK("yarn", 1650, 880), PK("note", 350, 380), PK("golden", 2250, 900)],
    portal: { x: 2180, y: 430, to: "market", label: "Supermarket" } },
  { id: "market", name: "🛒 Supermarket Północy", short: "Supermarket", bg: "bgMarket", ground: ["#6b6f8a", "#3d405c"], weather: "dust", map: [52, 42],
    spawn: { x: 320, y: 800 },
    props: [P("biletomat", 900, 520, 190, 60, "Biletomat"), P("stragan", 1650, 600, 320, 100, "Stragan"), P("portal", 2180, 380, 230, 70, "Portal na Księżyc")],
    npcs: [NPC("ges", "Gęś-kontrolerka", "ges", 1350, 700), NPC("kaczkaGps", "Kaczka-GPS", "kaczka", 1580, 760), NPC("ballerina", "Ballerina Cappuccina", "brainrotBallerina", 1050, 860, "🩰")],
    enemies: [EN("kaczka", 800, 900), EN("kura", 1900, 880), EN("kaczka", 2050, 760)],
    pickups: [...zoneEggs(9, 3), PK("ticketMarcin", 620, 420), PK("fish", 1200, 920), PK("note", 2250, 880)],
    portal: { x: 2180, y: 430, to: "moon", label: "Pierogowy Księżyc" } },
  { id: "moon", name: "🌕 Pierogowy Księżyc", short: "Księżyc", bg: "bgMoon", ground: ["#cbb894", "#8d7a5c"], weather: "stars", map: [68, 13],
    spawn: { x: 320, y: 800 },
    props: [P("pierog", 1100, 560, 380, 120, "Wielki pieróg"), P("portal", 2180, 380, 230, 70, "Portal do pociągu")],
    npcs: [NPC("lucyfer", "Lucyfer", "lucyfer", 650, 760), NPC("indykPokonany", "Pokonany boss-indyk", "indyk", 1800, 640)],
    enemies: [EN("kura", 900, 880), EN("kaczka", 1400, 900)],
    boss: EN("indyk", 1800, 640),
    pickups: [...zoneEggs(8, 4), PK("golden", 1200, 380), PK("yarn", 700, 920), PK("note", 400, 420)],
    portal: { x: 2180, y: 430, to: "train", label: "Nocny pociąg" } },
  { id: "train", name: "🚂 Nocny pociąg do Rzymu", short: "Pociąg", bg: "bgTrain", ground: ["#7a4a35", "#4a2c20"], weather: "snow", map: [90, 27],
    spawn: { x: 320, y: 800 },
    props: [P("biletomat", 1100, 540, 190, 60, "Biletomat"), P("stragan", 1750, 620, 300, 95, "Wagon restauracyjny"), P("portal", 2180, 380, 230, 70, "Portal do katakumb")],
    npcs: [NPC("ges", "Gęś-kontrolerka", "ges", 1450, 720), NPC("konduktor", "Konduktor Kaczor", "kaczka", 950, 700), NPC("cappuccino", "Cappuccino Assassino", "brainrotCappuccino", 1850, 820, "☕")],
    enemies: [EN("kura", 700, 900), EN("kaczka", 1950, 880)],
    pickups: [...zoneEggs(8, 5), PK("fish", 1300, 920), PK("fish", 2050, 900), PK("note", 500, 430)],
    portal: { x: 2180, y: 430, to: "catacombs", label: "Katakumby" } },
  { id: "catacombs", name: "🕯️ Katakumby pod Rzymem", short: "Katakumby", bg: "bgCatacombs", ground: ["#6e5a44", "#3c2f22"], weather: "dust", map: [72, 38], dark: true,
    spawn: { x: 320, y: 800 },
    props: [P("fontanna", 1200, 620, 320, 105, "Fontanna przebaczenia"), P("portal", 2180, 380, 230, 70, "Portal na Plac")],
    npcs: [NPC("indykDuch", "Boss-indyk", "indyk", 1650, 680), NPC("lucyfer", "Lucyfer", "lucyfer", 700, 780), NPC("patapim", "Brr Brr Patapim", "brainrotPatapim", 1050, 850, "🌳")],
    enemies: [EN("kura", 900, 900), EN("ges", 1950, 880), EN("kaczka", 600, 920)],
    pickups: [...zoneEggs(8, 6), PK("golden", 2250, 900), PK("yarn", 1400, 920), PK("note", 2050, 420)],
    portal: { x: 2180, y: 430, to: "square", label: "Plac św. Piotra" } },
  { id: "square", name: "⛪ Plac św. Piotra", short: "Plac", bg: "bgSquare", ground: ["#8a7f72", "#574e45"], weather: "snow", map: [80, 78],
    spawn: { x: 360, y: 820 },
    props: [P("fontanna", 1050, 600, 340, 110, "Fontanna"), P("drogowskaz", 1650, 700, 160, 36, "Drogowskaz"), P("stragan", 2050, 640, 300, 95, "Stragan"), P("portal", 2180, 360, 240, 72, "Drzwi Bazyliki"),
      { ...P("portal", 270, 430, 190, 60, "Portal do Ogrodów Watykańskich"), to: "gardens" }],
    npcs: [NPC("kaczkaGps", "Kaczka-GPS", "kaczka", 1400, 760), NPC("ges", "Gęś-kontrolerka", "ges", 1850, 780), NPC("kogut", "Kogut Chórzysta", "kura", 800, 700), NPC("bombardiro", "Bombardiro Crocodilo", "brainrotBombardiro", 1200, 520, "🐊")],
    enemies: [EN("kura", 700, 920), EN("kaczka", 1750, 920)],
    candles: [{ x: 620, y: 520, lit: false }, { x: 1250, y: 460, lit: false }, { x: 1900, y: 520, lit: false }],
    pickups: [...zoneEggs(8, 7), PK("fish", 950, 930), PK("note", 300, 420)],
    portal: { x: 2180, y: 410, to: "basilica", label: "Bazylika" } },
  { id: "basilica", name: "✨ Bazylika św. Piotra", short: "Bazylika", bg: "bgBasilica", ground: ["#9a8468", "#5c4a34"], weather: "gold", map: [88, 56], dark: true,
    spawn: { x: 420, y: 840 },
    props: [P("portal", 1500, 420, 330, 95, "Drzwi Północy"), P("fontanna", 800, 640, 300, 100, "Fontanna")],
    npcs: [NPC("lucyfer", "Lucyfer", "lucyfer", 1250, 720), NPC("matkaKura", "Matka Kura", "kura", 1750, 620)],
    enemies: [],
    pickups: [...zoneEggs(5, 8), PK("golden", 2100, 880), PK("note", 500, 450)],
    portal: null },
  { id: "village", name: "🏡 Wioska Skrótów", short: "Wioska", bg: "bgFarm", ground: ["#7d9b4e", "#4e6b34"], weather: "petals", map: [24, 20],
    spawn: { x: 340, y: 800 },
    props: [P("domek", 620, 520, 240, 80, "Domek sołtysa"), P("domek", 1150, 470, 220, 75, "Dom kucharki"), P("domek", 1700, 520, 230, 78, "Dom zielarki"),
      P("stragan", 950, 700, 320, 100, "Rynek wioski"), { ...P("", 1450, 760, 120, 40, "Ognisko festiwalowe"), emoji: "🔥" },
      { ...P("", 1450, 560, 140, 40, "Scena festiwalu"), emoji: "🎪" },
      P("portal", 2180, 380, 230, 70, "Portal nad Jezioro Kaczek"),
      { ...P("portal", 240, 430, 180, 58, "Portal na Gospodarstwo"), to: "farm" }],
    npcs: [NPC("soltys", "Sołtys Kogut", "kura", 760, 700), NPC("kucharka", "Kucharka Kwoka", "kura", 1250, 640), NPC("zielarka", "Zielarka Sowa", "", 1780, 680, "🦉"), NPC("lucyfer", "Lucyfer", "lucyfer", 520, 820)],
    enemies: [EN("kura", 1900, 900), EN("kaczka", 420, 920)],
    pickups: [...zoneEggs(8, 11), PK("herb", 700, 900), PK("berry", 1320, 880), PK("grain", 1050, 920), PK("featherItem", 2050, 860)],
    portal: { x: 2180, y: 430, to: "lake", label: "Jezioro Kaczek" } },
  { id: "lake", name: "🦆 Jezioro Kaczek", short: "Jezioro", bg: "bgForest", ground: ["#4e7d8a", "#2e5566"], weather: "fireflies", map: [14, 68],
    spawn: { x: 340, y: 800 },
    props: [P("fontanna", 900, 580, 320, 105, "Źródło jeziora"), P("drogowskaz", 1400, 700, 160, 36, "Drogowskaz nad wodą"),
      { ...P("", 620, 520, 150, 42, "Pomost rybaka"), emoji: "🎣" }, { ...P("", 1750, 470, 170, 46, "Gniazdo Królowej Gęsi"), emoji: "🪺" },
      P("portal", 2180, 380, 230, 70, "Portal na Dworzec Tramwajowy"),
      { ...P("portal", 240, 430, 180, 58, "Portal do Wioski"), to: "village" }],
    npcs: [NPC("rybak", "Rybak Kaczor", "kaczka", 700, 720), NPC("kaczkaGps", "Kaczka-GPS", "kaczka", 1200, 820), NPC("lucyfer", "Lucyfer", "lucyfer", 500, 850), NPC("tralalero", "Tralalero Tralala", "brainrotTralalero", 1550, 760, "🦈")],
    enemies: [EN("kaczka", 1100, 900), EN("kaczka", 1550, 860), EN("ges", 2050, 920)],
    sideBoss: { ...EN("ges", 1850, 620), bossId: "queenGoose", bossName: "👑 Królowa Gęś" },
    pickups: [...zoneEggs(8, 12), PK("fish", 820, 920), PK("fish", 1600, 930), PK("herb", 450, 880), PK("berry", 1300, 900), PK("golden", 2250, 880)],
    portal: { x: 2180, y: 430, to: "depot", label: "Dworzec Tramwajowy" } },
  { id: "depot", name: "🚋 Dworzec Tramwajowy", short: "Dworzec", bg: "bgTrain", ground: ["#6e6258", "#40382f"], weather: "dust", map: [58, 58],
    spawn: { x: 340, y: 800 },
    props: [P("lodowka", 1050, 460, 430, 150, "Zabytkowy lodówkowy tramwaj"), P("biletomat", 650, 620, 190, 60, "Biletomat dworcowy"),
      P("stragan", 1600, 680, 300, 95, "Kiosk dworcowy"), { ...P("", 1900, 470, 160, 44, "Peron duchów"), emoji: "👻" },
      P("portal", 2180, 380, 230, 70, "Portal do Wioski Skrótów"),
      { ...P("portal", 240, 430, 180, 58, "Portal nad Jezioro"), to: "lake" }],
    npcs: [NPC("zawiadowca", "Zawiadowczyni Gęś", "ges", 820, 740), NPC("konduktor", "Konduktor Kaczor", "kaczka", 1400, 780), NPC("mechanik", "Mechanik Kogut", "kura", 1750, 820)],
    enemies: [EN("kura", 700, 920), EN("kaczka", 1500, 910), EN("ges", 2050, 900)],
    sideBoss: { ...EN("indyk", 1920, 650), bossId: "tramGhost", bossName: "👻 Duch Lodówkowego Tramwaju" },
    pickups: [...zoneEggs(8, 13), PK("grain", 900, 920), PK("twig", 1250, 900), PK("ticketItem", 520, 860), PK("featherItem", 2100, 850)],
    portal: { x: 2180, y: 430, to: "village", label: "Wioska Skrótów" } },
  { id: "gardens", name: "🌿 Ogrody Watykańskie", short: "Ogrody", bg: "bgSquare", ground: ["#5f8a4e", "#38542e"], weather: "petals", map: [67, 68],
    spawn: { x: 340, y: 820 },
    props: [P("fontanna", 950, 600, 330, 108, "Fontanna ogrodowa"), P("pierog", 1650, 520, 330, 110, "Kaplica Pierogowa"),
      P("drogowskaz", 620, 720, 160, 36, "Drogowskaz ogrodowy"), { ...P("", 1350, 760, 150, 42, "Altana kolędników"), emoji: "🎶" },
      P("portal", 2180, 380, 230, 70, "Portal na Plac św. Piotra"),
      { ...P("portal", 240, 430, 180, 58, "Portal na Plac"), to: "square" }],
    npcs: [NPC("ogrodnik", "Ogrodnik Kogut", "kura", 1100, 760), NPC("kucharka", "Kucharka Kwoka", "kura", 1750, 720), NPC("lucyfer", "Lucyfer", "lucyfer", 600, 850)],
    enemies: [EN("kura", 800, 920), EN("kaczka", 1900, 900)],
    pickups: [...zoneEggs(8, 14), PK("herb", 700, 900), PK("herb", 1500, 920), PK("berry", 1200, 900), PK("pierogItem", 1800, 850), PK("golden", 2250, 880)],
    portal: { x: 2180, y: 430, to: "square", label: "Plac św. Piotra" } },
  /* ===== AKT II: Wielka Księga Smaków (9.0) ===== */
  { id: "port", act: 2, name: "⚓ Port Smaków", short: "Port", bg: "bgPort", ground: ["#8a7a5c", "#5c6e7a"], weather: "petals", map: [10, 86],
    spawn: { x: 420, y: 800 },
    props: [P("stragan", 1650, 620, 320, 100, "Stragan Kaczki-GPS"), P("drogowskaz", 1050, 700, 150, 34, "Drogowskaz smaków"),
      { ...P("", 620, 520, 150, 42, "Pomost rybaka"), emoji: "🎣" },
      P("portal", 2180, 380, 230, 70, "Portal do Dżungli Bananowej")],
    npcs: [NPC("lucyfer", "Lucyfer", "lucyfer", 820, 700), NPC("kaczkaGps", "Kaczka-GPS", "kaczka", 1580, 760), NPC("rybak2", "Rybak Morszczuk", "kaczka", 700, 720)],
    enemies: [EN("kaczka", 1700, 900), EN("kura", 1100, 920)],
    pickups: [...zoneEggs(8, 21), PK("fish", 700, 880), PK("banana", 1250, 860), PK("berry", 2050, 900)],
    portal: { x: 2180, y: 430, to: "jungle", label: "Dżungla Bananowa" } },
  { id: "jungle", act: 2, name: "🍌 Dżungla Bananowa", short: "Dżungla", bg: "bgJungle", ground: ["#3d6b34", "#22401f"], weather: "fireflies", map: [19, 28],
    spawn: { x: 320, y: 800 },
    props: [P("drogowskaz", 1200, 640, 160, 36, "Drogowskaz"), { ...P("", 700, 520, 170, 46, "Wodospad bananowy"), emoji: "💦" },
      P("portal", 2180, 380, 230, 70, "Portal na Pustynię Sandałów"),
      { ...P("portal", 240, 430, 180, 58, "Portal do Portu Smaków"), to: "port" }],
    npcs: [NPC("chimpanzini", "Chimpanzini Bananini", "brainrotChimpanzini", 1150, 800, "🍌"), NPC("lucyfer", "Lucyfer", "lucyfer", 620, 820)],
    enemies: [EN("kura", 900, 900), EN("kaczka", 1750, 860), EN("kura", 2050, 920)],
    pickups: [...zoneEggs(9, 22), PK("banana", 800, 900), PK("banana", 1500, 920), PK("berry", 1900, 880), PK("golden", 2250, 900)],
    portal: { x: 2180, y: 430, to: "desert", label: "Pustynia Sandałów" } },
  { id: "desert", act: 2, name: "🏜️ Pustynia Sandałów", short: "Pustynia", bg: "bgDesert", ground: ["#d9b878", "#a8844e"], weather: "dust", map: [47, 15],
    spawn: { x: 320, y: 800 },
    props: [P("fontanna", 1050, 600, 330, 108, "Oaza Lirili"), P("drogowskaz", 1600, 700, 160, 36, "Ślady sandałów"),
      P("portal", 2180, 380, 230, 70, "Portal do Miasta Tostów"),
      { ...P("portal", 240, 430, 180, 58, "Portal do Dżungli"), to: "jungle" }],
    npcs: [NPC("lirili", "Lirili Larila", "brainrotLirili", 1250, 780, "🌵"), NPC("lucyfer", "Lucyfer", "lucyfer", 620, 840)],
    enemies: [EN("kura", 900, 910), EN("ges", 1900, 880)],
    pickups: [...zoneEggs(8, 23), PK("herb", 800, 920), PK("berry", 1500, 900), PK("fish", 1050, 920)],
    portal: { x: 2180, y: 430, to: "toasttown", label: "Miasto Tostów" } },
  { id: "toasttown", act: 2, name: "🍞 Miasto Tostów", short: "Miasto Tostów", bg: "bgToasttown", ground: ["#9a8266", "#66503c"], weather: "petals", map: [46, 53],
    spawn: { x: 340, y: 820 },
    props: [P("stragan", 950, 640, 320, 100, "Piekarnia Kaczki-GPS"), P("biletomat", 1600, 560, 190, 60, "Tostomat"),
      P("portal", 2180, 380, 230, 70, "Portal na Wyspę Ananasową"),
      { ...P("portal", 240, 430, 180, 58, "Portal na Pustynię"), to: "desert" }],
    npcs: [NPC("rhino", "Rhino Toasterino", "brainrotRhino", 1350, 800, "🍞"), NPC("kaczkaGps", "Kaczka-GPS", "kaczka", 900, 780), NPC("piekarka", "Piekarka Kwoka", "kura", 1750, 720)],
    enemies: [EN("kura", 700, 920), EN("kaczka", 1900, 900)],
    pickups: [...zoneEggs(9, 24), PK("toast", 800, 900), PK("toast", 1550, 920), PK("grain", 2050, 880)],
    portal: { x: 2180, y: 430, to: "pineapple", label: "Wyspa Ananasowa" } },
  { id: "pineapple", act: 2, name: "🍍 Wyspa Ananasowa", short: "Wyspa", bg: "bgPineapple", ground: ["#6b8a4e", "#3c5a34"], weather: "fireflies", map: [73, 24],
    spawn: { x: 320, y: 800 },
    props: [P("drogowskaz", 1150, 660, 160, 36, "Drogowskaz wulkanu"), { ...P("", 1750, 470, 180, 48, "Wulkan przypraw"), emoji: "🌋" },
      P("portal", 2180, 380, 230, 70, "Portal do Głębin Jagodowych"),
      { ...P("portal", 240, 430, 180, 58, "Portal do Miasta Tostów"), to: "toasttown" }],
    npcs: [NPC("orangutini", "Orangutini Ananasini", "brainrotOrangutini", 1300, 800, "🍍"), NPC("lucyfer", "Lucyfer", "lucyfer", 620, 840)],
    enemies: [EN("kura", 900, 910), EN("ges", 1850, 900), EN("kaczka", 2050, 800)],
    pickups: [...zoneEggs(8, 25), PK("coconut", 850, 920), PK("coconut", 1600, 900), PK("berry", 1200, 880), PK("golden", 2250, 880)],
    portal: { x: 2180, y: 430, to: "deep", label: "Głębiny Jagodowe" } },
  { id: "deep", act: 2, name: "🫐 Głębiny Jagodowe", short: "Głębiny", bg: "bgDeep", ground: ["#2e5a7a", "#1c3a54"], weather: "fireflies", map: [74, 80], dark: true,
    spawn: { x: 340, y: 800 },
    props: [P("fontanna", 1000, 600, 320, 105, "Źródło smaków"), { ...P("", 1700, 520, 170, 46, "Zatopiona skrzynia"), emoji: "🧰" },
      P("portal", 2180, 380, 230, 70, "Portal na Lodową Arkę"),
      { ...P("portal", 240, 430, 180, 58, "Portal na Wyspę"), to: "pineapple" }],
    npcs: [NPC("blueberrinni", "Blueberrinni Octopusini", "brainrotBlueberrinni", 1300, 800, "🐙"), NPC("lucyfer", "Lucyfer", "lucyfer", 620, 850)],
    enemies: [EN("kaczka", 900, 910), EN("kaczka", 1800, 880), EN("ges", 2050, 920)],
    pickups: [...zoneEggs(8, 26), PK("berry", 850, 920), PK("berry", 1550, 900), PK("fish", 1150, 920), PK("golden", 2250, 900)],
    portal: { x: 2180, y: 430, to: "ark", label: "Lodowa Arka" } },
  { id: "ark", act: 2, name: "🧊 Lodowa Arka Frigo", short: "Arka", bg: "bgArk", ground: ["#7a8a9a", "#46545f"], weather: "snow", map: [87, 52],
    spawn: { x: 340, y: 820 },
    props: [{ ...P("", 1500, 500, 200, 54, "Koło sterowe Arki"), emoji: "☸️" }, P("stragan", 800, 640, 300, 95, "Spiżarnia Arki"),
      P("portal", 2180, 380, 230, 70, "Portal do Kuchni Świata"),
      { ...P("portal", 240, 430, 180, 58, "Portal do Głębin"), to: "deep" }],
    npcs: [NPC("frigo", "Frigo Camelo", "brainrotFrigo", 1550, 760, "🧊"), NPC("lucyfer", "Lucyfer", "lucyfer", 620, 850)],
    enemies: [EN("ges", 1000, 910), EN("kura", 1950, 900)],
    pickups: [...zoneEggs(8, 27), PK("fish", 900, 920), PK("toast", 1850, 920), PK("golden", 2250, 880)],
    portal: { x: 2180, y: 430, to: "kitchen", label: "Kuchnia Świata" } },
  { id: "kitchen", act: 2, name: "🍲 Kuchnia Świata", short: "Kuchnia", bg: "bgKitchen", ground: ["#9a7a54", "#5f4630"], weather: "gold", map: [93, 15], dark: true,
    spawn: { x: 420, y: 840 },
    props: [{ ...P("", 1500, 480, 260, 70, "Wielki Garnek Świata"), emoji: "🍲" }, P("fontanna", 800, 640, 300, 100, "Fontanna bulionu"),
      { ...P("portal", 240, 430, 180, 58, "Portal na Arkę"), to: "ark" }],
    npcs: [NPC("giraffa", "Giraffa Celeste", "brainrotGiraffa", 1250, 780, "🦒"), NPC("lucyfer", "Lucyfer", "lucyfer", 700, 840)],
    enemies: [],
    pickups: [...zoneEggs(5, 28), PK("golden", 2100, 880), PK("berry", 600, 920)],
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

/* AKT II: zadania główne — Wielka Księga Smaków */
const QUESTS2 = [
  { zone: "port", title: "Porozmawiaj z Lucyferem o smakach", desc: "Zupa smakuje jak woda, a mapa blaknie. Lucyfer wyczuwa smaki, których nie widać.", target: { x: 820, y: 700 } },
  { zone: "port", title: "Portal do Dżungli Bananowej", desc: "Pierwszy Składnik Legend: Słodycz Chimpanziniego.", target: { x: 2180, y: 430 } },
  { zone: "jungle", title: "Zdobądź Składnik Słodyczy", desc: "Chimpanzini Bananini pilnuje słodyczy w rytmie dżungli.", target: { x: 1150, y: 800 } },
  { zone: "jungle", title: "Portal na Pustynię Sandałów", desc: "Drugi Składnik: Woda Lirili Larila.", target: { x: 2180, y: 430 } },
  { zone: "desert", title: "Zdobądź Składnik Wody", desc: "Lirili Larila czeka przy oazie. Bez pośpiechu przez piasek.", target: { x: 1250, y: 780 } },
  { zone: "desert", title: "Portal do Miasta Tostów", desc: "Trzeci Składnik: Chrupkość Rhino Toasterino.", target: { x: 2180, y: 430 } },
  { zone: "toasttown", title: "Zdobądź Składnik Chrupkości", desc: "Rhino Toasterino i tosty smakujące jak karton.", target: { x: 1350, y: 800 } },
  { zone: "toasttown", title: "Portal na Wyspę Ananasową", desc: "Czwarty Składnik: Ogień Orangutiniego.", target: { x: 2180, y: 430 } },
  { zone: "pineapple", title: "Zdobądź Składnik Ognia", desc: "Orangutini Ananasini widzi z góry, co Frigo chce wymazać.", target: { x: 1300, y: 800 } },
  { zone: "pineapple", title: "Portal do Głębin Jagodowych", desc: "Piąty Składnik: Głębia Blueberrinniego.", target: { x: 2180, y: 430 } },
  { zone: "deep", title: "Zdobądź Składnik Głębi", desc: "Blueberrinni Octopusini i osiem ramion pomocy.", target: { x: 1300, y: 800 } },
  { zone: "deep", title: "Portal na Lodową Arkę", desc: "Frigo Camelo zamroził Księgę Smaków. Czas porozmawiać z kapitanem.", target: { x: 2180, y: 430 } },
  { zone: "ark", title: "Skonfrontuj się z Frigo Camelo", desc: "Odzyskaj Wielką Księgę Smaków — rozmową albo łyżką.", target: { x: 1550, y: 760 } },
  { zone: "ark", title: "Portal do Kuchni Świata", desc: "Szósty Składnik i Wielki Garnek czekają u Giraffy Celeste.", target: { x: 2180, y: 430 } },
  { zone: "kitchen", title: "Ugotuj smaki świata od nowa", desc: "Giraffa Celeste, sześć Składników i decyzja o losie Księgi.", target: { x: 1250, y: 780 } },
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
  ["sideQuest", "📓 Pomocnik wioski", "Ukończ zadanie poboczne"],
  ["sideAll", "🏡 Bohater skrótów", "Ukończ 8 zadań pobocznych"],
  ["craft", "⚒️ Rzemieślnik skrótów", "Wytwórz przedmiot"],
  ["friend", "💛 Przyjaciel drobiu", "Osiągnij 3. poziom relacji z NPC"],
  ["level5", "⭐ Drużyna na poziomie 5", "Awansuj drużynę na 5. poziom"],
  ["home", "🛋️ Dom jak z bajki", "Kup 3 meble do domu Lucyfera"],
  ["collector", "🗂️ Kolekcjoner", "Zbierz 6 pocztówek ze stref"],
  ["daily", "📅 Codzienny strażnik", "Odbierz nagrodę za wyzwanie dzienne"],
  ["survival", "🌙 Noc w kurniku", "Przetrwaj 5 fal w trybie przetrwania"],
  ["sideBoss", "👑 Pogromca legend", "Pokonaj bossa pobocznego"],
  ["festival", "🎪 Festiwal przed pasterką", "Ukończ wątek zaginionych piór festiwalem"],
  ["explorer", "🧭 Odkrywca", "Odwiedź wszystkie 12 stref"],
  ["brainrotAlly", "🌀 Przyjaciel absurdu", "Zdobądź sojusznika z Rady Absurdu"],
  ["brainrotDefeat", "⚔️ Pogromca memów", "Pokonaj postać z Rady Absurdu"],
  ["council", "👑 Rada Absurdu", "Zdobądź 5 sojuszników Rady Absurdu i zobacz specjalny finał"],
  ["allyPower", "🌀 Moc sojusznika", "Przywołaj moc Rady Absurdu klawiszem X"],
  ["powerTrial", "🏅 Próba Mocy", "Ukończ próbę mocy sojusznika Rady Absurdu"],
  ["sahur", "🌅 Godzina Sahur", "Zbierz ziarno podczas Godziny Sahur Tunga Tunga"],
  ["codex", "📖 Kodeks Absurdu", "Poznaj wszystkie postacie z kodeksu w kolekcjach"],
  ["act2Start", "🍲 Akt II: Księga Smaków", "Rozpocznij Akt II po finale Aktu I"],
  ["seal1", "🧂 Pierwszy Składnik Legend", "Zdobądź Składnik Legend od Strażnika Smaku"],
  ["seals6", "🍽️ Sześć Składników Legend", "Zbierz wszystkie Składniki Legend"],
  ["act2Ally", "💛 Przyjaciel smaku", "Zdobądź sojusznika Strażników Smaku"],
  ["act2Win", "🌈 Smaki uratowane", "Ukończ Akt II: Wielka Księga Smaków"],
  ["act2Secrets4", "🗝️ Łowca sekretów smaku", "Znajdź 4 sekrety stref Aktu II"],
  ["act2SecretsAll", "👑 Mistrz archipelagu", "Znajdź wszystkie 8 sekretów stref Aktu II"],
];
const DIFF = {
  easy: { label: "Łatwy", enemySpeed: .7, enemyHp: .7, damage: 1, hearts: 5, chase: 240 },
  normal: { label: "Normalny", enemySpeed: 1, enemyHp: 1, damage: 1, hearts: 4, chase: 330 },
  hard: { label: "Hardkor", enemySpeed: 1.35, enemyHp: 1.6, damage: 2, hearts: 3, chase: 430 },
};
const NOTES = [
  "🪶 Notatka Lucyfera: „Skrót to obietnica, że istnieje krótsza droga do domu. Idźcie nią razem, drużyno”.",
  "🪶 Notatka Lucyfera: „Kruk trzyma mapę skrótów w archiwum. Nie kradnie map — archiwizuje je. Tak twierdzi. Odbierzcie ją, bo bez niej nie traficie na Księżyc”.",
  "🪶 Notatka Lucyfera: „Gęś-kontrolerka przepuściła indyka bez biletu i od stu lat liczy bilety, żeby nie liczyć lat. Bądźcie dla niej łagodni — ma drugą Łyżkę”.",
  "🪶 Notatka Lucyfera: „Indyk co noc patrzy z Księżyca na Ziemię. Tęskni za kurnikiem, choć nigdy się do tego nie przyzna. Pamiętajcie o tym w walce”.",
  "🪶 Notatka Lucyfera: „Pociąg do Rzymu zawsze spóźnia się o jeden skrót, więc Ziarno wieźcie przy sobie. W katakumbach czeka klucz”.",
  "🪶 Notatka Lucyfera: „Przebaczenie to też skrót. Najkrótszy. Przyda się przy indyku i przy Patapimie”.",
  "🪶 Notatka Lucyfera: „Plac św. Piotra. Prawie północ, prawie dom. Została bazylika i Drzwi — trzymajcie się razem”.",
  "🪶 Notatka Lucyfera: „Jeśli to czytasz, drużyno, to znaczy, że doszliśmy razem aż tutaj. Dziękuję. Teraz otwórzmy Drzwi Północy”.",
];

/* ---------- Stan gry ---------- */
let state = null;
let view = { w: 960, h: 540, dpr: 1 };
let cam = { x: 0, y: 0 };
let keys = new Set();
let joy = { x: 0, y: 0, active: false };
let particles = [], floaters = [];
let staticCanvas = null, staticDirty = true, vignetteCanvas = null;
let settings = { difficulty: "normal", quality: "high", music: true, musicVolume: "medium", sound: true, voice: true, fps: false, shake: true,
  textScale: 1, highContrast: false, hudSize: "small", hudOpacity: .65, hudHidden: false,
  keymap: { interact: "e", attack: "j", overdrive: "f", activities: "g", photo: "p", switchHero: "q", map: "m", inventory: "i", journal: "tab" } };
try { Object.assign(settings, JSON.parse(localStorage.getItem("ogorczak-settings") || "{}")); } catch (_) {}
const saveSettings = () => { try { localStorage.setItem("ogorczak-settings", JSON.stringify(settings)); } catch (_) {} };

function freshState() {
  return {
    mode: "title", zoneId: "farm", questIdx: 0, heroIdx: 0,
    player: { x: 420, y: 760, vx: 0, vy: 0, facing: 1, moving: false, invuln: 0, attackCd: 0, attackT: 0, abilityCd: 0, freezeT: 0, dashT: 0, animPhase: 0, stepT: 0, slipX: 0, slipY: 0, stunT: 0, rootT: 0, slowT: 0 },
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
    v6: defaultV6State(), v8: defaultV8State(), act: 1, act2: defaultAct2State(),
  };
}
function zone() { return zoneById(state.zoneId); }
function quest() {
  if (state && state.act === 2) return QUESTS2[Math.min(state.act2.questIdx, QUESTS2.length - 1)];
  return QUESTS[Math.min(state.questIdx, QUESTS.length - 1)];
}
function bondLevel() { return state.care.bond >= 80 ? 4 : state.care.bond >= 55 ? 3 : state.care.bond >= 30 ? 2 : 1; }

function serializeState() {
  return {
      zoneId: state.zoneId, questIdx: state.questIdx, heroIdx: state.heroIdx,
      hearts: state.hearts, maxHearts: state.maxHearts, eggs: state.eggs, eggsTotal: state.eggsTotal,
      spoons: state.spoons, score: state.score, time: state.time, fish: state.fish, yarn: state.yarn,
      tickets: state.tickets, shield: state.shield, magnet: state.magnet, hasMap: state.hasMap,
      hasSeed: state.hasSeed, hasKey: state.hasKey, care: state.care, unlocked: state.unlocked,
      notes: state.notes, candlesLit: state.candlesLit, achievements: state.achievements,
      ngPlus: state.ngPlus, feathersFound: state.feathersFound, overdriveMeter: state.overdrive.meter,
      v6: serializeV6(), v8: serializeV8(), slot: state.v6.slot || 1, finished: !!state.finished, act: state.act || 1, act2: serializeAct2(),
      x: state.player.x, y: state.player.y,
  };
}
function saveGame(silent) {
  if (!state || state.mode === "title") return false;
  try {
    const data = JSON.stringify(serializeState());
    localStorage.setItem(SAVE_KEY, data);
    localStorage.setItem(SLOT_KEY(state.v6.slot || 1), data);
    if (!silent) toast(`💾 Zapisano przygodę (slot ${state.v6.slot || 1})`);
    return true;
  } catch (_) { return false; }
}
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem(SLOT_KEY(1)) || localStorage.getItem("ogorczak-ziarno-polnocy-v5") || localStorage.getItem("ogorczak-ziarno-polnocy-v4");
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
  state.act = save.act === 2 ? 2 : 1;
  state.finished = !!save.finished || (save.ngPlus || 0) > 0;
  state.act2 = mergeAct2State(save.act2);
  state.v6 = mergeV6State(save.v6);
  state.v8 = mergeV8State(save.v8);
  if (save.slot) state.v6.slot = save.slot;
  if (save.care) Object.assign(state.care, save.care);
  if (Number.isFinite(save.x) && Number.isFinite(save.y)) { state.player.x = save.x; state.player.y = save.y; }
  else { state.player.x = zone().spawn.x; state.player.y = zone().spawn.y; }
  state.heroIdx = clamp(state.heroIdx || 0, 0, 2);
  placeTeamAroundPlayer();
  resetZoneEntities();
}
function placeTeamAroundPlayer() {
  const p = state.player;
  p.x = clamp(Number.isFinite(p.x) ? p.x : zone().spawn.x, 60, ZW - 60);
  p.y = clamp(Number.isFinite(p.y) ? p.y : zone().spawn.y, 180, ZH - 40);
  state.companions.forEach((c, i) => {
    if (!Number.isFinite(c.x) || !Number.isFinite(c.y) || Math.hypot(c.x - p.x, c.y - p.y) > 900) {
      c.x = clamp(p.x - 90 + (i - 1) * 84, 60, ZW - 60);
      c.y = clamp(p.y + 34 + (i % 2) * 30, 180, ZH - 40);
      c.vx = 0; c.vy = 0;
    }
  });
  if (!Number.isFinite(state.cat.x) || !Number.isFinite(state.cat.y) || Math.hypot(state.cat.x - p.x, state.cat.y - p.y) > 900) {
    state.cat.x = clamp(p.x + 130, 60, ZW - 60); state.cat.y = clamp(p.y + 52, 180, ZH - 40);
    state.cat.vx = 0; state.cat.vy = 0;
  }
}
function resetZoneEntities() {
  for (const z of ZONES) {
    // Wrogowie przywołani dialogiem/walką nie wracają po wczytaniu zapisu ani NG+.
    z.enemies = z.enemies.filter((e) => !e.brainrotId && !e.finaleGuard && !e.trialId && !e.survival && !e.eventChick);
    for (const e of z.enemies) { e.alive = true; e.x = e.homeX; e.y = e.homeY; e.hp = 0; e.chargeT = 0; e.telegraphT = 0; e.powerT = 0; e.powerCd = 2.2 + Math.random() * 2.4; e.stunT = 0; e.rootT = 0; e.slowT = 0; e.alpha = 1; e.vx = 0; e.vy = 0; e.act2T = 0; e.act2State = ""; e.act2Dash = 0; }
    for (const n of z.npcs) { n.x = n.homeX; n.y = n.homeY; n.tx = n.homeX; n.ty = n.homeY; n.speechT = 0; }
    if (z.boss) { z.boss.alive = state.questIdx <= 8; z.boss.x = z.boss.homeX; z.boss.y = z.boss.homeY; z.boss.hp = 0; z.boss.summoned = false; z.boss.powerT = 0; z.boss.powerCd = 3; z.boss.stunT = 0; z.boss.rootT = 0; z.boss.slowT = 0; z.boss.alpha = 1; }
    if (z.sideBoss) { const bd = state.v6 && state.v6.bossesDefeated[z.sideBoss.bossId]; z.sideBoss.alive = !bd; z.sideBoss.x = z.sideBoss.homeX; z.sideBoss.y = z.sideBoss.homeY; z.sideBoss.hp = 0; z.sideBoss.summoned = false; z.sideBoss.phase2 = false; z.sideBoss.powerT = 0; z.sideBoss.powerCd = 3; z.sideBoss.stunT = 0; z.sideBoss.rootT = 0; z.sideBoss.slowT = 0; z.sideBoss.alpha = 1; }
  }
  staticDirty = true;
  if (typeof ensureDefeatedTurkey === "function") ensureDefeatedTurkey();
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
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => el.remove(), 3000);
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
const SETKA_ROLES = {
  indyk: "były Strażnik Skrótów · Pierogowy Księżyc", ges: "Gęś-kontrolerka · bileciki do kontroli",
  krolowa: "Królowa Gęś · Jezioro Kaczek", tramwaj: "Duch Lodówkowego Tramwaju · peron duchów",
  tungtung: "Rada Absurdu · Las Skrótów", tralalero: "Rada Absurdu · Jezioro Kaczek",
  ballerina: "Rada Absurdu · supermarket", cappuccino: "Rada Absurdu · nocny pociąg",
  patapim: "Rada Absurdu · katakumby", bombardiro: "Rada Absurdu · Plac św. Piotra",
  chimpanzini: "Strażnik Słodyczy · Dżungla Bananowa", lirili: "Strażniczka Wody · Pustynia Sandałów",
  rhino: "Strażnik Chrupkości · Miasto Tostów", orangutini: "Strażnik Ognia · Wyspa Ananasowa",
  blueberrinni: "Strażnik Głębin · Głębiny Jagodowe", frigo: "Kapitan Arki-Lodówki · antagonista Aktu II",
  giraffa: "Strażniczka Kuchni Świata · finał Aktu II",
};
/* 8.0: osobowość, moc, ruch i głos każdej postaci z filmową sceną. */
const CHARACTER_PROFILES = {
  tungtung: { name: "Tung Tung Tung Sahur", emoji: "🪵", catchphrase: "TUNG. TUNG. TUNG… SAHUR!",
    personality: "Punktualny, życzliwy i uparty drewniany budzik. Wierzy, że nikt nie powinien zaspać ani na sahur, ani na ratowanie północy.",
    power: "Echo kentungana: rytmiczna fala dźwiękowa ogłusza i odrzuca wrogów; uderzenie kijem działa jak dzwon alarmowy.",
    movement: "Sztywne kołysanie jak nakręcana zabawka i stukanie kijem w trzech uderzeniach.",
    trial: "Zbierz 6 nut echa, zanim ucichnie rytm lasu.", voice: { pitch: .4, rate: .78, volume: 1 } },
  tralalero: { name: "Tralalero Tralala", emoji: "🦈", catchphrase: "Tralalero tralala~!",
    personality: "Pewny siebie rekin w niebieskich sneakersach. Uwielbia wyścigi, swagger i melodię, która zostaje w głowie na cały dzień.",
    power: "Sprint na trzech nogach, wysokie skoki i soniczne ugryzienie; w wodzie i na lądzie jest tak samo szybki.",
    movement: "Podskakujący bieg z płetwą machającą jak ręką i śpiewanymi nutkami.",
    trial: "Dotknij 5 checkpointów wyścigu nad jeziorem.", voice: { pitch: 1.25, rate: 1.12, volume: .95 } },
  ballerina: { name: "Ballerina Cappuccina", emoji: "🩰", catchphrase: "Pirouette, drużyno — rytm północy nie poczeka.",
    personality: "Słodka romantyczka i diva w jednym: gracja baletnicy, serce artystki i przekonanie, że supermarket też jest sceną. Żona Cappuccino Assassino.",
    power: "Wir espresso przyciąga i odrzuca, grand jeté przecina powietrze, a Espresso Beam błyszczy jak reflektor.",
    movement: "Ciągłe obroty na palcach, pointy i iskry espresso wokół tutu.",
    trial: "Zbierz 6 iskier espresso w rytmie tańca.", voice: { pitch: 1.25, rate: .95, volume: 1 } },
  cappuccino: { name: "Cappuccino Assassino", emoji: "☕", catchphrase: "Sips quietly. Destroys completely.",
    personality: "Cichy, gorzki i zdeterminowany cappuccino-ninja. Mąż Balleriny; mało mówi, ale dotrzymuje kontraktu co do słowa.",
    power: "Dash między cieniami, teleport za plecy przeciwnika i precyzyjne cięcia dwiema katanami.",
    movement: "Znika w cieniu i pojawia się krótkimi dashami, zostawiając smugę pianki.",
    trial: "Pokonaj 4 cieniowe kury najemnika.", voice: { pitch: .5, rate: .7, volume: .8 } },
  patapim: { name: "Brr Brr Patapim", emoji: "🌳", catchphrase: "Brr brr… Patapim.",
    personality: "Małpa-drzewo i strażnik lasu. Ani dobry, ani zły: cichy, masywny i cierpliwy, dopóki ktoś nie obudzi korzeni.",
    power: "Korzenie unieruchamiają, a mroźny puls obniża temperaturę i spowalnia wszystkich w zasięgu.",
    movement: "Powolne kołysanie koroną, bujający się długi nos, liście i chłodna mgiełka.",
    trial: "Zbierz 5 liści przebaczenia w katakumbach.", voice: { pitch: .28, rate: .6, volume: .95 } },
  bombardiro: { name: "Bombardiro Crocodilo", emoji: "🐊", catchphrase: "BOMBARDIRO CROCODILO!",
    personality: "Chaotyczny krokodyl-bombowiec i rywal Tralalero. Głośny jak alarm, ale po stu latach warty najbardziej marzy o spokoju.",
    power: "Lata, nurkuje i zrzuca bomby obszarowe bez ostrzeżenia; ugryzienie kończy to, czego nie skończył nalot.",
    movement: "Krąży wysoko nad ziemią ze śmigłem, cieniem i nagłymi nurkowaniami.",
    trial: "Zbierz 5 jajek-celów z placu, zanim opadnie kurz.", voice: { pitch: .6, rate: 1.28, volume: 1 } },
  indyk: { name: "Boss-indyk", emoji: "🦃", catchphrase: "Sto lat byłem strażnikiem. Potem… tylko indykiem, który się bał.",
    personality: "Dawny strażnik o zranionej dumie. Ukradł Ziarno ze strachu przed zapomnieniem, nie z chęci władzy.",
    power: "Wachlarz ogona, gdacząca fala i ciężka szarża; przyzywa kury, gdy czuje się osaczony.",
    movement: "Dumnie rozkłada ogon, grzebie nogą i szarżuje z opuszczoną głową.",
    trial: "Pokonany na Księżycu; jego próbą jest przebaczenie.", voice: { pitch: .95, rate: 1.05, volume: .95 } },
  ges: { name: "Gęś-kontrolerka", emoji: "🪿", catchphrase: "Bileciki do kontroli. Serce — bezterminowo.",
    personality: "Urzędowa strażniczka reguł z poczuciem winy. Raz przepuściła indyka bez biletu, bo płakał, i od stu lat próbuje to naprawić.",
    power: "Kasownik biletów, gwizdek odprawiający falę i szyja-telegraf przed precyzyjną szarżą.",
    movement: "Maszeruje jak konduktor, wyciąga szyję i kasuje niewidzialne bilety.",
    trial: "Jej próbą była prawda: wyznanie i oddanie drugiej Łyżki.", voice: { pitch: 1.35, rate: 1.0, volume: .95 } },
  krolowa: { name: "Królowa Gęś", emoji: "👑", catchphrase: "Jezioro jest moje. Bilety… niepotrzebne.",
    personality: "Majestatyczna władczyni Jeziora Kaczek. Rozkazuje gęsiom, bo korona daje jej poczucie kontroli nad wodą i poddanymi.",
    power: "Skrzydłowy podmuch odrzuca drużynę, a świta drobiu staje w jej obronie.",
    movement: "Płynie i kroczy z uniesioną głową, trzepocząc skrzydłami jak wachlarzami.",
    trial: "Boss poboczny nad Jeziorem Kaczek.", voice: { pitch: 1.1, rate: .82, volume: .96 } },
  tramwaj: { name: "Duch Lodówkowego Tramwaju", emoji: "👻", catchphrase: "Następna stacja: wieczność.",
    personality: "Widmowy strażnik trasy, który przez sto lat woził skróty i nie umiał odejść, bo nikt go nie pamiętał.",
    power: "Dzwonek tramwajowy, zimny podmuch z lodówki i znikanie między peronami.",
    movement: "Migocze, unosi się w chłodnej mgle i teleportuje przy dźwięku dzwonka.",
    trial: "Boss poboczny na peronie duchów.", voice: { pitch: .45, rate: .65, volume: .88 } },
  chimpanzini: { name: "Chimpanzini Bananini", emoji: "🍌", catchphrase: "Chimpanzini Bananini!",
    personality: "Małpka w skórce banana, Strażnik Słodyczy. Wierzy, że słodycz to banan zjedzony z przyjaciółmi, nie cukier.",
    power: "Bananowa ślizgawka i rzut skórką: wrogowie ślizgają się i przewracają w rytmie dżungli.",
    movement: "Skacze z gałęzi na gałąź, buja się i ślizga na skórkach.",
    trial: "Rytm dżungli w mini-grze.", voice: { pitch: 1.3, rate: 1.15, volume: 1 } },
  lirili: { name: "Lirili Larila", emoji: "🌵", catchphrase: "Lirili Larila… powoli, drużyno.",
    personality: "Słoń-kaktus w sandałach, Strażniczka Wody. Spokojna jak oaza; pustynia pamięta każdy jej krok.",
    power: "Kolce kaktusa i trąba wodna: fala wody odrzuca wrogów i leczy drużynę.",
    movement: "Kroczy powoli w sandałach, kołysząc trąbą jak wahadłem.",
    trial: "Zagadka o wodzie i cierpliwości.", voice: { pitch: 1.05, rate: .8, volume: .95 } },
  rhino: { name: "Rhino Toasterino", emoji: "🍞", catchphrase: "Rhino Toasterino! Chrupkość to smak, który słychać!",
    personality: "Nosorożec-toster, Strażnik Chrupkości. Śniadanie jest dla niego prawem, a gorący tost — dowodem miłości.",
    power: "Szarża z gorącymi tostami: tosty leczą drużynę i ogłuszają wrogów chrupkością.",
    movement: "Galopuje z parą z tostera, hamuje z piskiem jak przy śniadaniu.",
    trial: "Rozgrzej Miasto Tostów.", voice: { pitch: .8, rate: .95, volume: 1 } },
  orangutini: { name: "Orangutini Ananasini", emoji: "🍍", catchphrase: "Orangutini Ananasini!",
    personality: "Orangutan-ananas, Strażnik Ognia. Z wyspy widzi całą mapę smaków i to, jak blakną bez Księgi.",
    power: "Kokosowe bomby i odporność na ogień; z góry zawsze trafia w cel.",
    movement: "Huśta się na lianach, zrzuca kokosy z precyzją kucharza.",
    trial: "Wyścig po wyspie.", voice: { pitch: .7, rate: .9, volume: 1 } },
  blueberrinni: { name: "Blueberrinni Octopusini", emoji: "🐙", catchphrase: "Blueberrinni Octopusini…",
    personality: "Ośmiornica-jagoda, Strażnik Głębin. Woda wszystko pamięta, więc on pamięta każdy smak świata.",
    power: "Atramentowa chmura i macki: oślepia wrogów i przyciąga skarby z głębin.",
    movement: "Płynie falując mackami, zostawia atramentowe serca.",
    trial: "Prezent z powierzchni.", voice: { pitch: 1.2, rate: .85, volume: .95 } },
  frigo: { name: "Frigo Camelo", emoji: "🧊", catchphrase: "Frigo Camelo. Smaki przetrwają. W lodzie.",
    personality: "Wielbłąd-lodówka, kapitan Arki. Zamroził Księgę Smaków ze strachu przed Wielkim Zepsuciem, nie ze złości.",
    power: "Mroźny podmuch zamraża wodę i drużynę; Arka broni go lodowymi falami.",
    movement: "Kroczy ciężko jak lodówka na pustyni, drzwiczki trzaskają w rytmie fal.",
    trial: "Rozmowa albo walka na Arce.", voice: { pitch: .45, rate: .75, volume: 1 } },
  giraffa: { name: "Giraffa Celeste", emoji: "🦒", catchphrase: "Giraffa Celeste. Idźcie za zapachem.",
    personality: "Żyrafa-arbuz, Strażniczka Kuchni Świata. Z jej szyi widać wszystkie smaki — i to, jak blakną.",
    power: "Promień zapachów z Wielkiego Garnka: leczy drużynę i pokazuje drogę do domu.",
    movement: "Stąpa dostojnie, szyja kołysze się jak łyżka w garnku.",
    trial: "Finał w Kuchni Świata.", voice: { pitch: 1.15, rate: .85, volume: .96 } },
};
let setkaTypeTimer = null;
let setkaCurrentLine = null;
/* 8.1: sygnaturowe głosy postaci — oryginalnie wygenerowane włoskie chanty nazw
   (assets/voices/*.mp3), jak w internetowych brainrotach. */
const SIGNATURE_VOICES = {
  tungtung: "assets/voices/tungtung.mp3", tralalero: "assets/voices/tralalero.mp3",
  ballerina: "assets/voices/ballerina.mp3", cappuccino: "assets/voices/cappuccino.mp3",
  patapim: "assets/voices/patapim.mp3", bombardiro: "assets/voices/bombardiro.mp3",
  indyk: "assets/voices/indyk.mp3", ges: "assets/voices/ges.mp3",
  krolowa: "assets/voices/krolowa.mp3", tramwaj: "assets/voices/tramwaj.mp3",
  chimpanzini: "assets/voices/chimpanzini.mp3", lirili: "assets/voices/lirili.mp3",
  rhino: "assets/voices/rhino.mp3", orangutini: "assets/voices/orangutini.mp3",
  blueberrinni: "assets/voices/blueberrinni.mp3", frigo: "assets/voices/frigo.mp3",
  giraffa: "assets/voices/giraffa.mp3",
};
const signatureAudio = {};
let signatureCurrent = null, signatureTimer = null, signatureDone = null;
function preloadSignatureVoices() {
  if (typeof Audio === "undefined") return;
  for (const [id, src] of Object.entries(SIGNATURE_VOICES)) {
    try {
      if (!signatureAudio[id]) { const a = new Audio(src); a.preload = "auto"; signatureAudio[id] = a; }
      if (signatureAudio[id].load) signatureAudio[id].load();
    } catch (_) {}
  }
}
function stopSignatureVoice() {
  if (signatureTimer) { clearTimeout(signatureTimer); signatureTimer = null; }
  signatureDone = null;
  if (signatureCurrent) {
    try { signatureCurrent.pause(); signatureCurrent.currentTime = 0; } catch (_) {}
    signatureCurrent.onended = null; signatureCurrent.onerror = null;
    signatureCurrent = null;
  }
}
function playSignatureVoice(id, onDone) {
  const finish = () => { const cb = signatureDone; signatureDone = null;
    if (signatureTimer) { clearTimeout(signatureTimer); signatureTimer = null; }
    signatureCurrent = null; if (cb) cb(); };
  if (!SIGNATURE_VOICES[id] || !settings.sound || settings.voice === false || typeof Audio === "undefined") {
    if (onDone) onDone();
    return false;
  }
  stopSignatureVoice();
  try {
    preloadSignatureVoices();
    const a = signatureAudio[id] || new Audio(SIGNATURE_VOICES[id]);
    signatureAudio[id] = a;
    signatureCurrent = a; signatureDone = onDone || null;
    try { a.currentTime = 0; } catch (_) {}
    a.volume = 1;
    a.onended = finish; a.onerror = finish;
    const dur = Number(a.duration);
    signatureTimer = setTimeout(finish, Number.isFinite(dur) && dur > 0 ? dur * 1000 + 400 : 2800);
    const p = a.play && a.play();
    if (p && p.catch) p.catch(() => finish());
    return true;
  } catch (_) { finish(); return false; }
}
let voiceLineCurrent = null, setkaChantFor = null;
function stopVoiceLine() {
  if (voiceLineCurrent) { try { voiceLineCurrent.pause(); voiceLineCurrent.currentTime = 0; } catch (_) {}
    voiceLineCurrent.onended = null; voiceLineCurrent.onerror = null; voiceLineCurrent = null; }
}
function playVoiceLine(line) {
  if (!line || !line.voice || !settings.sound || settings.voice === false || typeof Audio === "undefined") return false;
  stopVoiceLine();
  try {
    const a = new Audio(`assets/voices/lines/${line.voice}.mp3`);
    voiceLineCurrent = a; a.volume = 1;
    a.onerror = () => { if (voiceLineCurrent === a) voiceLineCurrent = null; speakPolishLine(line); };
    const p = a.play && a.play(); if (p && p.catch) p.catch(() => a.onerror && a.onerror());
    return true;
  } catch (_) { return false; }
}
function speakDialogLine(line) {
  stopSetkaVoice();
  if (!line || !settings.sound || settings.voice === false) return false;
  const say = () => { if (!playVoiceLine(line)) speakPolishLine(line); };
  if (line.chant) playSignatureVoice(line.chant, say); else say();
  return true;
}
function stopSetkaVoice() {
  stopSignatureVoice(); stopVoiceLine();
  try { if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel(); } catch (_) {}
}
function speakPolishLine(line) {
  if (!line || !settings.sound || settings.voice === false) return false;
  try {
    if (typeof speechSynthesis === "undefined" || typeof SpeechSynthesisUtterance === "undefined") return false;
    const profile = CHARACTER_PROFILES[line.setka] || {};
    const voiceCfg = profile.voice || { pitch: 1, rate: 1, volume: 1 };
    const clean = String(line.text || "").replace(/[🐈‍⬛🪵🦈🩰☕🌳🐊🦃🪿👑👻🥚🥄🌙🌀]/g, "").replace(/\s+/g, " ").trim();
    if (!clean) return false;
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = "pl-PL";
    utter.pitch = clamp(voiceCfg.pitch, 0, 2);
    utter.rate = clamp(voiceCfg.rate, .5, 1.6);
    utter.volume = clamp(voiceCfg.volume, 0, 1);
    const voices = speechSynthesis.getVoices ? speechSynthesis.getVoices() : [];
    const polish = voices.find((v) => /^pl([-_]|$)/i.test(v.lang || ""));
    if (polish) utter.voice = polish;
    speechSynthesis.speak(utter);
    return true;
  } catch (_) { return false; }
}
function speakSetka(line) {
  stopSetkaVoice();
  if (!line || !settings.sound || settings.voice === false) return false;
  /* Chant tylko raz na początku setki danej postaci, potem kwestia z pliku
     (indywidualny głos postaci); fallback do TTS gdy brak pliku. */
  const say = () => { if (!playVoiceLine(line)) speakPolishLine(line); };
  if (setkaChantFor !== line.setka) { setkaChantFor = line.setka; playSignatureVoice(line.setka, say); }
  else say();
  return true;
}
function syncSetkaVoiceButton() {
  const btn = $("#setkaVoice");
  if (!btn) return;
  const on = settings.sound && settings.voice !== false;
  btn.textContent = on ? "🔊" : "🔇";
  btn.title = on ? "Wycisz głos postaci" : "Włącz głos postaci";
  btn.setAttribute("aria-label", btn.title);
}
function renderSetka(line) {
  setkaCurrentLine = line;
  const el = $("#setka"); el.hidden = false;
  el.dataset.character = line.setka || "";
  const frame = el.querySelector ? el.querySelector(".setka-frame") : null;
  if (frame && frame.classList) { frame.classList.remove("film-restart"); void frame.offsetWidth; frame.classList.add("film-restart"); }
  const img = $("#setkaImg");
  img.src = `assets/setka-${line.setka}.jpg`;
  img.alt = line.speaker || "";
  $("#setkaName").textContent = line.speaker;
  $("#setkaRole").textContent = SETKA_ROLES[line.setka] || "scena po walce";
  const textEl = $("#setkaText"); textEl.textContent = "";
  clearInterval(setkaTypeTimer);
  let i = 0; const full = "„" + line.text + "”";
  setkaTypeTimer = setInterval(() => { textEl.textContent = full.slice(0, ++i); if (i >= full.length) clearInterval(setkaTypeTimer); }, 15);
  const choices = $("#setkaChoices"); choices.innerHTML = "";
  $("#setkaNext").hidden = !!line.choices;
  if (line.choices) for (const choice of line.choices) {
    const b = document.createElement("button"); b.type = "button"; b.textContent = choice.label;
    b.onclick = () => { stopSetkaVoice(); if (choice.effect) choice.effect(); nextDialog(); };
    choices.appendChild(b);
  }
  syncSetkaVoiceButton();
  speakSetka(line);
}
function startDialog(lines, callback) {
  dialogQueue = lines.slice(); dialogCallback = callback || null;
  state.mode = "dialog"; nextDialog();
}
function nextDialog() {
  dialogCurrent = dialogQueue.shift() || null;
  const box = $("#dialog");
  if (!dialogCurrent) {
    stopSetkaVoice(); setkaChantFor = null; setkaCurrentLine = null;
    box.hidden = true; $("#setka").hidden = true;
    if (state.mode === "dialog") state.mode = "playing";
    const cb = dialogCallback; dialogCallback = null;
    if (cb) cb();
    return;
  }
  if (dialogCurrent.setka) { box.hidden = true; renderSetka(dialogCurrent); return; }
  stopSetkaVoice(); setkaChantFor = null; setkaCurrentLine = null;
  $("#setka").hidden = true;
  box.hidden = false;
  $("#dialogSpeaker").textContent = dialogCurrent.speaker;
  $("#dialogText").textContent = dialogCurrent.text;
  const img = $("#dialogPortrait");
  img.onerror = () => { img.onerror = null; img.src = IMG_SRC.lucyfer; };
  img.src = IMG_SRC[dialogCurrent.img] || IMG_SRC.lucyfer;
  const choices = $("#dialogChoices");
  choices.innerHTML = "";
  $("#dialogNext").hidden = !!dialogCurrent.choices;
  if (dialogCurrent.choices) {
    for (const choice of dialogCurrent.choices) {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = choice.label;
      b.onclick = () => { stopSetkaVoice(); if (choice.effect) choice.effect(); nextDialog(); };
      choices.appendChild(b);
    }
  }
  if (dialogCurrent.voice || dialogCurrent.chant) speakDialogLine(dialogCurrent);
}
function advanceDialog() { if (dialogCurrent && !dialogCurrent.choices) { stopSetkaVoice(); nextDialog(); } }
function chooseDialog(i) { const c = dialogCurrent && dialogCurrent.choices && dialogCurrent.choices[i]; stopSetkaVoice(); if (c && c.effect) c.effect(); nextDialog(); }

/* ---------- Zadania i fabuła ---------- */
function advanceQuest() {
  if (state.act === 2) state.act2.questIdx = Math.min(state.act2.questIdx + 1, QUESTS2.length - 1);
  else state.questIdx = Math.min(state.questIdx + 1, QUESTS.length - 1);
  addScore(250);
  gainXp(40, "zadanie główne");
  toast(`🎯 Nowe zadanie: ${quest().title}`);
  if (settings.difficulty === "hard") unlockAchievement("hardZone");
  updateHud(true); saveGame(true);
}
function bond(n) {
  state.care.bond = clamp(state.care.bond + n, 0, 100);
  if (bondLevel() >= 3) unlockAchievement("bond3");
}
function talkLucyfer() {
  if (state.act === 2) return talkLucyferAct2();
  const q = state.questIdx;
  if (q === 0) {
    startDialog([
      { speaker: "Lucyfer 🐈‍⬛", img: "lucyfer", text: "Nazywam się Lucyfer i od stu lat jestem Strażnikiem Skrótów — tych dróg, którymi północ przychodzi na Pasterkę. Tak, jestem kotem. Nie, to nie jest najdziwniejsza rzecz, jaka was dziś spotka." },
      { speaker: "Lucyfer", img: "lucyfer", text: "Problem jest konkretny: boss-indyk, dawny strażnik, ukradł Ziarno Północy, bo bał się, że Matka Kura po stu latach o nim zapomni. Bez Ziarna północ nie nadejdzie, a Pasterka się nie zacznie. Czas stoi — dosłownie." },
      { speaker: "Piotr", img: "piotr", text: "Wiedziałem. Ten sen o skrócie przez kurnik — to byłeś ty. Spokojnie, znam skrót." },
      { speaker: "Lucyfer", img: "lucyfer", text: "Sam nie mogę odzyskać Ziarna: strażnik nie otwiera własnych Drzwi Północy, tak działa zasada od stu lat. Dlatego wybrałem was. Ogórczak ma serce, Piotr spokój, a Marcin jako jedyny rozumie Kaczkę-GPS. To dar. Albo klątwa. Sprawdzimy po drodze.",
        choices: [
          { label: "🐈‍⬛ „Idziemy. Północ sama się nie uratuje”", effect: () => bond(6) },
          { label: "🥚 „A co z tego będziemy mieć?”", effect: () => { state.eggs += 10; toast("+10🥚 Lucyfer: „Płacę z góry, bo drużyna na głodniaka północy nie uratuje. Kot, ale uczciwy”"); } },
        ] },
      { speaker: "Marcin", img: "marcin", text: "KOT MÓWI. Tramwaj jest LODÓWKĄ. A my mamy ratować CZAS, bo indyk ukradł północ?! …Dobra. Dobra! Tylko mówcie mi wszystko powoli i po kolei!" },
      { speaker: "Lucyfer", img: "lucyfer", text: "Plan na start: w lodówkowym tramwaju czeka wasz bilet i pierwsza z trzech Łyżek Legendy — bez nich Drzwi Północy się nie otworzą. Idźcie do tramwaju i odbierzcie je klawiszem E. Ja idę za wami. I karmcie mnie czasem: stuletni strażnicy też głodnieją." },
    ], advanceQuest);
  } else {
    startDialog([{ speaker: "Lucyfer 🐈‍⬛", img: "lucyfer", text: `Cel: ${quest().title}. ${quest().desc}` }]);
  }
}
function interactProp(prop) {
  if (state.act === 2 && act2InteractProp(prop)) return;
  const q = state.questIdx;
  if (prop.to) { usePortal({ to: prop.to, label: prop.label }); return; }
  if (prop.label && prop.label.includes("Ognisko")) { openV6Panel("craft"); return; }
  if (prop.label && prop.label.includes("Scena festiwalu")) { festivalGame(); return; }
  if (prop.label && prop.label.includes("Altana")) { festivalGame(); return; }
  if (prop.label && prop.label.includes("Pomost")) { startMini("fishing"); return; }
  if (prop.label && prop.label.includes("Gniazdo")) { toast("🪺 Gniazdo Królowej Gęsi — ona rządzi jeziorem. Marcin: „ONA TU MIESZKA?! I MY MAMY TU PRZEJŚĆ?!”"); return; }
  if (prop.label && prop.label.includes("Peron duchów")) { toast("👻 Peron duchów — słychać tramwaj, którego nie ma. Piotr: „Spokojnie. Duch też chce dojechać do domu”"); return; }
  if (prop.img === "lodowka" && q === 1) {
    state.tickets += 1; state.spoons = Math.max(state.spoons, 1);
    startDialog([
      { speaker: "Kaczka-GPS", img: "kaczka", text: "Przeliczam trasę do Ziarna: kurnik, Las Skrótów, supermarket, Pierogowy Księżyc, pociąg do Rzymu, katakumby i Watykan. Za 200 metrów skręć w absurd. To, że trasa kończy się na Pasterce, to zupełny przypadek." },
      { speaker: "Ogórczak", img: "ogorczak", text: "Mamy bilet i pierwszą Łyżkę! Czyli plan działa: idziemy za trasą Kaczki, zbieramy resztę Łyżek i odzyskujemy Ziarno. Razem, jak ogórki do słoika — ciasno, ale bez paniki!" },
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
    toast("💧 Fontanna przywraca serce. Marcin: „WODA! ŻYCIE! Teraz mogę dalej ratować północ!”"); burst(prop.x, prop.y - 60, "#7fd4ff", 18); return;
  }
  if (prop.img === "drogowskaz") { toast(`🧭 ${quest().title} · Zadania poboczne: dziennik Tab`); return; }
  if (prop.img === "pierog") { addItem("pierogItem", 1); toast("🥟 Kaplica Pierogowa częstuje pierogiem do plecaka (I)"); return; }
  if (prop.img === "lodowka") { toast("🚋 Lodówkowy tramwaj mruczy. Kaczka-GPS: „Trasa do Ziarna przeliczona. Następny przystanek: absurd”"); gainOverdrive(6); return; }
  toast(prop.label || "Nic tu nie ma. Prawie.");
}
function talkNpc(npc) {
  const q = state.questIdx;
  seeSpecies(npc.id);
  challengeProgress("talk", 1);
  if (npc.id === "lucyfer") return talkLucyfer();
  if (npc.id === "indykPokonany") return talkDefeatedTurkey(npc);
  if (ACT2_CHARS[npc.id]) return act2Talk(npc);
  if (BRAINROT[npc.id]) return brainrotTalk(npc);
  if (ACT2_LEVEL_NPCS[npc.id] && act2LevelNpcTalk(npc)) return;
  if (sideQuestTalk(npc)) return;
  if (npc.id === "kruk" && q === 3) {
    startDialog([
      { speaker: "Kruk Kartograf", img: "kaczka", text: "Mapa skrótów? Tak, mam ją. Schowałem ją do archiwum, bo indyk kazał mi ją ukryć, a błyszczące rzeczy i tak zawsze lądują u mnie. Bez mapy nie traficie na Księżyc, wiem. Dlatego rozmawiamy." },
      { speaker: "Marcin", img: "marcin", text: "Rozumiesz, co to znaczy?! Bez mapy nie dojdziemy do indyka, północ NIE NADEJDZIE i będziesz archiwistą jednego wieczoru! NA ZAWSZE! …Przepraszam. Poniosło mnie. Ale mapa naprawdę jest nam potrzebna." },
      { speaker: "Kruk Kartograf", img: "kaczka", text: "…Dobrze, oddam mapę. Indyk płacił mi błyskotkami za milczenie, ale wieczność bez północy brzmi nudno nawet dla archiwisty. Powiedzcie Lucyferowi, że nadal jest mi winien błyszczącą zawieszkę. Zapisałem to pod „długi”.",
        choices: [
          { label: "🗺️ „Umowa stoi”", effect: () => bond(4) },
          { label: "🥚 Daj krukowi 10 jajek", effect: () => { if (state.eggs >= 10) state.eggs -= 10; addScore(150); } },
        ] },
    ], () => { state.hasMap = true; toast("🗺️ Odzyskano mapę skrótów (M)"); advanceQuest(); });
    return;
  }
  if (npc.id === "ges" && state.zoneId === "market" && q === 6) {
    startDialog([
      { speaker: "Gęś-kontrolerka", img: "ges", text: "Bileciki do kontroli, paragraf trzeci… Chwila. To wy — drużyna Lucyfera, ta od skrótu. Pokażcie bilet z tramwaju, a przepuszczę was dalej i powiem, gdzie jest druga Łyżka." },
      { speaker: "Piotr", img: "piotr", text: "Bilet mamy. Pretensji nie mamy. Spokojnie, gęsiu — wiemy, że sto lat kontroli to długo." },
      { speaker: "Gęś-kontrolerka", img: "ges", setka: "ges", voice: "ges-setka", text: "Muszę wam coś wyznać, bo to moja wina, że indyk uciekł z Ziarnem: przepuściłam go bez biletu, bo płakał. Urzędowo to błąd. Po gęsiu — serce. Od stu lat liczę bilety, żeby nie liczyć lat. Weźcie drugą Łyżkę Legendy i idźcie na Księżyc. Naprawcie to, co ja zepsułam." },
    ], () => { state.spoons = Math.max(state.spoons, 2); fanfare(); advanceQuest(); });
    return;
  }
  if (npc.id === "konduktor" && q === 11) {
    startDialog([
      { speaker: "Konduktor Kaczor", img: "kaczka", text: "Macie Ziarno Północy w moim pociągu?! Dobrze, to znaczy, że plan działa: wieziemy je do Rzymu, a ja zabezpieczam przedział. Gęś, pilnujesz drzwi. Kaczor… ty też jesteś kaczką, więc pilnuj siebie." },
      { speaker: "Gęś-kontrolerka", img: "ges", text: "Tym razem nikt nie przejdzie bez biletu — indyk już raz mnie oszukał łzami. Nawet północ pokaże bilecik. Zwłaszcza północ. Do Rzymu dojedziecie bezpiecznie, drużyno." },
    ], advanceQuest);
    return;
  }
  if (npc.id === "indykDuch" && q === 13) {
    startDialog([
      { speaker: "Boss-indyk", img: "indyk", setka: "indyk", voice: "indyk-katakumby1", text: "Przyszliście po klucz do bazyliki. Jest u mnie, tak jak obiecałem na Księżycu. I przepraszam — za Ziarno, za zatrzymaną północ, za wszystko. Sto lat byłem strażnikiem, a potem zostałem tylko indykiem, który bał się zapomnienia." },
      { speaker: "Ogórczak", img: "ogorczak", text: "Indyku, Matka Kura nie zapomina swoich dzieci — nawet tych, które zbłądziły na Księżyc i ukradły północ ze strachu. Oddaj nam klucz, a po Pasterce wracaj do kurnika. Tam jest ciepło i ktoś na ciebie czeka.",
        choices: [
          { label: "❤️ „Wybaczamy. Wracaj do domu”", effect: () => bond(8) },
          { label: "🥄 „Klucz. I obiecaj: zero kradzieży czasu”", effect: () => addScore(200) },
        ] },
      { speaker: "Boss-indyk", img: "indyk", setka: "indyk", voice: "indyk-katakumby2", text: "Klucz jest wasz. Idźcie na Plac św. Piotra i otwórzcie bazylikę przed północą. A ja wracam do kurnika — może ktoś jeszcze pamięta moje imię. Może Matka Kura." },
    ], () => { state.hasKey = true; toast("🗝️ Klucz do bazyliki"); advanceQuest(); });
    return;
  }
  if (npc.id === "matkaKura") {
    startDialog([{ speaker: "Matka Kura", img: "kura", text: "Ko ko ko, ko. (Lucyfer tłumaczy: „Moje dzieci, Drzwi Północy czekają w bazylice — a ja czekam razem z nimi. Idźcie, już prawie północ”.)" }]);
    return;
  }
  const lines = {
    kaczkaGps: "Kaczka-GPS: „Trasa do Watykanu przeliczona i aktualna. Za 0 metrów: mój sklep — kupcie jajka, rybę dla Lucyfera i ruszajcie dalej za Ziarnem”.",
    kogut: "Kogut: „Czekam z pianiem do północy, bo dopiero wtedy zaczyna się Pasterka. Jak odzyskacie Ziarno, zapieję tak, że usłyszy mnie cały Watykan. Grzbiety proste, drużyno!”",
    ges: "Gęś-kontrolerka: „Wasz bilet jest ważny do północy, tak jak Łyżki Legendy. Idźcie dalej za Ziarnem — a ja dopilnuję, żeby indyk już nikogo nie oszukał. Serce mam bezterminowo. To nie regulamin. To ja”.",
    kruk: "Kruk: „Mapa skrótów jest już wasza, więc traficie na Księżyc bez błądzenia. Archiwum zamykam, błyskotki zostają moje — a wy ratujcie północ”.",
    konduktor: "Konduktor: „Następna stacja: Rzym, potem katakumby i klucz do bazyliki. Ziarno wieziemy bezpiecznie. Proszę nie karmić północy przed czasem”.",
    indykDuch: "Boss-indyk: „Klucz macie, więc idźcie otworzyć bazylikę. Dziękuję za przebaczenie — i za to, że ktoś jeszcze pamięta moje imię”.",
  };
  if (state.act === 2 && npc.id === "kaczkaGps") lines.kaczkaGps = "Kaczka-GPS: „Trasa przez archipelag przeliczona: Port, Dżungla, Pustynia, Miasto Tostów, Wyspa, Głębiny, Arka i Kuchnia Świata. Za 0 metrów: mój sklep. Smaki nie wrócą same, drużyno”.";
  const rel = relationLevel(npc.id);
  const relLine = rel >= 3 ? " (Przyjaźń poziom 3: „Dla was zawsze mam czas, drużyno”.)" : rel >= 2 ? " (Relacja rośnie — NPC uśmiecha się na wasz widok.)" : "";
  startDialog([{ speaker: npc.name, img: npc.img || "kaczka", text: (lines[npc.id] || npcLineV6(npc.id)) + relLine,
    choices: [
      { label: "💬 Pogadaj chwilę (+relacja)", effect: () => addRelation(npc.id, 2) },
      { label: "🎁 Daj prezent (ryba / włóczka / 5🥚)", effect: () => giveGift(npc) },
      { label: "👋 Do zobaczenia", effect: () => {} },
    ] }]);
}
function finale() {
  if (state.questIdx < 17) { toast("Drzwi Północy jeszcze śpią. Dokończ zadanie."); return; }
  const allies = brainrotAllies().length;
  if (allies <= 2 && !state.v6.finaleGuardDone) {
    const guards = zone().enemies.filter((e) => e.finaleGuard && e.alive);
    if (!guards.length) {
      for (let i = 0; i < 4; i++) { const e = EN(i % 2 ? "ges" : "kura", 1150 + i * 200, 820); e.finaleGuard = true; zone().enemies.push(e); }
      toast("🌙 Drzwi Północy są ciężkie bez Rady Absurdu — strażniczy drób broni finału! Pokonaj go, potem E na portalu.");
      partySay(2, "STRAŻNICZE KURY BRONIĄ DRZWI! ŁYŻKI W DŁOŃ, DRUŻYNO!");
      return;
    }
    toast(`🌙 Strażniczy drób jeszcze broni Drzwi (${guards.length})! Łyżka J!`);
    return;
  }
  if (allies >= 3 && !state.v6.finaleBuffDone) {
    state.v6.finaleBuffDone = true;
    state.hearts = Math.min(state.maxHearts + 1, state.hearts + 2);
    state.shield += 1;
    toast("🌀 Sojusznicy Rady Absurdu pomagają na Pasterce: +2 serca, +tarcza!");
  }
  if (allies >= 5) unlockAchievement("council");
  startDialog([
    ...brainrotFinaleLines(),
    { speaker: "Lucyfer 🐈‍⬛", img: "lucyfer", text: "Mamy wszystko, czego potrzebują Drzwi: trzy Łyżki i Ziarno Północy. Zostaje ostatni element — serce Strażnika, moja złota zawieszka, którą nosiłem sto lat. Oddaję ją dobrowolnie. Koty nie płaczą. To kurz z bazyliki." },
    { speaker: "Marcin", img: "marcin", text: "Lucyfer, nie musisz oddawać zawieszki! Serio! Znajdziemy inny sposób otwarcia Drzwi! Zawsze jest inny sposób, prawda?! …Prawda?" },
    { speaker: "Lucyfer", img: "lucyfer", text: "Muszę — i chcę. Zawieszka otwiera Drzwi tylko oddana z własnej woli, a ja wolę północ z wami niż sto lat samotnej służby. Dom to nie miejsce, Marcin. Dom to drużyna. Nawet taka, która słyszy kaczki-GPS.",
      choices: [
        { label: "🌙 „Otwieramy Drzwi Północy”", effect: () => bond(10) },
        { label: "🐾 Pogłaszcz Lucyfera jeszcze raz", effect: () => { bond(10); state.care.happy = 100; } },
      ] },
    { speaker: "Matka Kura", img: "kura", text: "Ko ko ko! Ko! (Zegar bije północ, Pasterka się zaczyna, a Matka Kura mówi: „Moje dzieci wróciły do domu. Wszystkie. Nawet indyk”.)" },
    { speaker: "Piotr", img: "piotr", text: "Wiedziałem." },
    { speaker: "Marcin", img: "marcin", text: "NIE WIEDZIAŁEŚ!" },
    { speaker: "Lucyfer", img: "lucyfer", text: "Wiedział. Tylko trochę — jak każdy, kto zna skrót. Ogłaszam więc oficjalnie: nowi Strażnicy Skrótów to Ogórczak, Piotr i Marcin. A ja zostaję z wami. Ktoś musi was pilnować. I karmić mnie rybą. Strażnicy też głodnieją." },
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
  const councilAllies = brainrotAllies().length;
  const ending = councilAllies >= 5 ? "👑 SPECJALNE ZAKOŃCZENIE: RADA ABSURDU — Tung Tung bębni, Tralalero tańczy w trampkach, Ballerina wiruje, Cappuccino kiwa głową, Patapim szumi, a Bombardiro płacze ze szczęścia. "
    : councilAllies >= 3 ? `🌀 Sojusznicy Rady Absurdu (${councilAllies}/6) świętują Pasterkę z drużyną. `
    : `🌀 Rada Absurdu pozostała rozproszona (${councilAllies}/6 sojuszników, ${brainrotFragments()}/6 Fragmentów). `;
  $("#pauseText").textContent = ending + `Matka Kura wybrała nowych Strażników Skrótów. Czas: ${fmtTime(state.time)}${isRecord ? " (nowy rekord!)" : ` · Rekord: ${fmtTime(bestTime() || state.time)}`} · Wynik: ${state.score} · Więź z Lucyferem: poziom ${bondLevel()} · Notatki: ${state.notes}/8 · Złote pióra: ${state.feathersFound.length}/3${state.ngPlus ? ` · New Game+ x${state.ngPlus}` : ""}. Piotr: „Wiedziałem”. Marcin: „NIE WIEDZIAŁEŚ!”.`;
  $("#ngPlusButton").hidden = false;
  const ab = $("#act2Button"); if (ab) ab.hidden = false;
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
  toast("🐟 Lucyfer je rybę. „Akceptowalne. Bardzo akceptowalne. Strażnik ma siły na dalszą drogę”"); beep(660, .12, "sine"); updateHud(true);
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
  carePose("lucyferZabawa", 2.6); toast("🧶 Lucyfer poluje na włóczkę. „Włóczka pokonana. Teraz możemy wracać do ratowania północy”"); updateHud(true);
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
    if (c.hunger < 25) { toast("🐈‍⬛ Lucyfer: „Jestem głodny, drużyno. Ryba, klawisz V — godnie, ale szybko, bo północ czeka”"); c.warnT = 45; }
    else if (c.happy < 25) { toast("🐈‍⬛ Lucyfer domaga się głaskania (C). „Strażnik też potrzebuje czułości. To dekret, nie prośba”"); c.warnT = 45; }
    else if (c.energy < 20) { toast("🐈‍⬛ Lucyfer ziewa. „Sto lat służby robi swoje. Drzemka, klawisz N, a potem dalej za Ziarnem”"); c.warnT = 45; }
  }
  if (bondLevel() >= 2) { // Lucyfer zbiera pobliskie jajka
    for (const pk of zone().pickups) {
      if (!pk.taken && pk.kind === "egg" && Math.hypot(pk.x - lucyferPos.x, pk.y - lucyferPos.y) < 150) collectPickup(pk);
    }
  }
}

/* ---------- Sklep ---------- */
function shopOpenNow() { const h = state.v6.dayT; return h >= 6 && h < 24; }
function shopDiscount() { return relationLevel("kaczkaGps") >= 3 ? .7 : relationLevel("kaczkaGps") >= 2 ? .85 : 1; }
function openShop() {
  if (!shopOpenNow() && relationLevel("kaczkaGps") < 3) { toast("🌙 Stragan zamknięty (6:00–24:00). Kaczka-GPS śpi. Przelicza sny."); return; }
  state.mode = "shop"; $("#shop").hidden = false;
  $("#shopInfo").textContent = `Jajka to waluta skrótów. Godziny 6:00–24:00${shopDiscount() < 1 ? ` · zniżka przyjaciela ${Math.round((1 - shopDiscount()) * 100)}%` : ""}. Kaczka nie przyjmuje kart.`;
  updateHud(true);
}
function closeShop() { $("#shop").hidden = true; if (state.mode === "shop") state.mode = "playing"; }
function buy(kind) {
  const base = { heart: 15, shield: 20, magnet: 25, fish: 5, yarn: 5, potion: 18, snack: 8, grain: 4, herb: 6, berry: 5 };
  if (!(kind in base)) return;
  const price = Math.max(1, Math.round(base[kind] * shopDiscount()));
  if (state.eggs < price) { toast("🥚 Za mało jajek"); return; }
  state.eggs -= price;
  if (kind === "heart") state.hearts = Math.min(state.maxHearts + 2, state.hearts + 1);
  if (kind === "shield") state.shield++;
  if (kind === "magnet") state.magnet = true;
  if (kind === "fish") state.fish++;
  if (kind === "yarn") state.yarn++;
  if (kind === "potion") addItem("potion", 1, true);
  if (kind === "snack") addItem("pierogItem", 1, true);
  if (kind === "grain") addItem("grain", 2, true);
  if (kind === "herb") addItem("herb", 1, true);
  if (kind === "berry") addItem("berry", 2, true);
  unlockAchievement("shopper"); toast("🛒 Kupiono! Kaczka-GPS dziękuje."); beep(990, .12, "triangle"); updateHud(true);
}

/* ---------- Ruch, walka, interakcje ---------- */
let lucyferPos = { x: 500, y: 760, facing: 1, moving: false };
function enemyStats(kind) {
  const d = DIFF[settings.difficulty];
  const base = { kura: [2, 78], kaczka: [3, 96], ges: [5, 88], indyk: [14, 105],
    krab: [4, 86], malpa: [3, 110], skorpion: [4, 82], kromka: [3, 96],
    ognik: [3, 92], meduza: [4, 62], pingwin: [4, 104], kluska: [4, 84] }[kind] || [2, 80];
  const ng = state ? state.ngPlus : 0;
  return { hp: Math.max(1, Math.round(base[0] * d.enemyHp * (1 + ng * .45))), speed: base[1] * d.enemySpeed * (1 + ng * .12) };
}
function ensureEnemy(e) {
  if (!e.hp) {
    const s = enemyStats(e.kind);
    const mult = e.brainrotId ? 6 : e.bossId === "queenGoose" ? 7 : e.bossId === "tramGhost" ? 8 : e.survival ? 1 + (state.v6.survival ? state.v6.survival.wave * .18 : 0) : 1;
    e.hp = Math.round(s.hp * mult); e.maxHp = e.hp; e.speed = s.speed * (e.bossId ? 1.12 : 1);
  }
}
function colliders() {
  const list = [];
  for (const p of zone().props) if (p.r) list.push({ x: p.x, y: p.y - 10, r: p.r * .62 });
  return list;
}
function movePlayer(dt) {
  const p = state.player, hero = HEROES[state.heroIdx];
  let dx = (keys.has("arrowright") || keys.has("d") ? 1 : 0) - (keys.has("arrowleft") || keys.has("a") ? 1 : 0) + joy.x;
  let dy = (keys.has("arrowdown") || keys.has("s") ? 1 : 0) - (keys.has("arrowup") || keys.has("w") ? 1 : 0) + joy.y;
  if (Math.abs(joy.x) < .18 && Math.abs(joy.y) < .18) { /* martwa strefa joysticka */ }
  if (p.stunT > 0 || p.rootT > 0) { dx = 0; dy = 0; }
  const len = Math.hypot(dx, dy);
  if (len < .14) { dx = 0; dy = 0; }
  else if (len > 1) { dx /= len; dy /= len; }
  let speed = hero.speed * (p.dashT > 0 ? 2.1 : 1);
  speed *= 1 + state.v6.skills.speed * .07;
  if (brainrotState("tungtung").state === "ally") speed *= 1.05;
  if (state.v6.buffT > 0) speed *= 1.22;
  if (state.care.energy < 15) speed *= .92;
  if (state.v6.team.energy < 18) speed *= .88;
  if (state.v6.team.hunger < 18) speed *= .93;
  if (p.slowT > 0) speed *= .55;
  speed *= act2MoveSpeedMul(dx, dy); // liany/prądy/kałuże Aktu II (prąd = tylko bonus Z prądem)
  const wantVx = dx * speed, wantVy = dy * speed * .82;
  if ((p.act2SlipT || 0) > 0) {
    // Poślizg na skórce banana: krótki, kontrolowany ślizg, potem hamowanie
    p.act2SlipT -= dt;
    const k = Math.min(1, dt * 3.2);
    p.slipX += (wantVx - p.slipX) * k; p.slipY += (wantVy - p.slipY) * k;
    p.vx = p.slipX; p.vy = p.slipY;
  } else if (act2OnIce()) {
    // Lodowa Arka: bezwładność ruchu — ślizgamy się, ale hamujemy bez dryfu w nieskończoność
    const frozen = act2OnFrozenPuddle();
    const k = Math.min(1, dt * (len < .14 ? (frozen ? 1.5 : 2.3) : (frozen ? 1.9 : 2.8)));
    p.slipX += (wantVx - p.slipX) * k; p.slipY += (wantVy - p.slipY) * k;
    p.vx = p.slipX; p.vy = p.slipY;
  } else if (state.weather.kind === "rain") {
    // Deszcz: śliska ziemia — drużyna lekko się ślizga i trudniej hamuje.
    const k = Math.min(1, dt * (len < .14 ? 9 : 4.2)); // bez sterowania hamujemy szybko, zero dryfu
    p.slipX += (wantVx - p.slipX) * k; p.slipY += (wantVy - p.slipY) * k;
    p.vx = p.slipX; p.vy = p.slipY;
  } else { p.vx = wantVx; p.vy = wantVy; p.slipX = wantVx; p.slipY = wantVy; }
  // Wiatr NIE znosi drużyny — znosi tylko pióra i liście (postacie nie płyną same).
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
  p.stunT = Math.max(0, (p.stunT || 0) - dt);
  p.rootT = Math.max(0, (p.rootT || 0) - dt);
  p.slowT = Math.max(0, (p.slowT || 0) - dt);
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
  if (hero.id === "piotr") { p.freezeT = 3; p.abilityCd = 8; toast("🧘 Piotr: „Spokojnie”. Aura działa — drób zamiera i drużyna może przejść dalej."); burst(p.x, p.y - 60, "#aee7ff", 22); }
  if (hero.id === "marcin") { p.dashT = .55; p.abilityCd = 2.6; toast("😱 Marcin sprintuje z paniki: „AAAAA! TO JEST TEN SKRÓT?!” — i to działa."); burst(p.x, p.y - 40, "#7fb2ff", 16); }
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
      const dmg = (state.combo >= 8 ? 2 : 1) + state.v6.skills.dmg + (state.v6.buffT > 0 ? 1 : 0);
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
  if (zone().sideBoss) list.push(zone().sideBoss);
  return list;
}
function defeatEnemy(e) {
  e.alive = false;
  burst(e.x, e.y - 60, "#ffd23f", 24);
  featherBurst(e.x, e.y - 70, 14);
  state.hitStop = .055; state.slowmoT = .45; addShake(6);
  comicFloater(e.x, e.y - 150, e.kind === "indyk" ? "BOSS POKONANY!" : "DRÓB UCIEKA!");
  gainOverdrive(9);
  seeSpecies(e.kind);
  gainXp(e.bossId ? 120 : e.kind === "indyk" ? 60 : 12, "walka");
  challengeProgress("defeat", 1);
  sideProgress("defeat", e.kind, 1);
  if (e.survival && state.v6.survival) { state.v6.survival.kills++; state.v6.survival.score += 50 + state.v6.survival.wave * 10; }
  if (e.trialId && ensureV8().trialRun && ensureV8().trialRun.id === e.trialId) ensureV8().trialRun.progress++;
  if (e.finaleGuard && !zone().enemies.some((x) => x.finaleGuard && x.alive && x !== e)) {
    state.v6.finaleGuardDone = true;
    toast("🌙 Strażniczy drób pokonany. Drzwi Północy czekają — E na portalu!");
  }
  if (e.brainrotId && ACT2_CHARS[e.brainrotId]) { act2Defeated(e.brainrotId); }
  else if (e.brainrotId) { brainrotDefeated(e.brainrotId); }
  else if (e.bossId) { defeatSideBoss(e); }
  else if (e.kind === "indyk" && state.zoneId === "moon") {
    state.spoons = Math.max(state.spoons, 3); state.hasSeed = true;
    unlockAchievement("boss"); addScore(1000, e.x, e.y - 140, "BOSS POKONANY +1000");
    fanfare();
    state.v6.defeatedTurkeyPos = { x: e.x, y: e.y };
    ensureDefeatedTurkey();
    if (state.questIdx === 8) advanceQuest();
    toast("🌙 Ziarno Północy i 3. Łyżka odzyskane! Pokonany indyk siedzi obok — porozmawiaj z nim (E).");
  } else {
    const loot = ((ACT2_ENEMY_DEFS[e.kind] && ACT2_ENEMY_DEFS[e.kind].loot) || (e.kind === "ges" ? 6 : 3)) * eggMultiplier();
    state.eggs += loot; state.eggsTotal += loot;
    challengeProgress("eggs", loot);
    if (Math.random() < .22) { addItem("featherItem", 1); }
    if (Math.random() < .14) { addItem("grain", 1); }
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
    if (state.v6.survival) endSurvival(false);
    state.hearts = state.maxHearts;
    state.eggs = Math.max(0, state.eggs - 10);
    state.player.x = zone().spawn.x; state.player.y = zone().spawn.y;
    toast("💫 Drużyna budzi się przy wejściu do strefy. Piotr: „Spokojnie, próbujemy jeszcze raz”. Marcin: „JESZCZE RAZ?! …Dobra, dla północy!”");
    bond(2);
    if (!portalTransition) startPortalTransition(state.zoneId, { respawn: true, short: true }); // 8.4: krótsze przybycie po respawnie
  }
  updateHud(true);
}
function updateEnemies(dt) {
  const p = state.player, d = DIFF[settings.difficulty];
  for (const e of allEnemies()) {
    if (!e.alive) continue;
    ensureEnemy(e);
    e.phase += dt * 6; e.hurt = Math.max(0, e.hurt - dt); e.touchCd = Math.max(0, e.touchCd - dt);
    e.stunT = Math.max(0, (e.stunT || 0) - dt); e.rootT = Math.max(0, (e.rootT || 0) - dt); e.slowT = Math.max(0, (e.slowT || 0) - dt);
    if (updateEnemyPower(e, dt)) {
      if (e.touchCd <= 0 && Math.hypot(p.x - e.x, (p.y - e.y) * 1.5) < 62) { e.touchCd = 1; hurtPlayer(e.x); }
      continue;
    }
    if (e.stunT > 0 || e.rootT > 0) continue;
    if (updateAct2Enemy(e, dt)) continue; // nowi wrogowie stref Aktu II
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
        let sp = e.speed * (e.kind === "indyk" && e.hp <= e.maxHp / 3 ? 1.45 : 1) * (e.slowT > 0 ? .5 : 1);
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
  if (pk.kind === "egg") { const n = eggMultiplier(); state.eggs += n; state.eggsTotal += n; addScore(25, pk.x, pk.y - 40, `+${n}🥚`); beep(880, .06, "triangle", .03); gainOverdrive(2); challengeProgress("eggs", n); }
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
  if (["herb", "berry", "grain", "featherItem", "twig", "pierogItem", "banana", "toast", "coconut"].includes(pk.kind)) {
    addItem(pk.kind, 1);
    sideProgress("collect", pk.kind, 1);
  }
  if (pk.kind === "ticketItem") { state.tickets++; toast("🎟️ Bilet tramwajowy do kolekcji kieszeni"); }
  if (pk.kind === "sahurGrain") {
    const v = ensureV8();
    if (v.sahurActiveT > 0) {
      v.sahurCollected++;
      state.eggs += 4; state.eggsTotal += 4;
      toast(`🌅 Ziarno sahur ${v.sahurCollected}/5 · +4🥚`);
      if (v.sahurCollected >= 5) {
        v.sahurActiveT = 0; v.sahurT = 150; miniBanner("");
        state.eggs += 35; state.eggsTotal += 35; bond(5); gainXp(60, "Godzina Sahur");
        unlockAchievement("sahur");
        toast("🌅 Godzina Sahur ukończona! +35🥚, więź z Lucyferem rośnie. Tung Tung: „TUNG. Tak się wstaje przed świtem.”");
        fanfare();
      }
    } else { addItem("grain", 1); }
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
    const magnetR = (state.magnet ? 260 : 0) + state.v6.skills.magnet * 70 + ((state.v6.inv.amulet || 0) > 0 ? 90 : 0);
    if (magnetR > 0 && pk.kind === "egg" && d < magnetR && d > 8) {
      pk.x += (p.x - pk.x) / d * 340 * dt;
      pk.y += (p.y - pk.y) / d * 340 * dt;
    }
    if (d < 58) collectPickup(pk);
  }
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
    const qt = effectiveQuestTarget();
    if (q.zone === state.zoneId && Math.hypot(state.player.x - qt.x, state.player.y - qt.y) < 460) {
      let npc = null, nd = 1e9;
      for (const n of zone().npcs) { if (!npcVisible(n)) continue; const d = Math.hypot(n.x - qt.x, n.y - qt.y); if (d < nd) { nd = d; npc = n; } }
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
  const z = zoneById(to);
  if (z && z.act === 2) {
    if (state.act !== 2) return false;
    const need2 = { port: 0, jungle: 1, desert: 3, toasttown: 5, pineapple: 7, deep: 9, ark: 11, kitchen: 13 };
    return state.unlocked.includes(to) || state.act2.questIdx >= (need2[to] ?? 99);
  }
  const needQuest = { forest: 2, market: 4, moon: 7, train: 10, catacombs: 12, square: 14, basilica: 16, village: 0, lake: 2, depot: 4, gardens: 14 };
  return state.unlocked.includes(to) || state.questIdx >= (needQuest[to] ?? 99);
}
/* ================================================================
   WERSJA 8.4 — tematyczne przejścia portalowe między światami.
   Faza 1: wirujący pierścień w kolorze świata docelowego wciąga
   drużynę (i migawkę starego świata) do środka. Faza 2: przybycie
   w motywie świata docelowego + napis z jego nazwą. Działa przy
   portalach, szybkiej podróży z mapy i teleportach fabularnych
   (centralnie w travelTo), krótsza wersja przy respawnie.
   Pomijalne kliknięciem/klawiszem po 0,3 s; reduced motion = fade.
   ================================================================ */
const PORTAL_THEMES = {
  farm:      { color: "#ffd23f", color2: "#ff9f43", sky: "58,38,8",   motif: "feathers" },
  forest:    { color: "#9fe870", color2: "#ffd23f", sky: "10,34,16",  motif: "leaves" },
  village:   { color: "#ffb347", color2: "#ffe3a3", sky: "40,26,14",  motif: "smoke" },
  market:    { color: "#ff5d8f", color2: "#37e0ff", sky: "26,10,44",  motif: "receipts" },
  lake:      { color: "#4fc3ff", color2: "#b8ecff", sky: "6,32,52",   motif: "splash" },
  depot:     { color: "#ffb347", color2: "#ff7847", sky: "34,24,18",  motif: "sparks" },
  train:     { color: "#cfd8ff", color2: "#ffb347", sky: "12,14,38",  motif: "steam" },
  moon:      { color: "#ffe9a8", color2: "#b8c8ff", sky: "8,10,34",   motif: "moon" },
  catacombs: { color: "#ffb347", color2: "#8a7a5c", sky: "16,12,8",   motif: "fogflames" },
  gardens:   { color: "#ffb8d9", color2: "#9fe870", sky: "18,40,24",  motif: "petals" },
  square:    { color: "#ffd23f", color2: "#ffffff", sky: "44,34,10",  motif: "doves" },
  basilica:  { color: "#ffd23f", color2: "#b18cff", sky: "30,20,48",  motif: "rays" },
  port:      { color: "#4fc3ff", color2: "#ffd23f", sky: "10,34,52",  motif: "splash" },
  jungle:    { color: "#ffe14d", color2: "#9fe870", sky: "12,40,14",  motif: "leaves" },
  desert:    { color: "#ffd9a0", color2: "#ff9f43", sky: "52,34,12",  motif: "feathers" },
  toasttown: { color: "#ffb347", color2: "#fff0d6", sky: "44,28,12",  motif: "smoke" },
  pineapple: { color: "#ffe14d", color2: "#ff7847", sky: "16,42,18",  motif: "leaves" },
  deep:      { color: "#7a6cff", color2: "#4fc3ff", sky: "6,16,44",   motif: "splash" },
  ark:       { color: "#b8ecff", color2: "#ffffff", sky: "16,30,48",  motif: "steam" },
  kitchen:   { color: "#ffb347", color2: "#ff5d8f", sky: "48,24,10",  motif: "rays" },
};
let portalTransition = null;
const ptReduced = () => !!(settings.reduceShake || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches));
const ptEaseOut = (k) => 1 - Math.pow(1 - k, 3);
const ptEaseIn = (k) => k * k * k;
const ptEaseBack = (k) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };

function portalNoise(dur, type, f0, f1, vol, delay = 0) {
  if (!settings.sound) return;
  ensureAudio(); if (!audioCtx) return;
  const t0 = audioCtx.currentTime + delay;
  const len = Math.max(1, Math.floor(audioCtx.sampleRate * dur));
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = audioCtx.createBufferSource(); src.buffer = buf;
  const f = audioCtx.createBiquadFilter(); f.type = type; f.Q.value = 1.1;
  f.frequency.setValueAtTime(f0, t0);
  f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + dur * .3);
  g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
  src.connect(f).connect(g).connect(audioCtx.destination);
  src.start(t0); src.stop(t0 + dur + .05);
}
function portalArrivalSound(zoneId, delay) {
  if (!settings.sound) return;
  const at = (fn, ms) => setTimeout(fn, delay * 1000 + ms);
  if (zoneId === "depot") at(() => { beep(1568, .5, "sine", .06); beep(2093, .4, "sine", .04); }, 0); // dzwonek tramwaju
  else if (zoneId === "lake") portalNoise(.55, "lowpass", 1400, 300, .09, delay); // plusk
  else if (zoneId === "train") portalNoise(.7, "highpass", 900, 2600, .045, delay); // para
  else if (zoneId === "basilica" || zoneId === "square") at(() => bellSound(), 0);
  else if (zoneId === "farm") at(() => cluck(), 0);
  else if (zoneId === "market") at(() => { beep(1320, .09, "square", .035); beep(1760, .12, "square", .035); }, 60); // skaner
  else if (zoneId === "moon") [1047, 1319, 1568].forEach((f, i) => at(() => beep(f, .7, "sine", .04), i * 170)); // celesta
  else if (zoneId === "catacombs") at(() => beepSlide(196, 147, .8, "sine", .05), 0);
  else if (zoneId === "forest" || zoneId === "gardens") [659, 784, 988].forEach((f, i) => at(() => beep(f, .45, "sine", .035), i * 130));
  else [523, 659, 784].forEach((f, i) => at(() => beep(f, .5, "triangle", .04), i * 140)); // wioska i reszta
}
function startPortalTransition(zoneId, opts = {}) {
  const theme = PORTAL_THEMES[zoneId] || PORTAL_THEMES.farm;
  const reduced = ptReduced();
  const dur = reduced ? .45 : opts.short ? .62 : 1.28;
  const split = reduced ? .4 : opts.short ? .3 : .4; // udział fazy 1
  let snap = null;
  if (!reduced && canvas.width > 0) {
    try {
      snap = document.createElement("canvas");
      snap.width = canvas.width; snap.height = canvas.height;
      snap.getContext("2d").drawImage(canvas, 0, 0);
    } catch (_) { snap = null; }
  }
  const count = reduced ? 0 : settings.quality === "low" ? 36 : 72;
  const parts = [];
  for (let i = 0; i < count; i++) parts.push({
    x: Math.random(), y: Math.random(), s: .5 + Math.random(),
    ph: Math.random() * TAU, rot: Math.random() * TAU, vr: (Math.random() - .5) * 4,
    vx: (Math.random() - .5) * .16, vy: .05 + Math.random() * .16,
  });
  portalTransition = { zoneId, theme, t: 0, dur, split, reduced, respawn: !!opts.respawn, snap, parts };
  portalNoise(dur * split + .18, "bandpass", 320, 2400, .07); // whoosh wejścia w portal
  portalArrivalSound(zoneId, dur * split);
}
function skipPortalTransition() {
  if (portalTransition && portalTransition.t > .3) portalTransition.t = portalTransition.dur;
}
function drawPortalTeam(cx, cy, scale, rot, alpha, spread, lift) {
  const team = [
    { img: images.ogorczak, dx: -1.55, h: 118 }, { img: images.piotr, dx: -.52, h: 128 },
    { img: images.marcin, dx: .52, h: 128 }, { img: images.lucyfer, dx: 1.5, h: 72 },
  ];
  team.forEach((m, i) => {
    const bob = Math.sin(performance.now() / 240 + i * 1.7) * 5 * scale;
    drawSpriteEx(m.img, cx + m.dx * 62 * spread * scale, cy + lift + bob, m.h * scale, 1, alpha, rot * (i % 2 ? -1 : 1), 1, 1);
  });
}
function drawPortalParticles(tr, k, time) {
  const { motif } = tr.theme, W = view.w, H = view.h;
  const fade = Math.sin(Math.min(1, k) * Math.PI);
  for (let i = 0; i < tr.parts.length; i++) {
    const p = tr.parts[i];
    let x = ((p.x + p.vx * k + 1) % 1) * W;
    let y = ((p.y + p.vy * k) % 1) * H;
    const s = p.s, rot = p.rot + p.vr * k, sway = Math.sin(time / 420 + p.ph) * 14;
    ctx.save();
    ctx.globalAlpha = fade * .92;
    if (motif === "feathers" || motif === "leaves" || motif === "petals") {
      x += sway;
      ctx.translate(x, y); ctx.rotate(rot);
      ctx.fillStyle = motif === "leaves" ? (i % 3 ? "#5da244" : "#9fe870") : motif === "petals" ? (i % 3 ? "#ffb8d9" : "#fff0f6") : (i % 3 ? "#ffd23f" : "#fff6d8");
      ctx.beginPath(); ctx.ellipse(0, 0, 13 * s, 5.5 * s, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = "rgba(90,60,20,.45)"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-12 * s, 0); ctx.lineTo(12 * s, 0); ctx.stroke();
    } else if (motif === "smoke" || motif === "steam") {
      y = ((p.y - p.vy * k * .8 + 1) % 1) * H; x += sway * .6;
      if (motif === "steam" && i % 4 === 0) { // mijające światła okien pociągu
        x = ((p.x - k * 1.6) % 1 + 1) % 1 * W; y = H * (.3 + (i % 5) * .11);
        ctx.fillStyle = "rgba(255,190,90,.9)";
        ctx.beginPath(); ctx.roundRect(x - 34 * s, y - 13 * s, 68 * s, 26 * s, 8); ctx.fill();
        ctx.fillStyle = "rgba(255,190,90,.22)"; ctx.fillRect(x + 30 * s, y - 3, 90 * s, 6);
      } else if (motif === "smoke" && i % 3 === 0) { // światełka wioski
        ctx.fillStyle = "#ffe3a3";
        ctx.beginPath(); ctx.arc(x, y, 3.4 * s, 0, TAU); ctx.fill();
      } else {
        ctx.fillStyle = motif === "steam" ? "rgba(235,240,255,.30)" : "rgba(190,185,200,.26)";
        ctx.beginPath(); ctx.arc(x, y, (16 + 14 * k) * s, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 14 * s, y + 6 * s, 11 * s, 0, TAU); ctx.fill();
      }
    } else if (motif === "receipts") {
      x += sway * .7;
      ctx.translate(x, y); ctx.rotate(rot);
      ctx.fillStyle = "#fffdf4"; ctx.fillRect(-9 * s, -22 * s, 18 * s, 44 * s);
      ctx.strokeStyle = i % 4 === 0 ? "#ff5d8f" : i % 4 === 1 ? "#37e0ff" : "rgba(60,60,90,.5)";
      ctx.lineWidth = 2; ctx.strokeRect(-9 * s, -22 * s, 18 * s, 44 * s);
      ctx.fillStyle = "rgba(60,60,90,.55)";
      for (let r2 = 0; r2 < 4; r2++) ctx.fillRect(-6 * s, (-15 + r2 * 8) * s, 12 * s, 2.4 * s);
    } else if (motif === "splash") {
      y = ((p.y + p.vy * k * 1.5) % 1) * H;
      ctx.fillStyle = i % 3 ? "rgba(120,205,255,.9)" : "rgba(200,240,255,.95)";
      ctx.beginPath(); ctx.arc(x, y, 4.6 * s, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - 4 * s, y - 2 * s); ctx.lineTo(x, y - 13 * s); ctx.lineTo(x + 4 * s, y - 2 * s); ctx.closePath(); ctx.fill();
    } else if (motif === "sparks") {
      const a = p.rot + k * 2;
      ctx.strokeStyle = i % 3 ? "#ffb347" : "#ffe3a3"; ctx.lineWidth = 2.4 * s; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * 17 * s, y + Math.sin(a) * 17 * s); ctx.stroke();
      ctx.fillStyle = "#fff3d0"; ctx.beginPath(); ctx.arc(x, y, 2.2 * s, 0, TAU); ctx.fill();
    } else if (motif === "moon" || motif === "rays") {
      const tw = .45 + .55 * Math.abs(Math.sin(time / 380 + p.ph));
      ctx.globalAlpha = fade * tw;
      ctx.fillStyle = motif === "moon" ? (i % 4 ? "#ffffff" : "#ffe9a8") : "#ffd98a";
      const r = (motif === "moon" ? 3.2 : 2.4) * s;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      if (motif === "moon" && i % 5 === 0) { // błysk gwiazdy
        ctx.strokeStyle = "rgba(255,233,168,.85)"; ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x - 9 * s, y); ctx.lineTo(x + 9 * s, y);
        ctx.moveTo(x, y - 9 * s); ctx.lineTo(x, y + 9 * s); ctx.stroke();
      }
    } else if (motif === "fogflames") {
      if (i % 3 === 0) { // płomyki świec przy dole
        const fx = x, fy = H * .86 + Math.sin(p.ph) * H * .05, fl = 1 + Math.sin(time / 90 + p.ph) * .22;
        const g = ctx.createRadialGradient(fx, fy, 2, fx, fy, 34 * s);
        g.addColorStop(0, "rgba(255,190,90,.55)"); g.addColorStop(1, "rgba(255,140,40,0)");
        ctx.fillStyle = g; ctx.fillRect(fx - 34 * s, fy - 34 * s, 68 * s, 68 * s);
        ctx.fillStyle = "#ffcf7a";
        ctx.beginPath(); ctx.ellipse(fx, fy, 5 * s, 12 * s * fl, Math.sin(time / 130 + p.ph) * .18, 0, TAU); ctx.fill();
      } else { // mgła
        x += Math.sin(time / 900 + p.ph) * 40;
        ctx.fillStyle = "rgba(200,190,175,.13)";
        ctx.beginPath(); ctx.ellipse(x, y, 90 * s, 20 * s, 0, 0, TAU); ctx.fill();
      }
    } else if (motif === "doves") {
      if (i % 3 === 0) { // białe pióro
        ctx.translate(x + sway, y); ctx.rotate(rot);
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.ellipse(0, 0, 12 * s, 5 * s, 0, 0, TAU); ctx.fill();
      } else { // gołąb: sylwetka z bijącymi skrzydłami
        const dir = i % 2 ? 1 : -1;
        x = (((p.x + dir * k * .55) % 1) + 1) % 1 * W;
        y = H * (.16 + p.y * .5) + Math.sin(time / 300 + p.ph) * 12;
        const flap = Math.sin(time / 95 + p.ph) * 13 * s;
        ctx.translate(x, y); ctx.scale(dir, 1);
        ctx.fillStyle = "rgba(255,255,255,.96)";
        ctx.beginPath(); ctx.ellipse(0, 0, 15 * s, 6.5 * s, -.15, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(14 * s, -4 * s, 4.6 * s, 0, TAU); ctx.fill();
        ctx.beginPath(); // skrzydło
        ctx.moveTo(-2 * s, -3 * s);
        ctx.quadraticCurveTo(-12 * s, -16 * s - flap, -24 * s, -8 * s - flap);
        ctx.quadraticCurveTo(-12 * s, -2 * s, -2 * s, 2 * s); ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();
  }
}
function drawPortalBackdrop(tr, k, time) {
  const { motif, color } = tr.theme, W = view.w, H = view.h;
  const a = Math.sin(Math.min(1, k) * Math.PI);
  ctx.save();
  if (motif === "moon") { // wielki księżyc i pył przy ziemi
    const g = ctx.createRadialGradient(W * .8, H * .2, 10, W * .8, H * .2, H * .42);
    g.addColorStop(0, `rgba(255,240,200,${.5 * a})`); g.addColorStop(1, "rgba(255,240,200,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = a; ctx.fillStyle = "#f4ead0";
    ctx.beginPath(); ctx.arc(W * .8, H * .2, H * .085, 0, TAU); ctx.fill();
    ctx.fillStyle = "rgba(190,175,145,.8)";
    ctx.beginPath(); ctx.arc(W * .775, H * .185, H * .016, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(W * .825, H * .23, H * .012, 0, TAU); ctx.fill();
    ctx.globalAlpha = a * .5; ctx.fillStyle = "#cbb894";
    ctx.beginPath(); ctx.ellipse(W / 2, H * .9, W * .34, H * .045, 0, 0, TAU); ctx.fill();
  } else if (motif === "rays") { // promienie przez witraże
    const cols = ["255,210,63", "177,140,255", "255,93,143", "79,195,255", "159,232,112"];
    for (let i = 0; i < 5; i++) {
      const x0 = W * (.16 + i * .17), sway = Math.sin(time / 1400 + i) * 18;
      ctx.fillStyle = `rgba(${cols[i]},${.15 * a})`;
      ctx.beginPath();
      ctx.moveTo(x0, -10); ctx.lineTo(x0 + W * .07, -10);
      ctx.lineTo(x0 + W * .2 + sway, H); ctx.lineTo(x0 + W * .05 + sway, H);
      ctx.closePath(); ctx.fill();
    }
  } else if (motif === "leaves") { // promienie słońca przez korony
    for (let i = 0; i < 4; i++) {
      const x0 = W * (.12 + i * .24);
      ctx.fillStyle = `rgba(255,230,150,${.13 * a})`;
      ctx.beginPath();
      ctx.moveTo(x0, -10); ctx.lineTo(x0 + W * .05, -10);
      ctx.lineTo(x0 + W * .17, H); ctx.lineTo(x0 + W * .04, H);
      ctx.closePath(); ctx.fill();
    }
  } else if (motif === "splash") { // kręgi na wodzie
    ctx.strokeStyle = `rgba(150,220,255,${.55 * a})`;
    for (let i = 0; i < 4; i++) {
      const rr = ((k * 1.4 + i * .25) % 1);
      ctx.lineWidth = 3 - rr * 2;
      ctx.beginPath();
      ctx.ellipse(W / 2, H * .88, 40 + rr * W * .36, 10 + rr * H * .07, 0, 0, TAU);
      ctx.stroke();
    }
  } else if (motif === "doves") { // złote światło placu
    const g = ctx.createRadialGradient(W / 2, H * .34, 20, W / 2, H * .34, H * .75);
    g.addColorStop(0, `rgba(255,215,120,${.42 * a})`); g.addColorStop(1, "rgba(255,215,120,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  } else if (motif === "petals") { // fontannowa mgiełka
    const g = ctx.createRadialGradient(W / 2, H * .92, 10, W / 2, H * .92, H * .55);
    g.addColorStop(0, `rgba(190,235,255,${.4 * a})`); g.addColorStop(1, "rgba(190,235,255,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  } else if (motif === "receipts") { // neonowa poświata
    const g = ctx.createRadialGradient(W / 2, H * .3, 20, W / 2, H * .3, H * .8);
    g.addColorStop(0, `rgba(255,93,143,${.26 * a})`); g.addColorStop(.6, `rgba(55,224,255,${.14 * a})`); g.addColorStop(1, "rgba(55,224,255,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
  void color;
}
function drawPortalTransition(time) {
  const tr = portalTransition;
  if (!tr) return;
  const W = view.w, H = view.h, cx = W / 2, cy = H * .52;
  const k = clamp(tr.t / tr.dur, 0, 1);
  const z = zoneById(tr.zoneId);
  const name = (z ? z.name : "").replace(/^[^\p{L}]+/u, "");
  ctx.save();
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  if (tr.reduced) { // spokojny fade z nazwą świata
    const a = Math.sin(k * Math.PI);
    ctx.fillStyle = `rgba(${tr.theme.sky},${.72 * a})`; ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = a; ctx.textAlign = "center";
    ctx.fillStyle = "#fff8e7"; ctx.font = `900 ${clamp(W * .04, 22, 44)}px system-ui`;
    ctx.fillText(name, cx, cy);
    ctx.restore(); return;
  }
  if (k < tr.split) {
    // Faza 1: wejście w portal — stary świat i drużyna wciągane w wir
    const p = k / tr.split, e = ptEaseIn(p);
    if (tr.snap) {
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(e * .4); ctx.scale(1 - e * .62, 1 - e * .62);
      ctx.globalAlpha = 1 - e * .85;
      ctx.drawImage(tr.snap, -W / 2, -H / 2, W, H);
      ctx.restore();
    }
    ctx.fillStyle = `rgba(${tr.theme.sky},${.25 + e * .68})`; ctx.fillRect(0, 0, W, H);
    // wirujący pierścień portalu w kolorze świata docelowego
    const maxR = Math.hypot(W, H) * .62;
    const r = 30 + ptEaseOut(p) * maxR;
    for (let ring = 0; ring < 3; ring++) {
      ctx.strokeStyle = ring % 2 ? tr.theme.color2 : tr.theme.color;
      ctx.globalAlpha = (1 - ring * .28) * (0.35 + p * .65);
      ctx.lineWidth = 7 - ring * 2;
      for (let arc = 0; arc < 5; arc++) {
        const a0 = time / (300 + ring * 130) + arc * (TAU / 5) + ring * .7;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(6, r - ring * 26), a0, a0 + 1.05);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    // smugi wciągane do środka
    ctx.strokeStyle = tr.theme.color; ctx.lineCap = "round";
    for (let i = 0; i < 14; i++) {
      const a = i * (TAU / 14) + time / 500;
      const r1 = r * (0.35 + ((i * 37) % 10) / 16), r2 = r1 * (1.25 - p * .5);
      ctx.globalAlpha = .16 + p * .4; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * .72);
      ctx.lineTo(cx + Math.cos(a + .35) * r2, cy + Math.sin(a + .35) * r2 * .72);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // drużyna spiralą do środka portalu
    const ang = e * 2.4, rad = (1 - e) * W * .16;
    drawPortalTeam(cx + Math.cos(ang) * rad, cy + H * .1 * (1 - e) + Math.sin(ang) * rad * .4,
      1 - e * .82, e * 1.5, 1 - e * .25, 1 - e * .75, 0);
  } else {
    // Faza 2: przybycie w motywie świata docelowego
    const p = (k - tr.split) / (1 - tr.split), e = ptEaseOut(p);
    ctx.fillStyle = `rgba(${tr.theme.sky},${.82 * (1 - e)})`; ctx.fillRect(0, 0, W, H);
    drawPortalBackdrop(tr, p, time);
    drawPortalParticles(tr, p, time);
    // pierścień portalu domyka się i znika
    if (p < .45) {
      ctx.strokeStyle = tr.theme.color; ctx.globalAlpha = (1 - p / .45) * .8; ctx.lineWidth = 6;
      for (let arc = 0; arc < 5; arc++) {
        const a0 = -time / 320 + arc * (TAU / 5);
        ctx.beginPath(); ctx.arc(cx, cy, 60 + (1 - e) * Math.hypot(W, H) * .3, a0, a0 + 1.05); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    const teamAlpha = p > .82 ? 1 - (p - .82) / .18 : 1;
    if (tr.theme.motif === "moon") {
      // niska grawitacja: powolne opadanie z kołysaniem i miękkie lądowanie
      const drop = ptEaseOut(clamp(p / .88, 0, 1));
      const ty = H * .16 + drop * H * .52;
      drawPortalTeam(cx + Math.sin(time / 700) * 16, ty, .92, Math.sin(time / 650) * .14, teamAlpha, 1, 0);
      if (p > .8) { // obłoczek pyłu księżycowego przy lądowaniu
        const dp = (p - .8) / .2;
        ctx.fillStyle = `rgba(220,205,175,${.5 * (1 - dp)})`;
        for (let i = 0; i < 7; i++) {
          const dx = (i - 3) * 34 * (0.5 + dp);
          ctx.beginPath(); ctx.ellipse(cx + dx, H * .7 + 8, 22 + dp * 30, 8 + dp * 7, 0, 0, TAU); ctx.fill();
        }
      }
    } else {
      const pop = ptEaseBack(clamp(p / .55, 0, 1));
      const bounce = p > .55 ? Math.abs(Math.sin((p - .55) * Math.PI * 2.2)) * -12 * (1 - p) : 0;
      drawPortalTeam(cx, cy + H * .12, Math.max(.05, pop), (1 - e) * .5, teamAlpha, .35 + e * .65, bounce);
    }
    // napis z nazwą świata docelowego
    const nameA = clamp(p / .22, 0, 1) * (p > .85 ? 1 - (p - .85) / .15 : 1);
    if (nameA > 0) {
      ctx.globalAlpha = nameA; ctx.textAlign = "center";
      const fs = clamp(W * .042, 24, 48) * (0.9 + e * .1);
      ctx.font = `900 ${fs}px system-ui`;
      const tw = ctx.measureText(name).width;
      ctx.fillStyle = "rgba(8,10,26,.62)";
      ctx.beginPath(); ctx.roundRect(cx - tw / 2 - 26, H * .13 - fs * .78, tw + 52, fs * 1.5, fs * .75); ctx.fill();
      ctx.strokeStyle = tr.theme.color; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = "#fff8e7";
      ctx.fillText(name, cx, H * .13 + fs * .34);
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

function usePortal(portal) {
  if (!portalUnlocked(portal.to)) {
    toast(`🔒 Portal śpi. Najpierw: ${quest().title}`);
    return;
  }
  if (travelTo(portal.to, true) === false) return;
  // Postęp fabuły po przejściu portalu zgodnego z zadaniem
  const advanceOn = { forest: 2, market: 4, moon: 7, train: 10, catacombs: 12, square: 14, basilica: 16, village: -1, lake: -1, depot: -1, gardens: -1 };
  const advanceOn2 = { jungle: 1, desert: 3, toasttown: 5, pineapple: 7, deep: 9, ark: 11, kitchen: 13 };
  if (state.act === 2) { if (state.act2.questIdx === advanceOn2[portal.to]) advanceQuest(); }
  else if (state.questIdx === advanceOn[portal.to]) advanceQuest();
}
function travelTo(zoneId, viaPortal, opts = {}) {
  if (portalTransition) return false; // 8.4: jedno przejście naraz
  // 8.4: tematyczne przejście portalowe (portal / mapa / teleport fabularny)
  const animate = !opts.instant && state.mode !== "title" && zoneId !== state.zoneId;
  if (animate && !portalTransition) startPortalTransition(zoneId, opts);
  state.zoneId = zoneId;
  onEnterZone(zoneId);
  // Zadanie portalowe zalicza też szybka podróż z mapy do celu.
  if (state.act === 2) {
    const advanceOn2 = { jungle: 1, desert: 3, toasttown: 5, pineapple: 7, deep: 9, ark: 11, kitchen: 13 };
    if (state.act2.questIdx === advanceOn2[zoneId]) advanceQuest();
  }
  if (!state.unlocked.includes(zoneId)) state.unlocked.push(zoneId);
  state.player.x = zone().spawn.x; state.player.y = zone().spawn.y;
  state.player.vx = 0; state.player.vy = 0; state.player.slipX = 0; state.player.slipY = 0; state.player.act2SlipT = 0;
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
  if (viaPortal && !portalTransition) beep(620, .18, "sine");
  return true;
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
  village: ["sun", "rain", "wind", "sun"], lake: ["rain", "sun", "wind"], depot: ["wind", "sun", "snow"], gardens: ["sun", "rain", "sun"],
  port: ["sun", "wind", "rain"], jungle: ["rain", "sun", "wind"], desert: ["sun", "sun", "wind"],
  toasttown: ["sun", "wind", "sun"], pineapple: ["sun", "rain", "wind"], deep: ["sun", "wind"],
  ark: ["snow", "wind", "snow"], kitchen: ["sun", "sun", "wind"],
};
const WEATHER_LABEL = { sun: "☀️ słonecznie", rain: "🌧️ deszcz (ślisko!)", wind: "💨 wiatr", snow: "❄️ śnieg" };
const SECRET_FEATHERS = [
  { id: "feather-forest", zone: "forest", x: 2280, y: 330 },
  { id: "feather-moon", zone: "moon", x: 180, y: 330 },
  { id: "feather-catacombs", zone: "catacombs", x: 2280, y: 340 },
];
const NPC_LINES = {
  lucyfer: ["Obserwuję drużynę. I oceniam. Na razie: dobrze.", "Sto lat służby i ani jednej podwyżki. Jedna ryba by pomogła.", "Skrót istnieje. Zawsze istnieje. Trzeba tylko iść razem."],
  kaczkaGps: ["Przeliczam trasę do Ziarna…", "Za 200 metrów skręć w absurd, potem prosto do Watykanu.", "Wykryto objazd przez kurnik. Zalecam — jest krótszy.", "Cel jest blisko. Przeliczam, żebyście nie minęli północy."],
  kogut: ["Pieję dopiero o północy, na Pasterkę. Czasy się zmieniają.", "Grzbiet prosty, dziób w górę — tak się stoi na warcie przed świętem.", "Ktoś widział moje ziarno? Było tu przed chwilą, przy kurniku."],
  kruk: ["Archiwizuję wszystko. Nawet tę rozmowę. Dla historii.", "Błyskotka? Gdzie? …Fałszywy alarm, wracam do archiwum.", "Mapa skrótów była archiwalna. Teraz jest wasza — używajcie jej mądrze."],
  ges: ["Bileciki do kontroli, drużyno. Wasze są ważne do północy.", "Regulamin, paragraf trzeci: drób też ma zasady, ale serce jest ważniejsze.", "…Czasem śni mi się ten jeden bilet. Ten, którego indyk nie miał."],
  konduktor: ["Następna stacja: Rzym. Potem katakumby i klucz.", "W wagonie restauracyjnym serwujemy ziarno. Tylko ziarno, ale świeże.", "Proszę nie karmić północy przed czasem — Ziarno wieziemy do bazyliki."],
  indykDuch: ["Sto lat służby… i jeden błąd, który zatrzymał czas.", "Czy Matka Kura jeszcze o mnie pamięta? Drużyna mówi, że tak.", "Duma boli bardziej niż Łyżka. Ale przebaczenie leczy."],
  matkaKura: ["Ko ko ko. (Ciepło, dzieci. Bardzo ciepło.)", "Ko… ko. (Wszystkie moje dzieci wracają do domu na Pasterkę.)"],
  soltys: ["Festiwal przed Pasterką musi się odbyć, ale najpierw północ musi nadejść.", "Zaginione pióra Strażników ktoś widział. Ktoś zawsze widzi — zapytajcie we wiosce."],
  kucharka: ["Pieróg to nie danie, pieróg to argument. Siadajcie i jedzcie.", "Marcin wygląda na głodnego. Wszyscy wyglądacie na głodnych, drużyno."],
  zielarka: ["Zioła leczą ciało, a przebaczenie — resztę. Oba się przydadzą.", "Sowa widzi w ciemności i w ludziach. W was widzę zmęczenie i dobre serca."],
  rybak: ["Ryba bierze, gdy drużyna jest cicha. Marcin, słyszałeś?", "Królowa Gęś rządzi jeziorem i moim humorem. Uważajcie na nią."],
  zawiadowca: ["Rozkład jazdy jest święty. Duch tramwaju — mniej, więc go omijajcie.", "Peron duchów nie istnieje w rozkładzie. Proszę tam nie chodzić nocą."],
  mechanik: ["Tramwaj z lodówki to normalna sprawa. Duch w środku też, niestety.", "Klucz francuski, ziarno i cierpliwość — tyle trzeba na tym dworcu."],
  ogrodnik: ["Ogrody pamiętają wszystkie Pasterki. I wszystkie pierogi z kaplicy.", "Zioła rosną tu szybciej — święta ziemia i dobra woda z fontanny."],
  tungtung: ["TUNG. TUNG. TUNG… SAHUR! Nikt nie zasypia na ratowanie północy.", "Rytm trzyma skróty w kupie. Raz, dwa, trzy — i droga się budzi."],
  tralalero: ["Tralalero tralala~! Ta melodia zostaje w głowie. Tak miało być.", "Trampki czyste, jezioro szybkie, rekin gotowy do wyścigu."],
  ballerina: ["Pirouette… supermarket ma dziś doskonałą akustykę.", "Cappuccino, kochanie, rytm północy zaczyna się od serca."],
  cappuccino: ["…Cisza. Pianka. Katany. W tej kolejności.", "Sips quietly. Destroys completely."],
  patapim: ["Brr brr… Patapim. Korzenie słuchają, nawet gdy las śpi.", "Chłodno? To tylko moje przebaczenie robi miejsce na wiosnę."],
  bombardiro: ["BOMBARDIRO CROCODILO! …Przepraszam. Alarm mam wbudowany.", "Latam, bo warta trwa sto lat. Spokój też kiedyś przyleci."],
};
const NPC_GREET = {
  lucyfer: "Idziemy dalej za Ziarnem, drużyno. Północ poczeka — na tym polega problem, więc nie zwlekajmy.",
  kaczkaGps: "Trasa aktualna: prosto za Ziarnem, kierunek Watykan. To zupełny przypadek.",
  kogut: "Drużyna Lucyfera! Grzbiety proste — północ sama się nie uratuje!",
  kruk: "Archiwum zamknięte, ale wy możecie wejść. Mapa już wasza.",
  ges: "Bileciki… ach, to wy, drużyno. Przechodźcie — wasz bilet jest ważny do północy.",
  konduktor: "Ziarno zabezpieczone w przedziale, drużyno. Jedziemy do Rzymu!",
  indykDuch: "…Dziękuję, że przyszliście po klucz. I że nie przyszliście po zemstę.",
  matkaKura: "Ko ko ko! (Dzieci! Wreszcie jesteście — Drzwi Północy czekają!)",
  soltys: "Drużyna Lucyfera! Wioska szykuje festiwal i potrzebuje waszej pomocy.",
  kucharka: "Siadajcie i jedzcie, drużyno. Najpierw obiad, potem ratowanie północy.",
  zielarka: "Widzę was i wasze zmęczenie. Zioła pomogą wam dojść do bazyliki.",
  rybak: "Cisza… ryba słucha. Dobrze, że jesteście — Lucyfer znowu będzie głodny.",
  zawiadowca: "Bileciki… ach, to drużyna Lucyfera. Pociąg do Rzymu czeka, peron duchów omijajcie.",
  mechanik: "O, drużyna! Duch tramwaju znowu stuka nocą. Może wy go uspokoicie.",
  ogrodnik: "Witajcie w ogrodach watykańskich. Bazylika jest blisko — uważajcie na kaplicę. I na pierogi.",
  tungtung: "TUNG. TUNG. TUNG… SAHUR! Drużyna na czas. Dobrze. Rytm was obudził.",
  tralalero: "Tralalero tralala~! Przyszłyście po Fragment czy po wyścig? Oba brzmią świetnie.",
  ballerina: "Ballerina Cappuccina wita drużynę. Scena jest wszędzie, gdzie bije serce.",
  cappuccino: "…Cappuccino Assassino. Mówcie cicho i konkretnie.",
  patapim: "Brr brr… Patapim. Korzenie was poznały, drużyno.",
  bombardiro: "BOMBARDIRO CROCODILO! Stać! …To znaczy: witajcie. Warta mnie męczy.",
};
const PARTY_BANTER = [
  { who: 1, text: "Spokojnie. Znam skrót." },
  { who: 2, text: "TO JEST TEN SKRÓT?!" },
  { who: 0, text: "Idziemy po Ziarno jak kury do ziarna. Razem!" },
  { who: 1, text: "Wiedziałem." },
  { who: 2, text: "NIE WIEDZIAŁEŚ!" },
  { who: 0, text: "Ogórek się nie poddaje. Ogórek rośnie — aż do Watykanu." },
  { who: 2, text: "Czy Lucyfer właśnie nas ocenia?! Za co tym razem?!" },
  { who: 1, text: "Tak. I ma rację. Idziemy dalej." },
  { who: 0, text: "Północ jest jak jajko: trzeba ją wysiedzieć, a nie ukraść." },
  { who: 2, text: "Ja tylko chciałem normalny wtorek, a ratuję północ z kotem!" },
];
let banterT = 26, banterBubble = null;

function eggMultiplier() {
  if (!state) return 1;
  return (state.overdrive.t > 0 ? 2 : 1) * (state.event.kind === "golden" && state.event.activeT > 0 ? 2 : 1);
}
function gainOverdrive(n) {
  if (!state || state.overdrive.t > 0) return;
  if (state.v6 && brainrotState("ballerina").state === "ally") n *= 1.5;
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
const STEP_FREQ = { farm: 130, forest: 105, market: 210, moon: 90, train: 170, catacombs: 150, square: 190, basilica: 230, village: 125, lake: 115, depot: 200, gardens: 120, port: 140, jungle: 100, desert: 95, toasttown: 180, pineapple: 115, deep: 85, ark: 160, kitchen: 210 };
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
    if (next === "rain") partySay(2, "DESZCZ! Ślisko jak na lodzie — uważajcie, drużyno!");
    if (next === "wind") partySay(1, "Wiatr wieje, ale nas nie zniesie. Spokojnie, idziemy dalej.");
    if (next === "snow") partySay(0, "Śnieg jak pierze z nieba! Północ jest coraz bliżej!");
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
          if (Math.random() < .4) partySay(2, "Lucyfer poluje na motyla. Sto lat służby, a motyl wygrywa?!");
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
function updateBrainrotNpc(npc, dt) {
  if (ACT2_CHARS[npc.id]) return updateAct2Npc(npc, dt);
  if (!BRAINROT[npc.id]) return false;
  const p = state.player;
  const dp = Math.hypot(p.x - npc.x, p.y - npc.y);
  npc.speechT = Math.max(0, npc.speechT - dt);
  npc.greetCd = Math.max(0, npc.greetCd - dt);
  npc.fxT = (npc.fxT ?? Math.random() * 2) - dt;
  npc.catchT = (npc.catchT ?? 5 + Math.random() * 6) - dt;
  const near = dp < 250;
  const t = state.time + npc.phase;
  if (npc.id === "tungtung") {
    npc.phase += dt * 3.2;
    npc.x += (npc.homeX - npc.x) * Math.min(1, dt * 2);
    npc.y += (npc.homeY - npc.y) * Math.min(1, dt * 2);
    npc.moving = false; npc.facing = near ? (p.x >= npc.x ? 1 : -1) : (Math.sin(t * .7) >= 0 ? 1 : -1);
    if (npc.fxT <= 0 && dp < 720) { npc.fxT = .72; burst(npc.x + npc.facing * 48, npc.y - 72, "#d9a05b", 3); if (dp < 430) beep(110, .12, "sine", .025); }
  } else if (npc.id === "tralalero") {
    npc.phase += dt * (near ? 7 : 5);
    const tx = near ? npc.homeX : npc.homeX + Math.cos(t * .85) * 190;
    const ty = near ? npc.homeY : npc.homeY + Math.sin(t * 1.7) * 62;
    npc.facing = tx >= npc.x ? 1 : -1;
    npc.x += (tx - npc.x) * Math.min(1, dt * 3.2);
    npc.y += (ty - npc.y) * Math.min(1, dt * 3.2);
    npc.moving = true;
    if (npc.fxT <= 0 && dp < 720) { npc.fxT = .55; burst(npc.x, npc.y - 105, "#7fd4ff", 2); }
  } else if (npc.id === "ballerina") {
    npc.phase += dt * 6.5;
    const tx = npc.homeX + Math.cos(t * 1.15) * (near ? 18 : 82);
    const ty = npc.homeY + Math.sin(t * 2.3) * (near ? 8 : 34);
    npc.x += (tx - npc.x) * Math.min(1, dt * 3);
    npc.y += (ty - npc.y) * Math.min(1, dt * 3);
    npc.moving = true; npc.facing = Math.sin(t * 1.15) >= 0 ? 1 : -1;
    if (npc.fxT <= 0 && dp < 720) { npc.fxT = .38; burst(npc.x, npc.y - 92, "#f6c177", 3); }
  } else if (npc.id === "cappuccino") {
    npc.phase += dt * 2;
    npc.dashT = (npc.dashT ?? 2.4) - dt;
    npc.alpha = Math.min(1, (npc.alpha ?? 1) + dt * 2.2);
    if (!near && npc.dashT <= 0) {
      npc.dashT = 2.5 + Math.random() * 1.4;
      burst(npc.x, npc.y - 70, "#5b4636", 14);
      const a = Math.random() * TAU;
      npc.x = clamp(npc.homeX + Math.cos(a) * 150, 130, ZW - 130);
      npc.y = clamp(npc.homeY + Math.sin(a) * 70, 340, ZH - 90);
      npc.alpha = .16;
      burst(npc.x, npc.y - 70, "#e8dcc8", 12);
    }
    npc.moving = false;
    npc.facing = near ? (p.x >= npc.x ? 1 : -1) : npc.facing || 1;
  } else if (npc.id === "patapim") {
    npc.phase += dt * .75;
    npc.x += (npc.homeX - npc.x) * Math.min(1, dt * .8);
    npc.y += (npc.homeY - npc.y) * Math.min(1, dt * .8);
    npc.moving = false; npc.facing = near ? (p.x >= npc.x ? 1 : -1) : 1;
    if (npc.fxT <= 0 && dp < 720) { npc.fxT = .8; burst(npc.x, npc.y - 130, "#bfe8ff", 3); }
  } else if (npc.id === "bombardiro") {
    npc.phase += dt * 2.8;
    const tx = npc.homeX + Math.cos(t * .62) * (near ? 70 : 230);
    const ty = npc.homeY + Math.sin(t * 1.24) * (near ? 28 : 78);
    npc.facing = tx >= npc.x ? 1 : -1;
    npc.x += (tx - npc.x) * Math.min(1, dt * 2.2);
    npc.y += (ty - npc.y) * Math.min(1, dt * 2.2);
    npc.flyY = -118 + Math.sin(t * 2.1) * 18;
    npc.moving = true;
    if (npc.fxT <= 0 && dp < 760) { npc.fxT = .5; burst(npc.x - npc.facing * 70, npc.y - 105, "#cfd6ea", 2); }
  }
  if (state.mode === "playing" && dp < 250 && npc.greetCd <= 0) {
    npc.speech = NPC_GREET[npc.id] || CHARACTER_PROFILES[npc.id].catchphrase;
    npc.speechT = 3.4; npc.greetCd = 28; npc.catchT = Math.max(npc.catchT, 7);
  } else if (state.mode === "playing" && dp < 620 && npc.catchT <= 0 && npc.speechT <= 0) {
    npc.speech = CHARACTER_PROFILES[npc.id].catchphrase;
    npc.speechT = 2.8; npc.catchT = 10 + Math.random() * 7;
  }
  return true;
}
function updateNpcs(dt) {
  const p = state.player;
  for (const npc of zone().npcs) {
    if (!npcVisible(npc)) continue;
    if (npc.id === "indykPokonany") {
      npc.phase += dt * 1.2; npc.moving = false;
      npc.speechT = Math.max(0, npc.speechT - dt);
      if (Math.hypot(p.x - npc.x, p.y - npc.y) < 300 && npc.speechT <= 0 && state.mode === "playing") {
        npc.speech = "…Ała. Wygrałyście. Porozmawiajmy — klawisz E, proszę.";
        npc.speechT = 3;
      }
      continue;
    }
    if (updateBrainrotNpc(npc, dt)) continue;
    npc.phase += dt * 2.4;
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
      const sched = npcSchedulePoint(npc);
      npc.tx = clamp(sched.x + (Math.random() - .5) * r, 120, ZW - 120);
      npc.ty = clamp(sched.y + (Math.random() - .5) * r * .6, 330, ZH - 80);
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
  partySay(2, "OVERDRIVE! DRÓB TAŃCZY I NIE ATAKUJE — ZBIERAJCIE JAJKA!");
  setTimeout(() => partySay(1, "Spokojnie. Overdrive mija, wracamy do zadania."), 2600);
  fanfare(); addShake(7);
  burst(state.player.x, state.player.y - 80, "#ff5d8f", 26);
  burst(state.player.x, state.player.y - 80, "#7fd4ff", 26);
  updateHud(true);
  return true;
}

/* ---------- Losowe zdarzenia ---------- */
function triggerEvent(kind) {
  const kinds = ["pierogi", "golden", "chicks", "duckGift", "festival"];
  const k = kind || kinds[Math.floor(Math.random() * kinds.length)];
  const p = state.player;
  state.event.kind = k;
  state.event.t = 85 + Math.random() * 25;
  unlockAchievement("event");
  if (k === "pierogi") {
    state.event.activeT = 0;
    toast("🥟 ZDARZENIE: deszcz pierogów! Zbieraj, zanim wystygną!");
    bigBanner("🥟 DESZCZ PIEROGÓW 🥟", 2);
    partySay(0, "Deszcz pierogów! Księżyc pamięta drużynę — zbierajmy!");
    for (let i = 0; i < 10; i++) {
      zone().pickups.push(PK("pierog", clamp(p.x + (Math.random() - .5) * 900, 140, ZW - 140), clamp(p.y + (Math.random() - .5) * 420, 340, ZH - 90)));
    }
  } else if (k === "golden") {
    state.event.activeT = 30;
    toast("🌟 ZDARZENIE: złota godzina jajek — podwójne jajka przez 30 s!");
    bigBanner("🌟 ZŁOTA GODZINA JAJEK 🌟", 2);
    partySay(2, "ZŁOTA GODZINA JAJEK! ZBIERAĆ, ZANIM MINIE!");
  } else if (k === "chicks") {
    state.event.activeT = 0;
    toast("🐤 ZDARZENIE: inwazja kurczaków! Pokonaj falę, zgarnij nagrodę!");
    bigBanner("🐤 INWAZJA KURCZAKÓW 🐤", 2);
    partySay(1, "Inwazja kurczaków. Spokojnie — Łyżka w dłoń, klawisz J.");
    for (let i = 0; i < 6; i++) {
      const e = EN("kura", clamp(p.x + (i - 2.5) * 150, 160, ZW - 160), clamp(p.y - 260 + (i % 2) * 90, 340, ZH - 90));
      e.eventChick = true; e.hp = 1; e.maxHp = 1;
      zone().enemies.push(e);
    }
  } else if (k === "festival") {
    state.event.activeT = 90;
    state.v6.festival.active = true;
    toast("🎪 ZDARZENIE: festiwal przed pasterką! W Wiosce Skrótów gra muzyka, a drób tańczy!");
    bigBanner("🎪 FESTIWAL PRZED PASTERKĄ 🎪", 2.2);
    partySay(0, "Festiwal we wiosce! Pierogi i muzyka — a potem dalej na Pasterkę!");
    gainOverdrive(25);
  } else if (k === "duckGift") {
    state.event.activeT = 0;
    toast("🦆 ZDARZENIE: Kaczka-GPS zostawiła prezent! „Za 0 metrów: niespodzianka dla drużyny”");
    partySay(2, "Kaczka-GPS zostawiła nam prezent! NAWIGACJA MA SERCE!");
    zone().pickups.push(PK("gift", clamp(p.x + 160, 140, ZW - 140), clamp(p.y + 40, 340, ZH - 90)));
    cluck();
  }
  updateHud(true);
  return k;
}

/* ---------- Prezenty Lucyfera ---------- */
function catGift() {
  const roll = Math.random();
  if (roll < .45) { state.fish++; toast("🐈‍⬛ Lucyfer przyniósł rybę. „Drużyna też musi jeść. Strażnik pamięta”"); }
  else if (roll < .8) { state.eggs += 6; state.eggsTotal += 6; toast("🐈‍⬛ Lucyfer przyniósł 6🥚. Skąd? Nie pytaj strażnika."); }
  else { state.yarn++; toast("🐈‍⬛ Lucyfer przyniósł włóczkę. „To nie prezent, to zaproszenie do zabawy. Klawisz B”"); }
  bond(3); meowSound();
  burst(lucyferPos.x, lucyferPos.y - 60, "#ffd23f", 16);
  partySay(0, "Lucyfer przynosi nam prezenty. Po kociemu, ale to miłość.");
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
      toast(`🪶 Ukryte złote pióro ${state.feathersFound.length}/3! Lucyfer: „Znalazłeś pióro Strażników. Nieźle, drużyno”`);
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
    const pend2 = state.v6.brainrotPending && state.v6.brainrotPending.act2;
    toast(pend2 ? "🦆 Kaczka-GPS: „Wyścig po wyspie! Biegnijcie za znacznikami, a Orangutini odda Składnik Ognia!”" : "🦆 Kaczka-GPS: „Wyścig! Biegnijcie za znacznikami po kolei, a Tralalero odda Fragment!”");
    partySay(2, pend2 ? "Wyścig o Składnik Ognia! BIEGNIEMY ZA ZNACZNIKAMI, DRUŻYNO!" : "Wyścig o Fragment! BIEGNIEMY ZA ZNACZNIKAMI, DRUŻYNO!");
  } else if (kind === "feed") {
    const hens = [];
    for (let i = 0; i < 9; i++) hens.push({ x: clamp(p.x + (Math.random() - .5) * 700, 160, ZW - 160), y: clamp(p.y + (Math.random() - .5) * 380, 350, ZH - 90), phase: Math.random() * TAU, fedCd: 0, facing: 1 });
    state.mini = { kind, t: 0, limit: 32, hens, grains: [], fed: 0, throws: 0 };
    state.mode = "playing";
    toast("🌾 Karmienie kur: rzucaj ziarno klawiszem G albo klikiem!");
    partySay(0, "Karmimy kury ziarnem — szczęśliwe kury, szczęśliwa drużyna!");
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
    const pend2 = state.v6.brainrotPending && state.v6.brainrotPending.act2;
    $("#miniTitle").textContent = pend2 ? "🍌 Rytm dżungli Chimpanziniego" : "🎵 Rytm kolędy z chórem drobiu";
    $("#miniInfo").textContent = pend2
      ? "Chimpanzini stuka bananami w rytm dżungli. Naciskaj strzałki ← ↓ ↑ →, gdy nuta dotknie złotej linii — Słodycz lubi rytm."
      : "Kury śpiewają, gęś dyryguje, indyk udaje, że nie płacze. Naciskaj strzałki ← ↓ ↑ →, gdy nuta dotknie złotej linii.";
    $("#fishingBox").hidden = true; $("#rhythmBox").hidden = false;
    $("#miniStatus").textContent = "Combo: 0 · Trafienia: 0";
    document.querySelectorAll(".rhythm-note").forEach((n) => n.remove());
  } else return false;
  beep(880, .1, "triangle", .05);
  return true;
}
function endMini(rewarded) {
  const m = state.mini;
  if (m && rewarded) {
    gainXp(25, "mini-gra"); challengeProgress("mini", 1); sideProgress("mini", m.kind, 1);
    const pend = state.v6.brainrotPending;
    if (pend && pend.mini === m.kind) {
      state.v6.brainrotPending = null;
      if (pend.act2) act2Ally(pend.id);
      else if (!pend.combo || (m.bestCombo || 0) >= pend.combo || m.hits >= 12) brainrotAlly(pend.id);
      else toast(`🩰 Ballerina: „Rytm prawie. Combo x${pend.combo} i serce. Spróbuj jeszcze raz, drużyno.”`);
    }
  }
  state.mini = null;
  miniBanner("");
  $("#miniPanel").hidden = true;
  if (state.mode === "mini") state.mode = "playing";
  if (m && rewarded) updateHud(true);
  saveGame(true);
}
function cancelMini() {
  if (!state.mini) return false;
  toast("🎮 Mini-gra przerwana. Kaczka-GPS: „Trasa anulowana, wracamy do zadania. Bez urazy”");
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
      if (m.caught >= 2) partySay(1, "Wiedziałem. Ryby dla Lucyfera lubią spokój i cierpliwość.");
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
      partySay(2, state.act === 2 ? "WYGRALIŚMY WYŚCIG! SKŁADNIK OGNIA JEST NASZ?!" : "WYGRALIŚMY WYŚCIG! FRAGMENT JEST NASZ?!");
      endMini(true);
    } else if (m.t >= m.limit) {
      toast("🦆 Kaczka-GPS: „Czas minął, drużyno. Przeliczam trasę od nowa — spróbujcie jeszcze raz”");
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
      partySay(0, "Kury nakarmione i szczęśliwe. Prosta matematyka drużyny.");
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
      partySay(2, "ŚPIEWAŁEM KOLĘDĘ Z KURAMI. I RYTM SIĘ ZGADZAŁ!");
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
    partySay(2, "Tryb foto! Czy wyglądam jak Strażnik Skrótów?!");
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
    ngPlus: state.ngPlus + 1, score: state.score, v6: serializeV6(), v8: serializeV8(),
    act2: JSON.parse(JSON.stringify(state.act2 || defaultAct2State())), finished: !!state.finished,
  };
  state = freshState();
  state.eggs = keep.eggs; state.eggsTotal = keep.eggsTotal;
  state.care.bond = keep.bond; state.achievements = keep.achievements;
  state.feathersFound = keep.feathersFound; state.ngPlus = keep.ngPlus;
  state.score = keep.score;
  state.v6 = mergeV6State(keep.v6);
  state.v6.survival = null;
  state.v8 = mergeV8State(keep.v8);
  state.act = 1; state.act2 = mergeAct2State(keep.act2); state.finished = keep.finished || state.ngPlus > 0;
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
    if (state.hearts <= 1) partySay(2, "MAŁO SERC! FONTANNA ALBO SKLEP, SZYBKO, DRUŻYNO!");
    else if (state.care.hunger < 25) partySay(1, "Lucyfer jest głodny. Ryba, klawisz V. Spokojnie, ale szybko.");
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


/* ================================================================
   WERSJA 6.0 — nowe strefy, zadania poboczne, plecak, crafting,
   relacje, poziomy, dom Lucyfera, kolekcje, wyzwania, przetrwanie,
   bossowie poboczni, festiwal, menu kołowe, sloty zapisu, dostępność
   ================================================================ */
const ITEM_DEFS = {
  grain: { name: "Ziarno", icon: "🌾", desc: "Przekąska drużyny i składnik craftingu. +głód, +Overdrive" },
  berry: { name: "Jagody skrótów", icon: "🫐", desc: "Słodkie i podejrzanie błyszczące. +głód, +energia" },
  herb: { name: "Zioła Lucyfera", icon: "🌿", desc: "Pachną jak las po deszczu. Składnik mikstur" },
  pierogItem: { name: "Pieróg podróżny", icon: "🥟", desc: "Ciepły. Zawsze ciepły. +głód, +serce" },
  potion: { name: "Mikstura północy", icon: "🧪", desc: "Błyszczy jak gwiazdy. +2 serca" },
  snackPower: { name: "Przekąska mocy", icon: "🍯", desc: "Ziarno, pieróg i odwaga. Szybkość i obrażenia na 30 s" },
  featherItem: { name: "Pióro Strażnika", icon: "🪶", desc: "Zaginione pióro festiwalu. Składnik amuletu i prezent" },
  amulet: { name: "Amulet piór", icon: "🧿", desc: "Pasywnie przyciąga jajka. Użyj: +50 Overdrive" },
  twig: { name: "Gałązka dworcowa", icon: "🪵", desc: "Pachnie pociągami i przygodą. Składnik craftingu" },
  banana: { name: "Banan Chimpanziniego", icon: "🍌", desc: "Słodycz dżungli. +głód, +szczęście Lucyfera" },
  toast: { name: "Tost Rhino", icon: "🍞", desc: "Chrupiący jak poranek. +serce, +głód" },
  coconut: { name: "Kokos Orangutiniego", icon: "🥥", desc: "Mleko kokosowe z Wyspy Ananasowej. +energia" },
  sealItem: { name: "Składnik Legend", icon: "🧂", desc: "Jeden z sześciu Składników Legend Wielkiej Księgi Smaków" },
  bookItem: { name: "Wielka Księga Smaków", icon: "📖", desc: "Rozmrożona Księga. Pachnie wszystkimi smakami świata naraz" },
};
const RECIPES = [
  { id: "snackPower", name: "Przekąska mocy", icon: "🍯", needs: { grain: 2, pierogItem: 1 }, gives: { snackPower: 1 } },
  { id: "potion", name: "Mikstura północy", icon: "🧪", needs: { herb: 2, berry: 1 }, gives: { potion: 1 } },
  { id: "pierogItem", name: "Pieróg podróżny", icon: "🥟", needs: { grain: 2, herb: 1 }, gives: { pierogItem: 1 } },
  { id: "amulet", name: "Amulet piór", icon: "🧿", needs: { featherItem: 3, berry: 1 }, gives: { amulet: 1 } },
  { id: "feast", name: "Uczta drużyny (2 przekąski)", icon: "🍯", needs: { grain: 3, berry: 2, twig: 1 }, gives: { snackPower: 2 } },
];
const HOME_ITEMS = [
  { id: "rug", name: "Dywan skrótów", icon: "🧶", cost: 30, desc: "+szczęście Lucyfera" },
  { id: "cushion", name: "Poduszka Strażnika", icon: "🛋️", cost: 45, desc: "+energia drużyny" },
  { id: "scratcher", name: "Drapak legendy", icon: "🪵", cost: 60, desc: "+więź z Lucyferem" },
  { id: "toyMouse", name: "Myszka-zabawka", icon: "🐭", cost: 40, desc: "+szczęście i zabawa" },
  { id: "lamp", name: "Lampa północna", icon: "💡", cost: 80, desc: "Ciepłe światło, +szczęście" },
  { id: "miniFridge", name: "Mini-lodówka tramwajowa", icon: "🧊", cost: 120, desc: "Przekąski zawsze pod ręką, +głód drużyny" },
];
const SKILL_DEFS = [
  { id: "speed", name: "Szybkie łapki", icon: "👟", desc: "+7% prędkości drużyny / poziom" },
  { id: "dmg", name: "Łyżka mocy", icon: "🥄", desc: "+1 obrażeń łyżki / poziom" },
  { id: "hearts", name: "Serce Strażnika", icon: "❤️", desc: "+1 maks. serce / poziom" },
  { id: "magnet", name: "Magnes jajek", icon: "🧲", desc: "+zasięg przyciągania jajek / poziom" },
];
const SIDE_QUESTS = [
  { id: "featherVillage", title: "Zaginione pióra: wioska", giver: "soltys", zone: "village",
    desc: "Sołtys szuka zaginionych piór Strażników na festiwal. Zacznij od Jeziora Kaczek.",
    objective: { type: "visit", target: "lake", count: 1 }, reward: { eggs: 20, xp: 50, item: "featherItem" },
    dialog: ["Sołtys Kogut: „Festiwal przed pasterką bez piór Strażników to jak pieróg bez farszu. Pióra zaginęły — jedno widziano nad Jeziorem Kaczek.”",
      "Marcin: „Zaginione pióra, festiwal, północ… NORMALNY WIECZÓR!”",
      "Piotr: „Spokojnie. Pióra znajdą się. Znam skrót nad jezioro.”"] },
  { id: "herbsZielarka", title: "Zioła dla zielarki", giver: "zielarka", zone: "village",
    desc: "Zbierz 3 zioła (🌿) dla Zielarki Sowy.",
    objective: { type: "collect", target: "herb", count: 3 }, reward: { eggs: 15, xp: 45, item: "potion" },
    dialog: ["Zielarka Sowa: „Trzy zioła, drużyno. Rosną tam, gdzie świat jest cichy. W ogrodach też. Sowa wie.”"] },
  { id: "lakeDucks", title: "Niesforne kaczki jeziora", giver: "rybak", zone: "lake",
    desc: "Pokonaj 3 kaczki nad Jeziorem Kaczek (łyżka J).",
    objective: { type: "defeat", target: "kaczka", count: 3 }, reward: { eggs: 25, xp: 60, item: "featherItem" },
    dialog: ["Rybak Kaczor: „Kaczki jeziora zwariowały. Królowa Gęś je podburza. Uspokójcie trzy, a dam wam pióro Strażnika.”"] },
  { id: "queenGooseQuest", title: "Królowa Gęś", giver: "rybak", zone: "lake",
    desc: "Pokonaj Królową Gęś nad jeziorem. Uważaj na szarże i przyzywane kury!",
    objective: { type: "boss", target: "queenGoose", count: 1 }, reward: { eggs: 80, xp: 150, item: "featherItem" },
    dialog: ["Rybak Kaczor: „Królowa Gęś ogłosiła jezioro swoim królestwem. Bilety wstępu: nasze nerwy. Pomóżcie, drużyno.”",
      "Ogórczak: „Królowa czy nie — jezioro jest dla wszystkich. Jak ziarno.”"] },
  { id: "depotDelivery", title: "Ziarno dla dworca", giver: "zawiadowca", zone: "depot",
    desc: "Przynieś zawiadowczyni 2 ziarna (🌾) dla dworcowego drobiu.",
    objective: { type: "deliver", target: "grain", count: 2 }, reward: { eggs: 20, xp: 50 },
    dialog: ["Zawiadowczyni Gęś: „Dworcowy drób głodny, a rozkład nie czeka. Dwa ziarna, drużyno. Paragraf: serce.”"] },
  { id: "tramGhostQuest", title: "Duch Lodówkowego Tramwaju", giver: "mechanik", zone: "depot",
    desc: "Pokonaj Ducha Lodówkowego Tramwaju na peronie duchów. Teleportuje się!",
    objective: { type: "boss", target: "tramGhost", count: 1 }, reward: { eggs: 90, xp: 160, item: "amulet" },
    dialog: ["Mechanik Kogut: „W nocy tramwaj stuka sam. Duch w środku. Stary strażnik trasy, co nie umie odejść. Uwolnijcie go… łyżką, jak trzeba.”",
      "Lucyfer: „Duchy tras są uparte. Jak koty. Szanuję.”"] },
  { id: "gardenBerries", title: "Jagody ogrodów", giver: "ogrodnik", zone: "gardens",
    desc: "Zbierz 3 jagody skrótów (🫐) dla ogrodnika.",
    objective: { type: "collect", target: "berry", count: 3 }, reward: { eggs: 20, xp: 55, item: "snackPower" },
    dialog: ["Ogrodnik Kogut: „Jagody na festiwalowy kompot. Trzy garście, drużyno. Ogrody pamiętają każdą pasterkę.”"] },
  { id: "choirRehearsal", title: "Próba chóru drobiu", giver: "kogut", zone: "farm",
    desc: "Ukończ mini-grę Rytm kolędy (G) dla Koguta Chórzysty.",
    objective: { type: "mini", target: "rhythm", count: 1 }, reward: { eggs: 30, xp: 70 },
    dialog: ["Kogut: „Chór drobiu potrzebuje próby przed pasterką! Rytm kolędy, drużyno — G i do dzieła. Grzbiety proste!”"] },
  { id: "fishingForCat", title: "Ryba godna Strażnika", giver: "rybak", zone: "lake",
    desc: "Ukończ mini-grę Łowienie ryb (G). Lucyfer ocenia surowo.",
    objective: { type: "mini", target: "fishing", count: 1 }, reward: { eggs: 20, xp: 55 },
    dialog: ["Rybak Kaczor: „Lucyfer zasługuje na rybę godną strażnika. Złówcie coś, a jezioro wam podziękuje.”"] },
  { id: "festivalFinal", title: "Festiwal przed pasterką", giver: "soltys", zone: "village",
    desc: "Wróć do sołtysa, gdy pokonasz Królową Gęś i Ducha Tramwaju. Czas na festiwal!",
    objective: { type: "talk", target: "soltys", count: 1 }, reward: { eggs: 120, xp: 200, item: "amulet" },
    requires: ["queenGooseQuest", "tramGhostQuest"],
    dialog: ["Sołtys Kogut: „Pióra wróciły, jezioro wolne, duch tramwaju odszedł w pokoju. FESTIWAL PRZED PASTERKĄ CZAS ZACZĄĆ!”",
      "Marcin: „FESTIWAL! PIEROGI! MUZYKA! …I północ dalej uratowana, prawda?!”",
      "Lucyfer: „Prawda. Sto lat służby i pierwszy festiwal od dekady. Tańczcie, strażnicy.”"] },
  { id: "portFish", title: "Ryba z Portu Smaków", giver: "rybak2", zone: "port",
    desc: "Ukończ mini-grę Łowienie ryb (G) w Porcie Smaków.",
    objective: { type: "mini", target: "fishing", count: 1 }, reward: { eggs: 25, xp: 60, item: "toast" },
    dialog: ["Rybak Morszczuk: „Ryby z portu smakują jak woda, odkąd Księga zamarzła. Złówcie jedną i sprawdźcie sami — a potem ratujcie smaki, drużyno.”"] },
  { id: "jungleBananas", title: "Banany na zapas", giver: "rybak2", zone: "port",
    desc: "Zbierz 2 banany (🍌) w Dżungli Bananowej.",
    objective: { type: "collect", target: "banana", count: 2 }, reward: { eggs: 30, xp: 65, item: "banana" },
    dialog: ["Rybak Morszczuk: „Port potrzebuje bananów, zanim słodycz całkiem zniknie ze świata. Dwa banany z dżungli, drużyno.”"] },
  { id: "toastDelivery", title: "Tosty dla piekarki", giver: "piekarka", zone: "toasttown",
    desc: "Przynieś piekarce 2 tosty (🍞) z Miasta Tostów.",
    objective: { type: "deliver", target: "toast", count: 2 }, reward: { eggs: 30, xp: 70, item: "potion" },
    dialog: ["Piekarka Kwoka: „Moje tosty smakują jak karton, odkąd Księga zamarzła. Przynieście dwa prawdziwe, a upiekę wam miksturę.”"] },
  { id: "deepBerries", title: "Jagody z głębin", giver: "piekarka", zone: "toasttown",
    desc: "Zbierz 3 jagody (🫐) — najlepiej z Głębin Jagodowych.",
    objective: { type: "collect", target: "berry", count: 3 }, reward: { eggs: 35, xp: 75, item: "snackPower" },
    dialog: ["Piekarka Kwoka: „Jagody z głębin jeszcze pamiętają smak. Trzy garście, a zrobię przekąskę mocy.”"] },
];
const SPECIES = { kura: "🐔 Kura", kaczka: "🦆 Kaczka", ges: "🪿 Gęś", indyk: "🦃 Indyk", lucyfer: "🐈‍⬛ Kot Strażnik", kruk: "🐦‍⬛ Kruk", matkaKura: "🐔 Matka Kura", soltys: "🐓 Kogut sołtys", zielarka: "🦉 Sowa zielarka",
  chimpanzini: "🍌 Małpka-banan", lirili: "🌵 Słoń-kaktus", rhino: "🍞 Nosorożec-toster", orangutini: "🍍 Orangutan-ananas",
  blueberrinni: "🐙 Ośmiornica-jagoda", frigo: "🧊 Wielbłąd-lodówka", giraffa: "🦒 Żyrafa-arbuz" };

function defaultV6State() {
  return {
    xp: 0, level: 1, skillPoints: 0, skills: { speed: 0, dmg: 0, hearts: 0, magnet: 0 },
    inv: { grain: 2, berry: 1 }, invSort: "name", relations: {}, side: {}, trackedSide: null, sideDone: 0,
    home: { owned: [] }, collections: { species: {}, postcards: [], trophies: [] },
    team: { hunger: 86, energy: 88 }, dayT: 18, buffT: 0, festival: { active: false, score: 0 }, festivalCd: 0,
    challenge: null, survival: null, survivalBest: 0, bossesDefeated: {}, crafted: 0, gifts: 0, slot: 1,
    defeatedTurkeyPos: null, brainrot: {}, brainrotPending: null,
    cappuccinoCatacombsDone: false, bombardiroBasilicaDone: false, tralaleroFishDay: null, finaleGuardDone: false,
  };
}
function mergeV6State(saved) {
  const base = defaultV6State();
  if (!saved) return base;
  const out = { ...base, ...saved };
  out.skills = { ...base.skills, ...(saved.skills || {}) };
  out.inv = { ...(saved.inv || base.inv) };
  out.relations = { ...(saved.relations || {}) };
  out.side = { ...(saved.side || {}) };
  out.home = { owned: [...((saved.home && saved.home.owned) || [])] };
  out.collections = {
    species: { ...((saved.collections && saved.collections.species) || {}) },
    postcards: [...((saved.collections && saved.collections.postcards) || [])],
    trophies: [...((saved.collections && saved.collections.trophies) || [])],
  };
  out.team = { ...base.team, ...(saved.team || {}) };
  out.festival = { ...base.festival, ...(saved.festival || {}) };
  out.bossesDefeated = { ...(saved.bossesDefeated || {}) };
  out.brainrot = JSON.parse(JSON.stringify(saved.brainrot || {}));
  out.survival = null;
  return out;
}
function serializeV6() {
  const v = state.v6;
  return { ...v, survival: null, challenge: v.challenge ? JSON.parse(JSON.stringify(v.challenge)) : null };
}

/* ---------- XP, poziomy, umiejętności ---------- */
function xpForLevel(level) { return 80 + (level - 1) * 60; }
function gainXp(n, why) {
  if (!state || !state.v6 || n <= 0) return;
  const v = state.v6;
  v.xp += n;
  while (v.xp >= xpForLevel(v.level)) {
    v.xp -= xpForLevel(v.level);
    v.level++; v.skillPoints++;
    state.hearts = Math.min(state.maxHearts, state.hearts + 1);
    bigBanner(`⭐ POZIOM ${v.level} ⭐`, 1.8);
    toast(`⭐ Drużyna awansuje na poziom ${v.level}! Punkt umiejętności: U. Piotr: „Spokojnie. Rośniemy.”`);
    fanfare(); burst(state.player.x, state.player.y - 90, "#ffd23f", 30);
    if (v.level >= 5) unlockAchievement("level5");
  }
  updateHud(true);
}
function buySkill(id) {
  const v = state.v6;
  if (v.skillPoints <= 0) { toast("⭐ Brak punktów umiejętności — zdobywaj XP"); return false; }
  if ((v.skills[id] || 0) >= 5) { toast("⭐ Umiejętność na maks. poziomie"); return false; }
  v.skillPoints--; v.skills[id] = (v.skills[id] || 0) + 1;
  if (id === "hearts") { state.maxHearts++; state.hearts++; }
  toast(`⭐ Ulepszono: ${SKILL_DEFS.find((s) => s.id === id).name} poz. ${v.skills[id]}`);
  beep(1047, .16, "triangle", .06); updateHud(true); renderV6Panel();
  return true;
}

/* ---------- Plecak / przedmioty ---------- */
function addItem(id, n = 1, silent) {
  if (!ITEM_DEFS[id]) return;
  state.v6.inv[id] = (state.v6.inv[id] || 0) + n;
  if (!silent) toast(`${ITEM_DEFS[id].icon} +${n} ${ITEM_DEFS[id].name} (plecak I)`);
  updateHud(true);
}
function removeItem(id, n = 1) {
  if ((state.v6.inv[id] || 0) < n) return false;
  state.v6.inv[id] -= n;
  if (state.v6.inv[id] <= 0) delete state.v6.inv[id];
  return true;
}
function useItem(id) {
  const v = state.v6;
  if ((v.inv[id] || 0) <= 0) { toast("🎒 Nie masz tego przedmiotu"); return false; }
  if (id === "herb" || id === "featherItem" || id === "twig") { toast(`${ITEM_DEFS[id].icon} To składnik craftingu (K przy straganie/ognisku) albo prezent`); return false; }
  removeItem(id, 1);
  if (id === "grain") { v.team.hunger = clamp(v.team.hunger + 14, 0, 100); gainOverdrive(8); toast("🌾 Drużyna podjada ziarno i odzyskuje siły. Marcin: „JEMY JAK KURY. DLA PÓŁNOCY.”"); }
  if (id === "berry") { v.team.hunger = clamp(v.team.hunger + 18, 0, 100); v.team.energy = clamp(v.team.energy + 10, 0, 100); toast("🫐 Jagody skrótów smakują jak wieczór przed pasterką."); }
  if (id === "pierogItem") { v.team.hunger = clamp(v.team.hunger + 42, 0, 100); state.hearts = Math.min(state.maxHearts, state.hearts + 1); toast("🥟 Pieróg podróżny przywraca siły. Ogórczak: „Smak domu. Teraz dojdziemy do bazyliki”"); }
  if (id === "potion") { state.hearts = Math.min(state.maxHearts + 2, state.hearts + 2); v.team.energy = clamp(v.team.energy + 16, 0, 100); toast("🧪 Mikstura północy błyszczy. Serca wracają."); burst(state.player.x, state.player.y - 80, "#b18cff", 22); }
  if (id === "snackPower") { v.buffT = 30; v.team.hunger = clamp(v.team.hunger + 20, 0, 100); toast("🍯 PRZEKĄSKA MOCY! Szybkość i obrażenia w górę na 30 s!"); bigBanner("🍯 PRZEKĄSKA MOCY 🍯", 1.4); }
  if (id === "banana") { v.team.hunger = clamp(v.team.hunger + 22, 0, 100); state.care.happy = clamp(state.care.happy + 8, 0, 100); toast("🍌 Banan smakuje jak dżungla po deszczu. Lucyfer mruczy z zazdrości."); }
  if (id === "toast") { v.team.hunger = clamp(v.team.hunger + 26, 0, 100); state.hearts = Math.min(state.maxHearts, state.hearts + 1); toast("🍞 Chrup! Tost Rhino leczy lepiej niż lekarstwo. Marcin: „SŁYSZĘ SMAK!”"); }
  if (id === "coconut") { v.team.energy = clamp(v.team.energy + 24, 0, 100); v.team.hunger = clamp(v.team.hunger + 10, 0, 100); toast("🥥 Mleko kokosowe z Wyspy Ananasowej. Drużyna znów ma siły."); }
  if (id === "sealItem" || id === "bookItem" || id === "recipePage") { state.v6.inv[id] = (state.v6.inv[id] || 0) + 1; toast(`${ITEM_DEFS[id].icon} Tego się nie zjada, drużyno. To ratuje smaki świata.`); }
  if (id === "amulet") { gainOverdrive(50); state.v6.inv.amulet = (state.v6.inv.amulet || 0) + 1; toast("🧿 Amulet piór pulsuje. Overdrive +50, magnes jajek aktywny."); }
  beep(880, .12, "triangle", .05); updateHud(true); renderV6Panel();
  return true;
}
function sortedItems() {
  const entries = Object.entries(state.v6.inv).filter(([, n]) => n > 0);
  if (state.v6.invSort === "count") entries.sort((a, b) => b[1] - a[1]);
  else entries.sort((a, b) => ITEM_DEFS[a[0]].name.localeCompare(ITEM_DEFS[b[0]].name, "pl"));
  return entries;
}

/* ---------- Crafting ---------- */
function canCraftHere() {
  const p = state.player;
  return zone().props.some((prop) => (prop.img === "stragan" || (prop.label || "").includes("Ognisko")) && Math.hypot(p.x - prop.x, p.y - prop.y) < 360);
}
function craftItem(recipeId) {
  const r = RECIPES.find((x) => x.id === recipeId);
  if (!r) return false;
  if (!canCraftHere()) { toast("⚒️ Crafting tylko przy straganie albo ognisku festiwalowym"); return false; }
  for (const [id, n] of Object.entries(r.needs)) {
    if ((state.v6.inv[id] || 0) < n) { toast(`⚒️ Brakuje: ${ITEM_DEFS[id].icon} ${ITEM_DEFS[id].name} x${n}`); return false; }
  }
  for (const [id, n] of Object.entries(r.needs)) removeItem(id, n);
  for (const [id, n] of Object.entries(r.gives)) addItem(id, n, true);
  state.v6.crafted++;
  unlockAchievement("craft");
  challengeProgress("craft", 1);
  gainXp(15, "crafting");
  toast(`⚒️ Wytworzono: ${r.icon} ${r.name}! Kucharka Kwoka kiwa z uznaniem.`);
  fanfare(); updateHud(true); renderV6Panel();
  return true;
}

/* ---------- Relacje z NPC ---------- */
function relationPoints(id) { return state.v6.relations[id] || 0; }
function relationLevel(id) { const p = relationPoints(id); return p >= 45 ? 3 : p >= 25 ? 2 : p >= 10 ? 1 : 0; }
function addRelation(id, n) {
  const before = relationLevel(id);
  state.v6.relations[id] = clamp(relationPoints(id) + n, 0, 100);
  const after = relationLevel(id);
  if (after > before) {
    toast(`💛 Relacja rośnie! Poziom ${after}${id === "kaczkaGps" ? " — zniżki w sklepie!" : ""}`);
    if (after >= 3) unlockAchievement("friend");
  }
  return after;
}
function giveGift(npc) {
  let what = null;
  if (state.fish > 0) { state.fish--; what = "🐟 rybę"; }
  else if ((state.v6.inv.featherItem || 0) > 0) { removeItem("featherItem", 1); what = "🪶 pióro Strażnika"; }
  else if (state.yarn > 0) { state.yarn--; what = "🧶 włóczkę"; }
  else if (state.eggs >= 5) { state.eggs -= 5; what = "5🥚"; }
  if (!what) { toast("🎁 Nie masz prezentu (ryba, pióro, włóczka albo 5🥚)"); return false; }
  state.v6.gifts++;
  addRelation(npc.id, 9);
  challengeProgress("gift", 1);
  toast(`🎁 ${npc.name} dostaje ${what}. „Dziękuję, drużyno Lucyfera. Relacja rośnie, a północ jest bliżej”`);
  burst(npc.x, npc.y - 90, "#ff8fb3", 16); updateHud(true);
  return true;
}
function npcLineV6(id) {
  const lines = {
    soltys: "Sołtys Kogut: „Wioska szykuje festiwal przed Pasterką, ale bez północy nie ma święta. Pomóżcie nam w zadaniach pobocznych, a wioska pomoże wam. Porządek musi być. I pierogi”.",
    kucharka: "Kucharka Kwoka: „Siadajcie i jedzcie, drużyno — głodny strażnik nie uratuje północy. Jak będziecie syci, ruszajcie dalej za Ziarnem”.",
    zielarka: "Zielarka Sowa: „Widzę wasze zmęczenie, drużyno. Zioła przywrócą siły, a dobre decyzje — na przykład przebaczenie indykowi — otworzą resztę drogi”.",
    rybak: "Rybak Kaczor: „Łowię tu ryby dla Lucyfera, ale Królowa Gęś rządzi jeziorem i nie lubi gości. Uważajcie na nią, jeśli chcecie przejść dalej”.",
    zawiadowca: "Zawiadowczyni Gęś: „Pociąg do Rzymu odjeżdża z tego dworca, drużyno. Rozkład, bilety i serce — w tej kolejności. Prawie. Peron duchów omijajcie”.",
    mechanik: "Mechanik Kogut: „Stary tramwaj stuka nocą, bo jego duch nie może odjechać w spokoju. Jeśli go pokonacie, peron będzie bezpieczny. A ja wracam do herbaty”.",
    ogrodnik: "Ogrodnik Kogut: „Ogrody Watykańskie kwitną nawet przed północą, drużyno. Odpocznijcie przy fontannie, a potem idźcie do bazyliki — Pasterka jest już blisko”.",
    rybak2: "Rybak Morszczuk: „Morze jeszcze pamięta smak soli, ale ryby już nie. Jak odzyskacie Księgę Smaków, pierwszy połów będzie dla Lucyfera. I dla was, drużyno”.",
    piekarka: "Piekarka Kwoka: „W Mieście Tostów śniadanie jest prawem, a chrupkość — konstytucją. Pomóżcie Rhino, a miasto znów zapachnie porankiem”.",
  };
  return lines[id] || "…";
}

/* ---------- Zadania poboczne ---------- */
function sideState(id) { return state.v6.side[id] || { stage: "available", progress: 0 }; }
function sideAvailable(q) {
  if (sideState(q.id).stage !== "available") return false;
  if (q.requires) return q.requires.every((id) => sideState(id).stage === "done");
  return true;
}
function sideProgressText(q) {
  const st = sideState(q.id);
  if (st.stage === "done") return "ukończone ✅";
  if (st.stage === "available") return "dostępne u: " + q.giver;
  return `${Math.min(st.progress, q.objective.count)}/${q.objective.count}`;
}
function acceptSideQuest(id, silent) {
  const q = SIDE_QUESTS.find((x) => x.id === id);
  if (!q || !sideAvailable(q)) return false;
  let progress = 0;
  if (q.objective.type === "collect") progress = Math.min(state.v6.inv[q.objective.target] || 0, q.objective.count);
  if (q.objective.type === "boss" && state.v6.bossesDefeated[q.objective.target]) progress = 1;
  state.v6.side[id] = { stage: "active", progress };
  state.v6.trackedSide = id;
  if (!silent) toast(`📓 Nowe zadanie poboczne: ${q.title} (dziennik Tab)`);
  if (progress >= q.objective.count && q.objective.type !== "talk" && q.objective.type !== "deliver") completeSideQuest(id);
  updateHud(true);
  return true;
}
function sideProgress(type, target, n = 1) {
  if (!state || !state.v6) return;
  for (const q of SIDE_QUESTS) {
    const st = state.v6.side[q.id];
    if (!st || st.stage !== "active") continue;
    if (q.objective.type !== type || q.objective.target !== target) continue;
    st.progress += n;
    toast(`📓 ${q.title}: ${Math.min(st.progress, q.objective.count)}/${q.objective.count}`);
    if (st.progress >= q.objective.count) completeSideQuest(q.id);
  }
  updateHud(true);
}
function completeSideQuest(id) {
  const q = SIDE_QUESTS.find((x) => x.id === id);
  const st = state.v6.side[id];
  if (!q || !st || st.stage !== "active") return false;
  st.stage = "done"; st.progress = q.objective.count;
  state.v6.sideDone++;
  if (q.reward.eggs) { state.eggs += q.reward.eggs; state.eggsTotal += q.reward.eggs; }
  if (q.reward.item) addItem(q.reward.item, 1, true);
  gainXp(q.reward.xp || 40, "zadanie poboczne");
  addRelation(q.giver, 10);
  unlockAchievement("sideQuest");
  if (state.v6.sideDone >= 8) unlockAchievement("sideAll");
  if (id === "festivalFinal") {
    state.v6.festival.active = true;
    addTrophy("🎪 Festiwal przed pasterką");
    unlockAchievement("festival");
    bigBanner("🎪 FESTIWAL PRZED PASTERKĄ 🎪", 2.6);
    fanfare();
  }
  toast(`📓 Zadanie ukończone: ${q.title} (+${q.reward.eggs || 0}🥚${q.reward.item ? `, ${ITEM_DEFS[q.reward.item].icon} ${ITEM_DEFS[q.reward.item].name}` : ""})`);
  if (state.v6.trackedSide === id) state.v6.trackedSide = null;
  updateHud(true); saveGame(true);
  return true;
}
function sideQuestTalk(npc) {
  // Aktywne zadanie do oddania / rozmowy u tego NPC
  for (const q of SIDE_QUESTS) {
    if (q.giver !== npc.id) continue;
    const st = sideState(q.id);
    if (st.stage === "active" && q.objective.type === "deliver") {
      const have = state.v6.inv[q.objective.target] || 0;
      if (have >= q.objective.count) {
        startDialog([{ speaker: npc.name, img: npc.img || "kura", text: `Przynieśliście ${ITEM_DEFS[q.objective.target].name} x${q.objective.count}? Wspaniale, drużyno — zadanie wykonane, a wioska pamięta takie rzeczy przed Pasterką.` }],
          () => { removeItem(q.objective.target, q.objective.count); completeSideQuest(q.id); });
        return true;
      }
      startDialog([{ speaker: npc.name, img: npc.img || "kura", text: `Brakuje jeszcze ${q.objective.count - have} x ${ITEM_DEFS[q.objective.target].name} do ukończenia zadania. Spokojnie, bez pośpiechu — północ poczeka. Na tym polega problem.` }]);
      return true;
    }
    if (st.stage === "active" && q.objective.type === "talk") {
      startDialog(q.dialog.map((text) => ({ speaker: text.split(":")[0], img: npc.img || "kura", text })),
        () => completeSideQuest(q.id));
      return true;
    }
    if (st.stage === "active") {
      startDialog([{ speaker: npc.name, img: npc.img || "kura", text: `Zadanie poboczne „${q.title}”: ${q.desc} Postęp: ${sideProgressText(q)}. Jak skończycie, wróćcie do mnie po nagrodę. Wierzę w was, drużyno.` }]);
      return true;
    }
  }
  // Dostępne zadanie do przyjęcia
  for (const q of SIDE_QUESTS) {
    if (q.giver !== npc.id || !sideAvailable(q)) continue;
    const lines = q.dialog.map((text) => ({ speaker: text.split(":")[0], img: npc.img || "kura", text }));
    lines[lines.length - 1] = { ...lines[lines.length - 1], choices: [
      { label: `📓 Przyjmij zadanie: ${q.title}`, effect: () => acceptSideQuest(q.id) },
      { label: "🕐 Może później", effect: () => toast("📓 Zadanie czeka w dzienniku (Tab)") },
    ] };
    startDialog(lines);
    return true;
  }
  return false;
}

/* ---------- Dom Lucyfera ---------- */
function buyHomeItem(id) {
  const item = HOME_ITEMS.find((x) => x.id === id);
  if (!item) return false;
  if (state.v6.home.owned.includes(id)) { toast("🛋️ Lucyfer już to ma. I śpi na tym."); return false; }
  if (state.eggs < item.cost) { toast(`🥚 Brakuje jajek (${item.cost}🥚)`); return false; }
  state.eggs -= item.cost;
  state.v6.home.owned.push(id);
  state.care.happy = clamp(state.care.happy + 12, 0, 100);
  bond(4);
  if (state.v6.home.owned.length >= 3) unlockAchievement("home");
  toast(`${item.icon} Kupiono: ${item.name}. Lucyfer: „Dobry zakup. Przyda się w drodze do bazyliki”`);
  fanfare(); updateHud(true); renderV6Panel();
  return true;
}

/* ---------- Kolekcje ---------- */
function seeSpecies(id) {
  const key = SPECIES[id] ? id : null;
  if (!key || !state.v6) return;
  if (!state.v6.collections.species[key]) {
    state.v6.collections.species[key] = true;
    toast(`🗂️ Album drobiu: nowy gatunek — ${SPECIES[key]} (kolekcje O)`);
  }
}
function addTrophy(name) {
  if (!state.v6.collections.trophies.includes(name)) {
    state.v6.collections.trophies.push(name);
    toast(`🏆 Trofeum: ${name}`);
  }
}
function onEnterZone(zoneId, silent) {
  if (!state || !state.v6) return;
  const z = zoneById(zoneId);
  if (z && !state.v6.collections.postcards.includes(zoneId)) {
    state.v6.collections.postcards.push(zoneId);
    if (!silent) toast(`📮 Pocztówka ze strefy: ${z.name} (${state.v6.collections.postcards.length}/20)`);
    if (state.v6.collections.postcards.length >= 6) unlockAchievement("collector");
    if (state.v6.collections.postcards.length >= 12) unlockAchievement("explorer");
  }
  for (const npc of (z ? z.npcs : [])) seeSpecies(npc.id);
  sideProgress("visit", zoneId, 1);
  challengeProgress("travel", 1);
  ensureDefeatedTurkey();
  brainrotOnEnterZone(zoneId);
  if (z && z.act === 2) {
    if (act2CharState("orangutini").state === "ally" && state.shield === 0) { state.shield = 1; if (!silent) toast("🍍 Orangutini czuwa: tarcza ognia na tę strefę"); }
    if (zoneId === "deep" && act2CharState("blueberrinni").state === "ally" && !silent) toast("🐙 Blueberrinni: „Oddychajcie spokojnie, głębiny są wasze.”");
    act2LevelsOnEnter(zoneId);
  }
}

/* ---------- Wyzwania dzienne/tygodniowe (seed z daty) ---------- */
function seedHash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const CHALLENGE_POOL = [
  { type: "eggs", label: "Zbierz jajka", targets: [15, 25, 40], icon: "🥚" },
  { type: "defeat", label: "Pokonaj drób łyżką", targets: [3, 5, 8], icon: "🥄" },
  { type: "mini", label: "Ukończ mini-gry", targets: [1, 2, 3], icon: "🎮" },
  { type: "talk", label: "Rozmawiaj z NPC", targets: [3, 5, 8], icon: "💬" },
  { type: "travel", label: "Odwiedź strefy", targets: [2, 3, 5], icon: "🗺️" },
  { type: "craft", label: "Wytwórz przedmioty", targets: [1, 2, 3], icon: "⚒️" },
  { type: "gift", label: "Daj prezenty NPC", targets: [1, 2, 3], icon: "🎁" },
];
function ensureChallenges(now = new Date()) {
  const dayKey = now.toISOString().slice(0, 10);
  const weekKey = `${now.getUTCFullYear()}-W${Math.ceil(((now - new Date(Date.UTC(now.getUTCFullYear(), 0, 1))) / 86400000 + 1) / 7)}`;
  const cur = state.v6.challenge;
  if (cur && cur.dayKey === dayKey && cur.weekKey === weekKey) return cur;
  const pick = (seedStr, count, scale) => {
    let seed = seedHash(seedStr);
    const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 4294967296; };
    const pool = [...CHALLENGE_POOL];
    const out = [];
    for (let i = 0; i < count && pool.length; i++) {
      const tpl = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
      const target = tpl.targets[Math.floor(rnd() * tpl.targets.length)] * scale;
      out.push({ type: tpl.type, label: tpl.label, icon: tpl.icon, target, reward: Math.round(target * (tpl.type === "eggs" ? 1.2 : 8)) + 10 });
    }
    return out;
  };
  state.v6.challenge = {
    dayKey, weekKey,
    daily: pick("daily-" + dayKey, 3, 1),
    weekly: pick("weekly-" + weekKey, 1, 4),
    progress: {}, claimed: {},
  };
  return state.v6.challenge;
}
function challengeProgress(type, n = 1) {
  if (!state || !state.v6) return;
  const ch = ensureChallenges();
  ch.progress[type] = (ch.progress[type] || 0) + n;
}
function claimChallenge(kind, idx) {
  const ch = ensureChallenges();
  const list = kind === "weekly" ? ch.weekly : ch.daily;
  const c = list[idx];
  if (!c) return false;
  const key = `${kind}-${idx}`;
  if (ch.claimed[key]) { toast("📅 Nagroda już odebrana"); return false; }
  if ((ch.progress[c.type] || 0) < c.target) { toast(`📅 Jeszcze nie: ${c.label} ${ch.progress[c.type] || 0}/${c.target}`); return false; }
  ch.claimed[key] = true;
  state.eggs += c.reward; state.eggsTotal += c.reward;
  gainXp(kind === "weekly" ? 80 : 30, "wyzwanie");
  if (kind === "daily") unlockAchievement("daily");
  toast(`📅 Wyzwanie ukończone: ${c.icon} ${c.label} (+${c.reward}🥚)`);
  fanfare(); updateHud(true); renderV6Panel();
  return true;
}

/* ---------- Tryb przetrwania: Noc w kurniku ---------- */
function startSurvival() {
  if (!state || state.v6.survival) return false;
  if (state.zoneId !== "farm") travelTo("farm", false);
  state.mode = "playing";
  state.v6.survival = { wave: 0, t: 0, kills: 0, score: 0, active: true };
  bigBanner("🌙 NOC W KURNIKU 🌙", 2.2);
  toast("🌙 Przetrwaj fale drobiu! Łyżka J, Overdrive F, przekąski z menu kołowego R.");
  partySay(2, "NOC W KURNIKU, 10 FAL DROBIU?! ŁYŻKI W DŁOŃ!");
  spawnSurvivalWave();
  return true;
}
function spawnSurvivalWave() {
  const sv = state.v6.survival;
  if (!sv) return;
  sv.wave++;
  if (sv.wave > 10) { endSurvival(true); return; }
  const kinds = ["kura", "kaczka", "ges"];
  const count = 2 + sv.wave;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * TAU;
    const e = EN(kinds[i % 3], clamp(state.player.x + Math.cos(ang) * 520, 160, ZW - 160), clamp(state.player.y + Math.sin(ang) * 300, 350, ZH - 90));
    e.survival = true;
    zone().enemies.push(e);
  }
  toast(`🌙 Fala ${sv.wave}/10 — ${count} sztuk drobiu!`);
  if (sv.wave >= 5) unlockAchievement("survival");
  cluck();
}
function endSurvival(won) {
  const sv = state.v6.survival;
  if (!sv) return false;
  state.v6.survival = null;
  zone().enemies = zone().enemies.filter((e) => !e.survival);
  miniBanner("");
  const best = Math.max(state.v6.survivalBest || 0, sv.score);
  state.v6.survivalBest = best;
  try { localStorage.setItem("ogorczak-survival-best", String(best)); } catch (_) {}
  const reward = Math.round(sv.score / 25) + (won ? 60 : 0);
  state.eggs += reward; state.eggsTotal += reward;
  gainXp(won ? 120 : 40, "przetrwanie");
  if (won) addTrophy("🌙 Noc w kurniku — 10 fal");
  toast(won ? `🏆 Przetrwałeś noc w kurniku! Wynik ${sv.score} (rekord ${best}), +${reward}🥚`
            : `🌙 Noc w kurniku zakończona na fali ${sv.wave}. Wynik ${sv.score} (rekord ${best}), +${reward}🥚`);
  fanfare(); updateHud(true); saveGame(true);
  return true;
}

/* ---------- Bossowie poboczni ---------- */
function defeatSideBoss(e) {
  state.v6.bossesDefeated[e.bossId] = true;
  const reward = e.bossId === "queenGoose" ? 70 : 80;
  state.eggs += reward; state.eggsTotal += reward;
  addItem("featherItem", 1, true);
  addTrophy(e.bossName);
  unlockAchievement("sideBoss");
  sideProgress("boss", e.bossId, 1);
  bigBanner(`${e.bossName} POKONANY!`, 2.2);
  toast(e.bossId === "queenGoose"
    ? "👑 Królowa Gęś abdykuje. „Jezioro… jest wasze. Bilety… niepotrzebne.” +70🥚 i pióro Strażnika"
    : "👻 Duch tramwaju odjeżdża w pokoju. „Następna stacja: wieczność. Dziękuję, drużyno.” +80🥚 i pióro Strażnika");
  partySay(1, "Spokojnie. Legenda pokonana, droga dalej wolna.");
  fanfare();
  const queen = e.bossId === "queenGoose";
  setTimeout(() => { if (state.mode === "playing") startDialog([{
    speaker: queen ? "Królowa Gęś" : "Duch Lodówkowego Tramwaju", img: queen ? "ges" : "lodowka",
    setka: queen ? "krolowa" : "tramwaj", voice: queen ? "krolowa-setka" : "tramwaj-setka",
    text: queen ? "Abdykuję, drużyno — pokonałyście mnie uczciwie, więc Jezioro Kaczek jest wolne i możecie płynąć dalej za Ziarnem. Dbajcie o kaczki. Korona ciąży bardziej niż porażka, ale jakoś to przeżyję."
                : "Następna stacja: wieczność. Sto lat jeździłem skrótami, których nikt nie pamiętał. Wy pamiętaliście. Dziękuję, drużyno.",
  }]); }, 1400);
}
function updateSideBosses(dt) {
  const boss = zone().sideBoss;
  if (!boss || !boss.alive) return;
  ensureEnemy(boss);
  const frac = boss.hp / boss.maxHp;
  if (frac <= .66 && !boss.summoned) {
    boss.summoned = true;
    zone().enemies.push(EN("kura", boss.x - 170, boss.y + 70), EN("kaczka", boss.x + 170, boss.y + 70));
    toast(`${boss.bossName} przyzywa świtę!`);
  }
  if (frac <= .33 && !boss.phase2) {
    boss.phase2 = true;
    boss.speed *= 1.35;
    toast(`${boss.bossName} wpada w szał! Szybciej, drużyno!`);
    addShake(6);
  }
  if (boss.bossId === "tramGhost") {
    boss.teleportT = (boss.teleportT || 4) - dt;
    if (boss.teleportT <= 0) {
      boss.teleportT = 3.5 + Math.random() * 2;
      burst(boss.x, boss.y - 80, "#b18cff", 20);
      const ang = Math.random() * TAU;
      boss.x = clamp(state.player.x + Math.cos(ang) * 340, 160, ZW - 160);
      boss.y = clamp(state.player.y + Math.sin(ang) * 200, 350, ZH - 90);
      burst(boss.x, boss.y - 80, "#7fd4ff", 20);
      beepSlide(900, 300, .25, "sine", .04);
    }
  }
}

/* ---------- Festiwal / harmonogramy / świat 6.0 ---------- */
function festivalGame() {
  if (state.v6.festivalCd > 0) { toast("🎪 Chwila oddechu — festiwal też potrzebuje przerwy"); return false; }
  state.v6.festivalCd = 18;
  state.v6.festival.active = true;
  state.v6.festival.score++;
  const roll = Math.random();
  if (roll < .4) { const n = 6 + Math.floor(Math.random() * 10); state.eggs += n; state.eggsTotal += n; toast(`🎯 Rzut ziarnem do celu! +${n}🥚. Sołtys: „Talent! Prawie jak ja za młodu!”`); }
  else if (roll < .7) { gainOverdrive(30); toast("🎵 Kapela drobiu gra kolędę w rytmie brainrotu. Overdrive +30!"); }
  else { bond(4); state.care.happy = clamp(state.care.happy + 14, 0, 100); toast("🐈‍⬛ Lucyfer wygrywa konkurs na najdostojniejszy ogon. Bez konkurencji."); }
  burst(state.player.x, state.player.y - 90, "#ffd23f", 24);
  gainXp(10, "festiwal");
  updateHud(true);
  return true;
}
function npcSchedulePoint(npc) {
  const h = state.v6.dayT;
  let hash = 0; for (const ch of npc.id) hash += ch.charCodeAt(0);
  const dir = hash % 2 ? 1 : -1;
  if (h >= 6 && h < 12) return { x: npc.homeX + dir * 190, y: npc.homeY - 50 };       // praca
  if (h >= 12 && h < 18) return { x: npc.homeX, y: npc.homeY };                        // dom / odpoczynek
  if (h >= 18 && h < 24) return { x: npc.homeX - dir * 170, y: npc.homeY + 70 };       // życie towarzyskie
  return { x: npc.homeX, y: npc.homeY };                                               // noc: dom
}
function drawV6World(time, visible) {
  const z = zone();
  // Festiwalowe girlandy w wiosce
  if (z.id === "village") {
    const festive = state.v6.festival.active || sideState("festivalFinal").stage !== "available";
    ctx.lineWidth = 3;
    for (let row = 0; row < 3; row++) {
      const y0 = 430 + row * 130;
      ctx.strokeStyle = "rgba(255,248,231,.55)";
      ctx.beginPath(); ctx.moveTo(300, y0);
      ctx.quadraticCurveTo(1200, y0 + 90, 2100, y0); ctx.stroke();
      for (let i = 0; i <= 18; i++) {
        const t = i / 18;
        const x = 300 + t * 1800;
        const y = y0 + Math.sin(t * Math.PI) * 46 + Math.sin(time / 500 + i) * 3;
        if (!visible(x, y)) continue;
        ctx.fillStyle = `hsl(${(i * 47 + row * 80) % 360},85%,${festive ? 65 : 45}%)`;
        ctx.beginPath(); ctx.moveTo(x - 13, y); ctx.lineTo(x + 13, y); ctx.lineTo(x, y + 30); ctx.closePath(); ctx.fill();
      }
    }
    if (festive) {
      ctx.font = "40px serif"; ctx.textAlign = "center";
      for (let i = 0; i < 7; i++) {
        const x = 500 + i * 230, y = 880 + Math.sin(time / 300 + i * 1.7) * 10;
        if (visible(x, y)) ctx.fillText(["🐔", "🦆", "🪿", "🎵", "🥟", "🎈", "🐤"][i], x, y);
      }
    }
  }
  // Fale na jeziorze
  if (z.id === "lake") {
    ctx.strokeStyle = "rgba(190,235,255,.4)"; ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const x = 260 + (i * 173) % 1900, y = 640 + (i * 67) % 360;
      if (!visible(x, y)) continue;
      const w = 60 + Math.sin(time / 700 + i) * 16;
      ctx.beginPath(); ctx.ellipse(x, y, w, 9, 0, 0, TAU); ctx.stroke();
    }
  }
  // Kwiaty w ogrodach (deterministyczne)
  if (z.id === "gardens") {
    for (let i = 0; i < 90; i++) {
      const x = (i * 263) % ZW, y = 580 + (i * 97) % 460;
      if (!visible(x, y)) continue;
      ctx.fillStyle = `hsl(${(i * 53) % 360},80%,68%)`;
      ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.fill();
      ctx.fillStyle = "#fff3b0"; ctx.beginPath(); ctx.arc(x, y, 2, 0, TAU); ctx.fill();
    }
  }
  // Meble Lucyfera przy domku na farmie
  if (z.id === "farm" && state.v6.home.owned.length) {
    ctx.font = "44px serif"; ctx.textAlign = "center";
    state.v6.home.owned.forEach((id, i) => {
      const item = HOME_ITEMS.find((x) => x.id === id);
      if (!item) return;
      const x = 470 + i * 86, y = 700 + (i % 2) * 36;
      if (visible(x, y)) ctx.fillText(item.icon, x, y);
    });
  }
}
function updateV6(dt) {
  const v = state.v6;
  v.dayT = (v.dayT + dt / 120) % 24;
  v.team.hunger = clamp(v.team.hunger - dt * .32, 0, 100);
  v.team.energy = clamp(v.team.energy - dt * .26, 0, 100);
  v.buffT = Math.max(0, v.buffT - dt);
  v.festivalCd = Math.max(0, v.festivalCd - dt);
  if (v.home.owned.length) {
    state.care.happy = clamp(state.care.happy + dt * .22 * v.home.owned.length, 0, 100);
    if (v.home.owned.includes("miniFridge")) v.team.hunger = clamp(v.team.hunger + dt * .18, 0, 100);
    if (v.home.owned.includes("cushion")) v.team.energy = clamp(v.team.energy + dt * .14, 0, 100);
  }
  if (v.team.hunger < 15 && Math.random() < dt * .05) partySay(2, "JESTEM GŁODNY! PIERÓG Z PLECAKA, KLAWISZ I, TERAZ!");
  if (v.team.energy < 15 && Math.random() < dt * .05) partySay(1, "Jesteśmy zmęczeni. Odpoczynek, sen i dopiero potem dalej.");
  updateSideBosses(dt);
  if (v.survival) {
    v.survival.t += dt;
    const alive = zone().enemies.some((e) => e.survival && e.alive);
    if (!alive && state.mode === "playing") {
      const reward = 8 + v.survival.wave * 3;
      state.eggs += reward; state.eggsTotal += reward;
      toast(`🌙 Fala ${v.survival.wave} pokonana! +${reward}🥚`);
      spawnSurvivalWave();
    }
  }
}

/* ---------- Panele 6.0 (dziennik / plecak / crafting / umiejętności / dom / kolekcje) ---------- */
let v6Tab = "journal";
function openV6Panel(tab) {
  if (!state || state.mode === "title") return false;
  v6Tab = tab || v6Tab;
  state.mode = "v6";
  $("#v6Panel").hidden = false;
  renderV6Panel();
  return true;
}
function closeV6Panel() {
  stopSignatureVoice();
  $("#v6Panel").hidden = true;
  if (state && state.mode === "v6") state.mode = "playing";
}
function toggleV6Panel(tab) {
  if (!$("#v6Panel").hidden && v6Tab === tab) { closeV6Panel(); return false; }
  return openV6Panel(tab);
}
function escHtml(t) { return String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
function renderV6Panel() {
  const panel = $("#v6Panel");
  if (!panel || panel.hidden || !state) return;
  const v = state.v6;
  document.querySelectorAll("[data-v6tab]").forEach((b) => b.classList.toggle("active", b.dataset.v6tab === v6Tab));
  const titles = { journal: "📓 Dziennik zadań i wyzwań", backpack: "🎒 Plecak drużyny", craft: "⚒️ Crafting", skills: "⭐ Poziom i umiejętności", home: "🛋️ Dom Lucyfera", collections: "🗂️ Kolekcje" };
  $("#v6Title").textContent = titles[v6Tab] || "Panel drużyny";
  let html = "";
  if (v6Tab === "journal") {
    html += `<p>Zadanie główne: <b>${escHtml(quest().title)}</b>. Zadania poboczne nie blokują fabuły — rób je, kiedy chcesz.</p>`;
    for (const q of SIDE_QUESTS) {
      const st = sideState(q.id);
      const locked = q.requires && !q.requires.every((id) => sideState(id).stage === "done");
      html += `<div class="v6-row ${st.stage}">
        <div><b>${st.stage === "done" ? "✅" : st.stage === "active" ? "📓" : locked ? "🔒" : "✨"} ${escHtml(q.title)}</b>
        <small>${escHtml(q.desc)}<br>Strefa: ${zoneById(q.zone).short} · Postęp: ${sideProgressText(q)} · Nagroda: ${q.reward.eggs || 0}🥚, ${q.reward.xp} XP${q.reward.item ? `, ${ITEM_DEFS[q.reward.item].icon}` : ""}</small></div>
        <div class="v6-actions">
          ${st.stage === "available" && !locked ? `<button data-v6action="accept" data-id="${q.id}">Przyjmij</button>` : ""}
          ${st.stage === "active" ? `<button data-v6action="track" data-id="${q.id}">${v.trackedSide === q.id ? "📌 Śledzone" : "Śledź"}</button>` : ""}
        </div></div>`;
    }
    if (state.act === 2) html += `<p>🗝️ Sekrety stref Aktu II: <b>${(state.act2.secretsFound || []).length}/8</b> — zaglądaj w zakątki, gdzie mapa się kończy, a smak zaczyna.</p>`;
    const ch = ensureChallenges();
    html += `<h3>📅 Wyzwania dzienne (${ch.dayKey})</h3>`;
    ch.daily.forEach((c, i) => {
      const done = (ch.progress[c.type] || 0) >= c.target;
      html += `<div class="v6-row"><div><b>${c.icon} ${c.label}</b><small>${Math.min(ch.progress[c.type] || 0, c.target)}/${c.target} · nagroda ${c.reward}🥚</small></div>
        <button data-v6action="claimDaily" data-id="${i}" ${done && !ch.claimed[`daily-${i}`] ? "" : "disabled"}>${ch.claimed[`daily-${i}`] ? "Odebrane" : "Odbierz"}</button></div>`;
    });
    html += `<h3>🗓️ Wyzwanie tygodniowe (${ch.weekKey})</h3>`;
    ch.weekly.forEach((c, i) => {
      const done = (ch.progress[c.type] || 0) >= c.target;
      html += `<div class="v6-row"><div><b>${c.icon} ${c.label}</b><small>${Math.min(ch.progress[c.type] || 0, c.target)}/${c.target} · nagroda ${c.reward}🥚</small></div>
        <button data-v6action="claimWeekly" data-id="${i}" ${done && !ch.claimed[`weekly-${i}`] ? "" : "disabled"}>${ch.claimed[`weekly-${i}`] ? "Odebrane" : "Odbierz"}</button></div>`;
    });
    html += `<h3>🌀 Rada Absurdu — Fragmenty Skrótu ${brainrotFragments()}/6 · sojusznicy ${brainrotAllies().length}/6</h3>
      <p>Dawni strażnicy skrótów rozproszyli się po kradzieży Ziarna. Sojusz daje fragment i stały bonus; pokonanie daje fragment i łup, ale finał to zapamięta. 5+ sojuszników = specjalne zakończenie.</p>`
      + Object.entries(BRAINROT).map(([id, b]) => {
        const st = brainrotState(id);
        const stateLabel = { unknown: "❓ nieznany", ally: "💛 sojusznik", defeated: "⚔️ pokonany", offended: "😤 obrażony" }[st.state];
        const profile = CHARACTER_PROFILES[id];
        return `<div class="v6-row"><div><b>${b.emoji} ${b.name}</b><small>${zoneById(b.zone).short} · ${stateLabel}${st.fragment ? " · 🌀 Fragment" : ""}${ensureV8().trials[id] ? ` · 🏅 Próba x${ensureV8().trials[id]}` : ""}<br><i>„${escHtml(profile.catchphrase)}”</i><br>Osobowość: ${escHtml(profile.personality)}<br>Moc: ${escHtml(profile.power)}<br>Bonus sojuszu: ${b.bonus} · moc sojusznika: X</small></div></div>`;
      }).join("");
    html += `<h3>🍲 Akt II — Wielka Księga Smaków · Składniki Legend ${act2Seals()}/6${state.act2.book ? " · 📖 Księga odzyskana" : ""}</h3>
      <p>Frigo Camelo zamroził Księgę Smaków w Arce-Lodówce. Strażnicy Smaku oddają Składniki Legend za przyjaźń albo po walce; sojusz daje moc X.</p>`
      + Object.entries(ACT2_CHARS).map(([id, b]) => {
        const st = act2CharState(id);
        const stateLabel = { unknown: "❓ nieznany", ally: "💛 sojusznik", defeated: "⚔️ pokonany", offended: "😤 obrażony" }[st.state];
        const profile = CHARACTER_PROFILES[id];
        return `<div class="v6-row"><div><b>${b.emoji} ${b.name}</b><small>${zoneById(b.zone).short} · ${stateLabel}${b.seal ? ` · 🧂 ${b.seal}${st.seal ? " ✅" : ""}` : " · 📖 Księga Smaków"}<br><i>„${escHtml(profile.catchphrase)}”</i><br>Osobowość: ${escHtml(profile.personality)}<br>Moc: ${escHtml(profile.power)}<br>Bonus sojuszu: ${b.bonus} · moc sojusznika: X</small></div></div>`;
      }).join("");
    const rels = Object.entries(v.relations).filter(([, p]) => p > 0);
    html += `<h3>💛 Relacje</h3>` + (rels.length
      ? rels.map(([id, p]) => `<div class="v6-row"><div><b>${escHtml(id)}</b><small>${"💛".repeat(relationLevel(id)) || "—"} poziom ${relationLevel(id)} (${p} pkt)${id === "kaczkaGps" && relationLevel(id) >= 2 ? " · zniżka w sklepie" : ""}</small></div></div>`).join("")
      : `<p>Rozmawiaj z NPC i dawaj prezenty, by budować relacje.</p>`);
  } else if (v6Tab === "backpack") {
    html += `<p>Drużyna: 🍞 głód ${Math.round(v.team.hunger)}% · 😴 energia ${Math.round(v.team.energy)}% · 🥚 ${state.eggs} · 🐟 ${state.fish} · 🧶 ${state.yarn} · 🎟️ ${state.tickets}</p>
      <button data-v6action="sort">Sortuj: ${v.invSort === "name" ? "nazwa" : "ilość"}</button>`;
    const items = sortedItems();
    html += items.length ? items.map(([id, n]) => `<div class="v6-row">
      <div><b>${ITEM_DEFS[id].icon} ${ITEM_DEFS[id].name} x${n}</b><small>${ITEM_DEFS[id].desc}</small></div>
      <button data-v6action="use" data-id="${id}">Użyj</button></div>`).join("")
      : `<p>Plecak pusty. Zbieraj zioła, jagody i ziarno w świecie — nowe strefy czekają!</p>`;
  } else if (v6Tab === "craft") {
    html += `<p>${canCraftHere() ? "✅ Jesteś przy stacji craftingu (stragan/ognisko)." : "⚠️ Crafting działa przy straganie albo ognisku festiwalowym w Wiosce."}</p>`;
    html += RECIPES.map((r) => {
      const needs = Object.entries(r.needs).map(([id, n]) => `${ITEM_DEFS[id].icon} ${ITEM_DEFS[id].name} ${v.inv[id] || 0}/${n}`).join(" · ");
      const can = canCraftHere() && Object.entries(r.needs).every(([id, n]) => (v.inv[id] || 0) >= n);
      return `<div class="v6-row"><div><b>${r.icon} ${r.name}</b><small>Składniki: ${needs}</small></div>
        <button data-v6action="craft" data-id="${r.id}" ${can ? "" : "disabled"}>Wytwórz</button></div>`;
    }).join("");
  } else if (v6Tab === "skills") {
    html += `<p>Poziom drużyny: <b>${v.level}</b> · XP ${v.xp}/${xpForLevel(v.level)} · Punkty umiejętności: <b>${v.skillPoints}</b><br>
      XP zdobywasz za zadania, walkę, mini-gry, crafting i wyzwania.</p>
      <div class="xp-bar"><b style="width:${clamp(v.xp / xpForLevel(v.level) * 100, 0, 100)}%"></b></div>`;
    html += SKILL_DEFS.map((s) => `<div class="v6-row"><div><b>${s.icon} ${s.name} poz. ${v.skills[s.id]}/5</b><small>${s.desc}</small></div>
      <button data-v6action="skill" data-id="${s.id}" ${v.skillPoints > 0 && v.skills[s.id] < 5 ? "" : "disabled"}>+1</button></div>`).join("");
  } else if (v6Tab === "home") {
    html += `<p>Urządź dom Lucyfera za jajka (masz 🥚 ${state.eggs}). Meble widać przy domku na farmie i poprawiają szczęście/więź.</p>`;
    html += HOME_ITEMS.map((item) => {
      const owned = v.home.owned.includes(item.id);
      return `<div class="v6-row"><div><b>${item.icon} ${item.name}</b><small>${item.desc}</small></div>
        <button data-v6action="home" data-id="${item.id}" ${owned || state.eggs < item.cost ? "disabled" : ""}>${owned ? "Kupione ✅" : `${item.cost}🥚`}</button></div>`;
    }).join("");
  } else if (v6Tab === "collections") {
    const codexIds = [...Object.keys(BRAINROT), "indyk", "ges", "krolowa", "tramwaj", ...Object.keys(ACT2_CHARS)];
    const knownCodex = codexIds.filter((id) => BRAINROT[id] ? brainrotState(id).state !== "unknown" : ACT2_CHARS[id] ? act2CharState(id).state !== "unknown" : true).length;
    if (knownCodex >= codexIds.length) unlockAchievement("codex");
    html += `<h3>📖 Kodeks postaci (${knownCodex}/${codexIds.length})</h3>
      <p>Rada Absurdu, Strażnicy Smaku i pokonani z filmowymi scenami: osobowość, moc, ruch, catchphrase i status. Przycisk 🔊 przy nazwie odtwarza sygnaturowy głos postaci. Moc sojusznika przywołujesz klawiszem X; po sojuszu z Radą porozmawiaj z postacią, by zacząć Próbę Mocy.</p>
      <div class="codex-grid">${codexIds.map((id) => {
        const profile = CHARACTER_PROFILES[id];
        const zoneName = BRAINROT[id] ? zoneById(BRAINROT[id].zone).short : SETKA_ROLES[id];
        return `<article class="codex-card"><h4>${profile.emoji} ${escHtml(profile.name)} <button type="button" class="codex-voice" data-v6action="voice" data-id="${id}" title="Odtwórz głos postaci" aria-label="Odtwórz głos: ${escHtml(profile.name)}">🔊</button></h4>
          <p class="codex-status">${escHtml(codexStatus(id))} · ${escHtml(zoneName)}</p>
          <p class="catchphrase">„${escHtml(profile.catchphrase)}”</p>
          <p><b>Osobowość:</b> ${escHtml(profile.personality)}</p>
          <p><b>Moc:</b> ${escHtml(profile.power)}</p>
          <p><b>Ruch:</b> ${escHtml(profile.movement)}</p>
          ${BRAINROT[id] ? `<p><b>Próba Mocy:</b> ${escHtml(profile.trial)}</p>` : ""}
        </article>`;
      }).join("")}</div>`;
    const species = Object.keys(SPECIES);
    html += `<h3>🐔 Album drobiu (${species.filter((id) => v.collections.species[id]).length}/${species.length})</h3>
      <div class="v6-grid">${species.map((id) => `<div class="${v.collections.species[id] ? "" : "locked"}">${v.collections.species[id] ? SPECIES[id] : "❓ Nieznany gatunek"}</div>`).join("")}</div>
      <h3>📮 Pocztówki ze stref (${v.collections.postcards.length}/20)</h3>
      <div class="v6-grid">${ZONES.map((z) => `<div class="${v.collections.postcards.includes(z.id) ? "" : "locked"}">${v.collections.postcards.includes(z.id) ? "📮 " + z.short : "🔒 ???"}</div>`).join("")}</div>
      <h3>🏆 Trofea</h3>` + (v.collections.trophies.length
        ? v.collections.trophies.map((t) => `<div class="v6-row"><div><b>${escHtml(t)}</b></div></div>`).join("")
        : `<p>Trofea zdobędziesz za bossów pobocznych, festiwal i przetrwanie.</p>`)
      + `<p>🌙 Rekord Nocy w kurniku: ${v.survivalBest || 0} pkt · 🪶 Złote pióra: ${state.feathersFound.length}/3 · 📓 Zadania poboczne: ${v.sideDone}/${SIDE_QUESTS.length}</p>`;
  }
  const content = $("#v6Content");
  content.innerHTML = html;
  if (content.querySelectorAll) {
    content.querySelectorAll("[data-v6action]").forEach((b) => {
      b.onclick = () => {
        const a = b.dataset.v6action, id = b.dataset.id;
        if (a === "accept") acceptSideQuest(id);
        else if (a === "track") { state.v6.trackedSide = id; toast("📌 Śledzisz zadanie poboczne"); }
        else if (a === "use") useItem(id);
        else if (a === "sort") { state.v6.invSort = state.v6.invSort === "name" ? "count" : "name"; }
        else if (a === "craft") craftItem(id);
        else if (a === "skill") buySkill(id);
        else if (a === "home") buyHomeItem(id);
        else if (a === "claimDaily") claimChallenge("daily", Number(id));
        else if (a === "claimWeekly") claimChallenge("weekly", Number(id));
        else if (a === "voice") { playSignatureVoice(id); return; }
        renderV6Panel(); updateHud(true);
      };
    });
  }
}

/* ---------- Menu kołowe (R) ---------- */
function toggleRadial(force) {
  if (!state || state.mode === "title") return false;
  const on = force !== undefined ? force : !state.radialOpen;
  state.radialOpen = on;
  $("#radialMenu").hidden = !on;
  return on;
}
function radialAction(idx) {
  toggleRadial(false);
  if (idx === 0) return useItem("potion");
  if (idx === 1) return useItem("snackPower") || useItem("pierogItem");
  if (idx === 2) { useAbility(); return true; }
  if (idx === 3) return activateOverdrive();
  if (idx === 4) { carePet(); return true; }
  if (idx === 5) { openMap(); return true; }
  return false;
}

/* ---------- Sloty zapisu + eksport/import kodu ---------- */
function saveToSlot(n) {
  state.v6.slot = n;
  const ok = saveGame(false);
  renderSaveSlots();
  return ok;
}
function loadSlot(n) {
  try {
    const raw = localStorage.getItem(SLOT_KEY(n));
    if (!raw) { toast(`💾 Slot ${n} jest pusty`); return false; }
    const save = JSON.parse(raw);
    applySave(save);
    state.v6.slot = n;
    state.mode = "playing";
    $("#titleScreen").hidden = true; $("#hud").hidden = false; $("#pauseMenu").hidden = true;
    ensureChallenges(); onEnterZone(state.zoneId, true); ensureDefeatedTurkey();
    toast(`💾 Wczytano slot ${n}: ${zone().name}, zadanie „${quest().title}”`);
    updateHud(true);
    return true;
  } catch (_) { toast("💾 Nie udało się wczytać slotu"); return false; }
}
function renderSaveSlots() {
  for (let n = 1; n <= 3; n++) {
    const el = document.getElementById(`slotInfo${n}`);
    if (!el) continue;
    try {
      const raw = localStorage.getItem(SLOT_KEY(n));
      if (!raw) { el.textContent = `Slot ${n}: pusty`; continue; }
      const s = JSON.parse(raw);
      el.textContent = s.act === 2
        ? `Slot ${n}: 🍲 Akt II · ${zoneById(s.zoneId)?.short || s.zoneId} · zadanie ${((s.act2 && s.act2.questIdx) || 0) + 1}/15 · 🥚 ${s.eggs || 0} · poz. ${s.v6?.level || 1}`
        : `Slot ${n}: ${zoneById(s.zoneId)?.short || s.zoneId} · zadanie ${(s.questIdx || 0) + 1}/18 · 🥚 ${s.eggs || 0} · poz. ${s.v6?.level || 1}`;
    } catch (_) { el.textContent = `Slot ${n}: uszkodzony`; }
  }
}
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function b64Encode(str) {
  const bytes = unescape(encodeURIComponent(str));
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes.charCodeAt(i), b = bytes.charCodeAt(i + 1), c = bytes.charCodeAt(i + 2);
    out += B64[a >> 2] + B64[((a & 3) << 4) | (isNaN(b) ? 0 : b >> 4)]
      + (isNaN(b) ? "=" : B64[((b & 15) << 2) | (isNaN(c) ? 0 : c >> 6)])
      + (isNaN(c) ? "=" : B64[c & 63]);
  }
  return out;
}
function b64Decode(code) {
  const clean = code.replace(/[^A-Za-z0-9+/=]/g, "");
  let bytes = "";
  for (let i = 0; i < clean.length; i += 4) {
    const a = B64.indexOf(clean[i]), b = B64.indexOf(clean[i + 1]);
    const c = clean[i + 2] === "=" ? -1 : B64.indexOf(clean[i + 2]);
    const d = clean[i + 3] === "=" ? -1 : B64.indexOf(clean[i + 3]);
    bytes += String.fromCharCode((a << 2) | (b >> 4));
    if (c >= 0) bytes += String.fromCharCode(((b & 15) << 4) | (c >> 2));
    if (d >= 0) bytes += String.fromCharCode(((c & 3) << 6) | d);
  }
  return decodeURIComponent(escape(bytes));
}
function exportSaveCode() {
  saveGame(true);
  return "OGORCZAK6:" + b64Encode(JSON.stringify(serializeState()));
}
function importSaveCode(code) {
  try {
    const raw = String(code || "").trim().replace(/^OGORCZAK6:/, "");
    if (!raw) { toast("📥 Wklej najpierw kod zapisu"); return false; }
    const save = JSON.parse(b64Decode(raw));
    if (!save || typeof save !== "object" || !("questIdx" in save)) throw new Error("bad save");
    applySave(save);
    state.mode = "playing";
    $("#titleScreen").hidden = true; $("#hud").hidden = false; $("#pauseMenu").hidden = true;
    ensureChallenges(); onEnterZone(state.zoneId, true); ensureDefeatedTurkey();
    saveGame(true); updateHud(true);
    return true;
  } catch (_) { toast("📥 Kod zapisu jest nieprawidłowy"); return false; }
}

/* ---------- Dostępność ---------- */
/* ---------- 8.5: dyskretny HUD ---------- */
function applyHudSettings() {
  try {
    document.body.classList.toggle("hud-normal", settings.hudSize === "normal");
    document.body.classList.toggle("hud-hidden", !!settings.hudHidden);
    document.documentElement.style.setProperty("--hud-alpha", String(settings.hudOpacity ?? .65));
    const hint = document.getElementById("hudHint");
    if (hint) hint.hidden = !settings.hudHidden;
    document.querySelectorAll("#hudSizeSeg button").forEach((b) => b.classList.toggle("active", b.dataset.hudsize === (settings.hudSize || "small")));
    document.querySelectorAll("#hudOpacitySeg button").forEach((b) => b.classList.toggle("active", Number(b.dataset.hudopacity) === Number(settings.hudOpacity ?? .65)));
  } catch (_) {}
}
function toggleHud(force) {
  settings.hudHidden = force !== undefined ? !!force : !settings.hudHidden;
  saveSettings(); applyHudSettings();
  if (!settings.hudHidden) toast("👁️ HUD włączony (F9 ukrywa)");
}
function applyAccessibility() {
  try {
    if (document.body && document.body.classList) {
      document.body.classList.toggle("high-contrast", !!settings.highContrast);
    }
    if (document.documentElement && document.documentElement.style) {
      document.documentElement.style.fontSize = `${16 * (settings.textScale || 1)}px`;
    }
  } catch (_) {}
}

/* ---------- Pokonany boss-indyk zostaje jako NPC (bugfix) ---------- */
function defeatedTurkeyNpc() {
  const moon = zoneById("moon");
  return moon ? moon.npcs.find((n) => n.id === "indykPokonany") : null;
}
function npcVisible(npc) {
  if (npc.id === "indykPokonany") return state.questIdx >= 9 || state.hasSeed;
  return true;
}
function ensureDefeatedTurkey() {
  const npc = defeatedTurkeyNpc();
  if (!npc) return null;
  const moon = zoneById("moon");
  if (state.questIdx >= 9 || state.hasSeed) {
    if (moon.boss) moon.boss.alive = false;
    const pos = state.v6.defeatedTurkeyPos || { x: moon.boss ? moon.boss.homeX : 1800, y: moon.boss ? moon.boss.homeY : 640 };
    npc.x = pos.x; npc.y = pos.y; npc.homeX = pos.x; npc.homeY = pos.y;
    npc.tx = pos.x; npc.ty = pos.y; npc.moving = false;
  }
  return npc;
}
function talkDefeatedTurkey(npc) {
  if (state.questIdx === 9) {
    startDialog([
      { speaker: "Pokonany boss-indyk", img: "indyk", setka: "indyk", voice: "indyk-setka1", text: "…Ała. Dobra, wygrałyście, drużyno — Łyżka była szybsza niż moja duma. Ziarno Północy jest wasze. Tylko posłuchajcie, dlaczego je wziąłem, zanim pójdziecie dalej." },
      { speaker: "Ogórczak", img: "ogorczak", text: "Indyku, nie przyszliśmy cię skrzywdzić, tylko odzyskać Ziarno, żeby północ mogła nadejść. Powiedz nam, co się stało — a potem możesz wrócić do domu." },
      { speaker: "Boss-indyk", img: "indyk", setka: "indyk", voice: "indyk-setka2", text: "Sto lat byłem strażnikiem, a potem Rada się rozpadła i zostałem sam na tym pierogowym Księżycu. Bałem się, że Matka Kura o mnie zapomniała, więc ukradłem Ziarno i zatrzymałem czas — żeby nikt nie zauważył, że mnie nie ma. Głupie. Wiem.",
        choices: [
          { label: "❤️ „Matka Kura pamięta. Zawsze pamiętała”", effect: () => bond(6) },
          { label: "🥄 „Oddaj Ziarno i jedź z nami pociągiem”", effect: () => addScore(150) },
        ] },
      { speaker: "Marcin", img: "marcin", text: "Czekaj, podsumujmy, bo muszę to usłyszeć na głos: ZIARNO MAMY, INDYK PRZEPROSZA, A TERAZ JEDZIEMY POCIĄGIEM DO RZYMU?! …Dobra. Rozumiem plan. Nadal panikuję, ale rozumiem!" },
      { speaker: "Piotr", img: "piotr", text: "Spokojnie. Ziarno jedzie z nami pociągiem do Rzymu, potem katakumby i klucz. Znam skrót. Indyk też jedzie — zasłużył na drugą szansę." },
      { speaker: "Boss-indyk", img: "indyk", setka: "indyk", voice: "indyk-setka3", text: "…Dobrze. Ziarno jest wasze, a ja poczekam na was w katakumbach pod Rzymem z kluczem do bazyliki. Bez klucza nie wejdziecie na Pasterkę. I może tam znajdę też przebaczenie." },
    ], () => { state.hasSeed = true; state.spoons = Math.max(state.spoons, 3); advanceQuest(); });
    return true;
  }
  startDialog([{ speaker: "Pokonany boss-indyk", img: "indyk", setka: "indyk", voice: "indyk-repeat", text: "Siedzę, oddycham, gwiazdki po Łyżce już prawie zniknęły. Wy jedźcie pociągiem do Rzymu, a ja poczekam w katakumbach z kluczem. Tam się spotkamy, drużyno." }]);
  return true;
}
function effectiveQuestTarget() {
  const q = quest();
  const talkNpcByQuest = state.act === 2
    ? { 0: "lucyfer", 2: "chimpanzini", 4: "lirili", 6: "rhino", 8: "orangutini", 10: "blueberrinni", 12: "frigo", 14: "giraffa" }
    : { 0: "lucyfer", 3: "kruk", 6: "ges", 9: "indykPokonany", 11: "konduktor", 13: "indykDuch" };
  const npcId = talkNpcByQuest[state.act === 2 ? state.act2.questIdx : state.questIdx];
  if (npcId) {
    const z = zoneById(q.zone);
    const npc = z && z.npcs.find((n) => n.id === npcId);
    if (npc && npcVisible(npc)) return { x: npc.x, y: npc.y };
  }
  return q.target;
}



/* ================================================================
   RADA ABSURDU — prawdziwe postacie brainrotowe jako dawni
   strażnicy skrótów. Każda trzyma Fragment Skrótu; sojusz albo
   pokonanie realnie zmienia fabułę i finał w bazylice.
   ================================================================ */
const BRAINROT = {
  tungtung: { name: "Tung Tung Tung Sahur", zone: "forest", img: "brainrotTungtung", emoji: "🪵", kind: "kura",
    bonus: "+5% prędkości drużyny (rytm skrótów)", loot: 40 },
  tralalero: { name: "Tralalero Tralala", zone: "lake", img: "brainrotTralalero", emoji: "🦈", kind: "kaczka",
    bonus: "ryba dla Lucyfera każdego dnia", loot: 45 },
  ballerina: { name: "Ballerina Cappuccina", zone: "market", img: "brainrotBallerina", emoji: "🩰", kind: "kura",
    bonus: "Overdrive ładuje się o 50% szybciej", loot: 45 },
  cappuccino: { name: "Cappuccino Assassino", zone: "train", img: "brainrotCappuccino", emoji: "☕", kind: "ges",
    bonus: "pomaga w katakumbach (leczenie + tarcza)", loot: 60 },
  patapim: { name: "Brr Brr Patapim", zone: "catacombs", img: "brainrotPatapim", emoji: "🌳", kind: "indyk",
    bonus: "+więź z Lucyferem i spokój drużyny (energia)", loot: 55 },
  bombardiro: { name: "Bombardiro Crocodilo", zone: "square", img: "brainrotBombardiro", emoji: "🐊", kind: "indyk",
    bonus: "bezpieczne wejście do bazyliki + tarcza", loot: 80 },
};
function brainrotState(id) {
  if (!state.v6.brainrot) state.v6.brainrot = {};
  if (!state.v6.brainrot[id]) state.v6.brainrot[id] = { state: "unknown", fragment: false };
  return state.v6.brainrot[id];
}
function brainrotAllies() { return Object.keys(BRAINROT).filter((id) => brainrotState(id).state === "ally"); }
function brainrotFragments() { return Object.keys(BRAINROT).filter((id) => brainrotState(id).fragment).length; }
function brainrotAlly(id) {
  const b = BRAINROT[id], st = brainrotState(id);
  if (st.state === "ally") return false;
  st.state = "ally"; st.fragment = true;
  unlockAchievement("brainrotAlly");
  addTrophy(`🌀 Fragment Skrótu: ${b.name}`);
  gainXp(70, "Rada Absurdu");
  toast(`🌀 ${b.name} dołącza do Rady Absurdu! Fragment Skrótu ${brainrotFragments()}/6 · Bonus: ${b.bonus}`);
  partySay(1, "Spokojnie. Kolejny sojusznik Rady — finał będzie łatwiejszy.");
  fanfare(); updateHud(true); saveGame(true);
  return true;
}
function brainrotOffend(id) {
  const st = brainrotState(id);
  if (st.state === "unknown") st.state = "offended";
  toast(`🌀 ${BRAINROT[id].name} jest obrażony i nie odda Fragmentu. Lucyfer: „Absurd ma uczucia. Prezent może pomóc”`);
  updateHud(true);
}
function brainrotDefeated(id) {
  const b = BRAINROT[id], st = brainrotState(id);
  st.state = "defeated"; st.fragment = true;
  state.eggs += b.loot; state.eggsTotal += b.loot;
  unlockAchievement("brainrotDefeat");
  addTrophy(`🌀 Fragment Skrótu: ${b.name}`);
  gainXp(80, "Rada Absurdu");
  bigBanner(`🌀 ${b.name.toUpperCase()} POKONANY 🌀`, 2.2);
  toast(`🌀 Fragment Skrótu ${brainrotFragments()}/6 i +${b.loot}🥚 łupu. Lucyfer: „Fragment mamy, sojusznika nie — finał w bazylice będzie trudniejszy”`);
  partySay(2, "POKONALIŚMY POSTAĆ Z RADY! FRAGMENT MAMY, SOJUSZNIKA NIE!");
  fanfare(); updateHud(true); saveGame(true);
  setTimeout(() => { if (state.mode === "playing") startDialog([{ speaker: b.name, img: b.img, setka: id, voice: `${id}-defeated`,
    text: "…Fragment macie, bo wygrałyście. Ale zapamiętajcie na finał: Rada Absurdu nie zapomina — ani tych, co walczą, ani tych, co słuchają. Na Pasterce mnie nie będzie." }]); }, 1400);
}
function brainrotFight(id) {
  const b = BRAINROT[id];
  const p = state.player;
  const e = EN(b.kind, clamp(p.x + p.facing * 320, 180, ZW - 180), clamp(p.y - 60, 350, ZH - 90));
  e.brainrotId = id; e.brainrotName = `${b.emoji} ${b.name}`;
  zone().enemies.push(e);
  ensureEnemy(e);
  toast(`⚔️ ${b.name} staje do walki! Łyżka J, drużyno!`);
  partySay(2, "ON NAPRAWDĘ ISTNIEJE I WALCZY O FRAGMENT?! ŁYŻKA J!");
  addShake(5); cluck();
  return e;
}
function brainrotTalk(npc) {
  const id = npc.id;
  const b = BRAINROT[id];
  if (!b) return false;
  const st = brainrotState(id);
  seeSpecies("lucyfer");
  const img = b.img;
  if (st.state === "ally") {
    const profile = CHARACTER_PROFILES[id];
    startDialog([
      { speaker: b.name, img, voice: `${id}-allyline`, text: allyLine(id) },
      { speaker: "Lucyfer", img: "lucyfer", text: `Fragment mamy, sojusznika też. Moc ${b.name} przywołasz klawiszem X, gdy HUD pokaże gotowość. Możesz też przejść Próbę Mocy: ${profile.trial}`,
        choices: [
          { label: `🏅 Zacznij Próbę Mocy${ensureV8().trials[id] ? ` (ukończona x${ensureV8().trials[id]})` : ""}`, effect: () => setTimeout(() => startBrainrotTrial(id), 60) },
          { label: "📖 Pokaż kodeks postaci (O)", effect: () => setTimeout(() => openV6Panel("collections"), 60) },
          { label: "👋 Do zobaczenia na Pasterce", effect: () => {} },
        ] },
    ]);
    return true;
  }
  if (st.state === "defeated") {
    startDialog([{ speaker: b.name, img, setka: id, voice: `${id}-defeated-repeat`, text: "…Fragment Skrótu macie, bo wygrałyście walkę. Sojusznikiem nie będę, więc na Pasterce radźcie sobie sami. Idźcie już — północ sama się nie uratuje." }]);
    return true;
  }
  if (st.state === "offended") {
    startDialog([{ speaker: b.name, img, voice: `${id}-offended`, text: "Jestem obrażony i mam ku temu powody, drużyno. Fragmentu nie oddam, dopóki nie przeprosicie prezentem — albo nie wygracie go w walce. Wybór należy do was." ,
      choices: [
        { label: "🎁 Przeproś prezentem (ryba/pióro/5🥚)", effect: () => { if (giveGift(npc)) { st.state = "unknown"; toast(`🌀 ${b.name} wybacza. Porozmawiaj jeszcze raz.`); } } },
        { label: "⚔️ Walcz o Fragment", effect: () => brainrotFight(id) },
        { label: "👋 Odejdź", effect: () => {} },
      ] }]);
    return true;
  }
  // Pierwsze spotkanie — sygnaturowy chant postaci, potem dialog z wyborami
  const firstMet = !st.met; st.met = true;
  const intro = {
    tungtung: [
      { speaker: "Tung Tung Tung Sahur", img, voice: "tungtung-intro", chant: "tungtung", text: "TUNG. TUNG. TUNG. Sahur! Jestem Tung Tung, dawny strażnik rytmu — bębnię w pień, żeby budzić skróty. Lucyfer? Sto lat, kocie! Słyszałem, że indyk ukradł Ziarno. Mój Fragment Skrótu oddam tylko komuś, kto powtórzy mój rytm." },
      { speaker: "Marcin", img: "marcin", text: "TO JEST TEN Z INTERNETU. PIOTRZE, ON NAPRAWDĘ BĘBNI W LESIE O TEJ PORZE. I MAMY POWTÓRZYĆ JEGO RYTM, ŻEBY DOSTAĆ FRAGMENT?!" },
      { speaker: "Piotr", img: "piotr", text: "Spokojnie. Rytm to też skrót, tylko w czasie. Powtórzymy go." },
      { speaker: "Lucyfer", img: "lucyfer", text: "Wyjaśnię zasady: Tung Tung odda Fragment i dołączy do Rady, jeśli powtórzycie jego rytm w mini-grze Rytm kolędy (klawisz G). Możecie też walczyć o Fragment, ale wtedy sojusznika nie będzie. Wybór należy do was.",
        choices: [
          { label: "🎵 Powtórz rytm (mini-gra Rytm kolędy)", effect: () => { state.v6.brainrotPending = { id, mini: "rhythm" }; startMini("rhythm"); } },
          { label: "⚔️ Walcz o Fragment", effect: () => brainrotFight(id) },
          { label: "😴 „Śpij dalej” (obrazi się)", effect: () => brainrotOffend(id) },
        ] },
    ],
    tralalero: [
      { speaker: "Tralalero Tralala", img, voice: "tralalero-intro", chant: "tralalero", text: "Tralalero Tralala! Rekin w trampkach, król tego jeziora. Wiem, po co przyszłyście: po mój Fragment Skrótu. Oddam go i dołączę do Rady, jeśli wygracie ze mną wyścig — albo kupicie mi nowe trampki za 15 jajek. Buty to sprawa honoru." },
      { speaker: "Kaczka-GPS", img: "kaczka", text: "Przeliczam trasę wyścigu… On jest szybszy ode mnie. Rekin. W trampkach. To niemożliwe, przeliczam jeszcze raz. …Nadal szybszy. Powodzenia, drużyno." },
      { speaker: "Ogórczak", img: "ogorczak", text: "Trampki masz super, rekinie, ale jezioro jest dla wszystkich — kaczek też. Fragment pomoże nam uratować północ, więc ścigajmy się uczciwie. Wyścig?",
        choices: [
          { label: "🦆 Wyścig z Kaczką-GPS o przyjaźń rekina", effect: () => { state.v6.brainrotPending = { id, mini: "race" }; startMini("race"); } },
          { label: "👟 Negocjuj: oddaj 15🥚 na nowe trampki", effect: () => { if (state.eggs >= 15) { state.eggs -= 15; brainrotAlly(id); } else toast("🥚 Za mało jajek na trampki legendy"); } },
          { label: "⚔️ Walcz o Fragment", effect: () => brainrotFight(id) },
        ] },
    ],
    ballerina: [
      { speaker: "Ballerina Cappuccina", img, voice: "ballerina-intro", chant: "ballerina", text: "Ballerina Cappuccina, dawna strażniczka rytmu północy. Tańczę w supermarkecie, bo scena jest wszędzie, gdzie jest serce. Mój Fragment Skrótu oddam drużynie, która udowodni, że czuje rytm kolędy — trudniejszej niż zwykle." },
      { speaker: "Marcin", img: "marcin", text: "ONA TAŃCZY W SUPERMARKECIE. Z FILIŻANKĄ JAKO GŁOWĄ. I MAMY ZATAŃCZYĆ KOLĘDĘ, ŻEBY DOSTAĆ FRAGMENT. …Dobra, przynajmniej plan jest jasny. Panikuję rytmicznie." },
      { speaker: "Lucyfer", img: "lucyfer", text: "Ballerina pilnowała rytmu, w którym północ wchodzi na Pasterkę, więc jej próba to trudniejsza kolęda. Klawisz G, drużyno — i do tańca. Fragment i sojuszniczka są tego warte.",
        choices: [
          { label: "🎵 Zatańcz Rytm kolędy (trudniej: combo!)", effect: () => { state.v6.brainrotPending = { id, mini: "rhythm", combo: 6 }; startMini("rhythm"); } },
          { label: "💬 Rozmawiaj o sztuce (+relacja, potem taniec)", effect: () => { addRelation("ballerina", 8); toast("🩰 Ballerina: „Rozmowa o sztuce was zbliżyła. Teraz porozmawiajcie jeszcze raz i zatańczcie kolędę o Fragment”"); } },
          { label: "⚔️ Walcz o Fragment", effect: () => brainrotFight(id) },
        ] },
    ],
    cappuccino: [
      { speaker: "Cappuccino Assassino", img, voice: "cappuccino-intro", chant: "cappuccino", text: "…Cappuccino Assassino. Indyk wynajął mnie ziarnem, żebym zatrzymał was w pociągu, zanim dowieziecie Ziarno do Rzymu. Fragment Skrótu też mam. Możecie mnie przekonać, zapłacić 30 jajek albo walczyć — ale decyzja zmieni to, co czeka was w katakumbach." },
      { speaker: "Marcin", img: "marcin", text: "NAJEMNIK. W POCIĄGU. Z FILIŻANKĄ JAKO GŁOWĄ. PIOTRZE, ON NAS ZNA Z MEMÓW I CHCE NAS ZATRZYMAĆ PRZED RZYMEM!" },
      { speaker: "Piotr", img: "piotr", text: "Spokojnie. Najemnicy mają cenę albo sumienie. Sprawdzimy, co ma ten." },
      { speaker: "Lucyfer", img: "lucyfer", text: "Trzy drogi, drużyno: przekonajcie go, że indyk żałuje i Rada wraca — wtedy pomoże w katakumbach. Zapłaćcie 30 jajek, a odejdzie. Albo walczcie, a w katakumbach zastawi pułapkę. Wybierajcie mądrze.",
        choices: [
          { label: "💬 „Indyk żałuje. Rada wraca” (wymaga relacji z załogą)", effect: () => {
              if (relationLevel("ges") >= 1 || relationLevel("konduktor") >= 1 || state.v6.sideDone >= 2) {
                startDialog([{ speaker: "Cappuccino Assassino", img, voice: "cappuccino-ally", text: "…Indyk żałuje, Rada wraca, a wy macie Ziarno. Kontrakt z indykiem anulowany — nie pracuję dla przegranej sprawy. Fragment jest wasz, a w katakumbach zostawię wam leczenie i tarczę zamiast pułapki." }], () => brainrotAlly(id));
              } else { toast("☕ Cappuccino: „Nie wierzę wam jeszcze. Zbudujcie relacje z załogą pociągu albo zapłaćcie 30 jajek”"); brainrotOffend(id); }
            } },
          { label: "🥚 Zapłać 30🥚 za Fragment i spokój", effect: () => { if (state.eggs >= 30) { state.eggs -= 30; brainrotAlly(id); } else toast("🥚 Za mało jajek. Assassino wzrusza pianką."); } },
          { label: "⚔️ Walcz z najemnikiem", effect: () => brainrotFight(id) },
        ] },
    ],
    patapim: [
      { speaker: "Brr Brr Patapim", img, voice: "patapim-intro", chant: "patapim", text: "Brr brr Patapim. Pilnuję katakumb i przebaczenia, bo sam kiedyś nie umiałem wybaczyć Radzie, że się rozpadła. Wiem, że idziecie po klucz do indyka. Mój Fragment oddam, jeśli rozwiążecie zagadkę o przebaczeniu." },
      { speaker: "Ogórczak", img: "ogorczak", text: "Patapim, my właśnie idziemy do indyka po klucz i chcemy mu wybaczyć, zamiast się mścić. To chyba dobry znak, prawda? Zadaj zagadkę, spróbujemy." },
      { speaker: "Brr Brr Patapim", img, voice: "patapim-riddle", text: "Zagadka, drużyno, i słuchajcie uważnie, bo od niej zależy Fragment: co jest najkrótszym skrótem między dwoma sercami?",
        choices: [
          { label: "❤️ Przebaczenie", effect: () => { startDialog([{ speaker: "Brr Brr Patapim", img, voice: "patapim-ally", text: "Brr brr. Tak — przebaczenie. Skoro umiecie wybaczyć indykowi, Fragment jest wasz, a ja idę z wami na Pasterkę jako sojusznik Rady." }], () => brainrotAlly(id)); } },
          { label: "🥄 Łyżka Legendy", effect: () => { toast("🌳 Patapim: „Łyżka otwiera drzwi, nie serca. Pomyślcie o przebaczeniu i spróbujcie jeszcze raz”"); } },
          { label: "⚔️ Walcz o Fragment", effect: () => brainrotFight(id) },
        ] },
    ],
    bombardiro: [
      { speaker: "Bombardiro Crocodilo", img, voice: "bombardiro-intro", chant: "bombardiro", text: "BOMBARDIRO CROCODILO! Indyk kazał mi pilnować wejścia do bazyliki, więc latam nad placem i nikogo nie wpuszczam. Mam też Fragment Skrótu. Uspokójcie mnie albo walczcie — ale bez mojej zgody wejście będzie trudniejsze." },
      { speaker: "Marcin", img: "marcin", text: "KROKODYL. SAMOLOT. NAD WATYKANEM. PILNUJE BAZYLIKI DLA INDYKA. …Dobra, rozumiem plan: uspokoić krokodyla albo walczyć. Nadal panikuję, ale plan rozumiem!" },
      { speaker: "Piotr", img: "piotr", text: "Spokojnie. Moja aura spokoju działa na drób, gęsi i kontrolerów. Na krokodyle-samoloty też powinna. Sprawdzone. Prawie." },
      { speaker: "Lucyfer", img: "lucyfer", text: "Bombardiro jest zmęczony stuletnią wartą, więc uspokójcie go aurą Piotra — Piotr jako lider, klawisz Shift — albo rozmową, a otworzy bazylikę i odda Fragment. Walka też działa, ale przy wejściu czekają wtedy strażnicze kury.",
        choices: [
          { label: "🧘 Uspokój aurą Piotra / rozmową", effect: () => {
              if (state.heroIdx === 1 || bondLevel() >= 3) {
                startDialog([{ speaker: "Bombardiro Crocodilo", img, voice: "bombardiro-ally", text: "…Spokojnie. Spokojnie. Nikt mi tak nie mówił od stu lat — wszyscy tylko kazali latać i pilnować. Fragment jest wasz, bazylika otwarta, a ja lecę na Pasterkę jako sojusznik, nie strażnik." }], () => brainrotAlly(id));
              } else toast("🐊 Bombardiro: „Za mało spokoju! Ustawcie Piotra na lidera (Q) albo wzmocnijcie więź z Lucyferem i wróćcie”");
            } },
          { label: "⚔️ Walcz z Bombardiro (boss placu)", effect: () => brainrotFight(id) },
          { label: "👋 Odejdź", effect: () => {} },
        ] },
    ],
  };
  if (!firstMet && intro[id] && intro[id][0]) delete intro[id][0].chant;
  startDialog(intro[id] || [{ speaker: b.name, img, text: "…" }]);
  return true;
}
function allyLine(id) {
  return {
    tungtung: "TUNG TUNG. Fragment macie, rytm trzymam, skróty budzę. Na Pasterce stanę przy was i zabębnię najciszej, jak umiem. Czyli głośno.",
    tralalero: "Tralalero! Wyścig wygrany, Fragment wasz, jezioro wolne dla kaczek. Codziennie przyniosę rybę dla Lucyfera — tak działa przyjaźń rekina.",
    ballerina: "Kolęda zatańczona, Fragment wasz, drużyno. Rytm północy znów gra — do zobaczenia na Pasterce.",
    cappuccino: "…Kontrakt: drużyna. W katakumbach macie moje leczenie i tarczę zamiast pułapki. Cappuccino Assassino dotrzymuje słowa.",
    patapim: "Brr brr Patapim. Zagadka rozwiązana, Fragment wasz. Przebaczenie rośnie jak las — idę z wami na Pasterkę.",
    bombardiro: "BOMBARDIRO spokojny, Fragment wasz, bazylika otwarta. Na Pasterce latam nisko i grzecznie, jak sojusznik.",
  }[id] || "…";
}
function brainrotFinaleLines() {
  const allies = brainrotAllies();
  const n = allies.length;
  const lines = [];
  if (n >= 5) {
    lines.push({ speaker: "Rada Absurdu", img: "lucyfer", text: `Drzwi Północy otwierają się, a za drużyną stoi cała Rada Absurdu: ${allies.map((id) => BRAINROT[id].name).join(", ")}. Wszystkie Fragmenty Skrótu świecą razem — tak, jak sto lat temu. Pasterka może się zacząć.` });
    lines.push({ speaker: "Marcin", img: "marcin", text: "RADA ABSURDU NA PASTERCE! TUNG TUNG BĘBNI, REKIN W TRAMPKACH, KROKODYL PŁACZE ZE SZCZĘŚCIA! Rozumiem już wszystko i to jest najpiękniejszy wieczór w moim życiu!" });
    lines.push({ speaker: "Lucyfer", img: "lucyfer", text: "Sto lat czekałem, aż Rada znów stanie razem — i stało się to dzięki wam, drużyno. Dziękuję. Kot nie płacze. To kurz z bazyliki. Znowu." });
  } else if (n >= 3) {
    lines.push({ speaker: "Rada Absurdu", img: "lucyfer", text: `Sojusznicy Rady Absurdu (${allies.map((id) => BRAINROT[id].name).join(", ")}) stają przy drużynie na Pasterce. Dzięki ich Fragmentom Drzwi Północy otwierają się lżej i bezpieczniej.` });
  } else {
    lines.push({ speaker: "Lucyfer", img: "lucyfer", text: "Rada jest rozproszona, więc Drzwi Północy będą ciężkie i strażniczy drób spróbuje nas zatrzymać. Damy radę — mamy Ziarno, Łyżki i siebie. Ja mówię spokojnie, wy panikujcie za mnie." });
  }
  return lines;
}
function brainrotOnEnterZone(zoneId) {
  // Cappuccino wpływa na katakumby
  if (zoneId === "catacombs" && !state.v6.cappuccinoCatacombsDone) {
    const st = brainrotState("cappuccino").state;
    if (st === "ally") {
      state.v6.cappuccinoCatacombsDone = true;
      state.hearts = Math.min(state.maxHearts, state.hearts + 1);
      state.shield += 1;
      toast("☕ Cappuccino dotrzymał słowa: w katakumbach czeka lekarstwo i tarcza. „Kontrakt: drużyna” +serce, +tarcza");
    } else if (st === "defeated" || st === "offended") {
      state.v6.cappuccinoCatacombsDone = true;
      for (let i = 0; i < 3; i++) zone().enemies.push(EN(i % 2 ? "ges" : "kura", 900 + i * 260, 860));
      toast("☕ Pułapka Cappuccino — pokonany najemnik zasadził drób w katakumbach. Marcin: „WIEDZIAŁEM! ŁYŻKI W DŁOŃ!”");
    }
  }
  // Bombardiro wpływa na wejście do bazyliki
  if (zoneId === "basilica" && !state.v6.bombardiroBasilicaDone) {
    const st = brainrotState("bombardiro").state;
    state.v6.bombardiroBasilicaDone = true;
    if (st === "ally") {
      state.shield += 1;
      toast("🐊 Bombardiro eskortuje drużynę do bazyliki i daje tarczę. „SPOKOJNIE. WSZYSTKO SPOKOJNIE, SOJUSZNICY”");
    } else if (st !== "defeated") {
      for (let i = 0; i < 3; i++) zone().enemies.push(EN("kura", 900 + i * 220, 880));
      toast("🐊 Bombardiro nie jest po waszej stronie — strażnicze kury bronią bazyliki! Pokonaj je albo zaprzyjaźnij się z krokodylem na placu.");
    }
  }
  // Tralalero: ryba dziennie
  if (brainrotState("tralalero").state === "ally") {
    const today = new Date().toISOString().slice(0, 10);
    if (state.v6.tralaleroFishDay !== today) {
      state.v6.tralaleroFishDay = today;
      state.fish++;
      toast("🦈 Tralalero Tralala przysyła rybę dla Lucyfera. Codziennie. Jak w zegarku. W trampkach.");
    }
  }
}
function drawBrainrotAllies(time, visible) {
  if (state.zoneId !== "basilica" || state.questIdx < 16) return;
  const allies = brainrotAllies();
  allies.forEach((id, i) => {
    const b = BRAINROT[id];
    const x = 620 + i * 190, y = 930;
    if (!visible(x, y)) return;
    const s = depthScale(y);
    drawShadow(x, y + 6, 40 * s);
    const bob = Math.abs(Math.sin(time / 320 + i * 1.4)) * -8;
    const img = images[b.img];
    if (img && imgReady(img)) drawSpriteEx(img, x, y + bob, 150 * s, 1, 1, Math.sin(time / 400 + i) * .04);
    else { ctx.font = `${72 * s}px serif`; ctx.textAlign = "center"; ctx.fillText(b.emoji, x, y - 40 + bob); }
    label(x, y - 168 * s, b.name);
  });
}



/* ================================================================
   WERSJA 8.0 — moce postaci, telegrafowane ataki, moc sojusznika X,
   Próby Mocy Rady i Godzina Sahur. Bez shadowBlur; hazardy są tanie
   geometrycznie i ograniczone liczbowo.
   ================================================================ */
function defaultV8State() {
  return {
    allyPowerCd: 0, allyPowerIdx: 0, hazards: [], trials: {}, trialRun: null,
    sahurT: 70, sahurActiveT: 0, sahurCollected: 0, sahurCount: 0, sahurHintShown: false,
  };
}
function mergeV8State(saved) {
  const base = defaultV8State();
  if (!saved) return base;
  return {
    ...base, ...saved,
    allyPowerCd: clamp(Number(saved.allyPowerCd) || 0, 0, 45),
    allyPowerIdx: Math.max(0, Math.floor(Number(saved.allyPowerIdx) || 0)),
    hazards: [], trialRun: null, sahurActiveT: 0, sahurCollected: 0,
    trials: { ...(saved.trials || {}) },
  };
}
function serializeV8() {
  const v = state.v8 || defaultV8State();
  return { allyPowerCd: v.allyPowerCd, allyPowerIdx: v.allyPowerIdx, trials: v.trials,
    sahurT: v.sahurT, sahurCount: v.sahurCount, sahurHintShown: v.sahurHintShown };
}
function ensureV8() {
  if (!state.v8) state.v8 = defaultV8State();
  if (!Array.isArray(state.v8.hazards)) state.v8.hazards = [];
  if (!state.v8.trials) state.v8.trials = {};
  return state.v8;
}
function damageEnemy(e, dmg, label) {
  if (!e || !e.alive || dmg <= 0) return false;
  ensureEnemy(e);
  e.hp -= dmg; e.hurt = .35;
  featherBurst(e.x, e.y - 60, 6);
  burst(e.x, e.y - 60, "#ffffff", 5);
  if (label) floaters.push({ x: e.x, y: e.y - 112, text: label, life: .95, color: "#ffd23f" });
  if (e.hp <= 0) defeatEnemy(e);
  return true;
}
function knockEnemy(e, fromX, fromY, force) {
  const dx = e.x - fromX, dy = e.y - fromY, d = Math.hypot(dx, dy) || 1;
  const resist = e.kind === "indyk" || e.bossId ? .35 : 1;
  e.x = clamp(e.x + dx / d * force * resist, 90, ZW - 90);
  e.y = clamp(e.y + dy / d * force * .62 * resist, 320, ZH - 70);
}
function knockPlayer(fromX, fromY, force) {
  const p = state.player, dx = p.x - fromX, dy = p.y - fromY, d = Math.hypot(dx, dy) || 1;
  p.x = clamp(p.x + dx / d * force, 90, ZW - 90);
  p.y = clamp(p.y + dy / d * force * .62, 300, ZH - 70);
}
function addHazard(h) {
  const v = ensureV8();
  v.hazards.push({ t: 0, delay: 0, dur: 1, r: 120, hitDone: false, friendly: false, ...h });
  if (v.hazards.length > 36) v.hazards.shift();
  return v.hazards[v.hazards.length - 1];
}
function enemySpecialId(e) {
  if (e.brainrotId) return e.brainrotId;
  if (e.bossId === "queenGoose") return "krolowa";
  if (e.bossId === "tramGhost") return "tramwaj";
  if (e.kind === "indyk" && zone().boss === e) return "indyk";
  if (e.kind === "ges") return "ges";
  return "";
}
function startEnemyPower(e, id) {
  const p = state.player;
  const dp = Math.hypot(p.x - e.x, p.y - e.y) || 1;
  e.powerKind = id;
  e.powerX = p.x; e.powerY = p.y;
  e.powerDx = (p.x - e.x) / dp; e.powerDy = (p.y - e.y) / dp;
  e.powerT = id === "bombardiro" ? .85 : id === "cappuccino" ? .62 : id === "tralalero" ? .55 : .78;
  e.powerCd = 4.6 + Math.random() * 2.2;
  e.facing = e.powerDx >= 0 ? 1 : -1;
  const profile = CHARACTER_PROFILES[id];
  if (profile) comicFloater(e.x, e.y - 190, profile.catchphrase.length > 34 ? profile.emoji + " MOC!" : profile.catchphrase);
  if (id === "tungtung") { beep(110, .22, "sine", .07); setTimeout(() => beep(110, .22, "sine", .07), 180); setTimeout(() => beep(82, .3, "sine", .08), 360); }
  else if (id === "tralalero") [659, 784, 988].forEach((f, i) => setTimeout(() => beep(f, .14, "triangle", .045), i * 110));
  else if (id === "ballerina") [880, 1109, 1319].forEach((f, i) => setTimeout(() => beep(f, .18, "sine", .04), i * 90));
  else if (id === "cappuccino") beepSlide(720, 180, .28, "sine", .035);
  else if (id === "patapim") beepSlide(150, 70, .55, "triangle", .06);
  else if (id === "bombardiro") beepSlide(980, 240, .5, "square", .035);
  else if (id === "tramwaj") { beep(1245, .16, "sine", .05); setTimeout(() => beep(1245, .16, "sine", .05), 190); }
  else if (id === "ges" || id === "krolowa") beep(1180, .18, "square", .035);
  else if (id === "indyk") cluck();
  else if (id === "chimpanzini") [784, 988, 1175].forEach((f, i) => setTimeout(() => beep(f, .12, "triangle", .04), i * 90));
  else if (id === "lirili") beepSlide(320, 140, .5, "sine", .05);
  else if (id === "rhino") beepSlide(180, 520, .3, "square", .035);
  else if (id === "orangutini") beepSlide(600, 200, .4, "triangle", .045);
  else if (id === "blueberrinni") beepSlide(900, 300, .45, "sine", .04);
  else if (id === "frigo") beepSlide(1400, 500, .6, "sine", .045);
  else if (id === "giraffa") [659, 880, 1047].forEach((f, i) => setTimeout(() => beep(f, .16, "sine", .04), i * 110));
}
function executeEnemyPower(e, id) {
  const p = state.player;
  e.powerT = 0;
  if (id === "tungtung") {
    addHazard({ kind: "ringWave", source: id, x: e.x, y: e.y, r: 30, maxR: 285, dur: .62, color: "#d9a05b" });
    addShake(5);
  } else if (id === "tralalero") {
    e.powerDashT = .42;
    burst(e.x, e.y - 50, "#7fd4ff", 16);
  } else if (id === "ballerina") {
    addHazard({ kind: "vortex", source: id, x: e.powerX, y: e.powerY, r: 205, delay: .55, dur: 2.3, color: "#f6c177" });
  } else if (id === "cappuccino") {
    burst(e.x, e.y - 70, "#5b4636", 20);
    e.x = clamp(p.x - p.facing * 105, 100, ZW - 100);
    e.y = clamp(p.y + 8, 330, ZH - 80);
    e.alpha = .18;
    addHazard({ kind: "slash", source: id, x: e.x, y: e.y - 45, r: 145, delay: .32, dur: .28, color: "#e8dcc8" });
    beepSlide(180, 900, .18, "sine", .04);
  } else if (id === "patapim") {
    addHazard({ kind: "roots", source: id, x: e.powerX, y: e.powerY, r: 165, delay: .8, dur: 2.6, color: "#7fb069" });
  } else if (id === "bombardiro") {
    for (let i = 0; i < 3; i++) {
      addHazard({ kind: "bomb", source: id, x: clamp(p.x + (i - 1) * 175 + (Math.random() - .5) * 60, 130, ZW - 130),
        y: clamp(p.y + (i % 2 ? 95 : -75), 340, ZH - 90), r: 112, delay: 1 + i * .16, dur: .35, color: "#ff8a5c" });
    }
    comicFloater(e.x, e.y - 210, "BOMBARDIRO CROCODILO!");
  } else if (id === "indyk") {
    addHazard({ kind: "cone", source: id, x: e.x, y: e.y - 55, angle: Math.atan2(e.powerDy, e.powerDx), r: 330, delay: .62, dur: .3, color: "#ffb35c", effect: "gobble" });
  } else if (id === "krolowa") {
    addHazard({ kind: "cone", source: id, x: e.x, y: e.y - 65, angle: Math.atan2(e.powerDy, e.powerDx), r: 360, delay: .62, dur: .35, color: "#cfe3ff", effect: "gust" });
  } else if (id === "tramwaj") {
    addHazard({ kind: "cone", source: id, x: e.x, y: e.y - 80, angle: Math.atan2(e.powerDy, e.powerDx), r: 370, delay: .66, dur: .45, color: "#aee7ff", effect: "cold" });
    beep(1245, .2, "sine", .05);
  } else if (id === "ges") {
    addHazard({ kind: "ringWave", source: id, x: e.x, y: e.y, r: 25, maxR: 235, dur: .55, color: "#ffffff", effect: "whistle" });
    comicFloater(e.x, e.y - 170, "BILECIKI DO KONTROLI!");
  } else if (id === "chimpanzini") {
    addHazard({ kind: "vortex", source: id, x: e.powerX, y: e.powerY, r: 190, delay: .5, dur: 2.2, color: "#ffe14d", effect: "banana" });
    comicFloater(e.x, e.y - 190, "🍌 ŚLIZGAWKA!");
  } else if (id === "lirili") {
    addHazard({ kind: "cone", source: id, x: e.x, y: e.y - 70, angle: Math.atan2(e.powerDy, e.powerDx), r: 380, delay: .62, dur: .35, color: "#7fd4ff", effect: "gust" });
  } else if (id === "rhino") {
    e.powerDashT = .5;
    addHazard({ kind: "bomb", source: id, x: e.powerX, y: e.powerY, r: 110, delay: .8, dur: .35, color: "#ffb347" });
    comicFloater(e.x, e.y - 190, "🍞 CHRUP!");
  } else if (id === "orangutini") {
    for (let i = 0; i < 3; i++) addHazard({ kind: "bomb", source: id, x: clamp(p.x + (i - 1) * 170, 130, ZW - 130), y: clamp(p.y + (i % 2 ? 80 : -70), 340, ZH - 90), r: 115, delay: .9 + i * .16, dur: .35, color: "#ff8a5c" });
    comicFloater(e.x, e.y - 200, "🥥 KOKOSY!");
  } else if (id === "blueberrinni") {
    addHazard({ kind: "vortex", source: id, x: e.powerX, y: e.powerY, r: 220, delay: .55, dur: 2.6, color: "#7a6cff", effect: "ink" });
  } else if (id === "frigo") {
    addHazard({ kind: "cone", source: id, x: e.x, y: e.y - 80, angle: Math.atan2(e.powerDy, e.powerDx), r: 420, delay: .66, dur: .45, color: "#b8ecff", effect: "cold" });
    addHazard({ kind: "ringWave", source: id, x: e.x, y: e.y, r: 30, maxR: 300, dur: .7, color: "#b8ecff", effect: "cold" });
    comicFloater(e.x, e.y - 210, "🧊 ZAMRAŻAM SMAKI!");
  } else if (id === "giraffa") {
    addHazard({ kind: "ringWave", source: id, x: e.x, y: e.y, r: 30, maxR: 320, dur: .7, color: "#ffd98a" });
  }
}
/* Zwraca true, gdy wróg jest zajęty mocą i nie powinien używać zwykłego AI. */
function updateEnemyPower(e, dt) {
  const id = enemySpecialId(e);
  e.powerCd = Math.max(0, (e.powerCd ?? 3) - dt);
  e.alpha = Math.min(1, (e.alpha ?? 1) + dt * 2.4);
  if (e.powerDashT > 0) {
    e.powerDashT -= dt;
    e.x = clamp(e.x + e.powerDx * 760 * dt, 90, ZW - 90);
    e.y = clamp(e.y + e.powerDy * 560 * dt, 320, ZH - 70);
    if (Math.random() < .75) burst(e.x, e.y - 35, "#7fd4ff", 1);
    if (Math.hypot(state.player.x - e.x, (state.player.y - e.y) * 1.45) < 78 && !e.powerHitDone) {
      e.powerHitDone = true;
      comicFloater(e.x, e.y - 180, "TRALALERO! UGRYZIENIE!");
      hurtPlayer(e.x);
      knockPlayer(e.x, e.y, 85);
    }
    if (e.powerDashT <= 0) e.powerHitDone = false;
    return true;
  }
  if (e.powerT > 0) {
    e.powerT -= dt;
    if (id === "ballerina") e.phase += dt * 18;
    if (id === "cappuccino") e.alpha = Math.max(.16, e.powerT);
    if (id === "bombardiro") { e.x += Math.sin(e.phase * 1.4) * 55 * dt; e.y += Math.cos(e.phase * 1.1) * 24 * dt; }
    if (e.powerT <= 0) executeEnemyPower(e, id);
    return true;
  }
  if (!id || state.overdrive.t > 0 || state.player.freezeT > 0 || e.stunT > 0 || e.rootT > 0) return false;
  const dp = Math.hypot(state.player.x - e.x, state.player.y - e.y);
  const range = id === "bombardiro" ? 760 : id === "ges" ? 430 : 640;
  if (e.powerCd <= 0 && dp > 105 && dp < range) { startEnemyPower(e, id); return true; }
  return false;
}
function playerInHazard(h, radiusScale = 1) {
  const p = state.player;
  return Math.hypot(p.x - h.x, (p.y - h.y) * 1.35) < h.r * radiusScale;
}
function updateHazards(dt) {
  const v = ensureV8(), p = state.player;
  for (const h of v.hazards) {
    if (h.delay > 0) { h.delay -= dt; continue; }
    h.t += dt;
    if (h.kind === "ringWave") {
      h.r += (h.maxR / h.dur) * dt;
      if (!h.friendly && !h.hitDone) {
        const d = Math.hypot(p.x - h.x, (p.y - h.y) * 1.35);
        if (Math.abs(d - h.r) < 46) {
          h.hitDone = true;
          knockPlayer(h.x, h.y, h.effect === "whistle" ? 105 : 135);
          if (h.source === "tungtung") { p.stunT = Math.max(p.stunT, .55); comicFloater(p.x, p.y - 150, "TUNG! OGŁUSZENIE!"); }
          hurtPlayer(h.x);
        }
      }
    } else if (h.kind === "vortex") {
      if (!h.friendly && playerInHazard(h)) {
        const dx = h.x - p.x, dy = h.y - p.y, d = Math.hypot(dx, dy) || 1;
        const pull = h.t > h.dur - .35 ? -260 : 150;
        p.x = clamp(p.x + dx / d * pull * dt, 90, ZW - 90);
        p.y = clamp(p.y + dy / d * pull * .68 * dt, 300, ZH - 70);
        if (d < 58 && !h.hitDone) { h.hitDone = true; comicFloater(p.x, p.y - 150, "WIR ESPRESSO!"); hurtPlayer(h.x); }
      }
    } else if (h.kind === "roots") {
      if (!h.friendly && !h.hitDone && playerInHazard(h)) {
        h.hitDone = true; p.rootT = Math.max(p.rootT, 1.25); p.slowT = Math.max(p.slowT, 2.2);
        comicFloater(p.x, p.y - 150, "KORZENIE PATAPIMA!");
        burst(p.x, p.y - 25, "#7fb069", 18);
      }
    } else if (h.kind === "bomb" && !h.exploded) {
      h.exploded = true;
      burst(h.x, h.y - 35, "#ff8a5c", 28); featherBurst(h.x, h.y - 45, 8); addShake(6);
      beepSlide(220, 55, .35, "square", .06);
      if (h.friendly) {
        for (const e of allEnemies()) if (e.alive && Math.hypot(e.x - h.x, (e.y - h.y) * 1.35) < h.r) damageEnemy(e, 4, "💥 -4");
      } else if (playerInHazard(h)) { hurtPlayer(h.x); knockPlayer(h.x, h.y, 120); }
    } else if (h.kind === "slash" && !h.hitDone) {
      h.hitDone = true;
      burst(h.x, h.y, "#e8dcc8", 18);
      if (!h.friendly && playerInHazard(h)) { comicFloater(p.x, p.y - 150, "CIĘCIE KATANY!"); hurtPlayer(h.x); }
    } else if (h.kind === "cone" && !h.hitDone) {
      h.hitDone = true;
      const dx = p.x - h.x, dy = (p.y - h.y) * 1.2, d = Math.hypot(dx, dy);
      let da = Math.atan2(dy, dx) - h.angle;
      while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
      if (!h.friendly && d < h.r && Math.abs(da) < .62) {
        if (h.effect === "cold") { p.slowT = Math.max(p.slowT, 2.6); comicFloater(p.x, p.y - 150, "ZIMNY PODMUCH Z LODÓWKI!"); }
        if (h.effect === "gust") comicFloater(p.x, p.y - 150, "PODMUCH SKRZYDEŁ!");
        if (h.effect === "gobble") comicFloater(p.x, p.y - 150, "GDZIE JEST ZIARNO?!");
        knockPlayer(h.x, h.y, h.effect === "gust" ? 175 : 125);
        hurtPlayer(h.x);
      }
    }
  }
  v.hazards = v.hazards.filter((h) => h.delay > 0 || h.t < h.dur);
}
function nextAllyPowerId() {
  const allies = state && state.act === 2 ? act2Allies() : brainrotAllies();
  if (!allies.length) return "";
  return allies[ensureV8().allyPowerIdx % allies.length];
}
function useAllyPower() {
  if (!state || state.mode !== "playing") return false;
  const v = ensureV8(), p = state.player;
  const allies = state.act === 2 ? act2Allies() : brainrotAllies();
  if (!allies.length) {
    toast(state.act === 2 ? "🍲 Moc Strażnika Smaku (X): najpierw zdobądź sojusznika Strażników Smaku." : "🌀 Moc Rady (X): najpierw zdobądź sojusznika Rady Absurdu. Pokonani nie oddają mocy — tylko Fragment.");
    return false;
  }
  if (v.allyPowerCd > 0) {
    toast(`🌀 Moc ${CHARACTER_PROFILES[nextAllyPowerId()].name} ładuje się jeszcze ${Math.ceil(v.allyPowerCd)} s.`);
    return false;
  }
  const id = nextAllyPowerId();
  const profile = CHARACTER_PROFILES[id];
  v.allyPowerIdx = (v.allyPowerIdx + 1) % Math.max(1, allies.length);
  v.allyPowerCd = 45;
  unlockAchievement("allyPower");
  playSignatureVoice(id);
  bigBanner(`${profile.emoji} ${profile.catchphrase}`, 1.7);
  const foes = allEnemies().filter((e) => e.alive);
  if (id === "tungtung") {
    addHazard({ kind: "ringWave", friendly: true, source: id, x: p.x, y: p.y, r: 35, maxR: 470, dur: .7, color: "#d9a05b" });
    for (const e of foes) if (Math.hypot(e.x - p.x, e.y - p.y) < 470) { e.stunT = Math.max(e.stunT || 0, 2.6); knockEnemy(e, p.x, p.y, 130); damageEnemy(e, 2, "TUNG! -2"); }
    beep(82, .45, "sine", .09);
  } else if (id === "tralalero") {
    state.v6.buffT = Math.max(state.v6.buffT, 5); p.dashT = Math.max(p.dashT, .65);
    for (const e of foes) if (Math.hypot(e.x - p.x, e.y - p.y) < 390) { knockEnemy(e, p.x, p.y, 190); damageEnemy(e, 2, "TRALALA! -2"); }
    [659, 784, 988, 1319].forEach((f, i) => setTimeout(() => beep(f, .16, "triangle", .05), i * 95));
  } else if (id === "ballerina") {
    addHazard({ kind: "vortex", friendly: true, source: id, x: p.x, y: p.y, r: 300, dur: 1.6, color: "#f6c177" });
    for (const pk of zone().pickups) {
      if (pk.taken) continue;
      const d = Math.hypot(pk.x - p.x, pk.y - p.y);
      if (d < 560) { pk.x += (p.x - pk.x) * .72; pk.y += (p.y - pk.y) * .72; if (Math.hypot(pk.x - p.x, pk.y - p.y) < 95) collectPickup(pk); }
    }
    for (const e of foes) if (Math.hypot(e.x - p.x, e.y - p.y) < 430) { knockEnemy(e, p.x, p.y, 175); damageEnemy(e, 2, "PIROUETTE! -2"); }
    burst(p.x, p.y - 80, "#f6c177", 30);
  } else if (id === "cappuccino") {
    addHazard({ kind: "slash", friendly: true, source: id, x: p.x, y: p.y - 55, r: 380, dur: .4, color: "#e8dcc8" });
    for (const e of foes) if (Math.hypot(e.x - p.x, e.y - p.y) < 380) damageEnemy(e, 4, "☕ -4");
    beepSlide(160, 1100, .22, "sine", .05);
  } else if (id === "patapim") {
    for (const e of foes) if (Math.hypot(e.x - p.x, e.y - p.y) < 540) { e.rootT = Math.max(e.rootT || 0, 4); e.slowT = Math.max(e.slowT || 0, 5); damageEnemy(e, 1, "BRR BRR -1"); burst(e.x, e.y - 20, "#7fb069", 8); }
    beepSlide(140, 65, .6, "triangle", .07);
  } else if (id === "chimpanzini") {
    addHazard({ kind: "vortex", friendly: true, source: id, x: p.x, y: p.y, r: 320, dur: 1.8, color: "#ffe14d" });
    for (const e of foes) if (Math.hypot(e.x - p.x, e.y - p.y) < 440) { e.stunT = Math.max(e.stunT || 0, 2.2); knockEnemy(e, p.x, p.y, 170); damageEnemy(e, 2, "🍌 -2"); }
  } else if (id === "lirili") {
    state.hearts = Math.min(state.maxHearts + 1, state.hearts + 2); state.shield += 1;
    addHazard({ kind: "ringWave", friendly: true, source: id, x: p.x, y: p.y, r: 35, maxR: 430, dur: .7, color: "#7fd4ff" });
    for (const e of foes) if (Math.hypot(e.x - p.x, e.y - p.y) < 430) { knockEnemy(e, p.x, p.y, 180); damageEnemy(e, 2, "💦 -2"); }
  } else if (id === "rhino") {
    state.hearts = Math.min(state.maxHearts + 1, state.hearts + 1); addItem("toast", 1, true);
    for (const e of foes) if (Math.hypot(e.x - p.x, e.y - p.y) < 400) { e.stunT = Math.max(e.stunT || 0, 1.8); damageEnemy(e, 3, "🍞 CHRUP -3"); }
    burst(p.x, p.y - 80, "#ffb347", 26);
  } else if (id === "orangutini") {
    const targets = foes.slice(0, 6);
    if (targets.length) targets.forEach((e, i) => addHazard({ kind: "bomb", friendly: true, source: id, x: e.x, y: e.y, r: 125, delay: .5 + i * .14, dur: .35, color: "#ff8a5c" }));
    state.shield += 1;
  } else if (id === "blueberrinni") {
    addHazard({ kind: "vortex", friendly: true, source: id, x: p.x, y: p.y, r: 340, dur: 2, color: "#7a6cff" });
    for (const pk of zone().pickups) { if (!pk.taken && Math.hypot(pk.x - p.x, pk.y - p.y) < 620) { pk.x += (p.x - pk.x) * .8; pk.y += (p.y - pk.y) * .8; if (Math.hypot(pk.x - p.x, pk.y - p.y) < 95) collectPickup(pk); } }
    for (const e of foes) if (Math.hypot(e.x - p.x, e.y - p.y) < 440) { e.slowT = Math.max(e.slowT || 0, 4); damageEnemy(e, 2, "🫐 -2"); }
  } else if (id === "giraffa") {
    state.hearts = state.maxHearts; state.shield += 1; bond(3);
    addHazard({ kind: "ringWave", friendly: true, source: id, x: p.x, y: p.y, r: 35, maxR: 520, dur: .8, color: "#ffd98a" });
    for (const e of foes) if (Math.hypot(e.x - p.x, e.y - p.y) < 520) { knockEnemy(e, p.x, p.y, 200); damageEnemy(e, 2, "🦒 -2"); }
  } else if (id === "frigo") {
    addHazard({ kind: "ringWave", friendly: true, source: id, x: p.x, y: p.y, r: 35, maxR: 480, dur: .75, color: "#b8ecff" });
    for (const e of foes) if (Math.hypot(e.x - p.x, e.y - p.y) < 480) { e.stunT = Math.max(e.stunT || 0, 3); damageEnemy(e, 3, "🧊 -3"); }
  } else if (id === "bombardiro") {
    const targets = foes.slice(0, 6);
    if (targets.length) targets.forEach((e, i) => addHazard({ kind: "bomb", friendly: true, source: id, x: e.x, y: e.y, r: 125, delay: .55 + i * .14, dur: .35, color: "#ff8a5c" }));
    else for (let i = 0; i < 3; i++) addHazard({ kind: "bomb", friendly: true, source: id, x: p.x + (i - 1) * 190, y: p.y - 90, r: 125, delay: .55 + i * .14, dur: .35, color: "#ff8a5c" });
  }
  toast(`${state.act === 2 ? "🍲" : "🌀"} Moc sojusznika: ${profile.name}. Następna moc za 45 s: ${CHARACTER_PROFILES[nextAllyPowerId()].name}.`);
  addShake(4); updateHud(true); saveGame(true);
  return true;
}
const TRIAL_DEFS = {
  tungtung: { kind: "collect", total: 6, icon: "🎵", label: "nut echa", time: 45 },
  tralalero: { kind: "collect", total: 5, icon: "👟", label: "checkpointów wyścigu", time: 42 },
  ballerina: { kind: "collect", total: 6, icon: "✨", label: "iskier espresso", time: 45 },
  cappuccino: { kind: "defeat", total: 4, icon: "☕", label: "cieniowych kur", time: 55 },
  patapim: { kind: "collect", total: 5, icon: "🍃", label: "liści przebaczenia", time: 50 },
  bombardiro: { kind: "collect", total: 5, icon: "🥚", label: "jajek-celów", time: 42 },
};
function startBrainrotTrial(id) {
  if (!state || state.mode !== "playing" && state.mode !== "dialog") return false;
  if (brainrotState(id).state !== "ally") { toast("🏅 Próba Mocy jest tylko dla sojuszników Rady Absurdu."); return false; }
  const v = ensureV8(), def = TRIAL_DEFS[id], profile = CHARACTER_PROFILES[id], p = state.player;
  const targets = [];
  if (def.kind === "collect") {
    for (let i = 0; i < def.total; i++) {
      const a = i / def.total * TAU + Math.random() * .5;
      targets.push({ x: clamp(p.x + Math.cos(a) * (260 + (i % 3) * 150), 150, ZW - 150),
        y: clamp(p.y + Math.sin(a) * (150 + (i % 2) * 110), 350, ZH - 90), taken: false, phase: Math.random() * TAU });
    }
  } else {
    for (let i = 0; i < def.total; i++) {
      const e = EN("kura", clamp(p.x + (i - 1.5) * 190, 160, ZW - 160), clamp(p.y - 230 + (i % 2) * 110, 350, ZH - 90));
      e.trialId = id; e.hp = 2; e.maxHp = 2;
      zone().enemies.push(e);
    }
  }
  v.trialRun = { id, zoneId: state.zoneId, kind: def.kind, total: def.total, progress: 0, t: def.time, targets };
  state.mode = "playing";
  bigBanner(`🏅 PRÓBA MOCY: ${profile.name}`, 2);
  toast(`🏅 ${profile.trial} Czas: ${def.time} s. Nagroda za pierwszą próbę: 60🥚 i 100 XP.`);
  partySay(2, `PRÓBA MOCY ${profile.name.toUpperCase()}! ROZUMIEM ZASADY I PANIKUJĘ ZGODNIE Z NIMI!`);
  updateHud(true);
  return true;
}
function finishBrainrotTrial(success) {
  const v = ensureV8(), run = v.trialRun;
  if (!run) return false;
  const profile = CHARACTER_PROFILES[run.id];
  if (run.kind === "defeat") zone().enemies = zone().enemies.filter((e) => !(e.trialId === run.id && e.alive));
  v.trialRun = null;
  miniBanner("");
  if (success) {
    const first = !v.trials[run.id];
    v.trials[run.id] = (v.trials[run.id] || 0) + 1;
    const eggs = first ? 60 : 20;
    state.eggs += eggs; state.eggsTotal += eggs;
    gainXp(first ? 100 : 30, "Próba Mocy");
    if (first) { addTrophy(`🏅 Próba Mocy: ${profile.name}`); unlockAchievement("powerTrial"); }
    toast(`🏅 Próba Mocy ukończona: ${profile.name}. +${eggs}🥚. „${profile.catchphrase}”`);
    fanfare(); burst(state.player.x, state.player.y - 90, "#ffd23f", 34);
  } else {
    toast(`🏅 Próba Mocy ${profile.name} nie wyszła tym razem. Porozmawiaj z sojusznikiem i spróbuj jeszcze raz — północ poczeka, bo musi.`);
  }
  updateHud(true); saveGame(true);
  return success;
}
function updateBrainrotTrial(dt) {
  const v = ensureV8(), run = v.trialRun;
  if (!run) return;
  if (run.zoneId !== state.zoneId) { finishBrainrotTrial(false); return; }
  run.t -= dt;
  if (run.kind === "collect") {
    for (const t of run.targets) {
      if (!t.taken && Math.hypot(state.player.x - t.x, state.player.y - t.y) < 72) {
        t.taken = true; run.progress++;
        burst(t.x, t.y - 35, "#ffd23f", 14); beep(880 + run.progress * 70, .1, "triangle", .045);
      }
    }
  }
  const def = TRIAL_DEFS[run.id];
  miniBanner(`🏅 Próba Mocy ${CHARACTER_PROFILES[run.id].name}: ${run.progress}/${run.total} ${def.label} · ${Math.ceil(Math.max(0, run.t))} s`);
  if (run.progress >= run.total) finishBrainrotTrial(true);
  else if (run.t <= 0) finishBrainrotTrial(false);
}
function triggerSahur() {
  const v = ensureV8(), p = state.player;
  v.sahurActiveT = 30; v.sahurCollected = 0; v.sahurCount++;
  state.v6.team.energy = clamp(state.v6.team.energy + 28, 0, 100);
  state.v6.team.hunger = clamp(state.v6.team.hunger + 18, 0, 100);
  state.care.energy = clamp(state.care.energy + 22, 0, 100);
  state.v6.buffT = Math.max(state.v6.buffT, 12);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU;
    zone().pickups.push(PK("sahurGrain", clamp(p.x + Math.cos(a) * (230 + (i % 3) * 130), 150, ZW - 150),
      clamp(p.y + Math.sin(a) * 190, 350, ZH - 90)));
  }
  bigBanner("🌅 GODZINA SAHUR 🌅", 2.4);
  toast("🪵 Tung Tung budzi drużynę przed świtem: zbierz 5 ziaren sahur w 30 s. Energia i szybkość rosną — nikt nie zasypia na ratowanie północy!");
  partySay(1, "Spokojnie. Sahur to posiłek przed świtem. Jemy, budzimy się i idziemy dalej.");
  [110, 110, 110, 82].forEach((f, i) => setTimeout(() => beep(f, .24, "sine", .07), i * 210));
  updateHud(true);
  return true;
}
function updateSahur(dt) {
  const v = ensureV8();
  if (v.sahurActiveT > 0) {
    v.sahurActiveT -= dt;
    miniBanner(`🌅 Godzina Sahur: ziarno ${v.sahurCollected}/5 · ${Math.ceil(Math.max(0, v.sahurActiveT))} s`);
    if (v.sahurActiveT <= 0) {
      miniBanner("");
      if (v.sahurCollected < 5) toast("🌅 Godzina Sahur minęła. Tung Tung: „TUNG. Następnym razem wstawajcie szybciej, drużyno.”");
      v.sahurT = 150;
    }
    return;
  }
  if (brainrotState("tungtung").state !== "ally") {
    if (!v.sahurHintShown && brainrotState("tungtung").state !== "unknown") {
      v.sahurHintShown = true;
      toast("🪵 Godzina Sahur odblokuje się po sojuszu z Tung Tung Tung Sahurem w Lesie Skrótów.");
    }
    return;
  }
  v.sahurT -= dt;
  if (v.sahurT <= 0) triggerSahur();
}
function updateV8(dt) {
  const v = ensureV8();
  v.allyPowerCd = Math.max(0, v.allyPowerCd - dt);
  updateHazards(dt);
  updateBrainrotTrial(dt);
  updateSahur(dt);
}
function drawV8Hazards(time, visible) {
  const v = ensureV8();
  for (const h of v.hazards) {
    if (!visible(h.x, h.y)) continue;
    ctx.save();
    if (h.kind === "bomb") {
      const pulse = 1 + Math.sin(time / 90) * .08;
      ctx.strokeStyle = h.friendly ? "rgba(159,232,112,.95)" : "rgba(255,93,143,.95)";
      ctx.fillStyle = h.friendly ? "rgba(159,232,112,.16)" : "rgba(255,93,143,.18)";
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(h.x, h.y, h.r * pulse, h.r * .42 * pulse, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(h.x - h.r * .55, h.y); ctx.lineTo(h.x + h.r * .55, h.y);
      ctx.moveTo(h.x, h.y - h.r * .3); ctx.lineTo(h.x, h.y + h.r * .3); ctx.stroke();
      ctx.font = "34px serif"; ctx.textAlign = "center"; ctx.fillText("🥚", h.x, h.y - 70 - Math.max(0, h.delay) * 55);
    } else if (h.kind === "roots") {
      ctx.strokeStyle = "rgba(127,176,105,.9)"; ctx.fillStyle = "rgba(70,110,55,.18)"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.ellipse(h.x, h.y, h.r, h.r * .42, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 4;
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * TAU + Math.sin(time / 500 + i) * .08;
        const grow = h.delay > 0 ? .35 : 1;
        ctx.beginPath(); ctx.moveTo(h.x, h.y);
        ctx.quadraticCurveTo(h.x + Math.cos(a) * h.r * .55, h.y + Math.sin(a) * h.r * .22 - 18,
          h.x + Math.cos(a) * h.r * grow, h.y + Math.sin(a) * h.r * .42 * grow - (h.delay > 0 ? 0 : 26));
        ctx.stroke();
      }
    } else if (h.kind === "vortex") {
      ctx.strokeStyle = h.friendly ? "rgba(246,193,119,.9)" : "rgba(255,150,190,.9)";
      ctx.lineWidth = 5;
      for (let arm = 0; arm < 3; arm++) {
        ctx.beginPath();
        for (let i = 0; i <= 24; i++) {
          const t = i / 24, a = arm * TAU / 3 + t * 4.6 + time / 180;
          const rr = 18 + t * h.r;
          const x = h.x + Math.cos(a) * rr, y = h.y - 35 + Math.sin(a) * rr * .38;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.font = "30px serif"; ctx.textAlign = "center"; ctx.fillText("☕", h.x, h.y - 42);
    } else if (h.kind === "ringWave") {
      ctx.strokeStyle = h.color || "#ffd23f"; ctx.globalAlpha = clamp(1 - h.r / h.maxR, .15, .9); ctx.lineWidth = 9;
      ctx.beginPath(); ctx.ellipse(h.x, h.y - 28, h.r, h.r * .42, 0, 0, TAU); ctx.stroke();
      ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(h.x, h.y - 28, Math.max(8, h.r - 24), Math.max(4, (h.r - 24) * .42), 0, 0, TAU); ctx.stroke();
    } else if (h.kind === "slash") {
      ctx.strokeStyle = "rgba(232,220,200,.95)"; ctx.lineWidth = 8; ctx.lineCap = "round";
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath(); ctx.arc(h.x, h.y, h.r * (.55 + Math.abs(i) * .18), i * .55 - .8, i * .55 + .8); ctx.stroke();
      }
    } else if (h.kind === "cone") {
      ctx.fillStyle = h.effect === "cold" ? "rgba(174,231,255,.24)" : h.effect === "gust" ? "rgba(207,227,255,.22)" : "rgba(255,179,92,.24)";
      ctx.strokeStyle = h.color || "#ffd23f"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(h.x, h.y);
      ctx.ellipse(h.x, h.y, h.r, h.r * .62, 0, h.angle - .62, h.angle + .62);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
  const run = v.trialRun;
  if (run && run.kind === "collect") {
    const def = TRIAL_DEFS[run.id];
    for (const t of run.targets) {
      if (t.taken || !visible(t.x, t.y)) continue;
      const pulse = 1 + Math.sin(time / 220 + t.phase) * .14;
      ctx.strokeStyle = "rgba(255,210,63,.92)"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(t.x, t.y + 8, 52 * pulse, 18 * pulse, 0, 0, TAU); ctx.stroke();
      ctx.font = "42px serif"; ctx.textAlign = "center";
      ctx.fillText(def.icon, t.x, t.y - 28 + Math.sin(time / 300 + t.phase) * 7);
    }
  }
}
function codexStatus(id) {
  if (ACT2_CHARS[id]) {
    const st = act2CharState(id);
    return { unknown: "❓ nieznany", ally: "💛 sojusznik", defeated: "⚔️ pokonany", offended: "😤 obrażony" }[st.state]
      + (st.seal ? " · 🧂 Składnik Legend" : "");
  }
  if (BRAINROT[id]) {
    const st = brainrotState(id);
    return { unknown: "❓ nieznany", ally: "💛 sojusznik", defeated: "⚔️ pokonany", offended: "😤 obrażony" }[st.state]
      + (st.fragment ? " · 🌀 Fragment Skrótu" : "") + (ensureV8().trials[id] ? ` · 🏅 Próba x${ensureV8().trials[id]}` : "");
  }
  if (id === "indyk") return state.hasSeed || state.questIdx >= 9 ? "⚔️ pokonany · czeka na przebaczenie" : "🦃 boss Pierogowego Księżyca";
  if (id === "ges") return state.questIdx >= 7 ? "💛 sojuszniczka po wyznaniu" : "🪿 kontrolerka supermarketu";
  if (id === "krolowa") return state.v6.bossesDefeated.queenGoose ? "⚔️ pokonana · abdykowała" : "👑 boss Jeziora Kaczek";
  if (id === "tramwaj") return state.v6.bossesDefeated.tramGhost ? "⚔️ pokonany · odjechał w pokoju" : "👻 boss peronu duchów";
  return "";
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
  {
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
/* ===== Żyjące poziomy: animowane tło zamiast fototapety ===== */
function drawAnimatedBackground(time) {
  const bg = images[zone().bg];
  if (!imgReady(bg)) return;
  const t = time / 1000;
  // paralaksa: tło przesuwa się wolniej niż świat + powolny oddech kamery
  const px = cam.x * .08 + Math.sin(t * .07) * 14;
  const py = cam.y * .05 + Math.cos(t * .05) * 7;
  const zoom = 1.06 + Math.sin(t * .09) * .012;
  const w = ZW * zoom, h = 640 * zoom;
  ctx.drawImage(bg, -px - (w - ZW) / 2, -py - 12, w, h);
  // płynące światło po tle
  const lg = ctx.createLinearGradient(Math.sin(t * .13) * 500, 0, 1400 + Math.sin(t * .13) * 500, 620);
  lg.addColorStop(0, "rgba(255,220,150,0)"); lg.addColorStop(.5, "rgba(255,220,150,.07)"); lg.addColorStop(1, "rgba(255,220,150,0)");
  ctx.fillStyle = lg; ctx.fillRect(cam.x - 60, cam.y - 60, view.w + 120, 700);
}
function drawZoneLife(time) {
  const t = time / 1000, id = state.zoneId;
  if (zone().act === 2) drawAct2ZoneLife(time);
  const R = (seed) => { const v = Math.sin(seed * 127.1) * 43758.5453; return v - Math.floor(v); };
  // chmury / mgła dryfująca (strefy zewnętrzne)
  if (!["catacombs","basilica","market","train","deep","kitchen"].includes(id)) {
    ctx.fillStyle = "rgba(255,255,255,.10)";
    for (let i = 0; i < 7; i++) {
      const cx = ((R(i + 3) * 2600 + t * (9 + i * 3)) % 2800) - 200;
      const cy = 46 + R(i + 9) * 150;
      ctx.beginPath(); ctx.ellipse(cx, cy, 150 + R(i) * 130, 24 + R(i + 5) * 16, 0, 0, TAU); ctx.fill();
    }
  }
  // ptaki
  if (["farm","forest","village","lake","gardens","square"].includes(id)) {
    ctx.strokeStyle = "rgba(20,26,48,.65)"; ctx.lineWidth = 2.4; ctx.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      const bx = ((R(i + 21) * 2600 + t * (34 + i * 7)) % 2700) - 150;
      const by = 90 + R(i + 31) * 170 + Math.sin(t * 1.4 + i * 2) * 12;
      const flap = Math.sin(t * 9 + i * 1.7) * 6;
      ctx.beginPath();
      ctx.moveTo(bx - 11, by - flap); ctx.quadraticCurveTo(bx - 4, by + 3, bx, by);
      ctx.quadraticCurveTo(bx + 4, by + 3, bx + 11, by - flap); ctx.stroke();
    }
  }
  if (id === "forest" || id === "gardens" || id === "village") {
    // promienie światła przez korony + spadające liście
    for (let i = 0; i < 5; i++) {
      const lx = 260 + i * 460 + Math.sin(t * .24 + i * 1.8) * 70;
      const grad = ctx.createLinearGradient(lx, 0, lx + 190, 640);
      grad.addColorStop(0, "rgba(255,240,170,.13)"); grad.addColorStop(1, "rgba(255,240,170,0)");
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx + 95, 0); ctx.lineTo(lx + 300, 640); ctx.lineTo(lx + 130, 640); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = "rgba(140,220,110,.75)";
    for (let i = 0; i < 26; i++) {
      const lx = (R(i + 41) * ZW + Math.sin(t * .8 + i) * 46 + t * 13) % ZW;
      const ly = ((R(i + 51) * 760 + t * (17 + R(i) * 15)) % 820) + 60;
      ctx.save(); ctx.translate(lx, ly); ctx.rotate(t * 1.6 + i);
      ctx.beginPath(); ctx.ellipse(0, 0, 6, 2.8, 0, 0, TAU); ctx.fill(); ctx.restore();
    }
  }
  if (id === "moon") {
    // migoczące gwiazdy + pył pierogowy
    for (let i = 0; i < 90; i++) {
      const sx = R(i + 61) * ZW, sy = R(i + 71) * 430;
      ctx.fillStyle = `rgba(255,255,240,${.25 + .65 * Math.abs(Math.sin(t * 1.7 + i * 2.3))})`;
      ctx.beginPath(); ctx.arc(sx, sy, 1 + R(i) * 1.8, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = "rgba(255,230,180,.5)";
    for (let i = 0; i < 30; i++) {
      const dx = (R(i + 81) * ZW + t * 11) % ZW, dy = 480 + ((R(i + 91) * 520 + Math.sin(t + i) * 22) % 560);
      ctx.beginPath(); ctx.arc(dx, dy, 2.2, 0, TAU); ctx.fill();
    }
  }
  if (id === "lake" || id === "gardens") {
    // falująca woda / fontanna: migoczące refleksy
    ctx.strokeStyle = "rgba(180,235,255,.4)"; ctx.lineWidth = 2.4; ctx.lineCap = "round";
    for (let i = 0; i < 42; i++) {
      const wx = (R(i + 101) * ZW + Math.sin(t * .9 + i * 2.1) * 26);
      const wy = 600 + R(i + 111) * 430;
      const len = 22 + R(i) * 48, ph = Math.sin(t * 2.2 + i * 1.9);
      ctx.globalAlpha = .25 + .5 * Math.abs(ph);
      ctx.beginPath(); ctx.moveTo(wx - len / 2, wy + ph * 2); ctx.lineTo(wx + len / 2, wy - ph * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  if (id === "basilica" || id === "catacombs") {
    // migotanie świec i smugi światła
    for (let i = 0; i < 46; i++) {
      const fx = 120 + R(i + 121) * (ZW - 240), fy = 430 + R(i + 131) * 480;
      const fl = .6 + .4 * Math.sin(t * 7 + i * 3.7) * Math.sin(t * 3.1 + i);
      const rg = ctx.createRadialGradient(fx, fy, 0, fx, fy, 34 * fl);
      rg.addColorStop(0, "rgba(255,190,90,.5)"); rg.addColorStop(1, "rgba(255,190,90,0)");
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(fx, fy, 34 * fl, 0, TAU); ctx.fill();
      ctx.fillStyle = "rgba(255,225,160,.95)";
      ctx.beginPath(); ctx.ellipse(fx, fy, 2.6, 5.5 * fl, Math.sin(t * 5 + i) * .16, 0, TAU); ctx.fill();
    }
  }
  if (id === "train" || id === "depot") {
    // para i migoczące światła okien / latarń
    for (let i = 0; i < 22; i++) {
      const u = (t * .07 + R(i + 141)) % 1;
      const sx = 240 + R(i + 151) * 1900 + u * 190, sy = 330 - u * 210;
      ctx.fillStyle = `rgba(235,242,250,${.20 * (1 - u)})`;
      ctx.beginPath(); ctx.arc(sx, sy, 16 + u * 58, 0, TAU); ctx.fill();
    }
    for (let i = 0; i < 16; i++) {
      const lx = 160 + i * 142, ly = 252 + Math.sin(i * 2.4) * 8;
      ctx.fillStyle = `rgba(255,214,120,${.35 + .3 * Math.sin(t * 2.6 + i * 1.8)})`;
      ctx.beginPath(); ctx.arc(lx, ly, 7, 0, TAU); ctx.fill();
    }
  }
  if (id === "market") {
    // neonowe migotanie i unoszący się kurz w świetle
    for (let i = 0; i < 12; i++) {
      const nx = 200 + i * 185, ny = 190 + R(i + 161) * 130;
      const on = Math.sin(t * 6 + i * 4.2) > -.75;
      ctx.fillStyle = on ? `hsla(${(i * 47 + t * 22) % 360},95%,68%,.4)` : "rgba(120,120,140,.16)";
      ctx.beginPath(); ctx.ellipse(nx, ny, 58, 13, 0, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = "rgba(255,240,200,.45)";
    for (let i = 0; i < 34; i++) {
      const dx = (R(i + 171) * ZW + Math.sin(t * .6 + i) * 30), dy = 240 + ((R(i + 181) * 640 + t * 9) % 700);
      ctx.beginPath(); ctx.arc(dx, dy, 1.8, 0, TAU); ctx.fill();
    }
  }
  if (id === "farm" || id === "village" || id === "square") {
    // dym z kominów / kadzidło, girlandy świateł
    for (let i = 0; i < 18; i++) {
      const u = (t * .09 + R(i + 191)) % 1;
      const sx = 330 + (i % 3) * 760 + Math.sin(u * 7 + i) * 22 + u * 60, sy = 300 - u * 230;
      ctx.fillStyle = `rgba(240,240,245,${.16 * (1 - u)})`;
      ctx.beginPath(); ctx.arc(sx, sy, 13 + u * 44, 0, TAU); ctx.fill();
    }
    for (let i = 0; i < 40; i++) {
      const gx = 90 + i * 58, gy = 300 + Math.sin(i * .62) * 34 + Math.sin(t * 2 + i) * 2;
      ctx.fillStyle = `hsla(${(i * 36 + t * 30) % 360},95%,70%,${.5 + .4 * Math.sin(t * 3 + i * 1.6)})`;
      ctx.beginPath(); ctx.arc(gx, gy, 4.4, 0, TAU); ctx.fill();
    }
  }
  // świetliki / iskry magii w każdej strefie
  ctx.fillStyle = "rgba(255,226,140,.8)";
  for (let i = 0; i < 20; i++) {
    const fx = (R(i + 201) * ZW + Math.sin(t * .7 + i * 2.4) * 60);
    const fy = 420 + R(i + 211) * 520 + Math.cos(t * .9 + i * 1.8) * 26;
    ctx.globalAlpha = .2 + .65 * Math.abs(Math.sin(t * 1.9 + i * 2.7));
    ctx.beginPath(); ctx.arc(fx, fy, 2.3, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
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
  drawAnimatedBackground(time);
  ctx.drawImage(staticCanvas, 0, 0);
  drawZoneLife(time);
  const vx0 = cam.x - 220, vx1 = cam.x + view.w + 220, vy0 = cam.y - 260, vy1 = cam.y + view.h + 160;
  const visible = (x, y) => x > vx0 && x < vx1 && y > vy0 && y < vy1;

  // Znacznik celu zadania
  const q = quest();
  const qt = effectiveQuestTarget();
  if (q.zone === state.zoneId && state.mode !== "win") {
    const pulse = 1 + Math.sin(time / 260) * .16;
    ctx.strokeStyle = "rgba(255,210,63,.9)"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(qt.x, qt.y + 8, 54 * pulse, 18 * pulse, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = "#ffd23f"; ctx.font = "900 34px system-ui"; ctx.textAlign = "center";
    ctx.fillText("▼", qt.x, qt.y - 118 + Math.sin(time / 300) * 8);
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
    else if (pk.kind === "sahurGrain") { ctx.font = `${38 * s}px serif`; ctx.textAlign = "center"; ctx.fillText("🌾", pk.x, pk.y + bob); }
    else if (ITEM_DEFS[pk.kind]) { ctx.font = `${34 * s}px serif`; ctx.textAlign = "center"; ctx.fillText(ITEM_DEFS[pk.kind].icon, pk.x, pk.y + bob); }
    else if (pk.kind === "ticketItem") { ctx.font = `${36 * s}px serif`; ctx.textAlign = "center"; ctx.fillText("🎟️", pk.x, pk.y + bob); }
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

  drawV6World(time, visible);
  drawAct2LevelGround(time, visible);
  drawBrainrotAllies(time, visible);
  drawV8Hazards(time, visible);
  for (const d of drawables) {
    const o = d.o, s = depthScale(d.y);
    if (d.kind === "prop") {
      if (o.emoji) {
        drawShadow(o.x, o.y + 8, 44 * s);
        const flick = o.emoji === "🔥" ? Math.sin(time / 120) * 5 : Math.sin(time / 600) * 3;
        ctx.font = `${76 * s + flick}px serif`; ctx.textAlign = "center";
        ctx.fillText(o.emoji, o.x, o.y + flick * .4);
        label(o.x, o.y - 92 * s, o.label);
        continue;
      }
      drawShadow(o.x, o.y + 8, o.w * .34 * s);
      const glow = o.img === "portal" ? .92 + Math.sin(time / 380) * .08 : 1;
      drawSprite(images[o.img], o.x, o.y + 16, o.w * s * glow, 1);
    } else if (d.kind === "npc") {
      let bob = o.moving ? Math.abs(Math.sin(o.phase * 2.6)) * -6 : Math.sin(time / 520 + o.phase) * 2.4;
      let tilt = o.moving ? Math.sin(o.phase * 2.6) * .055 : Math.sin(time / 900 + o.phase) * .02;
      let scaleX = 1, scaleY = 1, alpha = o.alpha ?? 1, flyY = 0;
      if (o.id === "tungtung") { bob = Math.abs(Math.sin(o.phase * 3)) * -4; tilt = Math.round(Math.sin(o.phase * 3)) * .055; }
      else if (o.id === "tralalero") { bob = Math.abs(Math.sin(o.phase * 2.2)) * -22; tilt = Math.sin(o.phase * 2.2) * .1 * (o.facing || 1); }
      else if (o.id === "ballerina") { bob = Math.abs(Math.sin(o.phase * 2)) * -10; tilt = Math.sin(o.phase * 2) * .16; scaleX = .72 + Math.abs(Math.cos(o.phase * 2)) * .38; }
      else if (o.id === "cappuccino") { bob = Math.sin(time / 700 + o.phase) * 1.5; tilt = -.05 * (o.facing || 1); }
      else if (o.id === "patapim") { bob = Math.sin(time / 1100 + o.phase) * 2; tilt = Math.sin(time / 1300 + o.phase) * .045; scaleY = 1 + Math.sin(time / 1100) * .018; }
      else if (o.id === "bombardiro") { flyY = o.flyY || -118; bob = Math.sin(time / 260 + o.phase) * 5; tilt = Math.sin(time / 520 + o.phase) * .08; }
      else if (o.id === "ges") { bob = Math.abs(Math.sin(o.phase * 2.4)) * -5; tilt = Math.sin(o.phase * 2.4) * .07; }
      else if (o.id === "indykDuch" || o.id === "indykPokonany") { tilt = Math.sin(time / 800 + o.phase) * .035; scaleX = 1.05; }
      drawShadow(o.x, o.y + 6, (o.id === "bombardiro" ? 58 : 34) * s * (1 + bob / 60));
      if (o.id === "indykDuch" || o.id === "indykPokonany") {
        ctx.strokeStyle = "rgba(255,179,92,.75)"; ctx.lineWidth = 4 * s;
        for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(o.x, o.y - 58 * s); ctx.lineTo(o.x + i * 24 * s, o.y - (142 - Math.abs(i) * 12) * s); ctx.stroke(); }
      }
      if (o.id === "patapim") {
        ctx.fillStyle = "rgba(174,231,255,.13)"; ctx.beginPath(); ctx.ellipse(o.x, o.y - 42 * s, 92 * s, 30 * s, 0, 0, TAU); ctx.fill();
      }
      if (o.img && imgReady(images[o.img])) drawSpriteEx(images[o.img], o.x, o.y + bob + flyY, (o.id === "indykDuch" || o.id === "indykPokonany" || BRAINROT[o.id] || ACT2_CHARS[o.id] ? 190 : 128) * s, o.facing || 1, alpha, tilt, scaleX, scaleY);
      else if (o.emoji) { ctx.globalAlpha = alpha; ctx.font = `${92 * s}px serif`; ctx.textAlign = "center"; ctx.fillText(o.emoji, o.x, o.y - 36 + bob + flyY); ctx.globalAlpha = 1; }
      ctx.font = `${25 * s}px serif`; ctx.textAlign = "center";
      if (o.id === "tungtung") ctx.fillText("🎵", o.x + 58 * s, o.y - 150 * s + Math.sin(time / 240) * 6);
      else if (o.id === "tralalero") ctx.fillText("🎶", o.x + 58 * s, o.y - 165 * s + Math.sin(time / 210) * 7);
      else if (o.id === "ballerina") ctx.fillText("✨", o.x + Math.cos(time / 260) * 58 * s, o.y - 128 * s + Math.sin(time / 260) * 18);
      else if (o.id === "cappuccino") ctx.fillText("☕", o.x - 54 * s, o.y - 142 * s);
      else if (o.id === "patapim") ctx.fillText("🍃", o.x + Math.sin(time / 700) * 58 * s, o.y - 158 * s + Math.cos(time / 900) * 10);
      else if (o.id === "bombardiro") {
        ctx.save(); ctx.translate(o.x, o.y + flyY - 132 * s); ctx.rotate(time / 45);
        ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 4 * s;
        ctx.beginPath(); ctx.moveTo(-42 * s, 0); ctx.lineTo(42 * s, 0); ctx.moveTo(0, -12 * s); ctx.lineTo(0, 12 * s); ctx.stroke(); ctx.restore();
      } else if (o.id === "ges") ctx.fillText("🎟️", o.x + 48 * s, o.y - 128 * s + Math.sin(time / 300) * 4);
      if (o.id === "indykPokonany") {
        ctx.font = `${26 * s}px serif`; ctx.textAlign = "center";
        for (let i = 0; i < 3; i++) {
          const a = time / 420 + i * TAU / 3;
          ctx.fillText("⭐", o.x + Math.cos(a) * 44 * s, o.y - 178 * s + Math.sin(a) * 10);
        }
      }
      label(o.x, o.y + flyY - 148 * s, o.name);
      if (o.speechT > 0 && o.speech) speechBubble(o.x, o.y + flyY - 168 * s, o.speech);
    } else if (d.kind === "enemy") {
      drawShadow(o.x, o.y + 6, (o.kind === "indyk" ? 74 : 42) * s);
      const h = (o.bossId ? 255 : o.kind === "indyk" ? 215 : o.kind === "ges" ? 132 : 112) * s;
      const dancing = state.overdrive.t > 0;
      const peck = o.peckT < 0 ? Math.sin((o.peckT + .7) / .7 * Math.PI) : 0; // dziobanie
      const telegraph = o.telegraphT > 0;
      const charging = o.chargeT > 0;
      let wob = dancing ? Math.abs(Math.sin(o.phase * 1.8)) * -16 : Math.sin(o.phase) * 4 - peck * 6;
      let flyY = o.act2Fly || 0, scaleX = telegraph ? 1.06 : 1;
      if (o.brainrotId === "tungtung") wob = Math.abs(Math.sin(o.phase * 2.4)) * -5;
      else if (o.brainrotId === "tralalero") wob = Math.abs(Math.sin(o.phase * 2.1)) * -24;
      else if (o.brainrotId === "ballerina") { wob = Math.abs(Math.sin(o.phase * 2.4)) * -12; scaleX = .7 + Math.abs(Math.cos(o.phase * 2.4)) * .42; }
      else if (o.brainrotId === "patapim") wob = Math.sin(o.phase * .55) * 3;
      else if (o.brainrotId === "bombardiro") { flyY = -112 + Math.sin(time / 280 + o.phase) * 16; wob = Math.sin(time / 240 + o.phase) * 5; }
      else if (o.bossId === "tramGhost") { flyY = -34 + Math.sin(time / 420 + o.phase) * 10; }
      else if (o.bossId === "queenGoose") wob = Math.abs(Math.sin(o.phase * 1.7)) * -9;
      let rot = dancing ? Math.sin(o.phase * 1.8) * .22
        : o.hurt > 0 ? Math.sin(time / 36) * .3 // trzepot po trafieniu
        : telegraph ? -.16 * (o.facing || 1) // wyciągnięta szyja przed szarżą
        : charging ? .2 * (o.facing || 1)
        : peck * .34 * (o.facing || 1);
      if (o.brainrotId === "ballerina") rot += Math.sin(o.phase * 2.4) * .18;
      if (o.brainrotId === "tungtung") rot += Math.round(Math.sin(o.phase * 2.4)) * .05;
      if (o.brainrotId === "bombardiro") rot += Math.sin(time / 520 + o.phase) * .08;
      if (o.powerT > 0) rot += Math.sin(time / 70) * .045;
      if (o.act2Rot) rot += o.act2Rot;
      let stretchY = telegraph ? 1.14 : 1 - peck * .12;
      /* 8.3: charakterystyczne ruchy walki Rady (telegraph -> ruch) + machanie skrzydłami drobiu.
         powerT = zapowiedź mocy, powerDashT = wypad; animacja tylko wizualna, balans bez zmian. */
      const pDist = Math.hypot(state.player.x - o.x, state.player.y - o.y);
      const aggressive = !dancing && o.stunT <= 0 && (o.powerT > 0 || o.powerDashT > 0 || charging || telegraph || pDist < 430);
      let wingFlap = 0;
      if (o.brainrotId && aggressive) {
        const wind = o.powerT > 0 ? 1 - clamp(o.powerT / .85, 0, 1) : 0; // 0->1 w trakcie zapowiedzi
        if (o.brainrotId === "tungtung") { // zamach kijem: odchył, potem stuknięcie w ziemię
          rot += (o.facing || 1) * (wind < .7 ? -wind * .38 : .34 - (wind - .7) * 1.1);
          wob += wind > .7 ? Math.sin((wind - .7) / .3 * Math.PI) * 10 : -wind * 8;
          scaleX *= 1 + wind * .08;
        } else if (o.brainrotId === "tralalero") { // podskoki w trampkach + wypad z gryzieniem
          wob -= Math.abs(Math.sin(o.phase * 3.4)) * (o.powerDashT > 0 ? 34 : 20);
          rot += (o.facing || 1) * (o.powerDashT > 0 ? .3 : Math.sin(o.phase * 3.4) * .1);
          scaleX *= o.powerDashT > 0 ? 1.18 : 1;
        } else if (o.brainrotId === "ballerina") { // pirouette: pełny obrót, tutu/espresso wiruje
          const spin = o.powerT > 0 ? o.phase * 9 : o.phase * 4.2;
          scaleX = .25 + Math.abs(Math.cos(spin)) * .95;
          rot += Math.sin(spin) * .22; wob -= Math.abs(Math.sin(spin)) * 14;
          if (Math.random() < .3) burst(o.x + Math.cos(spin) * 52 * s, o.y - 70 * s, "#f6c177", 1);
        } else if (o.brainrotId === "cappuccino") { // dash/teleport: pochylenie, smuga, cięcie katan
          rot += (o.facing || 1) * (o.powerT > 0 ? -.3 * wind : .42);
          scaleX *= 1.22; stretchY *= .88;
          if (Math.random() < .45) burst(o.x - (o.facing || 1) * 46 * s, o.y - 80 * s, "#e8dcc8", 1);
        } else if (o.brainrotId === "patapim") { // drżenie, korzenie, zimna mgła
          rot += Math.sin(time / 46) * .035 * (1 + wind * 2);
          scaleX *= 1 + Math.sin(time / 300) * .05 + wind * .1; stretchY *= 1 + wind * .12;
          if (Math.random() < .3) burst(o.x + (Math.random() - .5) * 130 * s, o.y - 26 * s, "#cfe8ff", 1);
        } else if (ACT2_CHARS[o.brainrotId]) { // charakterystyczny ruch Strażnika Smaku
          const ph = o.phase * 2.6;
          if (o.brainrotId === "chimpanzini") { wob = Math.abs(Math.sin(ph)) * -26; rot += Math.sin(ph) * .14; }
          else if (o.brainrotId === "lirili") { wob = Math.sin(ph * .5) * 3; stretchY = 1 + Math.sin(ph * .5) * .03; }
          else if (o.brainrotId === "rhino") { wob = Math.abs(Math.sin(ph)) * -10; rot += Math.sin(ph) * .06; }
          else if (o.brainrotId === "orangutini") { wob = Math.sin(ph * .8) * -14; rot += Math.sin(ph * .8) * .1; }
          else if (o.brainrotId === "blueberrinni") { wob = Math.sin(ph * .7) * -12; scaleX = 1 + Math.sin(ph * .7) * .08; }
          else if (o.brainrotId === "frigo") { wob = Math.abs(Math.sin(ph * .6)) * -6; rot += Math.round(Math.sin(ph * .6)) * .04; }
          else if (o.brainrotId === "giraffa") { wob = Math.sin(ph * .5) * -8; rot += Math.sin(ph * .5) * .05; }
          if (o.powerT > 0) { scaleX *= 1.12; stretchY *= .94; }
        } else if (o.brainrotId === "bombardiro") { // nurkowanie i zrzut jaj-bomb
          const dive = o.powerT > 0 ? Math.sin(wind * Math.PI) : 0;
          flyY += dive * 74; rot += (o.facing || 1) * dive * .34;
          scaleX *= 1 + dive * .14;
          if (wind > .55 && Math.random() < .4) burst(o.x, o.y + flyY - 60 * s, "#ff8a5c", 1);
        }
      } else if (!o.brainrotId && ["kura", "kaczka", "ges", "indyk"].includes(o.kind) && aggressive) {
        // drób bije skrzydłami: szybkie trzepotanie, podskoki, pióra; silniej przy szarży/mocy
        const power = charging || o.powerT > 0 || telegraph ? 1 : .62;
        wingFlap = Math.sin(time / (charging ? 34 : 52) + o.phase * 3) * power;
        scaleX *= 1 + Math.abs(wingFlap) * .34;          // skrzydła rozpostarte na boki
        stretchY *= 1 - Math.abs(wingFlap) * .1;
        wob -= Math.abs(wingFlap) * (o.kind === "indyk" ? 20 : 15); // podskok przy machnięciu
        rot += wingFlap * .16;
        if (Math.random() < .16 * power) featherBurst(o.x + (Math.random() < .5 ? -1 : 1) * 44 * s, o.y - 62 * s, 1);
      }
      const brainImg = o.brainrotId ? images[(BRAINROT[o.brainrotId] || ACT2_CHARS[o.brainrotId] || {}).img] : null;
      const enemyAlpha = (o.alpha ?? 1) * (o.hurt > 0 ? .55 : 1) * (o.bossId === "tramGhost" ? .72 + Math.sin(time / 180) * .18 : 1);
      if ((o.kind === "indyk" && zone().boss === o) || o.bossId === "queenGoose") {
        ctx.strokeStyle = o.bossId ? "rgba(207,227,255,.7)" : "rgba(255,179,92,.75)"; ctx.lineWidth = 4 * s;
        for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(o.x, o.y - 70 * s); ctx.lineTo(o.x + i * 30 * s, o.y - (178 - Math.abs(i) * 14) * s); ctx.stroke(); }
      }
      if (wingFlap !== 0) { // łuki skrzydeł za sprite'em drobiu
        ctx.save(); ctx.strokeStyle = "rgba(255,250,238,.85)"; ctx.lineWidth = 7 * s; ctx.lineCap = "round";
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(o.x + side * 34 * s, o.y + wob - 58 * s, (52 + Math.abs(wingFlap) * 30) * s,
            side > 0 ? -1.9 + wingFlap * .8 : Math.PI + 1.9 - wingFlap * .8,
            side > 0 ? -.4 + wingFlap * .8 : Math.PI + .4 - wingFlap * .8, side < 0);
          ctx.stroke();
        }
        ctx.restore();
      }
      if (brainImg && imgReady(brainImg)) drawSpriteEx(brainImg, o.x, o.y + wob + flyY, 240 * s, o.facing || 1, enemyAlpha, rot, scaleX, stretchY);
      else if (ACT2_ENEMY_DEFS[o.kind]) {
        const def2 = ACT2_ENEMY_DEFS[o.kind];
        ctx.save(); ctx.globalAlpha = enemyAlpha;
        ctx.translate(o.x, o.y + wob + flyY); ctx.rotate(rot); ctx.scale((o.facing < 0 ? -1 : 1) * scaleX, stretchY);
        ctx.font = `${def2.size * s}px serif`; ctx.textAlign = "center";
        ctx.fillText(def2.emoji, 0, -18 * s);
        ctx.restore();
        label(o.x, o.y + flyY - h - 30 * s, def2.name);
      }
      else if (o.brainrotId) { ctx.globalAlpha = enemyAlpha; ctx.font = `${110 * s}px serif`; ctx.textAlign = "center"; ctx.fillText((BRAINROT[o.brainrotId] || ACT2_CHARS[o.brainrotId]).emoji, o.x, o.y - 50 + wob + flyY); ctx.globalAlpha = 1; }
      else drawSpriteEx(images[o.kind], o.x, o.y + wob + flyY, h, o.facing || 1, enemyAlpha, rot, scaleX, stretchY);
      ctx.font = `${26 * s}px serif`; ctx.textAlign = "center";
      if (o.brainrotId === "bombardiro") {
        ctx.save(); ctx.translate(o.x, o.y + flyY - 205 * s); ctx.rotate(time / 42);
        ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 4 * s;
        ctx.beginPath(); ctx.moveTo(-48 * s, 0); ctx.lineTo(48 * s, 0); ctx.stroke(); ctx.restore();
      } else if (o.bossId === "queenGoose") ctx.fillText("👑", o.x, o.y - h - 42 * s);
      else if (o.bossId === "tramGhost") ctx.fillText("🔔", o.x + 58 * s, o.y + flyY - h - 18 * s);
      else if (o.kind === "ges") ctx.fillText("🎟️", o.x + 42 * s, o.y - h - 20 * s);
      if (o.stunT > 0) ctx.fillText("💫", o.x, o.y + flyY - h - 34 * s);
      else if (o.rootT > 0) ctx.fillText("🌿", o.x, o.y - 18 * s);
      else if (o.slowT > 0) ctx.fillText("❄️", o.x, o.y + flyY - h - 30 * s);
      if (o.brainrotName) label(o.x, o.y - 262 * s, o.brainrotName);
      if (telegraph || o.powerT > 0) { ctx.font = "900 38px system-ui"; ctx.textAlign = "center"; ctx.fillStyle = "#ff5d8f"; ctx.fillText("!", o.x, o.y + flyY - h - 34); }
      if (dancing) { ctx.font = "24px serif"; ctx.textAlign = "center"; ctx.fillText("🎵", o.x + 34 * s, o.y - h - 18 + Math.sin(time / 240 + o.phase) * 6); }
      if (o.bossId) label(o.x, o.y - h - 34, o.bossName);
      if (o.maxHp > 1) {
        const w = (o.bossId ? 130 : 76) * s;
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
      if (!drewAnim) {
        if (imgReady(images[hero.img])) drawSpriteEx(images[hero.img], o.x, o.y + bob, 142 * s, o.facing, alpha, tilt, squashX, squashY);
        else { ctx.font = "900 64px system-ui"; ctx.textAlign = "center"; ctx.fillText(["🥒","🧥","💙"][o.hi], o.x, o.y + bob); }
      }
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
  drawAct2LevelFx(time, visible);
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
  drawPortalTransition(time); // 8.4: przejście portalowe na wierzchu
  drawActTransition(time); // 9.0: mapa magicznie zmienia się w archipelag Aktu II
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
  const qt = effectiveQuestTarget();
  const sx = qt.x - cam.x, sy = qt.y - cam.y;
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
    const qt = effectiveQuestTarget();
    mctx.fillText("★", sx(qt.x), sy(qt.y) + 4);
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
  if (state.act === 2) setText("clock", `🍲 Akt II · Składniki ${act2Seals()}/6${state.act2.book ? " · 📖 Księga" : ""}`);
  else { const mins = 18 * 60 + (state.questIdx / (QUESTS.length - 1)) * 360;
  setText("clock", `🕛 ${String(Math.floor(mins / 60) % 24).padStart(2, "0")}:${String(Math.floor(mins % 60)).padStart(2, "0")} · do północy ${fmtTime(Math.max(0, (24 * 60 - mins) * 10))}`); }
  setText("questTitle", quest().title);
  setText("questDesc", quest().desc);
  const q = quest();
  const qt = effectiveQuestTarget();
  setText("questDist", q.zone === state.zoneId
    ? `📍 ${Math.round(Math.hypot(state.player.x - qt.x, state.player.y - qt.y) / 10)} m`
    : `📍 Strefa: ${zoneById(q.zone).short} (mapa M)`);
  setBar("careHunger", state.care.hunger);
  setBar("careHappy", state.care.happy);
  setBar("careEnergy", state.care.energy);
  setText("careBond", "❤️".repeat(bondLevel()) + ` poz. ${bondLevel()}`);
  const careLow = Math.min(state.care.hunger, state.care.happy, state.care.energy);
  setBar("careMiniBar", careLow);
  setText("careMood", careLow < 30 ? "🙀" : careLow < 55 ? "🐱" : "🐈‍⬛");
  setText("careMiniBond", "❤️".repeat(Math.max(1, bondLevel())));
  const lw = document.getElementById("lucyferWidget");
  if (lw && lw.classList) { lw.classList.toggle("alert", careLow < 30); const cm = lw.querySelector(".care-mini"); if (cm) cm.classList.toggle("low", careLow < 55); }
  if (hudCache.questTitleSeen !== quest().title) {
    const first = hudCache.questTitleSeen === undefined;
    hudCache.questTitleSeen = quest().title;
    const qt2 = document.getElementById("questTracker");
    if (!first && qt2 && qt2.classList) { qt2.classList.add("alert"); setTimeout(() => qt2.classList.remove("alert"), 4200); }
  }
  setText("feathers", `🪶 ${state.feathersFound.length}/3`);
  setText("runTimer", `⏱️ ${fmtTime(state.time)}${state.ngPlus ? ` · NG+${state.ngPlus}` : ""}`);
  setBar("overdriveBar", state.overdrive.meter);
  const od = document.querySelector(".overdrive");
  if (od && od.classList) od.classList.toggle("ready", state.overdrive.meter >= 100 || state.overdrive.t > 0);
  setText("fishCount", String(state.fish));
  setText("yarnCount", String(state.yarn));
  setText("ticketCount", String(state.tickets));
  setText("shieldCount", String(state.shield));
  setText("levelInfo", `⭐ Poz. ${state.v6.level} · XP ${state.v6.xp}/${xpForLevel(state.v6.level)}${state.v6.skillPoints ? ` · pkt: ${state.v6.skillPoints}` : ""}`);
  setText("teamInfo", `🍞 ${Math.round(state.v6.team.hunger)}% · 😴 ${Math.round(state.v6.team.energy)}%`);
  const tracked = SIDE_QUESTS.find((q) => q.id === state.v6.trackedSide);
  setText("sideQuestInfo", tracked && state.v6.side[tracked.id] && state.v6.side[tracked.id].stage === "active"
    ? `📓 ${tracked.title}: ${sideProgressText(tracked)}` : "📓 Zadania poboczne: Tab");
  const allyId = nextAllyPowerId();
  const allyBtn = document.getElementById("allyPowerButton");
  if (allyBtn && allyBtn.classList) allyBtn.classList.toggle("ready", !!allyId && ensureV8().allyPowerCd <= 0);
  setText("allyPowerInfo", allyId
    ? `🌀 MOC X: ${CHARACTER_PROFILES[allyId].emoji} ${CHARACTER_PROFILES[allyId].name}${ensureV8().allyPowerCd > 0 ? ` · ${Math.ceil(ensureV8().allyPowerCd)} s` : " · GOTOWA"}`
    : state.act === 2 ? "🍲 MOC SMAKU X: zdobądź sojusznika" : "🌀 MOC RADY X: zdobądź sojusznika");
  if (state.v6.survival) miniBanner(`🌙 Noc w kurniku · fala ${state.v6.survival.wave} · pokonani: ${state.v6.survival.kills} · wynik: ${state.v6.survival.score}`);
  if (force) renderParty();
}
function renderAchievements() {
  $("#achievementsList").innerHTML = "<strong>🏆 Osiągnięcia</strong>" + ACHIEVEMENTS.map(([id, name, desc]) =>
    `<div class="${state.achievements[id] ? "" : "locked"}">${state.achievements[id] ? "✅" : "🔒"} <b>${name}</b> — ${desc}</div>`).join("");
}
const MAP_LABEL_UP = { basilica: true, catacombs: true, square: true, desert: true, kitchen: true };
const MAP_ROUTE = ["farm", "forest", "market", "moon", "train", "catacombs", "square", "basilica"];
const MAP_BRANCHES = [["farm", "village"], ["village", "lake"], ["lake", "depot"], ["depot", "market"], ["gardens", "square"]];
const MAP_ROUTE2 = ["port", "jungle", "desert", "toasttown", "pineapple", "deep", "ark", "kitchen"];
function renderMap() {
  const act2 = state.act === 2;
  const img = document.querySelector(".map-stage > img");
  if (img) img.src = act2 ? "assets/mapa-akt2.jpg" : "assets/mapa-swiata.jpg";
  const title = $("#mapTitle"); if (title) title.textContent = act2 ? "🍲 Mapa Archipelagu Smaków — Akt II" : "🗺️ Mapa Skrótów — Akt I";
  const legend = $("#mapLegend");
  if (legend) legend.textContent = act2
    ? "✦ odblokowana · 🔒 jeszcze śpi · 🧂 Strażnik Smaku spotkany · ❓ Strażnik czeka. Arka Frigo płynie po wodzie między wyspami. Kliknij odblokowaną strefę, aby podróżować skrótem Lucyfera."
    : "✦ odblokowana · 🔒 jeszcze śpi · 🌀 Rada Absurdu spotkana · ❓ Rada Absurdu czeka. Złota linia = trasa fabuły, przerywana = strefy poboczne. Kliknij odblokowaną strefę, aby podróżować skrótem Lucyfera.";
  const sw = $("#mapActSwitch");
  if (sw) { sw.hidden = !(state.finished || state.act2.started || act2Unlocked()); sw.textContent = act2 ? "🌙 Wróć do Aktu I" : "🍲 Przejdź do Aktu II"; }
  const pts = (ids) => ids.map((id) => { const z = zoneById(id); return `${z.map[0]},${z.map[1]}`; }).join(" ");
  $("#mapNodes").innerHTML =
    `<svg class="map-route" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">` +
    (act2 ? "" : MAP_BRANCHES.map(([a, b]) => `<line x1="${zoneById(a).map[0]}" y1="${zoneById(a).map[1]}" x2="${zoneById(b).map[0]}" y2="${zoneById(b).map[1]}" class="branch" />`).join("")) +
    `<polyline points="${pts(act2 ? MAP_ROUTE2 : MAP_ROUTE)}" class="main" /></svg>`;
  for (const z of ZONES.filter((zz) => act2 ? zz.act === 2 : zz.act !== 2)) {
    const b = document.createElement("button");
    const unlocked = state.unlocked.includes(z.id) || portalUnlocked(z.id);
    b.type = "button";
    b.className = "map-node " + (z.id === state.zoneId ? "current" : unlocked ? "unlocked" : "locked");
    b.style.left = z.map[0] + "%"; b.style.top = z.map[1] + "%";
    const brainHere = Object.entries(BRAINROT).filter(([, b]) => b.zone === z.id);
    const act2Here = Object.entries(ACT2_CHARS).filter(([, b]) => b.zone === z.id);
    const brainMark = act2Here.length
      ? (act2Here.some(([id]) => act2CharState(id).state !== "unknown") ? "🧂" : "❓")
      : brainHere.some(([id]) => brainrotState(id).state !== "unknown") ? "🌀" : brainHere.length ? "❓" : "";
    b.innerHTML = `${unlocked ? "✦" : "🔒"}${brainMark}<small class="${MAP_LABEL_UP[z.id] ? "label-up" : ""}">${z.short}</small>`;
    b.title = z.name + (brainHere.length ? ` · Rada Absurdu: ${brainHere.map(([id, b]) => `${b.name} (${brainrotState(id).state})`).join(", ")}` : "")
      + (act2Here.length ? ` · Strażnik Smaku: ${act2Here.map(([id, b]) => `${b.name} (${act2CharState(id).state})`).join(", ")}` : "");
    b.onclick = () => {
      if (!unlocked) { toast("🔒 Strefa jeszcze śpi. Idź za zadaniem."); return; }
      stopMapAnim(); $("#worldMap").hidden = true;
      if (state.mode === "map") state.mode = "playing";
      travelTo(z.id, false);
      unlockAchievement("traveler");
    };
    $("#mapNodes").appendChild(b);
  }
}
/* Muzyka mapy: utwory map1/map2 w silniku muzyki niżej (startMapMusic/stopMapMusic, crossfade). */
function openMap() {
  if (state.act !== 2 && !state.hasMap && state.questIdx < 4) toast("🗺️ Mapa skrótów jest w Lesie. Ale podglądnąć można.");
  renderMap(); $("#worldMap").hidden = false; state.mode = "map"; startMapAnim();
}
function closeMap() { stopMapAnim(); $("#worldMap").hidden = true; if (state.mode === "map") state.mode = "playing"; }


/* ---------- Animowana mapa świata (6.1) ---------- */
const MAP_ANIM = { raf: 0, t0: 0, steam: [], leaves: [] };
// Trasy w procentach malowanej mapy, dopasowane do torów, dróg i rzek
const MAP_TRAIN_ROUTE = [[94.5,19],[92,21.5],[90,24],[88,26.5],[86,29],[84,31],[82,33],[80,35],[78.5,36.5]];
const MAP_ROAD_ROUTE = [[50,47],[52,52],[55,56],[58,58],[62,60],[66,63],[70,66],[73,70]];
const MAP_ROAD_ROUTE2 = [[49,46],[45,52],[41,57],[37,61],[33,64],[28,66]];
const MAP_RIVERS = [
  [[22,6],[23,14],[24,22],[25,30],[24,38]],
  [[38,28],[37,36],[36,44],[34,52],[32,60],[30,68],[28,76],[27,84]],
  [[66,30],[64,38],[62,46],[60,54],[58,62],[57,70],[56,78]],
  [[47,58],[46,66],[44,74],[42,82],[40,90]],
];
function mapCurve(pts, u) {
  // Catmull-Rom przez punkty trasy; u 0..1
  const n = pts.length - 1, f = clamp(u, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), t = f - i;
  const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)];
  const cr = (a, b, c, d) => .5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  const x = cr(p0[0], p1[0], p2[0], p3[0]), y = cr(p0[1], p1[1], p2[1], p3[1]);
  const ahead = mapCurvePoint(pts, Math.min(1, u + .01));
  return { x, y, ang: Math.atan2(ahead.y - y, ahead.x - x) };
}
function mapCurvePoint(pts, u) {
  const n = pts.length - 1, f = clamp(u, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), t = f - i;
  const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)];
  const cr = (a, b, c, d) => .5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  return { x: cr(p0[0], p1[0], p2[0], p3[0]), y: cr(p0[1], p1[1], p2[1], p3[1]) };
}

/* --- Animowana mapa Aktu II: ocean, wodospady, palmy, rzeki,
       Arka płynąca dokładnie po wodzie, chmury, wulkan, latarnia --- */
const MAP2_SHIP_ROUTE = [[19,83],[33,76],[50,71],[63,63],[69,50],[72,43],[80,40],[88,35],[91,29]];
const MAP2_RIVERS = [
  [[17,20],[18,28],[19,36],[19,42]],
  [[27.5,14],[27.5,17],[28,20]],
];
function drawMapAnim2(now, cv, W, H, c, t, reduced) {
  const X = (p) => p / 100 * W, Y = (p) => p / 100 * H, S = W / 860;
  const tt = reduced ? 0 : t;
  const mapImg = document.querySelector(".map-stage > img");
  if (!MAP_ANIM.water2 && mapImg && mapImg.complete && mapImg.naturalWidth && /mapa-akt2/.test(mapImg.src)) {
    try {
      const off = document.createElement("canvas"); off.width = 200; off.height = 125;
      const oc = off.getContext("2d"); oc.drawImage(mapImg, 0, 0, 200, 125);
      const d = oc.getImageData(0, 0, 200, 125).data, pts = [];
      for (let yy = 2; yy < 123; yy += 2) for (let xx = 2; xx < 198; xx += 2) {
        const i = (yy * 200 + xx) * 4, r = d[i], g = d[i + 1], b = d[i + 2];
        if (b > 95 && g > 80 && b > r + 28 && g > r + 12) pts.push([xx / 2, yy / 1.25]);
      }
      if (pts.length > 80) MAP_ANIM.water2 = pts;
    } catch (_) {}
  }
  // Ocean: fale tylko na wodzie (punkty z maski kolorów malowanej mapy)
  const waterPts = MAP_ANIM.water2 || [[24,88],[38,82],[55,76],[66,66],[70,52],[82,42],[92,34],[36,42],[58,34],[88,72],[24,58],[96,58]];
  for (let i = 0; i < 90; i++) {
    const seed = i * 37.7;
    const wp = waterPts[Math.floor(seed * 13.13) % waterPts.length];
    const bx = wp[0], by = wp[1];
    const ph = tt * 1.15 + seed;
    const wx = X(bx) + Math.sin(ph) * 5 * S, wy = Y(by) + Math.cos(ph * .8) * 2.5 * S;
    const len = (10 + (seed % 16)) * S, a = .08 + .11 * (0.5 + 0.5 * Math.sin(ph * 1.7));
    c.strokeStyle = `rgba(200,240,255,${a})`; c.lineWidth = 1.6 * S; c.lineCap = "round";
    c.beginPath(); c.moveTo(wx - len / 2, wy);
    c.quadraticCurveTo(wx, wy - 3.4 * S * Math.sin(ph), wx + len / 2, wy); c.stroke();
  }
  // Rzeki: płynące smugi
  for (const river of MAP2_RIVERS) {
    for (let i = 0; i < 6; i++) {
      const u = ((tt * .05 + i / 6) % 1);
      const p = mapCurve(river, u);
      c.save(); c.translate(X(p.x), Y(p.y)); c.rotate(p.ang);
      c.strokeStyle = `rgba(210,245,255,${.4 * Math.sin(u * Math.PI)})`; c.lineWidth = 2 * S; c.lineCap = "round";
      c.beginPath(); c.moveTo(-7 * S, 0); c.lineTo(7 * S, 0); c.stroke(); c.restore();
    }
  }
  // Palmy/dżungla: kołysze się TYLKO roślinność (maska zieleni jak w Akcie I)
  if (mapImg && mapImg.complete && mapImg.naturalWidth && /mapa-akt2/.test(mapImg.src)) {
    if (!MAP_ANIM.canopy2) {
      const canopies = [
        [11,15,6,7],[20,14,6,7],[27,20,5.5,7],[12,30,6,8],[24,31,6,8],[17,40,5,6],
        [49,16,4.5,5],[42,46,5,6],[52,47,5,6],[46,58,5,6],[72,31,5.5,6.5],[66,28,4,5],
        [10,84,4.5,5],
      ];
      MAP_ANIM.canopy2 = canopies.map(([cx, cy, rx, ry]) => {
        const sx = (cx - rx) / 100 * mapImg.naturalWidth, sy = (cy - ry) / 100 * mapImg.naturalHeight;
        const sw2 = Math.max(2, Math.round(rx * 2 / 100 * mapImg.naturalWidth)), sh2 = Math.max(2, Math.round(ry * 2 / 100 * mapImg.naturalHeight));
        const off = document.createElement("canvas"); off.width = sw2; off.height = sh2;
        const oc = off.getContext("2d");
        oc.drawImage(mapImg, sx, sy, sw2, sh2, 0, 0, sw2, sh2);
        try {
          const data = oc.getImageData(0, 0, sw2, sh2), d = data.data;
          for (let i = 0; i < d.length; i += 4) {
            const r = d[i], g = d[i + 1], b = d[i + 2];
            const veg = g - Math.max(r * .92, b * 1.05);
            let a = clamp((veg - 2) / 34, 0, 1);
            const px = (i / 4) % sw2 / sw2 * 2 - 1, py = Math.floor(i / 4 / sw2) / sh2 * 2 - 1;
            const edge = clamp((1 - Math.sqrt(px * px + py * py)) / .22, 0, 1);
            d[i + 3] = Math.round(255 * a * edge);
          }
          oc.putImageData(data, 0, 0);
        } catch (_) {}
        return { cx, cy, rx, ry, off };
      });
    }
    const gust = .6 + .4 * Math.sin(tt * .23) * Math.sin(tt * .11 + 1.7);
    for (const patch of MAP_ANIM.canopy2) {
      const phase = tt * 1.1 - patch.cx * .15 - patch.cy * .04;
      const swayX = Math.sin(phase) * 3.6 * S * gust;
      const swayY = Math.cos(phase * .85) * 1.3 * S * gust;
      c.save();
      c.translate(X(patch.cx) + swayX, Y(patch.cy) + swayY); c.rotate(Math.sin(phase) * .02 * gust);
      c.globalAlpha = .95;
      c.drawImage(patch.off, -X(patch.rx), -Y(patch.ry), X(patch.rx) * 2, Y(patch.ry) * 2);
      c.restore();
    }
  }
  // Wodospady dżungli: woda spada, piana u podstawy
  const falls = [[19,33,9],[5.5,30,8],[27.5,14,5]];
  for (const [fx, fy, fh] of falls) {
    for (let i = 0; i < 10; i++) {
      const seed = i * 47.3 + fx * 13;
      const u = ((tt * .55 + seed % 1) % 1);
      const wx = X(fx) + Math.sin(seed) * 4.5 * S + u * 1.5 * S;
      const wy = Y(fy + u * fh);
      c.strokeStyle = `rgba(225,248,255,${.55 * Math.sin(u * Math.PI)})`;
      c.lineWidth = 1.7 * S; c.lineCap = "round";
      c.beginPath(); c.moveTo(wx, wy); c.lineTo(wx + .8 * S, wy + (5 + u * 9) * S); c.stroke();
    }
    const foam = .5 + .5 * Math.sin(tt * 3.1 + fx);
    c.fillStyle = `rgba(240,252,255,${.20 + .14 * foam})`;
    c.beginPath(); c.ellipse(X(fx), Y(fy + fh), (7 + 2.5 * foam) * S, 2.6 * S, 0, 0, 7); c.fill();
  }
  // Wulkan: dym i lawa pulsuje
  for (let i = 0; i < 12; i++) {
    const u = (tt * .07 + (i * .37) % 1) % 1;
    c.fillStyle = `rgba(235,235,240,${.26 * (1 - u)})`;
    c.beginPath(); c.arc(X(76) + u * X(7) + Math.sin(u * 6 + i) * 6 * S, Y(13) - u * Y(9), (5 + u * 15) * S, 0, 7); c.fill();
  }
  const lava = .5 + .5 * Math.sin(tt * 2.4);
  c.fillStyle = `rgba(255,110,40,${.35 + .3 * lava})`;
  c.beginPath(); c.ellipse(X(75.6), Y(15.5), 9 * S, 3.4 * S, 0, 0, 7); c.fill();
  // Latarnia Kuchni: obracający się promień światła
  const beamA = tt * .55;
  const bg2 = c.createRadialGradient(X(93), Y(7), 2, X(93), Y(7), 60 * S);
  bg2.addColorStop(0, `rgba(255,230,160,${.5 + .2 * Math.sin(tt * 3)})`); bg2.addColorStop(1, "rgba(255,230,160,0)");
  c.fillStyle = bg2; c.beginPath(); c.arc(X(93), Y(7), 60 * S, 0, 7); c.fill();
  c.save(); c.translate(X(93), Y(7)); c.rotate(beamA);
  const lg = c.createLinearGradient(0, 0, 190 * S, 0);
  lg.addColorStop(0, "rgba(255,236,170,.34)"); lg.addColorStop(1, "rgba(255,236,170,0)");
  c.fillStyle = lg;
  c.beginPath(); c.moveTo(0, 0); c.lineTo(190 * S, -17 * S); c.lineTo(190 * S, 17 * S); c.closePath(); c.fill();
  c.restore();
  // Chmury dryfujące
  c.fillStyle = "rgba(255,255,255,.16)";
  for (let i = 0; i < 7; i++) {
    const cx = (((i * 23.7) % 110) + tt * (1.1 + i * .22)) % 118 - 9;
    const cy = 6 + (i * 13.3) % 82;
    c.beginPath(); c.ellipse(X(cx), Y(cy), (34 + (i % 3) * 16) * S, 9 * S, 0, 0, 7); c.fill();
    c.beginPath(); c.ellipse(X(cx) + 22 * S, Y(cy) + 3 * S, 24 * S, 7 * S, 0, 0, 7); c.fill();
  }
  // Arka Frigo płynie dokładnie po wodzie wyznaczoną trasą morską (tam i z powrotem)
  const cycle = (tt * .016) % 1;
  const su = cycle < .5 ? cycle * 2 : 2 - cycle * 2;
  const back = cycle >= .5;
  const p = mapCurve(MAP2_SHIP_ROUTE, clamp(su, 0, 1));
  const bob = Math.sin(tt * 1.6) * 2.2 * S;
  // kilwater
  c.strokeStyle = "rgba(225,248,255,.5)"; c.lineWidth = 2 * S; c.lineCap = "round";
  for (let i = 1; i <= 4; i++) {
    const wp = mapCurve(MAP2_SHIP_ROUTE, clamp(su + (back ? i * .012 : -i * .012), 0, 1));
    c.globalAlpha = .5 - i * .1;
    c.beginPath(); c.ellipse(X(wp.x), Y(wp.y) + 7 * S, (10 + i * 6) * S, 3 * S, 0, 0, 7); c.stroke();
  }
  c.globalAlpha = 1;
  if (MAP_ANIM.arkImg && MAP_ANIM.arkImg.complete && MAP_ANIM.arkImg.naturalWidth) {
    const img = MAP_ANIM.arkImg;
    const w = 66 * S, h = w * img.naturalHeight / img.naturalWidth;
    c.save(); c.translate(X(p.x), Y(p.y) + bob);
    c.rotate(Math.sin(tt * 1.3) * .045);
    c.scale(back ? -1 : 1, 1);
    c.shadowColor = "rgba(0,0,0,.4)"; c.shadowBlur = 5 * S; c.shadowOffsetY = 3 * S;
    c.drawImage(img, -w / 2, -h * .82, w, h);
    c.restore();
  } else {
    c.font = `${44 * S}px serif`; c.textAlign = "center";
    c.fillText("⛵", X(p.x), Y(p.y) + bob);
  }
  if (!reduced && !$("#worldMap").hidden) MAP_ANIM.raf = requestAnimationFrame(drawMapAnim);
  startMapMusic();
}

function drawMapAnim(now) {
  const cv = $("#mapAnim"); if (!cv) return;
  const stage = cv.parentElement, W = stage.clientWidth, H = stage.clientHeight;
  if (!W || !H) { MAP_ANIM.raf = requestAnimationFrame(drawMapAnim); return; }
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(W * dpr)) { cv.width = W * dpr; cv.height = H * dpr; }
  const c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
  const t = (now - MAP_ANIM.t0) / 1000;
  const X = (p) => p / 100 * W, Y = (p) => p / 100 * H, S = W / 860; // skala względem projektu
  const reduced = settings.reduceShake || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const tt = reduced ? 0 : t;
  if (state && state.act === 2) { drawMapAnim2(now, cv, W, H, c, t, reduced); return; }

  // --- Ocean: fale i błyski (lewa krawędź + dół) ---
  c.save();
  for (let i = 0; i < 46; i++) {
    const seed = i * 37.7, left = i % 2 === 0;
    const bx = left ? (seed % 9) : 4 + (seed % 52), by = left ? 6 + (seed * 1.3 % 88) : 84 + (seed % 13);
    const ph = tt * 1.1 + seed;
    const wx = X(bx) + Math.sin(ph) * 5 * S, wy = Y(by) + Math.cos(ph * .8) * 2.5 * S;
    const len = (10 + (seed % 14)) * S, a = .10 + .10 * (0.5 + 0.5 * Math.sin(ph * 1.7));
    c.strokeStyle = `rgba(190,235,255,${a})`; c.lineWidth = 1.6 * S; c.lineCap = "round";
    c.beginPath(); c.moveTo(wx - len / 2, wy);
    c.quadraticCurveTo(wx, wy - 3.2 * S * Math.sin(ph), wx + len / 2, wy); c.stroke();
  }
  // pianka przy brzegu
  for (let i = 0; i < 22; i++) {
    const seed = i * 53.3, by = 8 + (seed % 84), bx = 7.5 + Math.sin(by * .22) * 2.2;
    const a = .10 + .14 * (0.5 + 0.5 * Math.sin(tt * 1.4 + seed));
    c.fillStyle = `rgba(255,255,255,${a})`;
    c.beginPath(); c.ellipse(X(bx) + Math.sin(tt + seed) * 3 * S, Y(by), 7 * S, 2.2 * S, 0, 0, 7); c.fill();
  }
  c.restore();

  // --- Rzeki: płynące smugi w dół nurtu ---
  for (const river of MAP_RIVERS) {
    for (let i = 0; i < 7; i++) {
      const u = ((tt * .045 + i / 7) % 1);
      const p = mapCurve(river, u);
      c.save(); c.translate(X(p.x), Y(p.y)); c.rotate(p.ang);
      c.strokeStyle = `rgba(200,240,255,${.35 * Math.sin(u * Math.PI)})`; c.lineWidth = 2 * S; c.lineCap = "round";
      c.beginPath(); c.moveTo(-7 * S, 0); c.lineTo(7 * S, 0); c.stroke(); c.restore();
    }
  }

  // --- Las: kołyszą się TYLKO zielone korony (maska zieleni) ---
  // Płaty wycinane z mapy mają przezroczystość tylko tam, gdzie jest roślinność,
  // więc wodospady, skały, rzeki i budynki nie przemieszczają się z lasem.
  const mapImg = document.querySelector(".map-stage > img");
  if (mapImg && mapImg.complete && mapImg.naturalWidth) {
    if (!MAP_ANIM.canopyPatches) {
      const canopies = [
        [34,20,7.5,9],[41,24,6.5,8],[28,27,6,8],[37,31,7,8.5],[45,32,5.5,7],
        [30,37,6.5,8.5],[39,40,6,8],[26,45,5.5,7.5],[34,47,6,8],[43,46,5,7],
        [29,54,5.5,7],[37,55,5.5,7],[24,62,5,6.5],[32,66,5.5,7],[41,63,5,6.5],
        [15,30,4,6],[17,62,4.5,6],[62,72,4.5,6],[70,66,4,5.5],
      ];
      MAP_ANIM.canopyPatches = canopies.map(([cx, cy, rx, ry]) => {
        const sx = (cx - rx) / 100 * mapImg.naturalWidth, sy = (cy - ry) / 100 * mapImg.naturalHeight;
        const sw2 = Math.round(rx * 2 / 100 * mapImg.naturalWidth), sh2 = Math.round(ry * 2 / 100 * mapImg.naturalHeight);
        const off = document.createElement("canvas"); off.width = sw2; off.height = sh2;
        const oc = off.getContext("2d");
        oc.drawImage(mapImg, sx, sy, sw2, sh2, 0, 0, sw2, sh2);
        const data = oc.getImageData(0, 0, sw2, sh2), d = data.data;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          // roślinność: zieleń wyraźnie powyżej czerwieni i błękitu
          const veg = g - Math.max(r * .92, b * 1.05);
          let a = clamp((veg - 2) / 34, 0, 1);
          // miękka krawędź eliptyczna
          const px = (i / 4) % sw2 / sw2 * 2 - 1, py = Math.floor(i / 4 / sw2) / sh2 * 2 - 1;
          const edge = clamp((1 - Math.sqrt(px * px + py * py)) / .22, 0, 1);
          d[i + 3] = Math.round(255 * a * edge);
        }
        oc.putImageData(data, 0, 0);
        return { cx, cy, rx, ry, off };
      });
    }
    const gust = .6 + .4 * Math.sin(tt * .23) * Math.sin(tt * .11 + 1.7);
    for (const patch of MAP_ANIM.canopyPatches) {
      const phase = tt * 1.05 - patch.cx * .15 - patch.cy * .04;
      const swayX = Math.sin(phase) * 3.4 * S * gust;
      const swayY = Math.cos(phase * .85) * 1.3 * S * gust;
      const rot = Math.sin(phase) * .02 * gust;
      c.save();
      c.translate(X(patch.cx) + swayX, Y(patch.cy) + swayY); c.rotate(rot);
      c.globalAlpha = .95;
      c.drawImage(patch.off, -X(patch.rx), -Y(patch.ry), X(patch.rx) * 2, Y(patch.ry) * 2);
      c.restore();
    }
  }
  // --- Wodospady: woda spada w dół, piana u podstawy ---
  const falls = [
    [38.5,24,5],[34.5,42,6],[30.5,79,7],[36.5,77,7],[61,30.5,5],
    [66,17.5,4.5],[71.5,17,4.5],[90,40,8],[47,84,5],
  ];
  for (const [fx, fy, fh] of falls) {
    for (let i = 0; i < 9; i++) {
      const seed = i * 47.3 + fx * 13;
      const u = ((tt * .55 + seed % 1) % 1);
      const wx = X(fx) + Math.sin(seed) * 4.5 * S + u * 1.5 * S;
      const wy = Y(fy + u * fh);
      const len = (5 + u * 9) * S;
      c.strokeStyle = `rgba(225,248,255,${.55 * Math.sin(u * Math.PI)})`;
      c.lineWidth = 1.7 * S; c.lineCap = "round";
      c.beginPath(); c.moveTo(wx, wy); c.lineTo(wx + .8 * S, wy + len); c.stroke();
    }
    // piana i mgiełka u podstawy
    const foam = .5 + .5 * Math.sin(tt * 3.1 + fx);
    c.fillStyle = `rgba(240,252,255,${.20 + .14 * foam})`;
    c.beginPath(); c.ellipse(X(fx), Y(fy + fh), (7 + 2.5 * foam) * S, 2.6 * S, 0, 0, 7); c.fill();
    c.fillStyle = `rgba(230,248,255,${.10 + .06 * foam})`;
    c.beginPath(); c.ellipse(X(fx), Y(fy + fh) - 4 * S, 10 * S, 4.5 * S, 0, 0, 7); c.fill();
  }
  // tylko kilka liści, jako dodatek
  if (!reduced && Math.random() < .07 && MAP_ANIM.leaves.length < 10)
    MAP_ANIM.leaves.push({ x: 27 + Math.random() * 18, y: 18 + Math.random() * 34, vx: .35 + Math.random() * .5, ph: Math.random() * 7, life: 0 });
  MAP_ANIM.leaves = MAP_ANIM.leaves.filter((l) => l.life < 9 && l.x < 52);
  for (const l of MAP_ANIM.leaves) {
    l.life += 1 / 60; l.x += l.vx / 60 * 3.2; l.y += Math.sin(tt * 2 + l.ph) * .012 + .008;
    c.save(); c.translate(X(l.x), Y(l.y)); c.rotate(tt * 2.4 + l.ph);
    c.fillStyle = "rgba(150,220,120,.6)";
    c.beginPath(); c.ellipse(0, 0, 3 * S, 1.5 * S, 0, 0, 7); c.fill(); c.restore();
  }

  // --- Księżyc-pieróg: dryf po niebie + poświata + drobinki ---
  const moonX = 68 + Math.sin(tt * .07) * 2.6, moonY = 13 + Math.sin(tt * .16) * .9;
  const mg = c.createRadialGradient(X(moonX), Y(moonY), 0, X(moonX), Y(moonY), 95 * S);
  mg.addColorStop(0, `rgba(255,236,170,${.20 + .05 * Math.sin(tt * .8)})`); mg.addColorStop(1, "rgba(255,236,170,0)");
  c.fillStyle = mg; c.beginPath(); c.arc(X(moonX), Y(moonY), 95 * S, 0, 7); c.fill();
  for (let i = 0; i < 12; i++) {
    const seed = i * 71.3, u = ((tt * .05 + seed % 1) % 1);
    c.fillStyle = `rgba(255,240,190,${.5 * (1 - u)})`;
    c.beginPath(); c.arc(X(moonX - 7 + (seed % 14)) + Math.sin(tt + seed) * 3 * S, Y(moonY + 4 + u * 9), 1.7 * S, 0, 7); c.fill();
  }

  // --- Żaglówki na oceanie ---
  const boats = [
    { x0: 3.5, y0: 16, dx: 5.5, dy: 7, sp: .011, ph: 0 },
    { x0: 8, y0: 34, dx: -3.5, dy: 9, sp: .009, ph: 2.1 },
    { x0: 16, y0: 93, dx: 11, dy: -2.5, sp: .008, ph: 4.2 },
    { x0: 38, y0: 95, dx: 9, dy: -3, sp: .010, ph: 1.3 },
  ];
  for (const b of boats) {
    const u = (Math.sin(tt * b.sp * Math.PI * 2 + b.ph) + 1) / 2;
    const bx = b.x0 + b.dx * u, by = b.y0 + b.dy * u + Math.sin(tt * 1.3 + b.ph) * .35;
    const dir = Math.cos(tt * b.sp * Math.PI * 2 + b.ph) >= 0 ? 1 : -1;
    const rock = Math.sin(tt * 1.5 + b.ph) * .07;
    c.save(); c.translate(X(bx), Y(by));
    // ślad na wodzie
    c.strokeStyle = "rgba(220,245,255,.35)"; c.lineWidth = 1.6 * S; c.lineCap = "round";
    c.beginPath(); c.moveTo(-dir * 6 * S, 4.5 * S); c.lineTo(-dir * 20 * S, 6.5 * S); c.stroke();
    c.rotate(rock); c.scale(dir * S, S);
    c.fillStyle = "#7a4a2c"; c.beginPath(); // kadłub
    c.moveTo(-9, 2); c.lineTo(9, 2); c.lineTo(6, 6); c.lineTo(-6, 6); c.closePath(); c.fill();
    c.strokeStyle = "#5a3a20"; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(0, 2); c.lineTo(0, -15); c.stroke(); // maszt
    c.fillStyle = "rgba(255,252,240,.96)"; c.beginPath(); // żagiel główny
    c.moveTo(1, -14.5); c.quadraticCurveTo(8.5, -7, 1.5, 1); c.closePath(); c.fill();
    c.fillStyle = "rgba(255,240,210,.92)"; c.beginPath(); // fok
    c.moveTo(-1, -12); c.quadraticCurveTo(-6.5, -6, -1.5, 1); c.closePath(); c.fill();
    c.restore();
  }

  // --- Pociąg 1:1 po torze: każdy wagon osobno, perspektywa 3D ---
  const trainCycle = (tt * .02) % 1;
  const tu = trainCycle < .5 ? trainCycle * 2 : 2 - trainCycle * 2;
  const tBack = trainCycle >= .5;
  if (MAP_ANIM.trainImg && MAP_ANIM.trainImg.complete && MAP_ANIM.trainImg.naturalWidth) {
    const img = MAP_ANIM.trainImg, NW = img.naturalWidth, NH = img.naturalHeight;
    // segmenty sprite'a: lokomotywa + 4 wagony (ułamki szerokości)
    const segs = [[0,.345],[.345,.51],[.51,.675],[.675,.835],[.835,1]];
    const trainU = .82; // długość pociągu jako ułamek trasy toru
    // środek lokomotywy: od tunelu (u=0) do końca toru (u=1)
    const locoU = .06 + tu * .88;
    const order = tBack ? [4,3,2,1,0] : [0,1,2,3,4];
    for (const si of order) {
      const [f0, f1] = segs[si], fw = f1 - f0;
      // przesunięcie środka segmentu za lokomotywą wzdłuż toru
      const behind = (f0 + fw / 2 - segs[0][1] / 2) * trainU;
      const u = clamp(locoU + (tBack ? behind : -behind), 0, 1);
      const p = mapCurve(MAP_TRAIN_ROUTE, u);
      const pA = mapCurve(MAP_TRAIN_ROUTE, clamp(u - .02, 0, 1));
      const pB = mapCurve(MAP_TRAIN_ROUTE, clamp(u + .02, 0, 1));
      // kąt styczny toru w pikselach mapy
      let ang = Math.atan2((pB.y - pA.y) / 100 * H, (pB.x - pA.x) / 100 * W);
      // perspektywa: bliżej końca toru (niżej) pociąg większy, przy tunelu mniejszy
      const persp = .68 + .42 * u;
      const len = W * .205 * fw * persp / .91, hgt = len * NH / (NW * fw);
      c.save(); c.translate(X(p.x), Y(p.y));
      if (tBack) { c.rotate(ang + Math.PI); c.scale(-1, 1); }
      else c.rotate(ang + Math.PI); // sprite jedzie w lewo, tor prowadzi w dół-lewo
      c.shadowColor = "rgba(0,0,0,.45)"; c.shadowBlur = 5 * S; c.shadowOffsetY = 3 * S;
      c.drawImage(img, f0 * NW, 0, fw * NW, NH, -len / 2, -hgt * .94, len, hgt);
      c.restore();
    }
  }
  if (!reduced && Math.random() < .4 && MAP_ANIM.steam.length < 30) {
    const front = mapCurve(MAP_TRAIN_ROUTE, clamp(.06 + tu * .88, 0, 1));
    MAP_ANIM.steam.push({ x: front.x, y: front.y - 3.4, life: 0, r: 1.6 + Math.random() * 1.6 });
  }
  MAP_ANIM.steam = MAP_ANIM.steam.filter((s) => s.life < 2.4);
  for (const s of MAP_ANIM.steam) {
    s.life += 1 / 60; s.y -= .5 / 60 * 3; s.x += .15 / 60 * 3; s.r += .045;
    c.fillStyle = `rgba(242,246,250,${.30 * (1 - s.life / 2.4)})`;
    c.beginPath(); c.arc(X(s.x), Y(s.y), s.r * S * 1.8, 0, 7); c.fill();
  }

  if (!reduced && !$("#worldMap").hidden) MAP_ANIM.raf = requestAnimationFrame(drawMapAnim);
  startMapMusic();
}
function startMapAnim() {
  if (!MAP_ANIM.trainImg) { MAP_ANIM.trainImg = new Image(); MAP_ANIM.trainImg.src = "assets/pociag-mapa.png"; }
  if (!MAP_ANIM.arkImg) { MAP_ANIM.arkImg = new Image(); MAP_ANIM.arkImg.src = "assets/arka-mapa.png"; }
  stopMapAnim(); MAP_ANIM.t0 = performance.now(); MAP_ANIM.steam = []; MAP_ANIM.leaves = [];
  MAP_ANIM.raf = requestAnimationFrame(drawMapAnim);
}
function stopMapAnim() { if (MAP_ANIM.raf) cancelAnimationFrame(MAP_ANIM.raf); MAP_ANIM.raf = 0; stopMapMusic(); }

/* ---------- Audio: efekty + muzyka proceduralna ----------
   Silnik muzyki (9.1): każda strefa ma własny utwór 40–48 taktów
   (frazy A/A'/B/B'/C/C', progresja 8 akordów, bas + arppegio/akordy +
   delikatna perkusja, losowe ornamenty — pętla nigdy nie brzmi identycznie).
   Lekki scheduler z lookaheadem (tick 40 ms, planowanie 180 ms naprzód),
   crossfade 1,4 s między strefami i mapą, motyw walki 32 takty jako
   nakładka, która przycisza eksplorację. Głośność: settings.musicVolume
   (cicho/średnio/głośno w pauzie); włączanie/wyłączanie: settings.music.
   Efekty dźwiękowe (settings.sound) są niezależne od muzyki. */
let audioCtx = null, musicTimer = null;
let musicBus = null, musicMaster = null, noiseBuffer = null;
let musicDeck = null, fadingDecks = [], mapMusicWanted = false;
const MUSIC_LOOKAHEAD = .18, MUSIC_TICK_MS = 40, MUSIC_CROSSFADE = 1.4;
const MUSIC_VOLUME_LEVELS = { low: .42, medium: .75, high: 1.1 };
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

/* MUSIC_DEFS_START */
const MUSIC_SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11], harmonic: [0, 2, 3, 5, 7, 8, 11],
  pentMinor: [0, 3, 5, 7, 10], pentMajor: [0, 2, 4, 7, 9],
};
const MUSIC_CHORD_TONES = { maj: [0, 4, 7], min: [0, 3, 7], dom7: [0, 4, 7, 10], maj7: [0, 4, 7, 11],
  min7: [0, 3, 7, 10], dim: [0, 3, 6], sus: [0, 5, 7], aug: [0, 4, 8] };
/* Profile instrumentów: fala, obwiednia (pluck = szarpany/zadzwoniony,
   sustain = trzymany), atak, filtr, harmoniczne, rozstrojenie pary, wibrato, wzmocnienie. */
const MUSIC_INSTRUMENTS = {
  guitar:       { wave: "triangle", env: "pluck",   attack: .005, cutoff: 2600, harm: [[2, .35], [3, .12]], decay: .95, gain: 1 },
  mandolin:     { wave: "triangle", env: "pluck",   attack: .004, cutoff: 3400, harm: [[2, .5], [3, .2]], decay: .5, gain: .8 },
  harp:         { wave: "sine",     env: "pluck",   attack: .006, cutoff: 3000, harm: [[2, .4]], decay: 1.15, gain: .95 },
  celesta:      { wave: "sine",     env: "pluck",   attack: .005, cutoff: 5200, harm: [[2, .38], [3.01, .16]], decay: 1.3, gain: 1 },
  musicbox:     { wave: "sine",     env: "pluck",   attack: .004, cutoff: 5600, harm: [[2, .35], [4.01, .12]], decay: 1.45, gain: .9 },
  bells:        { wave: "sine",     env: "pluck",   attack: .005, cutoff: 6000, harm: [[2.76, .3], [5.4, .08]], decay: 1.8, gain: .8 },
  xylophone:    { wave: "sine",     env: "pluck",   attack: .004, cutoff: 4200, harm: [[3, .25]], decay: .45, gain: .9 },
  vibraphone:   { wave: "sine",     env: "pluck",   attack: .006, cutoff: 3800, harm: [[4.01, .15]], decay: 1.2, gain: .9 },
  marimba:      { wave: "sine",     env: "pluck",   attack: .004, cutoff: 2400, harm: [[4, .18]], decay: .55, gain: 1.05 },
  kalimba:      { wave: "sine",     env: "pluck",   attack: .004, cutoff: 3600, harm: [[3, .2]], decay: .85, gain: .9 },
  ukulele:      { wave: "triangle", env: "pluck",   attack: .004, cutoff: 3000, harm: [[2, .3]], decay: .55, gain: .9 },
  banjo:        { wave: "triangle", env: "pluck",   attack: .003, cutoff: 3800, harm: [[2, .45]], decay: .4, gain: .75 },
  oud:          { wave: "triangle", env: "pluck",   attack: .005, cutoff: 2200, harm: [[2, .3]], decay: .7, gain: .95 },
  piano:        { wave: "triangle", env: "pluck",   attack: .004, cutoff: 3200, harm: [[2, .4], [3, .15]], decay: .9, gain: .95 },
  ragtimePiano: { wave: "triangle", env: "pluck",   attack: .003, cutoff: 3600, harm: [[2, .45], [3, .2]], decay: .7, gain: .95 },
  clarinet:     { wave: "sine",     env: "sustain", attack: .06,  cutoff: 1800, harm: [[3, .25]], vib: [5, 5], gain: .85 },
  flute:        { wave: "sine",     env: "sustain", attack: .07,  cutoff: 3000, harm: [[2, .22]], vib: [5.2, 9], gain: .95 },
  gardenFlute:  { wave: "sine",     env: "sustain", attack: .09,  cutoff: 2600, harm: [[2, .18]], vib: [4.8, 8], gain: .9 },
  oboe:         { wave: "sawtooth", env: "sustain", attack: .06,  cutoff: 2000, harm: [[2, .35]], vib: [5.4, 7], gain: .5 },
  trumpet:      { wave: "sawtooth", env: "sustain", attack: .05,  cutoff: 2200, harm: [[2, .3]], gain: .55 },
  fiddle:       { wave: "sawtooth", env: "sustain", attack: .04,  cutoff: 2800, detune: 4, vib: [6, 10], gain: .55 },
  accordion:    { wave: "sawtooth", env: "sustain", attack: .09,  cutoff: 1700, harm: [[2, .25]], detune: 9, gain: .55 },
  organ:        { wave: "sine",     env: "sustain", attack: .08,  cutoff: 2400, harm: [[2, .5], [3, .25], [4, .12]], gain: .75 },
  choir:        { wave: "triangle", env: "sustain", attack: .35,  cutoff: 1600, harm: [[2, .3]], detune: 7, vib: [5, 6], gain: .7 },
  strings:      { wave: "sawtooth", env: "sustain", attack: .18,  cutoff: 1900, harm: [[2, .2]], detune: 8, vib: [5.5, 7], gain: .6 },
  coldStrings:  { wave: "sawtooth", env: "sustain", attack: .3,   cutoff: 1400, detune: 11, vib: [4.5, 5], gain: .62 },
  tenseStrings: { wave: "sawtooth", env: "sustain", attack: .02,  cutoff: 2400, detune: 6, gain: .5 },
  pad:          { wave: "triangle", env: "sustain", attack: .5,   cutoff: 1500, harm: [[2, .25]], detune: 10, gain: .65 },
  bass:         { wave: "sine",     env: "pluck",   attack: .01,  cutoff: 900,  harm: [[2, .25]], decay: 1, gain: 1 },
};
/* Utwory: frazy zapisane jako stopnie skali z długością w ósemkach
   ("7:2" = stopień 7 przez 2 ósemki, ".:1" = pauza), takty rozdzielone "|".
   Forma A/A'/B/B'/C/C' układa się w pełny utwór; A' to wariacja A. */
const MUSIC_TRACKS = {
  farm: { title: "Poranek w kurniku", root: 60, mode: "major", bpm: 92, beats: 4, bars: 40,
    instrument: "guitar", arp: "mandolin", pad: null, perc: "soft", style: "folk", density: 0.55, swing: 0,
    chords: [[0,"maj"], [9,"min"], [5,"maj"], [7,"dom7"], [0,"maj"], [5,"maj"], [2,"min"], [7,"dom7"]],
    form: ["A", "A'", "B", "B'", "C", "C'", "B", "B'", "A", "A'"],
    phrases: {
      "A": ".:1 7:2 5:2 6:2 .:1 | 9:3 8:1 9:2 10:2 | 12:3 13:1 12:2 14:2 | 11:1 8:1 7:6",
      "A'": ".:1 7:2 4:2 7:2 .:1 | 10:3 7:1 10:2 10:2 | 10:3 9:1 8:2 10:2 | 6:3 7:5",
      "B": "9:2 .:1 10:2 12:3 | 9:2 7:2 9:2 12:2 | 14:2 15:2 14:2 12:2 | 10:1 9:1 7:6",
      "B'": "9:2 .:1 9:2 11:3 | 10:2 7:2 10:2 12:2 | .:1 11:2 10:2 12:2 .:1 | 13:4 7:4",
      "C": "7:3 4:2 6:3 | 7:2 5:4 7:2 | 5:3 7:2 9:3 | 10:2 8:2 4:4",
      "C'": "7:3 4:2 7:3 | 7:2 5:4 7:2 | 12:4 10:2 12:2 | 11:2 7:6",
    } },
  forest: { title: "Ścieżka świetlików", root: 57, mode: "dorian", bpm: 76, beats: 3, bars: 40,
    instrument: "harp", arp: "celesta", pad: "pad", perc: "none", style: "waltz", density: 0.4, swing: 0,
    chords: [[0,"min7"], [5,"maj"], [10,"maj"], [7,"min"], [0,"min7"], [3,"maj"], [8,"maj"], [7,"min"]],
    form: ["A", "A'", "B", "B'", "C", "C'", "B", "B'", "A", "A'"],
    phrases: {
      "A": "7:2 4:2 6:2 | 7:2 .:1 8:3 | .:1 9:2 10:3 | 8:2 7:4",
      "A'": "7:2 4:2 6:2 | 6:2 .:1 9:3 | 4:2 .:1 7:3 | 8:3 7:3",
      "B": "11:2 13:2 11:2 | 10:3 7:1 5:2 | .:1 6:2 8:3 | 6:2 7:4",
      "B'": "11:2 13:2 11:2 | 9:3 6:1 4:2 | .:1 14:2 12:3 | 11:3 7:3",
      "C": "7:4 4:2 | 5:3 9:3 | 8:6 | 11:2 10:2 4:2",
      "C'": "7:4 4:2 | 4:3 9:3 | .:1 11:2 9:3 | 8:1 10:1 7:4",
    } },
  market: { title: "Koszyk pełen cudów", root: 62, mode: "mixolydian", bpm: 104, beats: 4, bars: 40,
    instrument: "xylophone", arp: "vibraphone", pad: null, perc: "shaker", style: "funk", density: 0.7, swing: 0.08,
    chords: [[0,"dom7"], [5,"maj"], [10,"maj"], [5,"maj"], [0,"dom7"], [9,"min"], [2,"min"], [7,"min"]],
    form: ["A", "A'", "B", "B'", "C", "C'", "B", "B'", "A", "A'"],
    phrases: {
      "A": ".:1 11:1 9:2 7:1 9:1 11:2 | 14:1 13:1 14:2 12:1 13:1 12:2 | 13:1 .:1 12:1 10:2 11:1 13:2 | 12:2 7:6",
      "A'": ".:1 11:1 9:2 7:1 9:1 11:2 | 14:1 12:1 14:2 12:1 12:1 12:2 | .:1 11:1 8:2 10:1 8:1 7:2 | 6:3 7:5",
      "B": "13:2 11:1 14:1 16:2 14:2 | 12:2 .:1 11:1 12:1 14:2 16:1 | 15:2 .:1 16:1 15:1 16:2 15:1 | 17:1 13:1 7:6",
      "B'": "13:2 11:1 14:1 16:2 14:2 | 12:2 .:1 12:1 12:1 14:2 16:1 | 12:1 .:1 13:1 12:2 14:1 12:2 | 11:1 9:1 7:6",
      "C": ".:2 6:2 7:4 | 10:4 7:4 | 6:2 8:4 10:2 | 12:2 10:2 4:4",
      "C'": ".:2 6:2 7:4 | 9:4 7:4 | .:1 8:1 7:2 8:1 9:1 10:2 | 8:3 7:5",
    } },
  moon: { title: "Pierogowy księżyc", root: 65, mode: "lydian", bpm: 72, beats: 3, bars: 48,
    instrument: "celesta", arp: "harp", pad: "pad", perc: "none", style: "waltz", density: 0.38, swing: 0,
    chords: [[0,"maj7"], [7,"maj"], [9,"min"], [4,"min"], [0,"maj7"], [2,"maj"], [5,"maj"], [7,"maj"]],
    form: ["A", "A'", "B", "B'", "C", "C'", "B", "B'", "A", "A'", "C", "C'"],
    phrases: {
      "A": "11:2 .:1 10:3 | 13:3 10:3 | 9:6 | 11:2 7:4",
      "A'": "11:2 .:1 9:3 | 12:3 10:3 | 9:3 10:3 | 8:1 7:1 7:4",
      "B": "13:2 .:1 14:3 | 13:6 | 9:6 | 13:3 14:3",
      "B'": "13:2 .:1 14:3 | 12:6 | 9:4 10:2 | 13:3 7:3",
      "C": "6:3 9:1 7:2 | 8:4 9:2 | 10:4 7:2 | 9:2 11:2 11:2",
      "C'": "6:3 9:1 7:2 | 8:4 8:2 | 12:2 .:1 15:3 | 13:3 7:3",
    } },
  train: { title: "Nocny pociąg do Rzymu", root: 55, mode: "minor", bpm: 112, beats: 4, bars: 48,
    instrument: "clarinet", arp: "piano", pad: null, perc: "chug", style: "swing", density: 0.62, swing: 0.14,
    chords: [[0,"min"], [8,"maj"], [3,"maj"], [10,"maj"], [0,"min"], [5,"min"], [2,"dim"], [7,"dom7"]],
    form: ["A", "A'", "B", "B'", "C", "C'", "B", "B'", "A", "A'", "C", "C'"],
    phrases: {
      "A": "4:2 5:1 7:1 11:2 9:2 | 7:1 6:1 7:2 9:1 10:1 9:2 | .:1 10:1 11:2 9:1 10:1 9:2 | 10:3 7:5",
      "A'": "4:2 4:1 7:1 11:2 9:2 | 7:1 5:1 7:2 10:1 10:1 10:2 | 8:2 .:1 11:1 10:1 9:2 8:1 | 10:1 8:1 7:6",
      "B": "9:2 .:1 11:1 14:1 11:2 12:1 | 9:1 7:1 5:2 2:1 5:1 9:2 | 8:1 .:1 6:1 9:2 13:1 11:2 | 10:3 7:5",
      "B'": "9:2 .:1 11:1 14:1 11:2 11:1 | 10:1 7:1 5:2 3:1 5:1 10:2 | 8:1 .:1 7:1 8:2 10:1 8:2 | 4:3 7:5",
      "C": "2:4 0:4 | 2:3 4:2 5:3 | 6:4 4:4 | 6:2 8:2 4:4",
      "C'": "2:4 0:4 | 3:3 3:2 5:3 | 5:1 8:1 10:2 8:1 7:1 8:2 | 7:4 7:4",
    } },
  catacombs: { title: "Świece pod Rzymem", root: 50, mode: "harmonic", bpm: 64, beats: 4, bars: 40,
    instrument: "organ", arp: "bells", pad: "choir", perc: "none", style: "ambient", density: 0.3, swing: 0,
    chords: [[0,"min"], [8,"maj"], [5,"min"], [7,"dom7"], [0,"min"], [10,"maj"], [2,"dim"], [7,"dom7"]],
    form: ["A", "A'", "B", "B'", "C", "C'", "B", "B'", "A", "A'"],
    phrases: {
      "A": "9:3 7:2 5:3 | 7:2 9:4 10:2 | 12:3 10:2 12:3 | 10:1 9:1 7:6",
      "A'": "9:3 7:2 4:3 | 8:2 8:4 10:2 | 8:2 10:4 12:2 | 10:4 7:4",
      "B": "7:4 4:4 | 5:3 6:2 7:3 | 10:3 8:2 12:3 | 11:1 14:1 14:6",
      "B'": "7:4 4:4 | 3:3 8:2 8:3 | 12:3 10:2 12:3 | 11:1 9:1 7:6",
      "C": ".:1 4:2 3:2 5:2 .:1 | 7:3 9:1 12:2 11:2 | 10:3 9:1 7:2 5:2 | 8:2 11:2 4:4",
      "C'": ".:1 4:2 2:2 4:2 .:1 | 8:3 8:1 10:2 10:2 | 5:3 7:2 9:3 | 10:2 7:6",
    } },
  square: { title: "Plac o świcie", root: 60, mode: "major", bpm: 100, beats: 4, bars: 40,
    instrument: "trumpet", arp: "piano", pad: "strings", perc: "brush", style: "march", density: 0.6, swing: 0,
    chords: [[0,"maj"], [5,"maj"], [9,"min"], [7,"dom7"], [0,"maj"], [2,"min"], [5,"maj"], [7,"dom7"]],
    form: ["A", "A'", "B", "B'", "C", "C'", "B", "B'", "A", "A'"],
    phrases: {
      "A": "7:3 5:1 7:2 9:2 | 10:4 9:2 12:2 | 9:2 .:1 12:2 13:3 | 11:1 13:1 7:6",
      "A'": "7:3 4:1 7:2 9:2 | 10:4 8:2 12:2 | 14:4 12:2 10:2 | 8:3 7:5",
      "B": "9:2 11:2 .:1 13:3 | 12:4 14:2 10:2 | .:1 12:2 14:2 12:2 .:1 | 10:4 7:4",
      "B'": "9:2 11:2 .:1 14:3 | 12:4 15:2 10:2 | 7:2 .:1 8:2 12:3 | 11:1 10:1 7:6",
      "C": "7:2 6:4 7:2 | 5:2 7:4 5:2 | 7:2 5:4 9:2 | 10:2 8:2 4:4",
      "C'": "7:2 7:4 7:2 | 5:2 8:4 5:2 | 10:2 .:1 11:2 10:3 | 8:2 7:6",
    } },
  basilica: { title: "Drzwi Północy", root: 53, mode: "major", bpm: 68, beats: 4, bars: 48,
    instrument: "organ", arp: "harp", pad: "choir", perc: "none", style: "hymn", density: 0.34, swing: 0,
    chords: [[0,"maj"], [9,"min"], [5,"maj"], [0,"maj"], [2,"min"], [7,"dom7"], [5,"maj"], [7,"dom7"]],
    form: ["A", "A'", "B", "B'", "C", "C'", "B", "B'", "A", "A'", "C", "C'"],
    phrases: {
      "A": ".:2 11:2 9:4 | 10:2 12:4 11:2 | .:2 10:2 12:4 | 9:4 7:4",
      "A'": ".:2 10:2 8:4 | 10:2 11:4 11:2 | .:2 12:2 14:4 | 11:3 7:5",
      "B": ".:2 11:2 12:4 | 9:4 12:4 | 14:3 16:2 14:3 | 13:2 14:6",
      "B'": ".:2 10:2 12:4 | 8:4 11:4 | 14:4 12:4 | 11:4 7:4",
      "C": "7:2 4:2 7:2 9:2 | 10:2 .:1 8:2 7:3 | 5:2 3:2 5:2 7:2 | 9:2 11:2 4:4",
      "C'": "8:2 3:2 8:2 8:2 | 10:2 .:1 8:2 6:3 | 10:6 12:2 | 11:1 10:1 7:6",
    } },
  village: { title: "Festiwal we wiosce", root: 55, mode: "major", bpm: 116, beats: 4, bars: 48,
    instrument: "fiddle", arp: "guitar", pad: null, perc: "soft", style: "polka", density: 0.72, swing: 0,
    chords: [[0,"maj"], [7,"dom7"], [5,"maj"], [7,"dom7"], [0,"maj"], [9,"min"], [2,"min"], [7,"dom7"]],
    form: ["A", "A'", "B", "B'", "C", "C'", "B", "B'", "A", "A'", "C", "C'"],
    phrases: {
      "A": "11:1 .:1 7:1 9:2 10:1 9:2 | 11:1 15:1 13:2 15:1 13:1 11:2 | 10:2 7:1 8:1 10:2 12:2 | 10:4 7:4",
      "A'": "11:1 .:1 7:1 9:2 9:1 9:2 | 12:1 14:1 12:2 14:1 12:1 12:2 | 12:2 .:1 13:1 12:1 11:2 12:1 | 10:2 7:6",
      "B": "11:1 12:1 11:2 14:1 16:1 18:2 | 15:1 17:1 15:2 13:1 12:1 11:2 | 14:2 12:1 14:1 17:2 14:2 | 10:1 12:1 14:6",
      "B'": "11:1 11:1 11:2 14:1 16:1 18:2 | 14:1 16:1 14:2 12:1 12:1 12:2 | 10:2 .:1 12:1 10:1 12:2 10:1 | 11:1 8:1 7:6",
      "C": ".:2 9:2 11:4 | 8:3 12:2 10:3 | .:2 12:2 14:4 | 13:2 12:2 11:4",
      "C'": ".:2 9:2 11:4 | 7:3 12:2 9:3 | 15:2 .:1 14:1 12:1 10:2 12:1 | 10:1 9:1 7:6",
    } },
  lake: { title: "Kaczki o poranku", root: 57, mode: "major", bpm: 84, beats: 3, bars: 40,
    instrument: "oboe", arp: "harp", pad: "pad", perc: "sea", style: "waltz", density: 0.45, swing: 0,
    chords: [[0,"maj"], [9,"min"], [2,"min"], [7,"dom7"], [0,"maj"], [5,"maj"], [9,"min"], [7,"dom7"]],
    form: ["A", "A'", "B", "B'", "C", "C'", "B", "B'", "A", "A'"],
    phrases: {
      "A": "7:4 9:2 | 10:4 9:2 | 5:4 6:2 | 4:1 6:1 7:4",
      "A'": "7:4 9:2 | 10:4 10:2 | 12:2 11:2 9:2 | 13:2 7:4",
      "B": "11:4 12:2 | .:1 14:2 15:3 | 14:3 13:1 12:2 | 10:3 7:3",
      "B'": "11:4 11:2 | .:1 14:2 14:3 | 7:4 5:2 | 8:3 7:3",
      "C": "7:4 4:2 | 7:4 5:2 | 3:6 | 6:2 4:2 4:2",
      "C'": "7:4 4:2 | 7:4 5:2 | 9:3 10:1 12:2 | 8:2 7:4",
    } },
  depot: { title: "Tramwaj z lodówki", root: 58, mode: "mixolydian", bpm: 108, beats: 4, bars: 40,
    instrument: "banjo", arp: "piano", pad: null, perc: "brush", style: "ragtime", density: 0.66, swing: 0.1,
    chords: [[0,"dom7"], [5,"maj"], [0,"dom7"], [7,"min"], [5,"maj"], [10,"maj"], [2,"min"], [7,"min"]],
    form: ["A", "A'", "B", "B'", "C", "C'", "B", "B'", "A", "A'"],
    phrases: {
      "A": "9:2 .:1 6:1 9:1 13:2 11:1 | 10:2 12:1 13:1 10:2 9:2 | 11:2 13:1 11:1 13:2 14:2 | 11:3 7:5",
      "A'": "10:2 .:1 5:1 10:1 12:2 10:1 | 10:2 13:1 13:1 10:2 8:2 | 10:1 .:1 8:1 10:2 8:1 10:2 | 8:1 11:1 7:6",
      "B": "11:1 10:1 11:2 13:1 15:1 11:2 | 10:2 .:1 9:1 10:1 12:2 13:1 | 11:2 .:1 15:1 14:1 13:2 14:1 | 13:1 12:1 7:6",
      "B'": "10:1 10:1 10:2 12:1 14:1 10:2 | 10:2 .:1 8:1 10:1 13:2 13:1 | 12:1 .:1 13:1 10:2 8:1 10:2 | 13:3 7:5",
      "C": "6:6 4:2 | 5:4 7:4 | 6:3 5:2 6:3 | 8:2 9:2 4:4",
      "C'": "5:6 3:2 | 6:4 6:4 | 8:1 .:1 10:1 6:2 8:1 10:2 | 13:1 12:1 7:6",
    } },
  gardens: { title: "Ogrody po deszczu", root: 62, mode: "lydian", bpm: 80, beats: 3, bars: 40,
    instrument: "gardenFlute", arp: "harp", pad: "pad", perc: "none", style: "waltz", density: 0.42, swing: 0,
    chords: [[0,"maj7"], [4,"min"], [9,"min"], [7,"maj"], [0,"maj7"], [2,"maj"], [5,"maj"], [7,"maj"]],
    form: ["A", "A'", "B", "B'", "C", "C'", "B", "B'", "A", "A'"],
    phrases: {
      "A": "11:4 9:2 | 11:2 .:1 13:3 | .:1 11:2 9:3 | 11:3 7:3",
      "A'": "11:4 9:2 | 10:2 .:1 12:3 | .:1 13:2 11:3 | 10:2 7:4",
      "B": ".:1 11:2 12:3 | 9:2 11:2 16:2 | 14:4 12:2 | 11:3 7:3",
      "B'": ".:1 11:2 11:3 | 8:2 10:2 15:2 | 10:3 11:1 12:2 | 15:1 13:1 7:4",
      "C": "9:2 .:1 7:3 | 9:4 11:2 | 9:3 11:3 | 8:2 11:2 4:2",
      "C'": "9:2 .:1 7:3 | 8:4 10:2 | 12:2 .:1 11:3 | 8:2 7:4",
    } },
  port: { title: "Port Smaków o zachodzie", root: 62, mode: "major", bpm: 96, beats: 3, bars: 48,
    instrument: "accordion", arp: "mandolin", pad: null, perc: "sea", style: "waltz", density: 0.58, swing: 0,
    chords: [[0,"maj"], [9,"min"], [5,"maj"], [7,"dom7"], [0,"maj"], [2,"min"], [5,"maj"], [7,"dom7"]],
    form: ["A", "A'", "B", "B'", "C", "C'", "B", "B'", "A", "A'", "C", "C'"],
    phrases: {
      "A": "9:2 .:1 10:3 | 9:2 12:2 11:2 | 12:2 .:1 13:3 | 11:2 7:4",
      "A'": "9:2 .:1 9:3 | 8:2 12:2 10:2 | .:1 8:2 7:3 | 4:2 7:4",
      "B": "11:4 12:2 | 9:3 10:1 12:2 | 14:4 15:2 | 13:2 7:4",
      "B'": "11:4 11:2 | 8:3 10:1 12:2 | 10:4 7:2 | 8:2 7:4",
      "C": "7:6 | 5:2 .:1 4:3 | 3:3 7:3 | 10:2 8:2 4:2",
      "C'": "7:6 | 5:2 .:1 3:3 | .:1 7:2 9:3 | 11:2 7:4",
    } },
  jungle: { title: "Bananowy baldachim", root: 57, mode: "pentMinor", bpm: 100, beats: 4, bars: 40,
    instrument: "marimba", arp: "kalimba", pad: null, perc: "tribal", style: "bossa", density: 0.62, swing: 0.05,
    chords: [[0,"min7"], [5,"min7"], [3,"maj"], [10,"maj"], [0,"min7"], [7,"min"], [5,"min7"], [10,"maj"]],
    form: ["A", "A'", "B", "B'", "C", "C'", "B", "B'", "A", "A'"],
    phrases: {
      "A": "5:2 .:1 6:1 8:1 6:2 9:1 | 7:1 .:1 6:1 5:2 8:1 7:2 | 9:2 .:1 6:1 9:1 11:2 9:1 | 7:3 5:5",
      "A'": "5:2 .:1 6:1 8:1 6:2 9:1 | 8:1 .:1 4:1 4:2 8:1 8:2 | 7:1 .:1 8:1 7:2 5:1 7:2 | 6:4 5:4",
      "B": "8:2 .:1 9:1 8:1 6:2 5:1 | .:1 6:1 7:2 10:1 9:1 10:2 | 11:1 .:1 8:1 6:2 5:1 8:2 | 7:3 5:5",
      "B'": "8:2 .:1 9:1 8:1 6:2 5:1 | .:1 4:1 8:2 9:1 9:1 9:2 | 6:1 3:1 7:2 5:1 3:1 5:2 | 4:4 5:4",
      "C": "4:6 3:2 | 2:6 0:2 | 3:6 1:2 | 2:2 4:2 3:4",
      "C'": "4:6 3:2 | 3:6 -1:2 | 6:2 .:1 7:1 5:1 7:2 8:1 | 7:2 5:6",
    } },
  desert: { title: "Wiatr nad wydmami", root: 59, mode: "harmonic", bpm: 84, beats: 4, bars: 40,
    instrument: "flute", arp: "oud", pad: "pad", perc: "shaker", style: "ambient", density: 0.4, swing: 0,
    chords: [[0,"min"], [1,"maj"], [8,"maj"], [7,"dom7"], [0,"min"], [5,"min"], [1,"maj"], [7,"dom7"]],
    form: ["A", "A'", "B", "B'", "C", "C'", "B", "B'", "A", "A'"],
    phrases: {
      "A": ".:1 11:2 9:2 6:2 .:1 | 10:3 8:1 10:2 12:2 | 14:2 .:1 12:2 10:3 | 8:2 7:6",
      "A'": ".:1 11:2 9:2 7:2 .:1 | 10:3 7:1 10:2 12:2 | .:1 11:2 10:2 12:2 .:1 | 11:3 7:5",
      "B": "9:2 11:2 12:2 14:2 | 12:4 13:2 14:2 | .:1 12:2 14:2 13:2 .:1 | 11:1 12:1 7:6",
      "B'": "9:2 11:2 11:2 14:2 | 12:4 12:2 14:2 | 10:3 11:1 10:2 14:2 | 13:1 12:1 7:6",
      "C": "7:6 9:2 | 8:4 5:4 | .:2 7:2 2:4 | 3:2 4:2 4:4",
      "C'": "7:6 9:2 | 7:4 5:4 | .:1 14:2 13:2 11:2 .:1 | 10:1 6:1 7:6",
    } },
  toasttown: { title: "Ragtime z tostera", root: 60, mode: "major", bpm: 112, beats: 4, bars: 48,
    instrument: "ragtimePiano", arp: "banjo", pad: null, perc: "brush", style: "ragtime", density: 0.74, swing: 0.06,
    chords: [[0,"maj"], [9,"dom7"], [2,"min"], [7,"dom7"], [0,"maj"], [4,"dom7"], [9,"min"], [7,"dom7"]],
    form: ["A", "A'", "B", "B'", "C", "C'", "B", "B'", "A", "A'", "C", "C'"],
    phrases: {
      "A": "7:2 6:1 8:1 9:2 7:2 | .:1 5:1 7:2 5:1 6:1 7:2 | 5:2 6:1 10:1 15:2 12:2 | 10:1 8:1 7:6",
      "A'": "7:2 7:1 7:1 9:2 7:2 | .:1 6:1 6:2 6:1 6:1 6:2 | .:1 13:1 12:2 11:1 12:1 11:2 | 10:1 14:1 7:6",
      "B": "14:1 13:1 11:2 14:1 13:1 11:2 | 12:1 15:1 14:2 11:1 13:1 16:2 | 17:2 .:1 15:1 12:1 14:2 15:1 | 13:4 14:4",
      "B'": "14:1 14:1 11:2 14:1 14:1 11:2 | 13:1 15:1 13:2 9:1 13:1 16:2 | 12:1 11:1 9:2 12:1 11:1 12:2 | 11:2 7:6",
      "C": "7:3 6:2 9:3 | 8:6 9:2 | 10:3 11:2 10:3 | 13:2 11:2 11:4",
      "C'": "7:3 7:2 9:3 | 8:6 9:2 | 16:1 .:1 14:1 12:2 11:1 12:2 | 13:4 7:4",
    } },
  pineapple: { title: "Ananasowa bryza", root: 62, mode: "major", bpm: 92, beats: 4, bars: 40,
    instrument: "ukulele", arp: "marimba", pad: null, perc: "sea", style: "bossa", density: 0.55, swing: 0.04,
    chords: [[0,"maj7"], [9,"min7"], [2,"min7"], [7,"dom7"], [5,"maj7"], [4,"min7"], [2,"min7"], [7,"dom7"]],
    form: ["A", "A'", "B", "B'", "C", "C'", "B", "B'", "A", "A'"],
    phrases: {
      "A": ".:1 7:2 5:2 6:2 .:1 | 7:2 9:2 7:2 5:2 | 3:3 7:1 10:2 12:2 | 10:3 7:5",
      "A'": ".:1 7:2 5:2 5:2 .:1 | 6:2 9:2 6:2 4:2 | 10:2 .:1 8:2 9:3 | 6:2 7:6",
      "B": "7:2 .:1 9:2 13:3 | .:1 12:2 10:2 11:2 .:1 | 12:2 14:2 .:1 12:3 | 11:4 7:4",
      "B'": "7:2 .:1 9:2 12:3 | .:1 11:2 9:2 11:2 .:1 | 8:2 .:1 6:2 8:3 | 11:3 7:5",
      "C": ".:2 4:2 2:4 | 4:2 7:4 9:2 | 8:3 7:2 5:3 | 6:2 8:2 4:4",
      "C'": ".:2 3:2 2:4 | 4:2 6:4 9:2 | 8:2 7:2 .:1 9:3 | 11:2 7:6",
    } },
  deep: { title: "Jagodowa głębia", root: 52, mode: "dorian", bpm: 60, beats: 4, bars: 48,
    instrument: "pad", arp: "bells", pad: "pad", perc: "none", style: "ambient", density: 0.28, swing: 0,
    chords: [[0,"min7"], [10,"maj7"], [8,"maj7"], [7,"min7"], [0,"min7"], [5,"maj"], [3,"maj7"], [7,"min7"]],
    form: ["A", "A'", "B", "B'", "C", "C'", "B", "B'", "A", "A'", "C", "C'"],
    phrases: {
      "A": "9:6 6:2 | .:2 8:2 10:4 | 9:4 11:4 | 13:2 7:6",
      "A'": "9:6 6:2 | .:2 7:2 10:4 | 8:6 9:2 | 11:2 7:6",
      "B": "9:4 11:4 | 12:3 15:2 14:3 | .:2 11:2 14:4 | 13:2 7:6",
      "B'": "9:4 11:4 | 12:3 14:2 14:3 | 11:6 13:2 | 10:4 7:4",
      "C": "7:4 9:2 11:2 | .:1 8:2 5:2 6:2 .:1 | 4:4 5:2 7:2 | 8:2 6:2 4:4",
      "C'": "7:4 9:2 11:2 | .:1 7:2 5:2 5:2 .:1 | 9:6 11:2 | 13:4 7:4",
    } },
  ark: { title: "Lód, który pamięta", root: 53, mode: "minor", bpm: 66, beats: 4, bars: 48,
    instrument: "coldStrings", arp: "celesta", pad: "pad", perc: "none", style: "ambient", density: 0.32, swing: 0,
    chords: [[0,"min"], [8,"maj7"], [3,"maj"], [10,"maj"], [5,"min"], [0,"min"], [2,"dim"], [7,"dom7"]],
    form: ["A", "A'", "B", "B'", "C", "C'", "B", "B'", "A", "A'", "C", "C'"],
    phrases: {
      "A": ".:2 7:2 9:4 | 7:3 9:2 12:3 | 9:6 11:2 | 8:2 7:6",
      "A'": ".:2 7:2 10:4 | 7:3 9:2 11:3 | .:2 8:2 10:4 | 8:2 7:6",
      "B": "7:4 11:4 | 7:2 5:4 7:2 | 6:3 9:2 11:3 | 13:4 7:4",
      "B'": "7:4 10:4 | 7:2 4:4 7:2 | .:2 10:2 8:4 | 10:2 7:6",
      "C": "7:3 11:1 9:2 7:2 | 4:3 5:1 7:2 9:2 | 6:2 7:2 .:1 6:3 | 8:2 10:2 4:4",
      "C'": "7:3 10:1 10:2 7:2 | 4:3 4:1 7:2 9:2 | 8:3 10:2 9:3 | 10:2 7:6",
    } },
  kitchen: { title: "Pozytywka Kuchni Świata", root: 65, mode: "major", bpm: 96, beats: 3, bars: 48,
    instrument: "musicbox", arp: "celesta", pad: null, perc: "soft", style: "waltz", density: 0.6, swing: 0,
    chords: [[0,"maj"], [5,"maj"], [9,"min"], [7,"dom7"], [0,"maj"], [2,"min"], [5,"maj"], [7,"dom7"]],
    form: ["A", "A'", "B", "B'", "C", "C'", "B", "B'", "A", "A'", "C", "C'"],
    phrases: {
      "A": "9:2 11:2 9:2 | 7:4 8:2 | 9:2 .:1 7:3 | 10:3 7:3",
      "A'": "9:2 11:2 9:2 | 8:4 8:2 | .:1 11:2 12:3 | 8:1 10:1 7:4",
      "B": "11:4 14:2 | 12:2 14:2 12:2 | 14:2 .:1 15:3 | 13:2 7:4",
      "B'": "11:4 14:2 | 12:2 15:2 12:2 | 12:2 14:2 12:2 | 13:3 7:3",
      "C": "9:4 7:2 | 5:6 | 2:3 1:3 | 3:2 6:2 4:2",
      "C'": "9:4 7:2 | 5:6 | 10:2 .:1 12:3 | 11:3 7:3",
    } },
  map1: { title: "Mapa skrótów (Akt I)", root: 57, mode: "minor", bpm: 80, beats: 3, bars: 48,
    instrument: "celesta", arp: "harp", pad: "strings", perc: "none", style: "waltz", density: 0.45, swing: 0,
    chords: [[0,"min"], [8,"maj"], [5,"min"], [7,"dom7"], [3,"maj"], [8,"maj"], [5,"min"], [7,"dom7"]],
    form: ["A", "A'", "B", "B'", "C", "C'", "B", "B'", "A", "A'", "C", "C'"],
    phrases: {
      "A": "9:2 .:1 8:3 | 9:2 .:1 10:3 | 9:3 12:1 10:2 | 8:2 7:4",
      "A'": "9:2 .:1 9:3 | 9:2 .:1 9:3 | 10:4 12:2 | 13:3 7:3",
      "B": "9:2 .:1 10:3 | 12:2 14:2 12:2 | 10:3 8:1 10:2 | 6:3 7:3",
      "B'": "9:2 .:1 9:3 | 12:2 14:2 12:2 | 10:3 11:1 10:2 | 8:1 7:1 7:4",
      "C": "7:2 .:1 5:3 | 7:2 .:1 3:3 | 0:2 .:1 1:3 | 3:2 4:2 4:2",
      "C'": "6:2 .:1 4:3 | 7:2 .:1 2:3 | 10:2 9:2 10:2 | 8:1 4:1 7:4",
    } },
  map2: { title: "Mapa smaków (Akt II)", root: 60, mode: "major", bpm: 84, beats: 3, bars: 48,
    instrument: "celesta", arp: "mandolin", pad: "strings", perc: "sea", style: "waltz", density: 0.5, swing: 0,
    chords: [[0,"maj"], [5,"maj"], [9,"min"], [7,"dom7"], [5,"maj"], [0,"maj"], [2,"min"], [7,"dom7"]],
    form: ["A", "A'", "B", "B'", "C", "C'", "B", "B'", "A", "A'", "C", "C'"],
    phrases: {
      "A": "9:2 .:1 7:3 | 10:3 13:1 10:2 | .:1 12:2 11:3 | 10:2 7:4",
      "A'": "10:2 .:1 7:3 | 9:3 14:1 9:2 | .:1 10:2 7:3 | 8:2 7:4",
      "B": "11:3 13:1 14:2 | 12:2 .:1 14:3 | 16:4 14:2 | 15:2 7:4",
      "B'": "10:3 12:1 14:2 | 11:2 .:1 14:3 | 10:2 .:1 11:3 | 8:1 7:1 7:4",
      "C": "7:3 5:3 | 7:4 5:2 | 7:6 | 6:2 8:2 4:2",
      "C'": "7:3 5:3 | 7:4 4:2 | 8:2 10:2 8:2 | 6:3 7:3",
    } },
};
const COMBAT_MUSIC = {
  title: "Motyw walki", bars: 32, instrument: "tenseStrings",
  chords: [[0,"min"], [8,"maj"], [3,"maj"], [10,"maj"], [0,"min"], [5,"min"], [2,"dim"], [7,"dom7"]], // harmonia odniesienia; w grze podąża za akordem strefy
  form: ["A", "A'", "B", "B'", "C", "C'", "B", "B'"],
  sections: ["wejście", "pełny motyw", "wariacja", "kulminacja"], // 4 sekcje po 8 taktów
  phrases: {
    "A": "7:1 11:1 14:2 13:1 11:1 9:2 | 10:1 12:1 11:2 9:1 10:1 7:2 | 9:2 .:1 11:1 9:1 10:2 12:1 | 13:3 7:5",
    "A'": "7:1 11:1 14:2 14:1 11:1 9:2 | 10:1 12:1 10:2 10:1 10:1 7:2 | 10:1 .:1 12:1 11:2 10:1 8:2 | 6:2 7:6",
    "B": "7:1 8:1 11:2 12:1 13:1 9:2 | .:1 11:1 12:2 9:1 10:1 9:2 | 11:1 .:1 13:1 14:2 15:1 16:2 | 15:3 7:5",
    "B'": "7:1 7:1 11:2 11:1 14:1 9:2 | .:1 10:1 12:2 10:1 10:1 10:2 | 13:1 12:1 10:2 12:1 13:1 10:2 | 8:4 7:4",
    "C": ".:2 4:2 7:4 | 9:4 7:4 | 9:2 8:4 6:2 | 8:2 6:2 4:4",
    "C'": ".:2 4:2 7:4 | 10:4 7:4 | 12:2 .:1 10:1 8:1 5:2 8:1 | 7:3 7:5",
  } };
/* MUSIC_DEFS_END */

function ensureMusicBus() {
  if (!audioCtx || musicBus) return;
  musicMaster = audioCtx.createGain();
  musicMaster.gain.value = MUSIC_VOLUME_LEVELS[settings.musicVolume] ?? MUSIC_VOLUME_LEVELS.medium;
  const comp = audioCtx.createDynamicsCompressor();
  comp.threshold.value = -20; comp.knee.value = 18; comp.ratio.value = 4;
  comp.attack.value = .01; comp.release.value = .24;
  musicMaster.connect(comp).connect(audioCtx.destination);
  musicBus = audioCtx.createGain(); musicBus.gain.value = 1;
  musicBus.connect(musicMaster);
}
function applyMusicVolume() {
  if (!audioCtx || !musicMaster) return;
  const level = MUSIC_VOLUME_LEVELS[settings.musicVolume] ?? MUSIC_VOLUME_LEVELS.medium;
  musicMaster.gain.setTargetAtTime(level, audioCtx.currentTime, .08);
}
const midiFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
function playMusicNote(instrument, midi, time, dur, vol, dest) {
  if (!audioCtx || vol <= .0004) return;
  const p = MUSIC_INSTRUMENTS[instrument] || MUSIC_INSTRUMENTS.celesta;
  const freq = midiFreq(midi), peak = Math.max(vol * p.gain, .0004);
  const filter = audioCtx.createBiquadFilter();
  filter.type = "lowpass"; filter.frequency.value = Math.min(p.cutoff, freq * 6 + 800); filter.Q.value = .4;
  const env = audioCtx.createGain();
  filter.connect(env).connect(dest);
  const attack = Math.min(p.attack, dur * .4);
  env.gain.setValueAtTime(.0001, time);
  env.gain.exponentialRampToValueAtTime(peak, time + attack);
  let end;
  if (p.env === "sustain") {
    end = time + dur + .09;
    env.gain.linearRampToValueAtTime(peak * .76, Math.min(time + dur - .07, time + attack + Math.max(.12, dur * .45)));
    env.gain.setValueAtTime(peak * .76, Math.max(time + attack, time + dur - .07));
    env.gain.exponentialRampToValueAtTime(.0001, end);
  } else {
    end = time + Math.max(.14, dur * (p.decay || 1));
    env.gain.exponentialRampToValueAtTime(.0001, end);
  }
  const oscs = [];
  const addOsc = (mult, amp, detune) => {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = p.wave; o.frequency.value = freq * mult; o.detune.value = detune || 0;
    g.gain.value = amp; o.connect(g).connect(filter);
    o.start(time); o.stop(end + .05); oscs.push(o);
  };
  addOsc(1, 1, p.detune ? -p.detune : 0);
  if (p.detune) addOsc(1, .8, p.detune);
  if (vol >= .02) (p.harm || []).slice(0, p.detune ? 1 : 2).forEach(([mult, amp]) => addOsc(mult, amp, 0)); // ciche warstwy bez harmonicznych: mniej oscylatorów
  if (p.vib && dur > .35 && vol >= .025) { // delikatne wibrato na długich nutach melodii
    const lfo = audioCtx.createOscillator(), lg = audioCtx.createGain();
    lfo.frequency.value = p.vib[0]; lg.gain.setValueAtTime(0, time);
    lg.gain.linearRampToValueAtTime(p.vib[1], time + Math.min(.5, dur));
    lfo.connect(lg); oscs.forEach((o) => lg.connect(o.detune));
    lfo.start(time); lfo.stop(end + .05);
  }
}
function getNoiseBuffer() {
  if (!noiseBuffer) {
    noiseBuffer = audioCtx.createBuffer(1, audioCtx.sampleRate, audioCtx.sampleRate);
    const d = noiseBuffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuffer;
}
function playMusicNoise(time, dur, vol, freq, type, dest) {
  if (!audioCtx || vol <= .0004) return;
  const src = audioCtx.createBufferSource(); src.buffer = getNoiseBuffer(); src.loop = true;
  const f = audioCtx.createBiquadFilter(); f.type = type || "bandpass"; f.frequency.value = freq; f.Q.value = .8;
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(.0001, time);
  g.gain.exponentialRampToValueAtTime(vol, time + Math.min(.03, dur * .3));
  g.gain.exponentialRampToValueAtTime(.0001, time + dur);
  src.connect(f).connect(g).connect(dest);
  src.start(time); src.stop(time + dur + .05);
}
function drumHit(vol, low, time, dest) { // miękki bęben bez trzasków
  if (!audioCtx || vol <= .0004) return;
  const t0 = time ?? audioCtx.currentTime;
  const o = audioCtx.createOscillator(), gn = audioCtx.createGain();
  o.type = "sine"; o.frequency.setValueAtTime(low ? 118 : 210, t0);
  o.frequency.exponentialRampToValueAtTime(low ? 52 : 120, t0 + .16);
  gn.gain.setValueAtTime(.0001, t0);
  gn.gain.exponentialRampToValueAtTime(Math.max(vol, .0002), t0 + .012);
  gn.gain.exponentialRampToValueAtTime(.0001, t0 + .2);
  o.connect(gn).connect(dest || audioCtx.destination); o.start(t0); o.stop(t0 + .22);
}

/* Parsowanie fraz (cache): fraza -> takty -> zdarzenia {step, deg, dur} */
const musicPhraseCache = new Map();
function musicPhraseEvents(phrases, name) {
  const key = phrases === COMBAT_MUSIC.phrases ? "combat:" + name : null;
  if (key && musicPhraseCache.has(key)) return musicPhraseCache.get(key);
  const bars = (phrases[name] || "").split("|").map((bar) => {
    const events = []; let step = 0;
    for (const tok of bar.trim().split(/\s+/).filter(Boolean)) {
      const [deg, dur] = tok.split(":");
      events.push({ step, deg: deg === "." ? null : Number(deg), dur: Number(dur) || 1 });
      step += Number(dur) || 1;
    }
    return events;
  });
  if (key) musicPhraseCache.set(key, bars);
  return bars;
}
const musicTrackCache = new Map();
function trackPhraseEvents(track, name) {
  let per = musicTrackCache.get(track);
  if (!per) { per = {}; musicTrackCache.set(track, per); }
  if (!per[name]) per[name] = musicPhraseEvents(track.phrases, name);
  return per[name];
}
function degreeToMidi(track, deg) {
  const scale = MUSIC_SCALES[track.mode] || MUSIC_SCALES.major, n = scale.length;
  return track.root + scale[((deg % n) + n) % n] + 12 * Math.floor(deg / n);
}
function chordToneMidi(track, chord, idx, octave = 0) {
  const tones = MUSIC_CHORD_TONES[chord[1]] || MUSIC_CHORD_TONES.maj;
  return track.root + chord[0] + tones[idx % tones.length] + 12 * (octave + Math.floor(idx / tones.length));
}

/* 8.3+: dynamiczna muzyka — eksploracja przycisza się, gdy wróg jest
   agresywny/blisko albo trwa walka z bossem/Radą; motyw walki (32 takty,
   4 sekcje) wchodzi płynnie jako nakładka i schodzi po walce. */
let combatIntensity = 0, combatTarget = 0;
function combatThreat() {
  if (!state || state.mode !== "playing" || state.overdrive.t > 0) return 0;
  const p = state.player; let threat = 0;
  for (const e of allEnemies()) {
    if (!e.alive || e.stunT > 0) continue;
    const dp = Math.hypot(p.x - e.x, p.y - e.y);
    const bossy = e.brainrotId || e.bossId || (e.kind === "indyk" && zone().boss === e);
    if (e.powerT > 0 || e.powerDashT > 0 || e.chargeT > 0 || e.telegraphT > 0) threat = Math.max(threat, 1);
    else if (bossy && dp < 720) threat = Math.max(threat, .95);
    else if (dp < 330) threat = Math.max(threat, .85);
    else if (dp < 520) threat = Math.max(threat, .45);
  }
  return threat;
}

function scheduleAccompaniment(deck, t, stepDur, chord, duck) {
  const track = deck.track, { bar, step } = deck, dest = deck.gain;
  const steps = track.beats * 2, barDur = stepDur * steps;
  const bassRoot = track.root - 12 + chord[0];
  const bass = (midi, dur, vol) => playMusicNote("bass", midi, t, dur, vol * duck, dest);
  const stab = (vol) => [1, 2].forEach((i) =>
    playMusicNote(track.arp, chordToneMidi(track, chord, i, 0), t, stepDur * 1.7, vol * duck, dest));
  const arpNote = (idx, vol, oct = 1) =>
    playMusicNote(track.arp, chordToneMidi(track, chord, idx, oct), t, stepDur * 1.8, vol * duck, dest);
  if (track.pad && step === 0 && ["waltz", "ambient", "hymn"].includes(track.style))
    [0, 1, 2].forEach((i) => playMusicNote(track.pad, chordToneMidi(track, chord, i, 0), t, barDur * .98, .012 * duck, dest));
  switch (track.style) {
    case "waltz": // oom-pah-pah
      if (step === 0) bass(bassRoot, stepDur * 2.4, .042);
      if (step === 2 || step === 4) stab(.017);
      if (step === 5 && Math.random() < .3) arpNote(3, .011); // ornament
      break;
    case "ambient":
      if (step === 0) bass(bassRoot, barDur * .9, .036);
      if ([0, 3, 6].includes(step) && Math.random() > .22)
        arpNote((bar + step) % 4, .015);
      if (step === 4 && bar % 2 === 1) bass(bassRoot + 7, stepDur * 3, .024);
      break;
    case "hymn":
      if (step === 0) bass(bassRoot, stepDur * 4, .04);
      if (step === 4) { bass(bassRoot + 7, stepDur * 4, .03); stab(.014); }
      if (step === 6 && Math.random() < .4) arpNote(2, .011);
      break;
    case "ragtime": // stride: bas–akord–kwinta–akord
      if (step === 0) bass(bassRoot, stepDur * 1.8, .044);
      if (step === 4) bass(bassRoot + 7, stepDur * 1.8, .04);
      if (step === 2 || step === 6) stab(.019);
      if (step === 7 && Math.random() < .35) arpNote(4, .013);
      break;
    case "polka": case "march":
      if (step % 2 === 0) bass(bassRoot + (step % 4 === 2 ? 7 : 0), stepDur * 1.7, .04);
      if (step === 2 || step === 6) stab(.015);
      if (step % 2 === 1 && Math.random() < .3) arpNote(step, .011);
      break;
    case "swing": // walking bass
      if (step % 2 === 0) bass(chordToneMidi(track, chord, step / 2, -1), stepDur * 1.8, .038);
      if (step === 3 || step === 7) stab(.013);
      break;
    case "bossa": case "funk":
      if (step === 0) bass(bassRoot, stepDur * 2.6, .042);
      if (step === 3) bass(bassRoot + 7, stepDur * 2.2, .034);
      if (step === 6) bass(bassRoot + 12, stepDur * 1.8, .03);
      if (step % 2 === 1 && Math.random() > .25) arpNote((bar * 3 + step) % 5, .0125);
      if (track.style === "funk" && step === 7 && bar % 2 === 1) stab(.016);
      break;
    default: // folk
      if (step === 0) bass(bassRoot, stepDur * 3, .042);
      if (step === 4) bass(bassRoot + 7, stepDur * 3, .036);
      if (step === 2 || step === 6) stab(.015);
      if (step % 2 === 1 && Math.random() < .35) arpNote((bar + step) % 4, .011);
  }
  // Delikatna perkusja / faktura per strefa
  const percVol = duck;
  switch (track.perc) {
    case "soft":
      if (step === 0) drumHit(.026 * percVol, true, t, dest);
      if (step % 2 === 1 && Math.random() > .3) playMusicNoise(t, .05, .006 * percVol, 6500, "highpass", dest);
      break;
    case "shaker":
      if (step === 0) drumHit(.022 * percVol, true, t, dest);
      if (step % 2 === 1) playMusicNoise(t, .06, .009 * percVol, 7000, "highpass", dest);
      break;
    case "brush":
      if (step % 2 === 0) playMusicNoise(t, .09, .008 * percVol, 5200, "highpass", dest);
      if (step === 0 || step === 4) drumHit(.024 * percVol, true, t, dest);
      break;
    case "sea": // fala + lekki shaker
      if (step === 0) playMusicNoise(t, barDur, .007 * percVol, 650, "lowpass", dest);
      if (step % 2 === 1 && Math.random() > .4) playMusicNoise(t, .05, .005 * percVol, 7000, "highpass", dest);
      break;
    case "chug": // pociąg: stukot kół
      if (step % 2 === 0) playMusicNoise(t, .07, .013 * percVol, 900, "bandpass", dest);
      if (step === 0 || step === 4) drumHit(.034 * percVol, true, t, dest);
      if (step === 7) playMusicNoise(t, .04, .007 * percVol, 2400, "bandpass", dest);
      break;
    case "tribal":
      if (step === 0 || step === 6) drumHit(.032 * percVol, true, t, dest);
      if (step === 3) drumHit(.024 * percVol, false, t, dest);
      if (bar % 4 === 3 && step === 7) drumHit(.028 * percVol, false, t, dest); // fill co 4 takty
      if (step % 2 === 1) playMusicNoise(t, .05, .008 * percVol, 6800, "highpass", dest);
      break;
  }
}

function scheduleCombatStep(deck, t, stepDur, chord) {
  const ci = combatIntensity, track = deck.track, { bar, step } = deck, dest = deck.gain;
  const cbar = bar % COMBAT_MUSIC.bars, section = Math.floor(cbar / 8);
  const density = [.45, .75, .65, 1][section];
  const bassRoot = track.root - 12 + chord[0];
  // bas ósemkowy (sekcja 0 oszczędna, 2 synkopowana)
  const bassPattern = [0, 0, 12, 0, 7, 0, 10, 12];
  const bassOn = section === 0 ? (step === 0 || step === 4)
    : section === 2 ? step !== 2 : true;
  if (bassOn && step < bassPattern.length)
    playMusicNote("bass", bassRoot + bassPattern[step], t, stepDur * .92, .034 * ci, dest);
  // bębny
  if (step === 0 || (track.beats === 4 && step === 4)) drumHit(.095 * ci, true, t, dest);
  if (step === (track.beats === 4 ? 2 : 4) || step === 6)
    playMusicNoise(t, .11, .034 * ci, 1800, "bandpass", dest);
  if (section >= 1 && step % 2 === 1) playMusicNoise(t, .04, .01 * ci, 7200, "highpass", dest);
  if (cbar % 4 === 3 && step >= 6) drumHit(.05 * ci, false, t, dest); // tom fill
  // napięte staccato smyczków z fraz motywu walki (harmonia strefy)
  const phrase = COMBAT_MUSIC.form[Math.floor(cbar / 4) % COMBAT_MUSIC.form.length];
  const events = musicPhraseEvents(COMBAT_MUSIC.phrases, phrase)[cbar % 4] || [];
  for (const ev of events) {
    if (ev.step !== step || ev.deg === null) continue;
    if (Math.random() > .25 + .75 * ci * density) continue;
    playMusicNote(COMBAT_MUSIC.instrument, degreeToMidi(track, ev.deg), t,
      Math.min(ev.dur * stepDur, .24), .03 * ci, dest);
  }
  if (section >= 2 && step === 0) // akordowy „hit” na wejście sekcji
    [0, 2].forEach((i) => playMusicNote(COMBAT_MUSIC.instrument,
      chordToneMidi(track, chord, i, 1), t, stepDur * 3, .017 * ci, dest));
}

function scheduleMusicStep(deck, time) {
  const track = deck.track, { bar, step } = deck;
  const stepDur = 60 / track.bpm / 2;
  const t = time + (step % 2 === 1 ? (track.swing || 0) * stepDur : 0);
  const isActive = deck === musicDeck;
  const duck = isActive ? 1 - combatIntensity * .55 : 1;
  const group = Math.floor(bar / 4);
  const dyn = .92 + .1 * Math.sin(group * 1.25 + deck.loop * .7); // łuk dynamiki sekcji
  const chord = track.chords[bar % track.chords.length];
  const phrase = track.form[group % track.form.length];
  const events = trackPhraseEvents(track, phrase)[bar % 4] || [];
  for (const ev of events) {
    if (ev.step !== step) continue;
    if (ev.deg === null) { // czasem błysk arppegia w pauzie (ornament)
      if (step % 2 === 0 && Math.random() < .1 * track.density)
        playMusicNote(track.arp, chordToneMidi(track, chord, (bar + step) % 4, 1), t, stepDur * 2, .012 * duck, deck.gain);
      continue;
    }
    const dur = ev.dur * stepDur;
    playMusicNote(track.instrument, degreeToMidi(track, ev.deg), t, dur, .052 * dyn * duck, deck.gain);
    // kontramelodia w drugiej połowie utworu (co druga pętla odwrotnie)
    if (group >= 4 && ev.dur >= 2 && (deck.loop + group) % 2 === 0)
      playMusicNote(track.arp, degreeToMidi(track, ev.deg - 2), t, dur, .017 * dyn * duck, deck.gain);
    // losowe ornamenty: przednutka/echo oktawy — pętla nie jest identyczna
    if (ev.dur >= 3 && Math.random() < .22)
      playMusicNote(track.instrument, degreeToMidi(track, ev.deg + (Math.random() < .5 ? 1 : -1)),
        t + dur * .58, stepDur * 1.2, .016 * dyn * duck, deck.gain);
    else if (ev.dur >= 2 && Math.random() < .1)
      playMusicNote(track.arp, degreeToMidi(track, ev.deg + (MUSIC_SCALES[track.mode] || []).length),
        t + dur * .5, stepDur * 1.5, .011 * dyn * duck, deck.gain);
  }
  scheduleAccompaniment(deck, t, stepDur, chord, duck * dyn);
  if (isActive && combatIntensity > .03 && deck.id !== "map1" && deck.id !== "map2")
    scheduleCombatStep(deck, t, stepDur, chord);
}

function createMusicDeck(id, now) {
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(.0001, now);
  gain.gain.linearRampToValueAtTime(1, now + MUSIC_CROSSFADE); // crossfade wejścia
  gain.connect(musicBus);
  return { id, track: MUSIC_TRACKS[id], bar: 0, step: 0, loop: 0,
    nextTime: now + .06, gain, fadeEnd: 0 };
}
function fadeOutDeck(deck, now) {
  deck.gain.gain.cancelScheduledValues(now);
  deck.gain.gain.setValueAtTime(Math.max(deck.gain.gain.value, .0001), now);
  deck.gain.gain.linearRampToValueAtTime(.0001, now + MUSIC_CROSSFADE); // crossfade wyjścia
  deck.fadeEnd = now + MUSIC_CROSSFADE + .1;
  fadingDecks.push(deck);
  for (const old of fadingDecks.slice(0, -2)) { // szybkie przełączanie: starsze znikają prędzej
    old.gain.gain.cancelScheduledValues(now);
    old.gain.gain.setTargetAtTime(.0001, now, .05);
    old.fadeEnd = Math.min(old.fadeEnd, now + .25);
  }
}
function desiredMusicTrackId() {
  if (!settings.music || !state || state.mode === "title") return null;
  if (mapMusicWanted || state.mode === "map") return state.act === 2 ? "map2" : "map1";
  return MUSIC_TRACKS[state.zoneId] ? state.zoneId : "farm";
}
function musicTick() {
  if (!audioCtx) {
    if (settings.music && state && state.mode !== "title") ensureAudio();
    if (!audioCtx) return;
  }
  ensureMusicBus();
  const now = audioCtx.currentTime;
  const desired = desiredMusicTrackId();
  if (desired !== (musicDeck && musicDeck.id)) {
    if (musicDeck) fadeOutDeck(musicDeck, now);
    musicDeck = desired ? createMusicDeck(desired, now) : null;
  }
  combatTarget = musicDeck && state && state.mode === "playing" &&
    musicDeck.id !== "map1" && musicDeck.id !== "map2" ? combatThreat() : 0;
  combatIntensity += (combatTarget - combatIntensity) * (combatTarget > combatIntensity ? .2 : .07);
  if (combatTarget === 0 && combatIntensity < .02) combatIntensity = 0;
  for (const deck of [musicDeck, ...fadingDecks]) {
    if (!deck) continue;
    if (deck.nextTime < now - .25) deck.nextTime = now + .05; // po zawieszeniu karty: bez zalewu nut
    const stepDur = 60 / deck.track.bpm / 2;
    let guard = 0;
    while (deck.nextTime < now + MUSIC_LOOKAHEAD && guard++ < 24) {
      scheduleMusicStep(deck, deck.nextTime);
      deck.nextTime += stepDur;
      if (++deck.step >= deck.track.beats * 2) {
        deck.step = 0;
        if (++deck.bar >= deck.track.bars) { deck.bar = 0; deck.loop++; }
      }
    }
  }
  fadingDecks = fadingDecks.filter((deck) => {
    if (now <= deck.fadeEnd) return true;
    try { deck.gain.disconnect(); } catch (_) {}
    return false;
  });
}
function startMusicEngine() {
  ensureAudio(); if (!audioCtx) return;
  ensureMusicBus();
  if (!musicTimer) musicTimer = setInterval(musicTick, MUSIC_TICK_MS);
  musicTick();
}
function startMapMusic() {
  if (mapMusicWanted && musicTimer) return; // wołane co klatkę animacji mapy
  mapMusicWanted = true;
  if (settings.music) startMusicEngine();
}
function stopMapMusic() {
  mapMusicWanted = false;
  if (musicTimer) musicTick(); // crossfade z powrotem do utworu strefy
}

/* ---------- Pętla gry: stały krok + adaptacyjna jakość ---------- */
let lastTime = 0, accumulator = 0, fpsFrames = 0, fpsTime = 0, fpsValue = 60, lowFpsTime = 0;
const STEP = 1 / 60;
function update(dt) {
  if (!state) return;
  if (actTransition) {
    actTransition.t += dt;
    if (actTransition.t >= actTransition.dur) finishActTransition();
    return;
  }
  if (portalTransition) { // 8.4: świat czeka, aż drużyna przejdzie przez portal
    portalTransition.t += dt;
    if (portalTransition.t >= portalTransition.dur) portalTransition = null;
    return;
  }
  if (state.mode === "playing") placeTeamAroundPlayer();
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
    updateV6(worldDt);
    updateV8(worldDt);
    updateAct2Levels(worldDt);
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
  if (document.hidden) { saveGame(true); accumulator = 0; lastTime = 0; stopSetkaVoice(); }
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
  ensureChallenges();
  onEnterZone(state.zoneId, true);
  applyAccessibility();
  updateHud(true);
  toast(save?.migrated ? "💾 Przeniesiono jajka i łyżki ze starego zapisu" : `✨ ${zone().name} · ${WEATHER_LABEL[state.weather.kind]}`);
  startMusicEngine();
}
function togglePause(force) {
  if (!state || state.mode === "title") return;
  const open = force !== undefined ? force : $("#pauseMenu").hidden;
  $("#pauseMenu").hidden = !open;
  if (open) {
    if (state.mode === "playing") state.mode = "paused";
    $("#pauseTitle").textContent = "⏸️ Pauza";
    $("#ngPlusButton").hidden = state.mode !== "win" && !state.finished;
    const ab = $("#act2Button"); if (ab) ab.hidden = !(state.finished || state.act2.started);
    $("#pauseText").textContent = `Czas: ${fmtTime(state.time)} · Wynik: ${state.score} · Zadanie: ${quest().title}`;
    renderAchievements(); syncSettingsUi(); renderSaveSlots();
  } else if (state.mode === "paused") state.mode = "playing";
}
function syncSettingsUi() {
  document.querySelectorAll("#difficultySeg button").forEach((b) => b.classList.toggle("active", b.dataset.diff === settings.difficulty));
  document.querySelectorAll("#qualitySeg button").forEach((b) => b.classList.toggle("active", b.dataset.quality === settings.quality));
  $("#musicToggle").checked = settings.music;
  document.querySelectorAll("#musicVolumeSeg button").forEach((b) => b.classList.toggle("active", b.dataset.musicvolume === (settings.musicVolume || "medium")));
  $("#soundToggle").checked = settings.sound;
  const vt = $("#voiceToggle"); if (vt) vt.checked = settings.voice !== false;
  $("#fpsToggle").checked = settings.fps;
  $("#shakeToggle").checked = settings.shake !== false;
  $("#fps").hidden = !settings.fps;
  $("#musicButton").textContent = settings.music ? "🎵" : "🔇";
  const ts = $("#textScaleSeg");
  if (ts && ts.querySelectorAll) ts.querySelectorAll("button").forEach((b) => b.classList.toggle("active", Number(b.dataset.scale) === (settings.textScale || 1)));
  const hc = $("#contrastToggle"); if (hc) hc.checked = !!settings.highContrast;
  const rs = $("#reduceShakeToggle"); if (rs) rs.checked = settings.shake === false;
  document.querySelectorAll("[data-remap]").forEach((b) => {
    const a = b.dataset.remap;
    b.textContent = `${a}: ${((settings.keymap || {})[a] || "?").toUpperCase()}`;
  });
  applyAccessibility(); applyHudSettings();
  $("#soundButton").textContent = settings.sound ? "🔊" : "🔇";
}

/* ---------- Wejście ---------- */
let remapAction = null;
window.addEventListener("keydown", (event) => {
  if (actTransition) { skipActTransition(); return; }
  if (portalTransition) { skipPortalTransition(); return; } // 8.4: pomiń przejście (po 0,3 s), reszta klawiszy czeka
  const key = event.key.toLowerCase();
  if (["arrowleft", "arrowright", "arrowup", "arrowdown", " ", "tab"].includes(key)) event.preventDefault();
  if (remapAction) {
    settings.keymap = settings.keymap || {};
    settings.keymap[remapAction] = key;
    toast(`⌨️ Klawisz „${remapAction}” = ${key.toUpperCase()}`);
    remapAction = null; saveSettings(); syncSettingsUi();
    return;
  }
  const km = settings.keymap || {};
  const isKey = (action, fallback) => key === (km[action] || fallback);
  if (!event.repeat && state) {
    if (state.mini && state.mini.kind === "rhythm" && key.startsWith("arrow")) miniAction(key);
    else if (state.mini && state.mini.kind === "fishing" && key === " ") miniAction("space");
    else if (state.mini && state.mini.kind === "feed" && key === "g") throwGrain();
    else if (key === "f9" || key === "`") { event.preventDefault(); toggleHud(); }
    else if (isKey("interact", "e") || key === "enter") doInteract();
    else if (isKey("attack", "j")) attack();
    else if (isKey("overdrive", "f")) activateOverdrive();
    else if (isKey("activities", "g")) { if ($("#activities").hidden) openActivities(); else closeActivities(); }
    else if (isKey("photo", "p")) togglePhoto();
    else if (isKey("switchHero", "q")) switchHero();
    else if (isKey("inventory", "i")) toggleV6Panel("backpack");
    else if (isKey("journal", "tab")) toggleV6Panel("journal");
    else if (key === "u") toggleV6Panel("skills");
    else if (key === "o") toggleV6Panel("collections");
    else if (key === "h") toggleV6Panel("home");
    else if (key === "k") toggleV6Panel("craft");
    else if (key === "r") toggleRadial();
    else if (state.radialOpen && ["1", "2", "3", "4", "5", "6"].includes(key)) radialAction(Number(key) - 1);
    else if (key === "x") useAllyPower();
    else if (key === "shift") useAbility();
    else if (key === "v") careFeed();
    else if (key === "c") carePet();
    else if (key === "b") carePlay();
    else if (key === "n") careSleep(false);
    else if (key === "l") toast(`🐈‍⬛ Lucyfer: „${quest().title}. ${quest().desc}”`);
    else if (isKey("map", "m")) { if ($("#worldMap").hidden) openMap(); else closeMap(); }
    else if (key === "escape") {
      if (state.photo) togglePhoto(false);
      else if (state.mini) cancelMini();
      else if (!$("#activities").hidden) closeActivities();
      else if (!$("#worldMap").hidden) closeMap();
      else if (!$("#shop").hidden) closeShop();
      else if (!$("#v6Panel").hidden) closeV6Panel();
      else if (state.radialOpen) toggleRadial(false);
      else togglePause();
    }
  }
  keys.add(key);
});
window.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
window.addEventListener("blur", () => { keys.clear(); joy.x = 0; joy.y = 0; });
document.addEventListener("visibilitychange", () => { if (document.hidden) { keys.clear(); joy.x = 0; joy.y = 0; } });
canvas.addEventListener("pointerdown", (e) => {
  ensureAudio();
  if (actTransition) { skipActTransition(); return; }
  if (portalTransition) { skipPortalTransition(); return; } // 8.4: pomiń przejście (po 0,3 s), bez ataku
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
  if (Math.abs(joy.x) < .18 && Math.abs(joy.y) < .18) { /* martwa strefa joysticka */ }
  const len = Math.hypot(dx, dy);
  if (len < .14) { dx = 0; dy = 0; }
  else if (len > 1) { dx /= len; dy /= len; }
  joy.x = dx; joy.y = dy;
  knob.style.transform = `translate(calc(-50% + ${dx * 34}px), calc(-50% + ${dy * 34}px))`;
}

/* Przyciski */
$("#startButton").onclick = () => startGame(false);
$("#continueButton").onclick = () => startGame(true);
$("#howButton").onclick = () => { $("#howTo").hidden = !$("#howTo").hidden; };
$("#dialogNext").onclick = advanceDialog;
preloadSignatureVoices();
$("#setkaNext").onclick = advanceDialog;
$("#setkaVoice").onclick = () => {
  settings.voice = settings.voice === false;
  if (settings.voice && !settings.sound) settings.sound = true;
  saveSettings(); syncSettingsUi(); syncSetkaVoiceButton();
  if (settings.voice) speakSetka(setkaCurrentLine); else stopSetkaVoice();
};
$("#allyPowerButton").onclick = useAllyPower;
$("#questTracker").onclick = () => $("#questTracker").classList.toggle("expanded");
$("#lucyferWidget").onclick = (e) => { if (!e.target.closest(".care-actions")) $("#lucyferWidget").classList.toggle("expanded"); };
$("#hudTl").onclick = (e) => { if (!e.target.closest("button")) $("#hudTl").classList.toggle("expanded"); };
$("#hudHint").onclick = () => toggleHud(false);
document.querySelectorAll("#hudSizeSeg button").forEach((b) => {
  b.onclick = () => { settings.hudSize = b.dataset.hudsize; saveSettings(); applyHudSettings(); };
});
document.querySelectorAll("#hudOpacitySeg button").forEach((b) => {
  b.onclick = () => { settings.hudOpacity = Number(b.dataset.hudopacity); saveSettings(); applyHudSettings(); };
});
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
$("#musicButton").onclick = () => { settings.music = !settings.music; saveSettings(); syncSettingsUi(); startMusicEngine(); };
$("#soundButton").onclick = () => { settings.sound = !settings.sound; if (!settings.sound) stopSetkaVoice(); saveSettings(); syncSettingsUi(); syncSetkaVoiceButton(); };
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
$("#musicToggle").onchange = (e) => { settings.music = e.target.checked; saveSettings(); syncSettingsUi(); startMusicEngine(); };
document.querySelectorAll("#musicVolumeSeg button").forEach((b) => {
  b.onclick = () => { settings.musicVolume = b.dataset.musicvolume; saveSettings(); syncSettingsUi(); applyMusicVolume(); if (settings.music) startMusicEngine(); };
});
$("#soundToggle").onchange = (e) => { settings.sound = e.target.checked; if (!settings.sound) stopSetkaVoice(); saveSettings(); syncSettingsUi(); syncSetkaVoiceButton(); };
$("#voiceToggle").onchange = (e) => { settings.voice = e.target.checked; if (!settings.voice) stopSetkaVoice(); else speakSetka(setkaCurrentLine); saveSettings(); syncSettingsUi(); syncSetkaVoiceButton(); };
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
{ const ab = $("#act2Button"); if (ab) ab.onclick = () => enterAct2();
  const at = $("#act2TitleButton"); if (at) at.onclick = () => enterAct2();
  const ms = $("#mapActSwitch"); if (ms) ms.onclick = () => switchAct(state.act === 2 ? 1 : 2); }
$("#shakeToggle").onchange = (e) => { settings.shake = e.target.checked; saveSettings(); };
$("#touchInteract").onclick = doInteract;
$("#touchAttack").onclick = attack;
$("#touchPet").onclick = carePet;
$("#touchSwitch").onclick = switchHero;


/* ================================================================
   WERSJA 9.0 — AKT II: Wielka Księga Smaków.
   Świat traci smak i kolor: Frigo Camelo zamroził Księgę Smaków
   w Arce-Lodówce. Drużyna zbiera 6 Składników Legend od nowych
   Strażników Smaku, odzyskuje Księgę i gotuje smaki od nowa.
   Postępy Aktu I (poziom, umiejętności, ekwipunek, jajka, więź
   z Lucyferem, sojusznicy Rady jako wspomnienia) zostają.
   ================================================================ */
const ACT2_CHARS = {
  chimpanzini: { name: "Chimpanzini Bananini", zone: "jungle", img: "brainrotChimpanzini", emoji: "🍌", kind: "kura",
    seal: "Słodycz", bonus: "+5% prędkości drużyny (rytm dżungli)", loot: 45, quest: 2 },
  lirili: { name: "Lirili Larila", zone: "desert", img: "brainrotLirili", emoji: "🌵", kind: "ges",
    seal: "Woda", bonus: "leczenie przy oazach i fontannach +serce", loot: 50, quest: 4 },
  rhino: { name: "Rhino Toasterino", zone: "toasttown", img: "brainrotRhino", emoji: "🍞", kind: "indyk",
    seal: "Chrupkość", bonus: "gorące tosty leczą drużynę (moc X + plecak)", loot: 55, quest: 6 },
  orangutini: { name: "Orangutini Ananasini", zone: "pineapple", img: "brainrotOrangutini", emoji: "🍍", kind: "indyk",
    seal: "Ogień", bonus: "odporność na ogień: tarcza przy wejściu do stref", loot: 60, quest: 8 },
  blueberrinni: { name: "Blueberrinni Octopusini", zone: "deep", img: "brainrotBlueberrinni", emoji: "🐙", kind: "kaczka",
    seal: "Głębia", bonus: "oddychanie pod wodą i skróty morskie (szybka podróż)", loot: 60, quest: 10 },
  giraffa: { name: "Giraffa Celeste", zone: "kitchen", img: "brainrotGiraffa", emoji: "🦒", kind: "ges",
    seal: "Zapach", bonus: "promień zapachów leczy drużynę (moc X)", loot: 70, quest: 14 },
  frigo: { name: "Frigo Camelo", zone: "ark", img: "brainrotFrigo", emoji: "🧊", kind: "indyk",
    seal: null, bonus: "mroźna moc Arki (moc X po sojuszu)", loot: 90, quest: 12 },
};
function defaultAct2State() {
  return { questIdx: 0, chars: {}, seals: 0, book: false, ending: null, finished: false,
    started: false, lastZone1: "basilica", lastZone2: "port", secretsFound: [], flags: {} };
}
function mergeAct2State(saved) {
  const base = defaultAct2State();
  if (!saved || typeof saved !== "object") return base;
  Object.assign(base, saved);
  base.questIdx = clamp(base.questIdx || 0, 0, QUESTS2.length - 1);
  if (!base.chars || typeof base.chars !== "object") base.chars = {};
  if (!Array.isArray(base.secretsFound)) base.secretsFound = [];
  if (!base.flags || typeof base.flags !== "object") base.flags = {};
  return base;
}
function serializeAct2() { return state.act2; }
function act2CharState(id) {
  if (!state.act2.chars[id]) state.act2.chars[id] = { state: "unknown", seal: false, met: false };
  return state.act2.chars[id];
}
function act2Seals() { return Object.keys(ACT2_CHARS).filter((id) => ACT2_CHARS[id].seal && act2CharState(id).seal).length; }
function act2Allies() { return Object.keys(ACT2_CHARS).filter((id) => act2CharState(id).state === "ally"); }
function act2Unlocked(save) {
  if (typeof location !== "undefined" && /[?&]akt2=1/.test(location.search || "")) return true;
  const sv = save || loadSave();
  if (typeof state !== "undefined" && state && (state.finished || state.ngPlus > 0 || (state.act2 && state.act2.started))) return true;
  return !!(sv && (sv.finished || (sv.ngPlus || 0) > 0 || (sv.act2 && sv.act2.started)));
}
function act2GainSeal(id) {
  const b = ACT2_CHARS[id], st = act2CharState(id);
  if (!b.seal || st.seal) return;
  st.seal = true;
  state.act2.seals = act2Seals();
  addItem("sealItem", 1, true);
  unlockAchievement("seal1");
  if (act2Seals() >= 6) unlockAchievement("seals6");
  addTrophy(`🧂 Składnik Legend: ${b.seal} (${b.name})`);
  toast(`🧂 Składnik Legend: ${b.seal} — ${act2Seals()}/6. Strona Księgi Smaków znów pachnie!`);
  // Szybka podróż z mapy też jest legalną drogą: nie zostawiaj zadania w tyle.
  while (state.act2.questIdx <= b.quest && state.act2.questIdx < QUESTS2.length - 1) advanceQuest();
}
function act2Ally(id) {
  const b = ACT2_CHARS[id], st = act2CharState(id);
  if (st.state === "ally") return false;
  st.state = "ally";
  unlockAchievement("act2Ally");
  gainXp(80, "Strażnicy Smaku");
  toast(`💛 ${b.name} dołącza do drużyny jako sojusznik! Bonus: ${b.bonus}. Moc: klawisz X.`);
  partySay(1, "Spokojnie. Kolejny Strażnik Smaku po naszej stronie.");
  fanfare(); updateHud(true);
  act2GainSeal(id);
  if (id === "frigo") act2GainBook();
  saveGame(true);
  return true;
}
function act2Offend(id) {
  const st = act2CharState(id);
  if (st.state === "unknown") st.state = "offended";
  toast(`😤 ${ACT2_CHARS[id].name} jest obrażony. Lucyfer: „Strażnicy Smaku mają uczucia. Prezent może pomóc”`);
  updateHud(true);
}
function act2GainBook() {
  if (state.act2.book) return;
  state.act2.book = true;
  addItem("bookItem", 1, true);
  bigBanner("📖 WIELKA KSIĘGA SMAKÓW ODZYSKANA 📖", 2.4);
  toast("📖 Księga Smaków rozmrożona! Zanieście ją do Kuchni Świata z sześcioma Składnikami Legend.");
  fanfare();
  while (state.act2.questIdx <= 12 && state.act2.questIdx < QUESTS2.length - 1) advanceQuest();
  saveGame(true);
}
function act2Defeated(id) {
  const b = ACT2_CHARS[id], st = act2CharState(id);
  st.state = "defeated";
  state.eggs += b.loot; state.eggsTotal += b.loot;
  gainXp(90, "Strażnicy Smaku");
  bigBanner(`${b.emoji} ${b.name.toUpperCase()} POKONANY ${b.emoji}`, 2.2);
  toast(`⚔️ +${b.loot}🥚 łupu. Lucyfer: „Składnik mamy, sojusznika nie — Kuchnia to zapamięta”`);
  fanfare(); updateHud(true);
  act2GainSeal(id);
  if (id === "frigo") act2GainBook();
  saveGame(true);
  setTimeout(() => { if (state.mode === "playing") startDialog([{ speaker: b.name, img: b.img, setka: id, voice: `${id}-defeated`,
    text: "…Wygrałyście, drużyno. Smaki i tak wrócą, bo ktoś o nie walczył. Pamiętajcie tylko, żeby czasem smakować powoli." }]); }, 1400);
}
function act2Fight(id) {
  const b = ACT2_CHARS[id];
  const p = state.player;
  const e = EN(b.kind, clamp(p.x + p.facing * 340, 180, ZW - 180), clamp(p.y - 60, 350, ZH - 90));
  e.brainrotId = id; e.brainrotName = `${b.emoji} ${b.name}`;
  zone().enemies.push(e);
  ensureEnemy(e);
  e.hp = Math.round(e.hp * (id === "frigo" ? 1.7 : 1.25)); e.maxHp = e.hp;
  toast(`⚔️ ${b.name} staje do walki! Łyżka J, drużyno!`);
  partySay(2, "STRAŻNIK SMAKU WALCZY O SKŁADNIK?! ŁYŻKA J!");
  addShake(5); cluck();
  return e;
}
function act2AllyLine(id) {
  return {
    chimpanzini: "Słodycz wraca, drużyno! Składnik wasz, a ja biegnę z wami — smaki znów będą prawdziwe!",
    lirili: "Idę z wami, powoli i pewnie. Oaza zawsze poczeka z wodą, która znów będzie smakować jak woda.",
    rhino: "Tosty chrupiące, Składnik wasz! Jak zgłodniejecie w drodze, mój toster zawsze ma dla was kromkę.",
    orangutini: "Z góry widzę całą mapę i waszą odwagę. Składnik wasz — a ogień wulkanu was nie ruszy, dopóki ja czuwam.",
    blueberrinni: "Płynę z wami wszystkimi ośmioma ramionami. Pod wodą będziecie oddychać jak u siebie w domu.",
    giraffa: "Kuchnia pachnie jak dawniej, a ja widzę drogę do domu. Idźcie za zapachem, drużyno — zawsze was znajdę.",
    frigo: "Może smak nie trzeba konserwować, tylko dzielić. Zostaję. Arka poczeka, aż sami zdecydujecie, co dalej.",
  }[id] || "…";
}
function act2Talk(npc) {
  const id = npc.id, b = ACT2_CHARS[id];
  if (!b) return false;
  const st = act2CharState(id), img = b.img;
  seeSpecies(id);
  if (id === "giraffa" && state.act2.questIdx >= 14 && !state.act2.finished && st.seal && state.act2.book) return act2Finale();
  if (st.state === "ally") {
    startDialog([
      { speaker: b.name, img, voice: `${id}-allyline`, text: act2AllyLine(id) },
      { speaker: "Lucyfer", img: "lucyfer", text: `Składniki: ${act2Seals()}/6${state.act2.book ? " · Księga Smaków odzyskana" : ""}. Moc ${b.name} przywołasz klawiszem X. Cel: ${quest().title}.` },
    ]);
    return true;
  }
  if (st.state === "defeated") {
    startDialog([{ speaker: b.name, img, setka: id, voice: `${id}-defeated`, text: "…Wygrałyście uczciwie, więc idźcie dalej ratować smaki. Ja zostaję i pilnuję swojego miejsca na mapie — tym razem w kolorze." }]);
    return true;
  }
  if (st.state === "offended") {
    startDialog([{ speaker: b.name, img, text: "Jestem obrażony i mam ku temu powody. Składnika nie oddam, dopóki nie przeprosicie prezentem — albo nie wygracie go w walce.",
      choices: [
        { label: "🎁 Przeproś prezentem (ryba/pióro/5🥚)", effect: () => { if (giveGift(npc)) { st.state = "unknown"; toast(`💛 ${b.name} wybacza. Porozmawiaj jeszcze raz.`); } } },
        { label: "⚔️ Walcz o Składnik", effect: () => act2Fight(id) },
        { label: "👋 Odejdź", effect: () => {} },
      ] }]);
    return true;
  }
  const firstMet = !st.met; st.met = true;
  const intro = {
    chimpanzini: [
      { speaker: b.name, img, voice: "chimpanzini-intro", chant: "chimpanzini", text: "Chimpanzini Bananini! Strażnik Słodyczy z Dżungli Bananowej. Świat traci smak, bo Frigo Camelo zamroził Wielką Księgę Smaków — moje banany smakują już jak wata. Pomóżcie mi w rytmie dżungli, a Składnik Legend jest wasz!" },
      { speaker: "Marcin", img: "marcin", text: "MAŁPKA. W BANANIE. PILNUJE SŁODYCZY ŚWIATA. …Dobra, po Radzie Absurdu to już prawie normalne. Prawie!" },
      { speaker: "Lucyfer", img: "lucyfer", text: "Zasady są proste: powtórzycie rytm dżungli w mini-grze, a Chimpanzini odda Składnik Słodyczy i dołączy do nas. Możecie też walczyć — ale sojusznika wtedy nie będzie.",
        choices: [
          { label: "🎵 Rytm dżungli (mini-gra)", effect: () => { state.v6.brainrotPending = { id, mini: "rhythm", act2: true }; startMini("rhythm"); } },
          { label: "🍌 Negocjuj: oddaj 15🥚 na banany", effect: () => { if (state.eggs >= 15) { state.eggs -= 15; act2Ally(id); } else toast("🥚 Za mało jajek na banany legendy"); } },
          { label: "⚔️ Walcz o Składnik", effect: () => act2Fight(id) },
        ] },
    ],
    lirili: [
      { speaker: b.name, img, voice: "lirili-intro", chant: "lirili", text: "Lirili Larila, Strażniczka Wody. Słoń, kaktus i sandały — w tej kolejności. Bez Księgi Smaków nawet woda z oazy smakuje jak nic. Napijcie się i posłuchajcie: Składnik oddam tym, którzy nie spieszą się przez piasek." },
      { speaker: "Piotr", img: "piotr", text: "Spokojnie. Pustynia uczy cierpliwości. My też umiemy powoli." },
      { speaker: "Lirili Larila", img, text: "Zagadka, drużyno: co smakuje najlepiej, choć nie ma żadnego smaku — i bez czego żaden przepis nie działa?",
        choices: [
          { label: "💧 Woda", effect: () => { startDialog([{ speaker: b.name, img, voice: "lirili-allyline", text: "Tak. Woda. Składnik jest wasz, a ja idę z wami — powoli i pewnie, jak rzeka przez pustynię." }], () => act2Ally(id)); } },
          { label: "🧂 Sól", effect: () => toast("🌵 Lirili: „Sól budzi smak, ale bez wody nie ma zupy. Pomyślcie jeszcze raz.”") },
          { label: "⚔️ Walcz o Składnik", effect: () => act2Fight(id) },
        ] },
    ],
    rhino: [
      { speaker: b.name, img, voice: "rhino-intro", chant: "rhino", text: "Rhino Toasterino, Strażnik Chrupkości! W Mieście Tostów śniadanie jest prawem, a ja jestem jego nosorożcem. Bez Księgi Smaków tosty smakują jak karton. Rozgrzejcie miasto, a Składnik Legend będzie wasz." },
      { speaker: "Marcin", img: "marcin", text: "NOSOROŻEC. TOSTER. Z TOSTAMI NA GRZBIECIE. I MAMY ROZGRZAĆ MIASTO. …Wiecie co? Po tym wszystkim śniadanie brzmi jak plan." },
      { speaker: "Lucyfer", img: "lucyfer", text: "Rhino odda Składnik Chrupkości, jeśli miasto znów zapachnie śniadaniem: przynieście mu 2 tosty z plecaka albo zapłaćcie 20 jajek na rozgrzanie piekarni. Walka też działa, ale chrupkość cierpi.",
        choices: [
          { label: "🍞 Oddaj 2 tosty z plecaka", effect: () => { if ((state.v6.inv.toast || 0) >= 2) { removeItem("toast", 2); act2Ally(id); } else toast("🍞 Brakuje tostów — zbierz je w Mieście Tostów"); } },
          { label: "🥚 Zapłać 20🥚 na rozgrzanie piekarni", effect: () => { if (state.eggs >= 20) { state.eggs -= 20; act2Ally(id); } else toast("🥚 Za mało jajek"); } },
          { label: "⚔️ Walcz o Składnik", effect: () => act2Fight(id) },
        ] },
    ],
    orangutini: [
      { speaker: b.name, img, voice: "orangutini-intro", chant: "orangutini", text: "Orangutini Ananasini, Strażnik Ognia! Wyspa, wulkan i ja — orangutan o sercu ananasa. Bez Księgi Smaków ogień nie przypieka, tylko grzeje. Udowodnijcie, że czujecie smak przygody, a Składnik jest wasz." },
      { speaker: "Ogórczak", img: "ogorczak", text: "Orangutini, my już raz uratowaliśmy świat łyżką i przyjaźnią. Smak przygody czujemy codziennie. Wyścig po wyspie?" },
      { speaker: "Lucyfer", img: "lucyfer", text: "Wyścig z Kaczką-GPS o przyjaźń Orangutiniego — albo 2 kokosy z plecaka, albo walka. Wybierajcie, drużyno.",
        choices: [
          { label: "🦆 Wyścig po wyspie (mini-gra)", effect: () => { state.v6.brainrotPending = { id, mini: "race", act2: true }; startMini("race"); } },
          { label: "🥥 Oddaj 2 kokosy", effect: () => { if ((state.v6.inv.coconut || 0) >= 2) { removeItem("coconut", 2); act2Ally(id); } else toast("🥥 Brakuje kokosów — zbierz je na wyspie"); } },
          { label: "⚔️ Walcz o Składnik", effect: () => act2Fight(id) },
        ] },
    ],
    blueberrinni: [
      { speaker: b.name, img, voice: "blueberrinni-intro", chant: "blueberrinni", text: "Blueberrinni Octopusini, Strażnik Głębin. W głębinach smaki się nie gubią, bo woda wszystko pamięta. Księga Smaków zamarzła w Arce Frigo, a ja mam Składnik i osiem ramion do pomocy. Tylko nie pytajcie, które ramię jest które." },
      { speaker: "Marcin", img: "marcin", text: "OŚMIORNICA. JAGODA. POD WODĄ. I MY TU ODDYCHAMY?! …Lucyfer, nie mów mi, że to normalne." },
      { speaker: "Lucyfer", img: "lucyfer", text: "Normalne nie, ale bezpieczne: Strażnik Głębin pozwala drużynie oddychać pod wodą. Oddajcie mu rybę z powierzchni jako prezent, a Składnik Głębi jest wasz.",
        choices: [
          { label: "🐟 Podaruj rybę z powierzchni", effect: () => { if (state.fish > 0) { state.fish--; act2Ally(id); } else toast("🐟 Brak ryby — złów ją w Porcie Smaków (G)"); } },
          { label: "🥚 Zapłać 25🥚 w perłach", effect: () => { if (state.eggs >= 25) { state.eggs -= 25; act2Ally(id); } else toast("🥚 Za mało jajek"); } },
          { label: "⚔️ Walcz o Składnik", effect: () => act2Fight(id) },
        ] },
    ],
    frigo: [
      { speaker: b.name, img, voice: "frigo-intro", chant: "frigo", text: "Frigo Camelo, kapitan Arki-Lodówki. Tak, zamroziłem Wielką Księgę Smaków. Nie ze złości — ze strachu. Nadchodzi Wielkie Zepsucie i tylko zamrożone smaki przetrwają. Zbierzcie Składniki, jeśli musicie. Księga i tak zostanie w lodzie." },
      { speaker: "Marcin", img: "marcin", text: "WIELBŁĄD. LODÓWKA. KAPITAN. ZAMROZIŁ SMAK ŚWIATA, BO SIĘ BAŁ. …Piotrze, on brzmi jak indyk. Znowu ratujemy kogoś, kto się bał?" },
      { speaker: "Piotr", img: "piotr", text: "Spokojnie, kapitanie. Smak, którego nikt nie próbuje, też znika. Tylko ciszej." },
      { speaker: "Lucyfer", img: "lucyfer", text: `Frigo boi się, że świat zapomni prawdziwe smaki — jak indyk bał się zapomnienia. Mamy ${act2Seals()}/6 Składników. Przekonajcie go, że smaki żyją, gdy się nimi dzielimy — albo walczcie o Księgę.`,
        choices: [
          { label: "💬 „Smak żyje, gdy się nim dzielimy”", effect: () => {
              if (act2Allies().length >= 3 || bondLevel() >= 3) {
                startDialog([{ speaker: b.name, img, voice: "frigo-allyline", text: "…Dzielić, nie konserwować. Sto lat nikt mi tego nie powiedział — wszyscy tylko chcieli otwierać moją lodówkę. Księga jest wasza. I ja też płynę z wami, jeśli pozwolicie." }], () => act2Ally(id));
              } else toast("🧊 Frigo: „Nie wierzę wam jeszcze. Zdobądźcie więcej sojuszników Strażników albo wzmocnijcie więź z Lucyferem.”");
            } },
          { label: "⚔️ Walcz o Księgę Smaków", effect: () => act2Fight(id) },
          { label: "👋 Odejdź", effect: () => {} },
        ] },
    ],
    giraffa: [
      { speaker: b.name, img, voice: "giraffa-intro", chant: "giraffa", text: "Giraffa Celeste, Strażniczka Kuchni Świata. Z mojej szyi widać wszystkie smaki świata — i to, jak blakną bez Księgi. Przynieście Składniki Legend, a ugotujemy rzeczywistość od nowa." },
      { speaker: "Lucyfer", img: "lucyfer", text: `Mamy ${act2Seals()}/6 Składników${state.act2.book ? " i Księgę Smaków" : ", ale bez Księgi Kuchnia nie ruszy"}. Giraffa odda ostatni Składnik, gdy drużyna będzie gotowa na finał.`,
        choices: [
          { label: "🦒 „Jesteśmy gotowi”", effect: () => { if (state.act2.book && act2Seals() >= 5) act2Ally(id); else toast("🍲 Giraffa: „Najpierw Księga i pięć Składników, drużyno. Kuchnia czeka.”"); } },
          { label: "⚔️ Walcz o Składnik", effect: () => act2Fight(id) },
          { label: "👋 Odejdź", effect: () => {} },
        ] },
    ],
  };
  if (!firstMet && intro[id] && intro[id][0]) delete intro[id][0].chant;
  startDialog(intro[id] || [{ speaker: b.name, img, text: "…" }]);
  return true;
}
function talkLucyferAct2() {
  const q = state.act2.questIdx;
  if (q === 0) {
    startDialog([
      { speaker: "Lucyfer 🐈‍⬛", img: "lucyfer", text: "Drużyno, mamy nowy problem i pachnie on… niczym. Dosłownie. Zupa smakuje jak woda, pierogi jak papier, a mapa świata blaknie, bo ktoś ukradł Wielką Księgę Smaków z Kuchni Świata." },
      { speaker: "Marcin", img: "marcin", text: "ŚWIAT TRACI SMAK?! I KOLOR?! A my dopiero co uratowaliśmy północ! Czy ten świat nie może pobyć uratowany chociaż tydzień?!" },
      { speaker: "Lucyfer", img: "lucyfer", text: "Złodziejem jest Frigo Camelo, wielbłąd-lodówka i kapitan Arki. Zamroził Księgę, bo wierzy, że tylko zamrożone smaki przetrwają Wielkie Zepsucie. Boi się zapomnienia smaków — brzmi znajomo, prawda?" },
      { speaker: "Piotr", img: "piotr", text: "Jak indyk. Spokojnie. Znam skrót przez archipelag." },
      { speaker: "Lucyfer", img: "lucyfer", text: "Plan: zbieramy 6 Składników Legend od Strażników Smaku — Słodycz, Wodę, Chrupkość, Ogień, Głębię i Zapach — odzyskujemy Księgę z Arki i gotujemy smaki od nowa w Kuchni Świata. Ja prowadzę węchem: kot wyczuwa smaki, których nie widać. A wasze postępy z Aktu I zostają: poziom, umiejętności, ekwipunek i moja więź też.",
        choices: [
          { label: "🍲 „Gotujemy smaki świata od nowa”", effect: () => bond(6) },
          { label: "🐟 „Najpierw ryba dla przewodnika”", effect: () => { if (state.fish > 0) { state.fish--; bond(8); state.care.happy = 100; toast("🐈‍⬛ Lucyfer: „Przewodnik nakarmiony. Węch ostry jak łyżka.”"); } else toast("🐟 Brak ryby — Lucyfer wzdycha teatralnie"); } },
        ] },
      { speaker: "Ogórczak", img: "ogorczak", text: "Czyli znów ratujemy świat, tylko tym razem od środka — od smaku. Razem, jak ogórki do słoika. Tylko tym razem słoik pachnie przyprawami!" },
    ], advanceQuest);
  } else {
    startDialog([{ speaker: "Lucyfer 🐈‍⬛", img: "lucyfer", text: `Cel: ${quest().title}. ${quest().desc} Składniki Legend: ${act2Seals()}/6${state.act2.book ? " · Księga odzyskana" : ""}. Węch mówi: idziemy dobrze.` }]);
  }
}
function act2InteractProp(prop) {
  if (prop.act2Id || prop.flavor) return act2LevelInteract(prop);
  if (prop.label && prop.label.includes("Wielki Garnek")) {
    if (state.act2.questIdx >= 14 && !state.act2.finished) { act2Finale(); return true; }
    toast(`🍲 Wielki Garnek Świata czeka na Księgę i 6 Składników (${act2Seals()}/6${state.act2.book ? ", Księga jest" : ", Księgi brak"}).`);
    return true;
  }
  if (prop.label && prop.label.includes("Koło sterowe")) {
    toast("☸️ Koło sterowe Arki skrzypi lodem. Frigo: „Arka płynie tam, gdzie smaki nie psują się nigdy.”");
    return true;
  }
  if (prop.label && prop.label.includes("Wodospad")) { toast("💦 Wodospad bananowy pachnie słodyczą. Chimpanzini: „Tu smakuje najlepiej!”"); return true; }
  if (prop.label && prop.label.includes("Wulkan")) { toast("🌋 Wulkan przypraw dymi cynamonem. Orangutini: „Ogień bez Księgi tylko grzeje. Z Księgą — przypieka!”"); return true; }
  if (prop.label && prop.label.includes("skrzynia")) {
    if (!state.act2.chestOpened) { state.act2.chestOpened = true; state.eggs += 40; state.eggsTotal += 40; addItem("berry", 2); toast("🧰 Zatopiona skrzynia: +40🥚 i jagody z głębin!"); fanfare(); }
    else toast("🧰 Skrzynia pusta. Głębiny oddały już swoje skarby.");
    return true;
  }
  if (prop.img === "fontanna" && act2CharState("lirili").state === "ally") {
    state.hearts = Math.min(state.maxHearts + 1, state.hearts + 1);
    toast("💧 Oaza Lirili: woda znów smakuje jak woda. +serce");
    burst(prop.x, prop.y - 60, "#7fd4ff", 18);
    return true;
  }
  return false;
}
function act2Finale() {
  if (act2Seals() < 6 || !state.act2.book) {
    toast(`🍲 Kuchnia czeka: Składniki ${act2Seals()}/6${state.act2.book ? "" : ", brak Księgi Smaków"}.`);
    return true;
  }
  const allies = act2Allies();
  const careBonus = bondLevel() >= 3;
  startDialog([
    { speaker: "Giraffa Celeste", img: "brainrotGiraffa", voice: "giraffa-allyline", text: `Sześć Składników, Księga Smaków i drużyna, która nie poddała się, gdy świat smakował jak papier. Sojusznicy: ${allies.length ? allies.map((id) => ACT2_CHARS[id].name).join(", ") : "sama drużyna"}. Wielki Garnek czeka.` },
    { speaker: "Lucyfer", img: "lucyfer", text: careBonus
      ? "Węch mi mówi, że zupa wyjdzie idealnie — bo dbaliście o mnie przez całą drogę, a kot, o którego się dba, wyczuwa proporcje lepiej niż przepis. Wrzucamy Składniki: Słodycz, Wodę, Chrupkość, Ogień, Głębię i Zapach."
      : "Wrzucamy Składniki: Słodycz, Wodę, Chrupkość, Ogień, Głębię i Zapach. Mój węch jest trochę głodny, ale drużyna da radę — jak zawsze." },
    { speaker: "Frigo Camelo", img: "brainrotFrigo", text: "Zanim ugotujecie… jedna strona Księgi. Tylko jedna. Żebym mógł konserwować wspomnienia smaków, gdyby Wielkie Zepsucie naprawdę nadeszło. Albo przywróćcie wszystko od razu i pozwólcie mi nauczyć się dzielić." },
    { speaker: "Marcin", img: "marcin", text: "DECZYJA O SMAKU ŚWIATA. ZNOWU MY. …Dobra. Dobra! Tylko mówcie powoli, bo to ważniejsze niż śniadanie. A śniadanie jest prawem." },
    { speaker: "Piotr", img: "piotr", text: "Spokojnie. Smak wraca tak czy inaczej. Wybieramy tylko, jak zapamiętamy tę drogę.",
      choices: [
        { label: "🌈 Przywróć smaki od razu, w pełni", effect: () => { state.act2.ending = "full"; } },
        { label: "📖 Oddaj Frigo jedną stronę na wspomnienia", effect: () => { state.act2.ending = "page"; } },
      ] },
    { speaker: "Ogórczak", img: "ogorczak", text: "Garnek bulgocze, kolory wracają na mapę, a zupa pachnie… zupą! Prawdziwą! Drużyno, ugotowaliśmy rzeczywistość od nowa!" },
  ], winAct2);
  return true;
}
function winAct2() {
  state.act2.finished = true; state.mode = "win";
  unlockAchievement("act2Win");
  bellSound(); fanfare();
  burst(state.player.x, state.player.y - 80, "#ffb347", 70);
  const page = state.act2.ending === "page";
  $("#pauseTitle").textContent = "🌈 Smaki świata uratowane!";
  $("#pauseText").textContent = (page
    ? "Frigo Camelo dostał jedną stronę Księgi Smaków i konserwuje na niej wspomnienia: smak pierwszego tostu, banan z dżungli i zupę, która znów smakuje jak zupa. Reszta świata gotuje w pełnych kolorach. "
    : "Wielka Księga Smaków wróciła do Kuchni Świata w całości, a Frigo Camelo uczy się dzielić smakami zamiast je zamrażać. Arka-Lodówka wozi teraz lody dla całej drużyny. ")
    + `Sojusznicy Strażników Smaku: ${act2Allies().length}/7 · Składniki Legend: ${act2Seals()}/6 · Więź z Lucyferem: poziom ${bondLevel()} · Wynik: ${state.score}. Piotr: „Wiedziałem, że będzie smacznie”. Marcin: „NIE WIEDZIAŁEŚ, ALE DOBRE!”`;
  $("#ngPlusButton").hidden = false;
  const ab = $("#act2Button"); if (ab) ab.hidden = true;
  $("#pauseMenu").hidden = false;
  renderAchievements(); saveGame(true);
}
function updateAct2Npc(npc, dt) {
  const p = state.player;
  const dp = Math.hypot(p.x - npc.x, p.y - npc.y);
  npc.speechT = Math.max(0, npc.speechT - dt);
  npc.greetCd = Math.max(0, npc.greetCd - dt);
  npc.fxT = (npc.fxT ?? Math.random() * 2) - dt;
  const near = dp < 260, t = state.time + npc.phase;
  const wanderR = { chimpanzini: 170, lirili: 60, rhino: 120, orangutini: 150, blueberrinni: 130, frigo: 80, giraffa: 70 }[npc.id] || 100;
  const speed = { chimpanzini: 2.6, lirili: .5, rhino: 1.6, orangutini: 1.4, blueberrinni: 1.1, frigo: .7, giraffa: .6 }[npc.id] || 1;
  npc.phase += dt * (2 + speed);
  const tx = near ? npc.homeX : npc.homeX + Math.cos(t * .5 * speed) * wanderR;
  const ty = near ? npc.homeY : npc.homeY + Math.sin(t * .9 * speed) * wanderR * .38;
  npc.facing = near ? (p.x >= npc.x ? 1 : -1) : (tx >= npc.x ? 1 : -1);
  npc.x += (tx - npc.x) * Math.min(1, dt * (1 + speed));
  npc.y += (ty - npc.y) * Math.min(1, dt * (1 + speed));
  npc.moving = !near;
  if (npc.fxT <= 0 && dp < 740) {
    npc.fxT = .6;
    const colors = { chimpanzini: "#ffe14d", lirili: "#7fd4ff", rhino: "#ffb347", orangutini: "#ff8a5c", blueberrinni: "#7a6cff", frigo: "#b8ecff", giraffa: "#ffd98a" };
    burst(npc.x, npc.y - 110, colors[npc.id] || "#ffd23f", 3);
  }
  if (state.mode === "playing" && dp < 260 && npc.greetCd <= 0) {
    npc.speech = CHARACTER_PROFILES[npc.id].catchphrase;
    npc.speechT = 3.2; npc.greetCd = 30;
  }
  return true;
}
function drawAct2ZoneLife(time) {
  const t = time / 1000, id = state.zoneId;
  const R = (seed) => { const v = Math.sin(seed * 127.1) * 43758.5453; return v - Math.floor(v); };
  if (["port", "jungle", "pineapple", "toasttown"].includes(id)) { // ptaki / mewy
    ctx.strokeStyle = "rgba(20,26,48,.6)"; ctx.lineWidth = 2.4; ctx.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      const bx = ((R(i + 21) * 2600 + t * (36 + i * 7)) % 2700) - 150;
      const by = 90 + R(i + 31) * 170 + Math.sin(t * 1.4 + i * 2) * 12;
      const flap = Math.sin(t * 9 + i * 1.7) * 6;
      ctx.beginPath(); ctx.moveTo(bx - 11, by - flap); ctx.quadraticCurveTo(bx - 4, by + 3, bx, by);
      ctx.quadraticCurveTo(bx + 4, by + 3, bx + 11, by - flap); ctx.stroke();
    }
  }
  if (id === "port" || id === "deep" || id === "ark") { // fale / bąbelki / refleksy wody
    ctx.strokeStyle = "rgba(180,235,255,.45)"; ctx.lineWidth = 2.4; ctx.lineCap = "round";
    for (let i = 0; i < 44; i++) {
      const wx = R(i + 101) * ZW + Math.sin(t * .9 + i * 2.1) * 26;
      const wy = 560 + R(i + 111) * 470;
      const len = 22 + R(i) * 52, ph = Math.sin(t * 2.2 + i * 1.9);
      ctx.globalAlpha = .25 + .5 * Math.abs(ph);
      ctx.beginPath(); ctx.moveTo(wx - len / 2, wy + ph * 2); ctx.lineTo(wx + len / 2, wy - ph * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (id === "deep") for (let i = 0; i < 36; i++) { // bąbelki w górę
      const bx = R(i + 301) * ZW + Math.sin(t + i) * 18;
      const by = 1050 - ((R(i + 311) * 900 + t * (26 + R(i) * 30)) % 950);
      ctx.strokeStyle = "rgba(200,240,255,.55)"; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(bx, by, 3 + R(i + 5) * 6, 0, TAU); ctx.stroke();
    }
  }
  if (id === "jungle" || id === "pineapple") { // liście i promienie
    for (let i = 0; i < 5; i++) {
      const lx = 260 + i * 460 + Math.sin(t * .24 + i * 1.8) * 70;
      const grad = ctx.createLinearGradient(lx, 0, lx + 190, 640);
      grad.addColorStop(0, "rgba(255,240,170,.13)"); grad.addColorStop(1, "rgba(255,240,170,0)");
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx + 95, 0); ctx.lineTo(lx + 300, 640); ctx.lineTo(lx + 130, 640); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = "rgba(140,220,110,.75)";
    for (let i = 0; i < 26; i++) {
      const lx = (R(i + 41) * ZW + Math.sin(t * .8 + i) * 46 + t * 13) % ZW;
      const ly = ((R(i + 51) * 760 + t * (17 + R(i) * 15)) % 820) + 60;
      ctx.save(); ctx.translate(lx, ly); ctx.rotate(t * 1.6 + i);
      ctx.beginPath(); ctx.ellipse(0, 0, 6, 2.8, 0, 0, TAU); ctx.fill(); ctx.restore();
    }
    if (id === "pineapple") for (let i = 0; i < 16; i++) { // dym wulkanu
      const u = (t * .08 + R(i + 401)) % 1;
      ctx.fillStyle = `rgba(200,190,190,${.20 * (1 - u)})`;
      ctx.beginPath(); ctx.arc(1750 + Math.sin(u * 6 + i) * 30 + u * 90, 430 - u * 300, 16 + u * 52, 0, TAU); ctx.fill();
    }
  }
  if (id === "desert") { // piasek na wietrze + migotanie oazy
    ctx.fillStyle = "rgba(255,225,170,.5)";
    for (let i = 0; i < 40; i++) {
      const sx = (R(i + 501) * ZW + t * (60 + R(i) * 60)) % ZW;
      const sy = 420 + R(i + 511) * 560 + Math.sin(t * 2 + i) * 10;
      ctx.beginPath(); ctx.arc(sx, sy, 1.9, 0, TAU); ctx.fill();
    }
  }
  if (id === "toasttown" || id === "kitchen") { // para z piekarni / garnka
    for (let i = 0; i < 20; i++) {
      const u = (t * .09 + R(i + 601)) % 1;
      const sx = (id === "kitchen" ? 1500 : 500 + (i % 3) * 700) + Math.sin(u * 7 + i) * 24 + u * 50;
      ctx.fillStyle = `rgba(250,245,235,${.18 * (1 - u)})`;
      ctx.beginPath(); ctx.arc(sx, 380 - u * 260, 14 + u * 46, 0, TAU); ctx.fill();
    }
  }
  if (id === "ark") { // śnieg i mroźna mgła
    ctx.fillStyle = "rgba(240,250,255,.85)";
    for (let i = 0; i < 50; i++) {
      const sx = (R(i + 701) * ZW + Math.sin(t + i) * 30 + t * 14) % ZW;
      const sy = ((R(i + 711) * 900 + t * (24 + R(i) * 26)) % 980) + 40;
      ctx.beginPath(); ctx.arc(sx, sy, 2.2, 0, TAU); ctx.fill();
    }
  }
}
/* ================================================================
   POZIOMY AKTU II (rozbudowa stref): każda strefa Aktu II ma
   sekretny zakątek, interaktywne obiekty, nowe zadanie poboczne
   z własnym NPC, mechanikę strefową, nowego wroga, więcej
   propsów/kolizji i wzmocnione żyjące tło.
   UWAGA: burza piaskowa i prądy wodne NIGDY nie spychają drużyny
   wbrew woli gracza (stary bug dryfu) — burza to tylko widoczność,
   prąd daje wyłącznie bonus prędkości przy ruchu Z prądem.
   Dane dopisywane są do ZONES/SIDE_QUESTS przy starcie, zapisy
   Aktu I i II działają bez zmian (nowe pola mają defaulty).
   ================================================================ */
const ACT2_ZONE_IDS = ["port", "jungle", "desert", "toasttown", "pineapple", "deep", "ark", "kitchen"];
const ACT2_ENEMY_DEFS = {
  krab:     { emoji: "🦀", name: "Krab-szczypce", loot: 6, size: 96 },
  malpa:    { emoji: "🐒", name: "Małpka-złodziejka", loot: 6, size: 100 },
  skorpion: { emoji: "🦂", name: "Skorpion sandałowy", loot: 7, size: 100 },
  kromka:   { emoji: "🍞", name: "Dzika kromka", loot: 6, size: 92 },
  ognik:    { emoji: "🔥", name: "Ognik przypraw", loot: 7, size: 92 },
  meduza:   { emoji: "🪼", name: "Meduza jagodowa", loot: 7, size: 104 },
  pingwin:  { emoji: "🐧", name: "Pingwin-lodówkarz", loot: 7, size: 100 },
  kluska:   { emoji: "🍝", name: "Kluska bojowa", loot: 7, size: 98 },
};
const ACT2_LEVEL_NPCS = {
  mewaKapitan: { name: "Kapitan Mewa Salma", lines: [
    "Kapitan Mewa Salma: „Port bez dzwonu to jak zupa bez soli — niby jest, ale nikt nie wie po co. Zadzwonisz trzy razy, a statki same znajdą smak.”",
    "Marcin: „MEWA KAPITAN. Z CZAPKĄ. …Właściwie po Frigo to już normalne. Prawie!”"] },
  papugaTlumacz: { name: "Papuga Tłumaczka", lines: [
    "Papuga Tłumaczka: „Małpki mówią: banany nasze, słodycz nasza, dżungla nasza. Tłumaczę wiernie, choć dyplomatycznie dodałabym: proszę.”",
    "Piotr: „Spokojnie. Negocjacje łyżką też są językiem. Ostatnim w kolejce.”"] },
  fenekPrzewodnik: { name: "Fenek Przewodnik", lines: [
    "Fenek Przewodnik: „Miraż to pustynia, która opowiada bajki. Ładnie opowiada, ale pić się z bajki nie da. Rozpędź dwa miraże, a pokażę ci prawdziwą wodę.”",
    "Ogórczak: „Czyli jak z obietnicami przed śniadaniem. Rozumiem. Idziemy!”"] },
  golabListonosz: { name: "Gołąb Listonosz", lines: [
    "Gołąb Listonosz: „Dzikie kromki wyskakują z tosterów i blokują ulice. Listy nie dochodzą, śniadanie stoi. Miasto potrzebuje bohaterów z łyżką.”",
    "Marcin: „KROMKI. BLOKUJĄ. MIASTO. …Dobra, to jest dokładnie nasz poziom absurdu.”"] },
  zolwLawowy: { name: "Żółw Lawowy", lines: [
    "Żółw Lawowy: „Kokosy spadają, gejzery prychają, lawa bulgocze. Ja idę powoli od stu lat i jeszcze żyję. Zbierz trzy kokosy, a nauczę cię cierpliwości.”",
    "Lucyfer: „Żółw ma rację. Pośpiech to przyprawa, nie danie główne.”"] },
  konikPocztowy: { name: "Konik Morski Pocztowy", lines: [
    "Konik Morski Pocztowy: „W głębinach listy pisze się bąbelkami. Złap trzy leczące bąbelki, a dostarczę twoją wiadomość do samego dna. Adres: smak.”",
    "Marcin: „POCZTA. POD WODĄ. BĄBELKAMI. …Nie pytam. Łapię bąbelki.”"] },
  bosmanPingwin: { name: "Bosman Pingwin", lines: [
    "Bosman Pingwin: „Pingwiny-lodówkarze zajęły spiżarnię Arki i ślizgają się jak po własnym pokładzie. Bo to ich pokład. Ale spiżarnia jest wspólna, do stu lodówek!”",
    "Piotr: „Spokojnie, bosmanie. Lód, łyżka i porządek. W tej kolejności.”"] },
  babciaChochla: { name: "Babcia Chochla", lines: [
    "Babcia Chochla: „Taśmy w Kuchni Świata wożą składniki od stu lat. Przejedź się taśmą jak należy, kochanie, a dam ci przepis, którego nie ma nawet w Księdze.”",
    "Ogórczak: „Babcia, taśma i przepis. To brzmi jak najlepszy plan w całym Akcie II!”"] },
};
const ACT2_SECRETS = {
  port:      { id: "secret-port", x: 2280, y: 335, icon: "🪶", label: "Złote pióro za skrzyniami portu", eggs: 30, item: "featherItem" },
  jungle:    { id: "secret-jungle", x: 170, y: 335, icon: "📜", label: "Przepis ukryty w korzeniach dżungli", eggs: 15, item: "recipePage", extra: ["banana", 2] },
  desert:    { id: "secret-desert", x: 2280, y: 335, icon: "🥚", label: "Skarb karawany pod wydmą", eggs: 45, item: "potion" },
  toasttown: { id: "secret-toasttown", x: 170, y: 335, icon: "📜", label: "Przepis za piekarnią", eggs: 15, item: "recipePage", extra: ["toast", 2] },
  pineapple: { id: "secret-pineapple", x: 2280, y: 335, icon: "🪶", label: "Złote pióro pod wulkanem", eggs: 30, item: "featherItem", extra: ["coconut", 1] },
  deep:      { id: "secret-deep", x: 170, y: 335, icon: "📜", label: "Przepis w zatopionej muszli", eggs: 20, item: "recipePage", extra: ["berry", 3] },
  ark:       { id: "secret-ark", x: 2280, y: 335, icon: "🥚", label: "Zamrożony skarb kapitana", eggs: 50, item: "featherItem" },
  kitchen:   { id: "secret-kitchen", x: 170, y: 335, icon: "📜", label: "Przepis Babci Chochli", eggs: 20, item: "recipePage", extra: ["snackPower", 1] },
};
/* Mechaniki strefowe: obszary i punkty (współrzędne świata 2400x1100) */
const ACT2_MECH_DEFS = {
  jungle: {
    lianas: [{ x: 520, y: 750, w: 320, h: 200 }, { x: 1540, y: 540, w: 360, h: 210 }],
    peels: [{ x: 900, y: 860 }, { x: 1400, y: 780 }, { x: 1850, y: 880 }],
  },
  desert: { oasis: { x: 1050, y: 620, r: 165 }, mirages: [{ x: 700, y: 860 }, { x: 1850, y: 640 }] },
  toasttown: { lanes: [{ y: 620, dir: 1, speed: 185 }, { y: 865, dir: -1, speed: 155 }] },
  pineapple: {
    geysers: [{ x: 900, y: 860 }, { x: 1500, y: 760 }, { x: 1950, y: 860 }],
    lava: [{ x: 1150, y: 930, rx: 175, ry: 56 }, { x: 1780, y: 575, rx: 150, ry: 50 }],
  },
  deep: {
    currents: [{ y: 545, h: 165, dir: 1 }, { y: 795, h: 165, dir: -1 }],
    bubbles: [{ x: 750, y: 880 }, { x: 1250, y: 640 }, { x: 1850, y: 880 }],
  },
  ark: { puddles: [{ x: 800, y: 865, rx: 155, ry: 52 }, { x: 1400, y: 905, rx: 165, ry: 54 }, { x: 1900, y: 865, rx: 150, ry: 50 }] },
  kitchen: {
    belts: [{ x: 300, y: 640, w: 1800, h: 92, dir: 1 }, { x: 300, y: 850, w: 1800, h: 92, dir: -1 }],
    steamPots: [{ x: 1050, y: 792 }, { x: 1650, y: 792 }, { x: 2050, y: 792 }],
  },
};
function act2Prop(emoji, x, y, r, label, act2Id, flavor) {
  return { ...P("", x, y, 150, r, label), emoji, act2Id: act2Id || "", flavor: flavor || "" };
}
function installAct2Levels() {
  ITEM_DEFS.recipePage = { name: "Strona przepisu", icon: "📜", desc: "Sekretny przepis spoza Księgi Smaków. Smakuje jak przygoda" };
  Object.assign(SPECIES, {
    krab: "🦀 Krab-szczypce", malpa: "🐒 Małpka-złodziejka", skorpion: "🦂 Skorpion sandałowy",
    kromka: "🍞 Dzika kromka", ognik: "🔥 Ognik przypraw", meduza: "🪼 Meduza jagodowa",
    pingwin: "🐧 Pingwin-lodówkarz", kluska: "🍝 Kluska bojowa",
    mewaKapitan: "🕊️ Kapitan Mewa", papugaTlumacz: "🦜 Papuga Tłumaczka", fenekPrzewodnik: "🦊 Fenek Przewodnik",
    golabListonosz: "🕊️ Gołąb Listonosz", zolwLawowy: "🐢 Żółw Lawowy", konikPocztowy: "🐠 Konik Morski Pocztowy",
    bosmanPingwin: "🐧 Bosman Pingwin", babciaChochla: "🥄 Babcia Chochla",
  });
  const greet = {
    mewaKapitan: "Kapitan Mewa Salma! Dzwon portowy czeka, drużyno — smak sam się nie ogłosi!",
    papugaTlumacz: "Papuga Tłumaczka! Małpki znowu negocjują bananami. Pomóżcie, drużyno!",
    fenekPrzewodnik: "Fenek Przewodnik. Miraże kłamią pięknie, woda mówi prawdę cicho.",
    golabListonosz: "Gołąb Listonosz! Kromki blokują ulice, listy czekają. Pomocy, drużyno!",
    zolwLawowy: "Żółw Lawowy. Powoli, drużyno. Kokosy same spadną, gejzery same prychną.",
    konikPocztowy: "Konik Morski Pocztowy! Bąbelki leczą i niosą wiadomości. Łapcie je!",
    bosmanPingwin: "Bosman Pingwin! Spiżarnia Arki w rękach pingwinów. Do roboty, drużyno!",
    babciaChochla: "Babcia Chochla! Taśmy wożą, garnki parują, a przepis czeka na odważnych.",
  };
  for (const [id, def] of Object.entries(ACT2_LEVEL_NPCS)) {
    NPC_GREET[id] = greet[id];
    NPC_LINES[id] = [def.lines[0]];
  }
  const add = (zoneId, props, npcs, enemies, pickups) => {
    const z = zoneById(zoneId);
    if (!z) return;
    z.props.push(...props); z.npcs.push(...npcs); z.enemies.push(...enemies); z.pickups.push(...pickups);
  };
  add("port",
    [act2Prop("🏗️", 1350, 500, 52, "Dźwig portowy (E)", "portCrane"),
     act2Prop("🔔", 480, 560, 38, "Dzwon portowy (E)", "portBell"),
     act2Prop("📦", 1980, 650, 48, "Skrzynie smaków (E)", "portCrates"),
     act2Prop("🛢️", 300, 640, 42, "Beczki portowe", "", "🛢️ Beczki pachną solą i przyprawami. Lucyfer: „Port pachnie jak obietnica obiadu.”"),
     act2Prop("⛵", 1850, 470, 54, "Łódź smaków", "", "⛵ Łódź kołysze się na falach. Marcin: „NIE PŁYNIEMY. …Płyniemy? Powiedzcie, że nie.”"),
     act2Prop("⚓", 1150, 890, 40, "Kotwica legendy", "", "⚓ Kotwica trzyma port w miejscu. Piotr: „Spokojnie. My też się trzymamy. Razem.”"),
     act2Prop("🐟", 1500, 920, 40, "Targ rybny", "", "🐟 Ryby z targu patrzą na Lucyfera. Lucyfer patrzy na ryby. Remis ze wskazaniem na kota."),
     act2Prop("🏮", 760, 470, 34, "Latarnia portowa", "", "🏮 Latarnia świeci nawet w dzień. W Porcie Smaków światło też ma smak.")],
    [NPC("mewaKapitan", "Kapitan Mewa Salma", "", 950, 825, "🕊️")],
    [EN("krab", 1250, 905), EN("krab", 1900, 825)],
    [PK("fish", 1850, 925), PK("berry", 480, 925)]);
  add("jungle",
    [act2Prop("🌿", 670, 700, 44, "Liana — huśtawka (E)", "jungleLianaA"),
     act2Prop("🌿", 1720, 520, 44, "Liana — huśtawka (E)", "jungleLianaB"),
     act2Prop("🥁", 950, 560, 44, "Bęben dżungli (E)", "jungleDrum"),
     act2Prop("🗿", 2050, 700, 48, "Totem słodyczy (E)", "jungleTotem"),
     act2Prop("🌴", 350, 500, 46, "Palma bananowa", "", "🌴 Palma szumi bananami. Chimpanzini: „Słodycz zaczyna się od szumu liści!”"),
     act2Prop("🌴", 1450, 470, 46, "Palma kokosowa", "", "🌴 Kokosy wiszą wysoko i oceniają drużynę. Jak Lucyfer, tylko okrąglej."),
     act2Prop("🌺", 850, 925, 36, "Kwiaty dżungli", "", "🌺 Kwiaty pachną słodyczą, która jeszcze pamięta Księgę Smaków."),
     act2Prop("🍄", 500, 905, 38, "Grzyby rytmu", "", "🍄 Grzyby rosną w rytmie dżungli: raz, dwa, banan, raz, dwa, banan.")],
    [NPC("papugaTlumacz", "Papuga Tłumaczka", "", 1650, 765, "🦜")],
    [EN("malpa", 1000, 925), EN("malpa", 1750, 905), EN("malpa", 1450, 925)],
    [PK("herb", 2050, 925), PK("banana", 620, 620)]);
  add("desert",
    [act2Prop("🕳️", 650, 620, 44, "Studnia karawany (E)", "desertWell"),
     act2Prop("🔔", 1450, 560, 38, "Dzwon karawany (E)", "desertBell"),
     act2Prop("🌵", 420, 520, 44, "Kaktus strażniczy", "", "🌵 Kaktus stoi na warcie od stu lat. Lirili: „Mój kuzyn. Mało mówi, dużo rozumie.”"),
     act2Prop("🌵", 1950, 560, 44, "Kaktus sandałowy", "", "🌵 Kaktus w sandałach. Pustynia Sandałów ma zasady i wszyscy ich przestrzegają."),
     act2Prop("🦴", 850, 905, 38, "Kości dawnej karawany", "", "🦴 Dawna karawana też szukała smaku. Znalazła cień i przyjaźń. Podobno wystarczyło."),
     act2Prop("⛺", 2050, 825, 52, "Namiot przewodnika", "", "⛺ Namiot Fenka pachnie herbatą z mięty. Pustynia umie być gościnna."),
     act2Prop("🌴", 900, 475, 46, "Palma oazy — daktyle (E)", "desertPalm")],
    [NPC("fenekPrzewodnik", "Fenek Przewodnik", "", 1750, 765, "🦊")],
    [EN("skorpion", 950, 925), EN("skorpion", 1900, 905)],
    [PK("herb", 2050, 925), PK("berry", 520, 925)]);
  add("toasttown",
    [act2Prop("🥐", 1150, 520, 50, "Piekarnia — gorące tosty (E)", "toastBakery"),
     act2Prop("🍓", 1950, 665, 46, "Fontanna dżemu (E)", "toastJam"),
     act2Prop("🔔", 450, 560, 38, "Dzwon ratuszowy (E)", "toastBell"),
     act2Prop("🏠", 350, 475, 54, "Dom tostowy", "", "🏠 Dom pachnie śniadaniem. W Mieście Tostów to nie zapach, to adres."),
     act2Prop("🏡", 2050, 475, 54, "Willa croissantów", "", "🏡 Willa croissantów. Marcin: „TU SIĘ MIESZKA W ŚNIADANIU?! …Zazdroszczę.”"),
     act2Prop("💡", 1450, 925, 34, "Latarnia śniadaniowa", "", "💡 Latarnia świeci na złoto, jak dobrze przypieczona kromka."),
     act2Prop("🪑", 750, 925, 36, "Ławka śniadaniowa", "", "🪑 Ławka do jedzenia śniadania na świeżym powietrzu. Konstytucja miasta, artykuł pierwszy.")],
    [NPC("golabListonosz", "Gołąb Listonosz", "", 600, 765, "🕊️")],
    [EN("kromka", 1050, 925), EN("kromka", 1850, 825), EN("kromka", 1450, 925)],
    [PK("toast", 450, 925), PK("grain", 1250, 925)]);
  add("pineapple",
    [act2Prop("🥥", 600, 600, 46, "Fontanna kokosowa (E)", "pineappleFountain"),
     act2Prop("🥁", 1600, 640, 44, "Bęben lawy (E)", "pineappleDrum"),
     act2Prop("🌴", 400, 520, 46, "Palma ananasowa", "", "🌴 Palma z ananasami. Orangutini: „Wyspa rodzi smak, drużyna go niesie dalej.”"),
     act2Prop("🌴", 2050, 625, 46, "Palma kokosowa", "", "🌴 Uwaga na spadające kokosy. Żółw Lawowy ostrzegał. Żółw zawsze ostrzega."),
     act2Prop("🍍", 950, 500, 44, "Wielki ananas", "", "🍍 Ananas wielkości domu. Marcin: „TO JEST OWOC CZY BUDYNEK?! …Mieszkam tu.”"),
     act2Prop("🌺", 1450, 925, 36, "Kwiaty wulkanu", "", "🌺 Kwiaty rosną na lawie i pachną cynamonem. Ogień też umie być czuły."),
     act2Prop("🪨", 1850, 925, 44, "Skała przypraw (E)", "pineappleRock")],
    [NPC("zolwLawowy", "Żółw Lawowy", "", 800, 785, "🐢")],
    [EN("ognik", 1050, 905), EN("ognik", 1900, 785)],
    [PK("coconut", 650, 925), PK("berry", 2050, 925)]);
  add("deep",
    [act2Prop("🔔", 550, 580, 38, "Dzwon głębin (E)", "deepBell"),
     act2Prop("🦪", 2050, 705, 44, "Wielka muszla z perłą (E)", "deepPearl"),
     act2Prop("🪸", 420, 705, 44, "Koral jagodowy", "", "🪸 Koral w kolorze jagód. Blueberrinni: „Głębiny pamiętają każdy smak. Nawet twój, Marcin.”"),
     act2Prop("🐚", 850, 925, 38, "Muszla pocztowa", "", "🐚 Muszla szumi wiadomościami z powierzchni. Konik Morski zbiera je co rano."),
     act2Prop("🌿", 1950, 905, 40, "Wodorosty smaku (E)", "deepSeaweed"),
     act2Prop("⚓", 650, 470, 42, "Zatopiona kotwica", "", "⚓ Kotwica dawnego statku smaków. Port Smaków pozdrawia głębiny.")],
    [NPC("konikPocztowy", "Konik Morski Pocztowy", "", 1750, 785, "🐠")],
    [EN("meduza", 950, 905), EN("meduza", 1650, 865)],
    [PK("berry", 450, 925), PK("fish", 2050, 925)]);
  add("ark",
    [act2Prop("🔥", 600, 600, 44, "Piecyk Arki (E)", "arkStove"),
     act2Prop("🧊", 1850, 625, 44, "Dźwignia zamrażarki (E)", "arkLever"),
     act2Prop("🔔", 450, 540, 38, "Dzwon okrętowy (E)", "arkBell"),
     act2Prop("⛄", 350, 705, 44, "Bałwan bosmański", "", "⛄ Bałwan w czapce bosmana. Pingwiny salutują mu co rano. Tradycja to tradycja."),
     act2Prop("🧊", 1250, 520, 48, "Bryła lodu smaków", "", "🧊 W lodzie widać zamrożone kolory smaków. Frigo konserwował je ze strachu, nie ze złości."),
     act2Prop("🛢️", 2050, 765, 42, "Beczki spiżarni", "", "🛢️ Beczki spiżarni. Bosman Pingwin: „Zapasy wspólne, ślizgawka też wspólna!”"),
     act2Prop("🏮", 1650, 925, 34, "Latarnia pokładowa", "", "🏮 Latarnia grzeje światłem. Na Arce nawet światło nosi szalik.")],
    [NPC("bosmanPingwin", "Bosman Pingwin", "", 1050, 785, "🐧")],
    [EN("pingwin", 1100, 925), EN("pingwin", 1900, 905), EN("pingwin", 650, 925)],
    [PK("fish", 550, 925), PK("toast", 2050, 925)]);
  add("kitchen",
    [act2Prop("🍲", 650, 560, 48, "Garnek degustacyjny (E)", "kitchenPot"),
     act2Prop("🕹️", 1950, 600, 42, "Dźwignia taśm (E)", "kitchenLever"),
     act2Prop("🔔", 450, 560, 38, "Dzwon obiadowy (E)", "kitchenBell"),
     act2Prop("🌿", 350, 705, 38, "Zioła Kuchni Świata", "", "🌿 Zioła pachną wszystkimi kuchniami świata naraz. Giraffa Celeste kiwa szyją z uznaniem."),
     act2Prop("🧀", 2050, 765, 44, "Wielki ser", "", "🧀 Ser wielkości stołu. Marcin: „TO JEST SER CZY MEBEL?! …Jem mebel.”"),
     act2Prop("🍞", 1150, 500, 44, "Bochenek legendy", "", "🍞 Bochenek legendy chrupie nawet w ciszy. Rhino Toasterino byłby dumny."),
     act2Prop("🍳", 1750, 925, 40, "Patelnia świata", "", "🍳 Patelnia, na której smaży się poranek. Babcia Chochla pilnuje temperatury.")],
    [NPC("babciaChochla", "Babcia Chochla", "", 620, 805, "🥄")],
    [EN("kluska", 1100, 925), EN("kluska", 1850, 705), EN("kura", 700, 925)],
    [PK("berry", 450, 925), PK("toast", 2050, 925), PK("banana", 1600, 925)]);
  SIDE_QUESTS.push(
    { id: "portBellQuest", title: "Dzwon portowy o świcie", giver: "mewaKapitan", zone: "port",
      desc: "Zadzwoń 3 razy dzwonem portowym (E przy dzwonie), by statki znalazły smak.",
      objective: { type: "act2", target: "portBell", count: 3 }, reward: { eggs: 35, xp: 70, item: "featherItem" },
      dialog: ACT2_LEVEL_NPCS.mewaKapitan.lines },
    { id: "jungleMonkeys", title: "Małpki kradną banany", giver: "papugaTlumacz", zone: "jungle",
      desc: "Pokonaj 2 małpki-złodziejki (🐒) w Dżungli Bananowej (łyżka J).",
      objective: { type: "defeat", target: "malpa", count: 2 }, reward: { eggs: 35, xp: 75, item: "banana" },
      dialog: ACT2_LEVEL_NPCS.papugaTlumacz.lines },
    { id: "desertMirages", title: "Bajki pustyni", giver: "fenekPrzewodnik", zone: "desert",
      desc: "Rozpędź 2 miraże na Pustyni Sandałów (podejdź do migoczącej oazy).",
      objective: { type: "act2", target: "mirage", count: 2 }, reward: { eggs: 40, xp: 80, item: "potion" },
      dialog: ACT2_LEVEL_NPCS.fenekPrzewodnik.lines },
    { id: "toastKromki", title: "Dzikie kromki na ulicach", giver: "golabListonosz", zone: "toasttown",
      desc: "Pokonaj 3 dzikie kromki (🍞) w Mieście Tostów. Uważaj, wyskakują z tosterów!",
      objective: { type: "defeat", target: "kromka", count: 3 }, reward: { eggs: 40, xp: 85, item: "toast" },
      dialog: ACT2_LEVEL_NPCS.golabListonosz.lines },
    { id: "pineappleCoconuts", title: "Kokosy Żółwia Lawowego", giver: "zolwLawowy", zone: "pineapple",
      desc: "Zbierz 3 kokosy (🥥) na Wyspie Ananasowej. Spadające też się liczą — tylko nie na głowę.",
      objective: { type: "collect", target: "coconut", count: 3 }, reward: { eggs: 40, xp: 85, item: "snackPower" },
      dialog: ACT2_LEVEL_NPCS.zolwLawowy.lines },
    { id: "deepBubbles", title: "Poczta bąbelkowa", giver: "konikPocztowy", zone: "deep",
      desc: "Złap 3 leczące bąbelki powietrza (🫧) w Głębinach Jagodowych.",
      objective: { type: "act2", target: "bubble", count: 3 }, reward: { eggs: 45, xp: 90, item: "potion" },
      dialog: ACT2_LEVEL_NPCS.konikPocztowy.lines },
    { id: "arkPenguins", title: "Spiżarnia pingwinów", giver: "bosmanPingwin", zone: "ark",
      desc: "Pokonaj 2 pingwiny-lodówkarze (🐧) na Lodowej Arce. Ślizgają się jak szalone!",
      objective: { type: "defeat", target: "pingwin", count: 2 }, reward: { eggs: 45, xp: 95, item: "featherItem" },
      dialog: ACT2_LEVEL_NPCS.bosmanPingwin.lines },
    { id: "kitchenBelt", title: "Przejażdżka taśmą Babci", giver: "babciaChochla", zone: "kitchen",
      desc: "Przejedź ruchomymi taśmami Kuchni Świata (stań na taśmie i daj się ponieść).",
      objective: { type: "act2", target: "beltRide", count: 3 }, reward: { eggs: 50, xp: 100, item: "recipePage" },
      dialog: ACT2_LEVEL_NPCS.babciaChochla.lines },
  );
}
installAct2Levels();

/* ---------- Stan runtime mechanik (nie zapisywany) ---------- */
let act2Mech = null;
function freshAct2Mech(zoneId) {
  const def = ACT2_MECH_DEFS[zoneId] || {};
  return {
    zoneId, t: 0, cd: {}, craneT: 0, toastBumpCd: 0, healT: 0, beltDir: 1, beltDist: 0,
    storm: { phase: "calm", t: 16 + Math.random() * 8 },
    mirages: (def.mirages || []).map((m) => ({ ...m, active: true, respawnT: 0 })),
    peels: (def.peels || []).map((p) => ({ ...p, cd: 0 })),
    toasters: (def.lanes || []).flatMap((lane, li) => [0, 1].map((i) => ({
      x: 350 + i * 950 + li * 420, y: lane.y, dir: lane.dir, speed: lane.speed, lane: li,
    }))),
    geysers: (def.geysers || []).map((g, i) => ({ ...g, phase: "idle", t: 1.2 + i * 1.7 })),
    coconuts: [], coconutT: 3.5,
    bubbles: (def.bubbles || []).map((b, i) => ({ ...b, active: true, respawnT: 0, phase: i * 2.1 })),
    steamPots: (def.steamPots || []).map((s, i) => ({ ...s, phase: "idle", t: 1.4 + i * 1.9 })),
    freezeUntil: -1,
  };
}
function ensureAct2Mech() {
  if (!act2Mech || act2Mech.zoneId !== state.zoneId) act2Mech = freshAct2Mech(state.zoneId);
  return act2Mech;
}
function act2LevelsOnEnter(zoneId) { act2Mech = freshAct2Mech(zoneId); }
function act2Cd(id, seconds) {
  const m = ensureAct2Mech();
  if ((m.cd[id] || 0) > 0) return false;
  m.cd[id] = seconds;
  return true;
}
function act2Heal(n, msg) {
  const before = state.hearts;
  state.hearts = Math.min(state.maxHearts, state.hearts + n);
  if (msg) toast(msg);
  burst(state.player.x, state.player.y - 80, "#9fe870", 16);
  updateHud(true);
  return state.hearts > before;
}
function act2Bell(prop, label, progressTarget) {
  if (!act2Cd(prop.act2Id, 3)) { toast("🔔 Dzwon jeszcze drży. Chwila ciszy, drużyno."); return true; }
  bellSound();
  gainOverdrive(12);
  let stunned = 0;
  for (const e of allEnemies()) {
    if (e.alive && Math.hypot(e.x - prop.x, e.y - prop.y) < 460) { e.stunT = Math.max(e.stunT || 0, 2); stunned++; }
  }
  burst(prop.x, prop.y - 90, "#ffd23f", 22);
  toast(`🔔 ${label}! Overdrive +12${stunned ? `, wrogowie ogłuszeni (${stunned})` : ""}. Marcin: „SŁYSZĘ SMAK!”`);
  if (progressTarget) sideProgress("act2", progressTarget, 1);
  return true;
}
function act2LevelInteract(prop) {
  const m = ensureAct2Mech(), p = state.player;
  const id = prop.act2Id;
  if (id === "portCrane") {
    if (!act2Cd(id, 18)) { toast("🏗️ Dźwig odpoczywa. Skrzynie smaków też mają przerwy."); return true; }
    m.craneT = 2.4;
    const eggs = 12 + Math.floor(Math.random() * 9);
    state.eggs += eggs; state.eggsTotal += eggs;
    if (Math.random() < .5) { state.fish++; toast(`🏗️ Dźwig opuszcza skrzynię: +${eggs}🥚 i ryba dla Lucyfera! Kapitan Mewa: „Tak się ładuje smak!”`); }
    else toast(`🏗️ Dźwig opuszcza skrzynię smaków: +${eggs}🥚! Marcin: „SKRZYNIA Z NIEBA. NORMALNY PORT.”`);
    burst(prop.x + 130, prop.y + 60, "#ffd23f", 20); fanfare(); updateHud(true);
    return true;
  }
  if (id === "portBell") return act2Bell(prop, "Dzwon portowy ogłasza smak", "portBell");
  if (id === "toastBell") return act2Bell(prop, "Dzwon ratuszowy budzi śniadanie");
  if (id === "desertBell") return act2Bell(prop, "Dzwon karawany niesie się po wydmach");
  if (id === "deepBell") return act2Bell(prop, "Dzwon głębin dzwoni pod wodą");
  if (id === "arkBell") return act2Bell(prop, "Dzwon okrętowy Arki");
  if (id === "kitchenBell") return act2Bell(prop, "Dzwon obiadowy Kuchni Świata");
  if (id === "portCrates") {
    if (state.act2.flags && state.act2.flags.portCrates) { toast("📦 Skrzynie puste. Port oddał już swoje skarby."); return true; }
    state.act2.flags = state.act2.flags || {}; state.act2.flags.portCrates = true;
    state.eggs += 25; state.eggsTotal += 25; addItem("berry", 2, true);
    toast("📦 Skrzynie smaków: +25🥚 i jagody! Kapitan Mewa: „Ładunek dla bohaterów. Bez cła, bo smak.”");
    fanfare(); updateHud(true); saveGame(true);
    return true;
  }
  if (id === "jungleLianaA" || id === "jungleLianaB") {
    if (!act2Cd("liana", 2)) return true;
    const target = id === "jungleLianaA" ? { x: 1720, y: 640 } : { x: 670, y: 830 };
    burst(p.x, p.y - 70, "#9fe870", 20);
    p.x = target.x; p.y = target.y; p.slipX = 0; p.slipY = 0;
    state.heading = { x: id === "jungleLianaA" ? 1 : -1, y: 0 };
    burst(p.x, p.y - 70, "#ffe14d", 22);
    partySay(2, "LIANA! LECIMY JAK BANANY NA WIETRZE!");
    toast("🌿 Huśtawka na lianie przenosi drużynę przez dżunglę. Chimpanzini: „Tak się podróżuje ze smakiem!”");
    beepSlide(420, 980, .3, "sine", .05);
    return true;
  }
  if (id === "jungleDrum" || id === "pineappleDrum") {
    if (!act2Cd(id, 15)) { toast("🥁 Bęben jeszcze wibruje. Rytm też oddycha."); return true; }
    gainOverdrive(18);
    for (const e of allEnemies()) if (e.alive && Math.hypot(e.x - prop.x, e.y - prop.y) < 480) e.stunT = Math.max(e.stunT || 0, 1.8);
    [110, 110, 165, 110].forEach((f, i) => setTimeout(() => beep(f, .2, "sine", .07), i * 170));
    burst(prop.x, prop.y - 80, "#ffe14d", 24);
    toast(id === "jungleDrum" ? "🥁 Bęben dżungli gra rytm słodyczy! Overdrive +18, wrogowie tańczą zamiast walczyć."
                              : "🥁 Bęben lawy dudni jak wulkan przypraw! Overdrive +18, wrogowie ogłuszeni.");
    return true;
  }
  if (id === "jungleTotem") {
    if (!act2Cd(id, 30)) { toast("🗿 Totem milczy. Słodycz lubi ciszę między posiłkami."); return true; }
    state.eggs += 8; state.eggsTotal += 8; gainOverdrive(8);
    toast("🗿 Totem słodyczy: +8🥚. Papuga tłumaczy: „Totem mówi: jedz powoli, smakuj długo.”");
    burst(prop.x, prop.y - 90, "#ffe14d", 18); updateHud(true);
    return true;
  }
  if (id === "desertWell") {
    if (!act2Cd(id, 20)) { toast("🕳️ Studnia nabiera wody. Pustynia uczy cierpliwości."); return true; }
    act2Heal(1, "💧 Woda ze studni karawany smakuje jak woda. Prawdziwa. +serce");
    return true;
  }
  if (id === "toastBakery") {
    if (!act2Cd(id, 20)) { toast("🥐 Piekarnia piecze następną partię. Chrupkość potrzebuje czasu."); return true; }
    addItem("toast", 1, true);
    state.v6.team.hunger = clamp(state.v6.team.hunger + 20, 0, 100);
    act2Heal(1, "🥐 Piekarnia Miasta Tostów: gorący tost do plecaka i +serce. Piekarka Kwoka: „Śniadanie jest prawem!”");
    sideProgress("act2", "bakery", 1);
    return true;
  }
  if (id === "toastJam") {
    if (!act2Cd(id, 25)) { toast("🍓 Fontanna dżemu bulgocze. Jeszcze chwila słodyczy."); return true; }
    state.care.happy = clamp(state.care.happy + 10, 0, 100);
    act2Heal(1, "🍓 Fontanna dżemu leczy i uszczęśliwia Lucyfera. +serce");
    return true;
  }
  if (id === "pineappleFountain") {
    if (!act2Cd(id, 20)) { toast("🥥 Fontanna kokosowa uzupełnia mleko. Wyspa oddycha."); return true; }
    state.v6.team.energy = clamp(state.v6.team.energy + 24, 0, 100);
    act2Heal(1, "🥥 Mleko kokosowe z fontanny: +serce i energia. Żółw Lawowy kiwa głową. Powoli.");
    return true;
  }
  if (id === "deepPearl") {
    if (state.act2.flags && state.act2.flags.deepPearl) { toast("🦪 Muszla pusta. Perła już świeci w plecaku drużyny."); return true; }
    state.act2.flags = state.act2.flags || {}; state.act2.flags.deepPearl = true;
    state.eggs += 35; state.eggsTotal += 35; addItem("berry", 2, true);
    toast("🦪 Wielka muszla otwiera się: perła warta +35🥚 i jagody z głębin!");
    fanfare(); burst(prop.x, prop.y - 80, "#b8ecff", 26); updateHud(true); saveGame(true);
    return true;
  }
  if (id === "arkStove") {
    if (!act2Cd(id, 20)) { toast("🔥 Piecyk grzeje następną porcję ciepła."); return true; }
    act2Heal(1, "🔥 Piecyk Arki rozmraża drużynę: +serce. Bosman Pingwin: „Ciepło to też zapas!”");
    return true;
  }
  if (id === "arkLever") {
    if (!act2Cd(id, 20)) { toast("🧊 Zamrażarka pracuje. Lód nie lubi pośpiechu."); return true; }
    m.freezeUntil = m.t + 12;
    for (const e of allEnemies()) if (e.alive) e.slowT = Math.max(e.slowT || 0, 3);
    burst(prop.x, prop.y - 80, "#b8ecff", 26); beepSlide(1400, 500, .45, "sine", .05);
    toast("🧊 Dźwignia zamrażarki: kałuże zamarzają na 12 s, wrogowie zwalniają. Frigo: „Konserwacja w służbie drużyny!”");
    return true;
  }
  if (id === "kitchenPot") {
    if (!act2Cd(id, 18)) { toast("🍲 Garnek degustacyjny bulgocze. Babcia Chochla: „Jeszcze chwila, kochanie.”"); return true; }
    state.v6.team.hunger = clamp(state.v6.team.hunger + 26, 0, 100);
    act2Heal(1, "🍲 Degustacja z garnka Kuchni Świata: +serce. Smak wraca, łyżka po łyżce.");
    sideProgress("act2", "pot", 1);
    return true;
  }
  if (id === "kitchenLever") {
    if (!act2Cd(id, 2)) return true;
    m.beltDir *= -1;
    beep(660, .12, "triangle", .05);
    toast(`🕹️ Dźwignia taśm: taśmy jadą teraz ${m.beltDir > 0 ? "jak zwykle" : "w przeciwną stronę"}! Babcia Chochla: „Kuchnia lubi niespodzianki.”`);
    return true;
  }
  if (id === "desertPalm") {
    if (!act2Cd(id, 25)) { toast("🌴 Palma oazy rodzi następne daktyle. Cień jest za darmo, zawsze."); return true; }
    state.v6.team.hunger = clamp(state.v6.team.hunger + 18, 0, 100);
    act2Heal(1, "🌴 Daktyle spod palmy oazy: +serce. Fenek: „Cień, woda i daktyle. Pustynia umie gościć.”");
    return true;
  }
  if (id === "pineappleRock") {
    if (!act2Cd(id, 25)) { toast("🪨 Skała przypraw pachnie dalej. Ostra, ale cierpliwa."); return true; }
    gainOverdrive(14); state.eggs += 6; state.eggsTotal += 6;
    toast("🪨 Skała przypraw: +6🥚 i Overdrive +14. Piotr: „Spokojnie. To tylko skała. Ostra, ale skała.”");
    burst(prop.x, prop.y - 80, "#ffb35c", 18); updateHud(true);
    return true;
  }
  if (id === "deepSeaweed") {
    if (!act2Cd(id, 25)) { toast("🌿 Wodorosty kołyszą się z prądem. Smak głębin rośnie powoli."); return true; }
    addItem("berry", 1, true);
    act2Heal(1, "🌿 Wodorosty smaku: jagoda z głębin i +serce. Prąd pomaga tym, którzy płyną z nim.");
    return true;
  }
  if (prop.flavor) { toast(prop.flavor); return true; }
  return false;
}
function act2LevelNpcTalk(npc) {
  if (sideQuestTalk(npc)) return true;
  const def = ACT2_LEVEL_NPCS[npc.id];
  if (!def) return false;
  startDialog([
    ...def.lines.map((text) => ({ speaker: text.split(":")[0], img: npc.img || "kura", text })),
    { speaker: npc.name, img: npc.img || "kura", text: `Cel: ${quest().title}. Zadania poboczne znajdziesz w dzienniku (Tab), a sekrety stref — tam, gdzie mapa się kończy, a smak zaczyna.`,
      choices: [
        { label: "💬 Pogadaj chwilę (+relacja)", effect: () => addRelation(npc.id, 2) },
        { label: "🎁 Daj prezent (ryba / włóczka / 5🥚)", effect: () => giveGift(npc) },
        { label: "👋 Do zobaczenia", effect: () => {} },
      ] },
  ]);
  return true;
}
/* Mnożnik prędkości ruchu: liany, prądy (tylko bonus Z prądem),
   ciekłe kałuże i lawa spowalniają. Zero spychania drużyny. */
function act2MoveSpeedMul(dx, dy) {
  if (!state || state.act !== 2) return 1;
  let mul = 1;
  if (act2CharState("chimpanzini").state === "ally") mul *= 1.05;
  const p = state.player, def = ACT2_MECH_DEFS[state.zoneId] || {};
  if (state.zoneId === "jungle" && def.lianas) {
    for (const r of def.lianas) if (p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h) mul *= 1.45;
  }
  if (state.zoneId === "deep" && def.currents) {
    for (const c of def.currents) {
      if (p.y > c.y && p.y < c.y + c.h) {
        const dot = dx * c.dir; // ruch zgodny z prądem = bonus, przeciw = bez kary i bez spychania
        if (dot > 0) mul *= 1 + .5 * dot;
      }
    }
  }
  if (state.zoneId === "ark" && def.puddles) {
    for (const pd of def.puddles) {
      if (Math.hypot((p.x - pd.x) / pd.rx, (p.y - pd.y) / pd.ry) < 1 && !act2PuddleFrozen(pd)) mul *= .62;
    }
  }
  if (state.zoneId === "pineapple" && def.lava) {
    for (const lv of def.lava) if (Math.hypot((p.x - lv.x) / lv.rx, (p.y - lv.y) / lv.ry) < 1) mul *= .72;
  }
  return mul;
}
function act2PuddleFrozen(pd) {
  const m = ensureAct2Mech();
  if (m.t < m.freezeUntil) return true;
  const cycle = (m.t + (pd.x % 7)) % 14; // 6 s ciekła, 2 s zamarza, 6 s zamrożona
  return cycle >= 8;
}
function act2OnIce() {
  if (!state || state.act !== 2 || state.zoneId !== "ark") return false;
  return true; // cała Arka jest śliska; zamrożone kałuże jeszcze bardziej
}
function act2OnFrozenPuddle() {
  if (!state || state.zoneId !== "ark") return false;
  const def = ACT2_MECH_DEFS.ark, p = state.player;
  return def.puddles.some((pd) => Math.hypot((p.x - pd.x) / pd.rx, (p.y - pd.y) / pd.ry) < 1 && act2PuddleFrozen(pd));
}
function act2CheckSecret() {
  const s = ACT2_SECRETS[state.zoneId];
  if (!s) return;
  state.act2.secretsFound = state.act2.secretsFound || [];
  if (state.act2.secretsFound.includes(s.id)) return;
  const p = state.player;
  if (Math.hypot(p.x - s.x, p.y - s.y) >= 68) return;
  state.act2.secretsFound.push(s.id);
  state.eggs += s.eggs; state.eggsTotal += s.eggs;
  if (s.item) addItem(s.item, 1, true);
  if (s.extra) addItem(s.extra[0], s.extra[1], true);
  addScore(400, s.x, s.y - 70, `${s.icon} SEKRET +400`);
  toast(`${s.icon} Sekret strefy: ${s.label}! +${s.eggs}🥚${s.item ? `, ${ITEM_DEFS[s.item].icon} ${ITEM_DEFS[s.item].name}` : ""} (${state.act2.secretsFound.length}/8 sekretów Aktu II)`);
  partySay(1, "Spokojnie. Sekrety lubią tych, którzy zaglądają za mapę.");
  fanfare(); gainOverdrive(15);
  burst(s.x, s.y - 60, "#ffd23f", 30);
  if (state.act2.secretsFound.length >= 4) unlockAchievement("act2Secrets4");
  if (state.act2.secretsFound.length >= 8) unlockAchievement("act2SecretsAll");
  updateHud(true); saveGame(true);
}
function updateAct2Levels(dt) {
  if (!state || state.act !== 2 || !ACT2_ZONE_IDS.includes(state.zoneId)) return;
  const m = ensureAct2Mech(), p = state.player, def = ACT2_MECH_DEFS[state.zoneId] || {};
  m.t += dt;
  for (const k of Object.keys(m.cd)) m.cd[k] = Math.max(0, m.cd[k] - dt);
  m.craneT = Math.max(0, m.craneT - dt);
  m.toastBumpCd = Math.max(0, m.toastBumpCd - dt);
  act2CheckSecret();
  if (state.zoneId === "jungle") {
    for (const peel of m.peels) {
      peel.cd = Math.max(0, peel.cd - dt);
      const spd = Math.hypot(p.vx, p.vy);
      if (peel.cd <= 0 && spd > 90 && Math.hypot(p.x - peel.x, p.y - peel.y) < 48) {
        peel.cd = 6;
        p.act2SlipT = .55;
        p.slipX = p.vx / spd * 560; p.slipY = p.vy / spd * 460;
        p.stunT = Math.max(p.stunT || 0, .3);
        comicFloater(p.x, p.y - 150, "🍌 POŚLIZG!");
        partySay(2, "SKÓRKA BANANA! KLASYKA DŻUNGLI, DRUŻYNO!");
        burst(p.x, p.y - 30, "#ffe14d", 14); beepSlide(900, 300, .25, "sine", .045);
      }
    }
  }
  if (state.zoneId === "desert") {
    // Burza piaskowa: TYLKO widoczność i wiatr wizualny. Drużyna NIE jest spychana.
    const st = m.storm;
    st.t -= dt;
    if (st.t <= 0) {
      if (st.phase === "calm") { st.phase = "warn"; st.t = 3; toast("🏜️ Fenek: „Burza piaskowa nadchodzi. Trzymajcie się razem — piasek zasłoni oczy, ale was nie ruszy.”"); partySay(1, "Spokojnie. Burza tylko zasłania widok. Idziemy dalej."); }
      else if (st.phase === "warn") { st.phase = "storm"; st.t = 9; bigBanner("🏜️ BURZA PIASKOWA 🏜️", 1.6); }
      else { st.phase = "calm"; st.t = 20 + Math.random() * 10; toast("🏜️ Burza minęła. Pustynia znów pokazuje drogę i sandały."); }
    }
    // Oaza leczy powoli, gdy drużyna stoi przy wodzie
    const o = def.oasis;
    if (o && Math.hypot(p.x - o.x, p.y - o.y) < o.r) {
      m.healT += dt;
      if (m.healT >= 5) {
        m.healT = 0;
        if (state.hearts < state.maxHearts) act2Heal(1, "💧 Oaza Lirili leczy drużynę. Woda smakuje jak woda. +serce");
        else gainOverdrive(6);
      }
    } else m.healT = 0;
    for (const mir of m.mirages) {
      if (!mir.active) {
        mir.respawnT -= dt;
        if (mir.respawnT <= 0) { mir.active = true; mir.x = 350 + Math.random() * 1700; mir.y = 560 + Math.random() * 380; }
        continue;
      }
      if (Math.hypot(p.x - mir.x, p.y - mir.y) < 135) {
        mir.active = false; mir.respawnT = 18;
        burst(mir.x, mir.y - 60, "#b8ecff", 24);
        toast("🏜️ Miraż rozpływa się w powietrzu. Fenek: „Bajka pustyni. Ładna, ale pić się z niej nie da.”");
        partySay(2, "TO BYŁA FAŁSZYWA OAZA?! Pustynia ma poczucie humoru!");
        sideProgress("act2", "mirage", 1);
      }
    }
  }
  if (state.zoneId === "toasttown") {
    for (const t of m.toasters) {
      t.x += t.dir * t.speed * dt;
      if (t.x > ZW + 140) t.x = -140;
      if (t.x < -140) t.x = ZW + 140;
      // Ruch uliczny tosterów: przeszkoda odpycha lekko na bok, bez obrażeń
      if (Math.abs(p.x - t.x) < 92 && Math.abs(p.y - t.y) < 58) {
        p.y = clamp(p.y + (p.y < t.y ? -1 : 1) * 130 * dt * 4, 300, ZH - 70);
        p.x = clamp(p.x + t.dir * 60 * dt, 90, ZW - 90);
        if (m.toastBumpCd <= 0) {
          m.toastBumpCd = 3.5;
          comicFloater(p.x, p.y - 150, "🍞 UWAGA, TOSTER!");
          partySay(2, "RUCH ULICZNY TOSTERÓW! ŚNIADANIE MA PIERWSZEŃSTWO!");
          beep(740, .12, "square", .04);
        }
      }
    }
  }
  if (state.zoneId === "pineapple") {
    for (const g of m.geysers) {
      g.t -= dt;
      if (g.t <= 0) {
        if (g.phase === "idle") { g.phase = "warn"; g.t = 1; }
        else if (g.phase === "warn") {
          g.phase = "erupt"; g.t = .75;
          burst(g.x, g.y - 60, "#ffb35c", 22); beepSlide(300, 900, .3, "sine", .04);
          if (Math.hypot(p.x - g.x, (p.y - g.y) * 1.3) < 82) { hurtPlayer(g.x); knockPlayer(g.x, g.y, 130); comicFloater(p.x, p.y - 160, "🌋 GEJZER!"); }
        } else { g.phase = "idle"; g.t = 3 + Math.random() * 2.4; }
      }
    }
    for (const lv of def.lava || []) {
      if (Math.hypot((p.x - lv.x) / lv.rx, (p.y - lv.y) / lv.ry) < 1 && p.invuln <= 0) {
        hurtPlayer(lv.x); knockPlayer(lv.x, lv.y, 90);
        comicFloater(p.x, p.y - 160, "🔥 LAWA PRZYPRAW!");
        if (m.toastBumpCd <= 0) { m.toastBumpCd = 4; partySay(2, "LAWA! GORĄCA JAK PRZYPRAWY ORANGUTINIEGO!"); }
      }
    }
    m.coconutT -= dt;
    if (m.coconutT <= 0) {
      m.coconutT = 3.2 + Math.random() * 2;
      m.coconuts.push({ x: clamp(p.x + (Math.random() - .5) * 520, 160, ZW - 160),
        y: clamp(p.y + (Math.random() - .5) * 320, 360, ZH - 90), phase: "warn", t: 1 });
    }
    for (const c of m.coconuts) {
      c.t -= dt;
      if (c.phase === "warn" && c.t <= 0) { c.phase = "fall"; c.t = .35; }
      else if (c.phase === "fall" && c.t <= 0) {
        c.phase = "done";
        burst(c.x, c.y - 20, "#c9a86a", 12); beep(180, .12, "triangle", .05);
        if (Math.hypot(p.x - c.x, p.y - c.y) < 72) { hurtPlayer(c.x); knockPlayer(c.x, c.y, 80); comicFloater(p.x, p.y - 160, "🥥 KOKOS NA GŁOWĘ!"); }
        else if (Math.random() < .45 && zone().pickups.filter((pk) => pk.kind === "coconut" && !pk.taken).length < 6) {
          zone().pickups.push(PK("coconut", c.x, c.y));
        }
      }
    }
    m.coconuts = m.coconuts.filter((c) => c.phase !== "done");
  }
  if (state.zoneId === "deep") {
    for (const b of m.bubbles) {
      if (!b.active) { b.respawnT -= dt; if (b.respawnT <= 0) b.active = true; continue; }
      if (Math.hypot(p.x - b.x, p.y - b.y) < 78) {
        b.active = false; b.respawnT = 4.5;
        gainOverdrive(10);
        if (state.hearts < state.maxHearts) act2Heal(1, "🫧 Bąbelek powietrza z głębin leczy drużynę. +serce");
        else toast("🫧 Bąbelek powietrza: oddech głębin i Overdrive +10. Blueberrinni: „Oddychajcie spokojnie.”");
        burst(b.x, b.y - 60, "#b8ecff", 18); beepSlide(600, 1100, .2, "sine", .04);
        sideProgress("act2", "bubble", 1);
      }
    }
  }
  if (state.zoneId === "kitchen") {
    for (const belt of def.belts || []) {
      if (p.x > belt.x && p.x < belt.x + belt.w && p.y > belt.y && p.y < belt.y + belt.h) {
        const vx = belt.dir * m.beltDir * 155;
        // Taśma przenosi całą drużynę (lider + towarzysze + Lucyfer)
        p.x = clamp(p.x + vx * dt, 90, ZW - 90);
        for (const c of state.companions) c.x = clamp(c.x + vx * dt, 70, ZW - 70);
        state.cat.x = clamp(state.cat.x + vx * dt, 70, ZW - 70);
        m.beltDist += Math.abs(vx * dt);
        if (m.beltDist >= 260) { m.beltDist = 0; sideProgress("act2", "beltRide", 1); }
      }
    }
    for (const s of m.steamPots) {
      s.t -= dt;
      if (s.t <= 0) {
        if (s.phase === "idle") { s.phase = "warn"; s.t = .85; }
        else if (s.phase === "warn") {
          s.phase = "jet"; s.t = .8;
          burst(s.x, s.y - 90, "#ffffff", 20); beepSlide(900, 1400, .25, "sine", .035);
          if (Math.hypot(p.x - s.x, (p.y - s.y) * 1.25) < 92) { hurtPlayer(s.x); knockPlayer(s.x, s.y, 125); comicFloater(p.x, p.y - 160, "🍲 PARA Z GARNKA!"); }
        } else { s.phase = "idle"; s.t = 2.6 + Math.random() * 1.8; }
      }
    }
  }
}
/* ---------- Nowi wrogowie Aktu II: zachowania ---------- */
function act2EnemyTouch(e, r, extra) {
  const p = state.player;
  if (e.touchCd <= 0 && Math.hypot(p.x - e.x, (p.y - e.y) * 1.5) < (r || 62)) {
    e.touchCd = 1;
    hurtPlayer(e.x);
    if (extra) extra();
    return true;
  }
  return false;
}
function updateAct2Enemy(e, dt) {
  if (!ACT2_ENEMY_DEFS[e.kind]) return false;
  const p = state.player;
  e.act2T = (e.act2T ?? (1 + Math.random() * 2)) - dt;
  e.act2Fly = 0; e.act2Rot = 0;
  if (state.overdrive.t > 0) { e.x += Math.sin(e.phase * 1.7) * 26 * dt; e.y += Math.cos(e.phase * 1.3) * 14 * dt; return true; }
  if (p.freezeT > 0) return true;
  const dp = Math.hypot(p.x - e.x, p.y - e.y) || 1;
  const dx = (p.x - e.x) / dp, dy = (p.y - e.y) / dp;
  const slowMul = e.slowT > 0 ? .5 : 1;
  const home = () => {
    const hx = e.homeX + Math.sin(e.phase * .35) * 130, hy = e.homeY + Math.cos(e.phase * .27) * 52;
    const hd = Math.hypot(hx - e.x, hy - e.y) || 1;
    e.x += (hx - e.x) / hd * 42 * dt; e.y += (hy - e.y) / hd * 32 * dt;
    e.facing = hx >= e.x ? 1 : -1;
  };
  if (e.kind === "krab") {
    // Krab chodzi bokiem i szczypie z doskoku
    if (e.act2Dash > 0) {
      e.act2Dash -= dt;
      e.x += e.act2Dx * 400 * dt; e.y += e.act2Dy * 300 * dt;
    } else if (dp < 440) {
      const strafe = Math.sin(e.phase * 1.6) * 130;
      e.x += (dx * 58 - dy * strafe) * slowMul * dt;
      e.y += (dy * 44 + dx * strafe * .6) * slowMul * dt;
      e.facing = dx >= 0 ? 1 : -1;
      if (e.act2T <= 0 && dp < 310) {
        e.act2T = 2.4 + Math.random() * 1.2; e.act2Dash = .3;
        e.act2Dx = dx - dy * .7; e.act2Dy = dy + dx * .7;
        comicFloater(e.x, e.y - 130, "🦀 SZCZYP!");
      }
    } else home();
    act2EnemyTouch(e, 60);
  } else if (e.kind === "malpa") {
    // Małpka skacze łukami: pauza, skok, lądowanie
    const hop = Math.sin(e.phase * 2.6);
    e.act2Fly = -Math.abs(hop) * 46;
    if (dp < 460) {
      const sp = (hop > 0 ? 315 : 18) * slowMul;
      e.x += dx * sp * dt; e.y += dy * sp * .72 * dt;
      e.facing = dx >= 0 ? 1 : -1;
    } else home();
    act2EnemyTouch(e, 58);
  } else if (e.kind === "skorpion") {
    // Skorpion zakopuje się, wynurza przy drużynie i żądli
    e.act2State = e.act2State || "walk";
    if (e.act2T <= 0) {
      if (e.act2State === "walk") { e.act2State = "burrow"; e.act2T = 2.1; burst(e.x, e.y - 20, "#d9b878", 12); }
      else if (e.act2State === "burrow") {
        e.act2State = "surface"; e.act2T = 1;
        burst(e.x, e.y - 30, "#d9b878", 18); comicFloater(e.x, e.y - 130, "🦂 ŻĄDŁO!");
        if (dp < 120) { p.slowT = Math.max(p.slowT || 0, 1.6); }
      } else { e.act2State = "walk"; e.act2T = 1.5; }
    }
    if (e.act2State === "burrow") {
      e.alpha = .32;
      if (dp < 560) { e.x += dx * 155 * slowMul * dt; e.y += dy * 112 * slowMul * dt; e.facing = dx >= 0 ? 1 : -1; }
    } else {
      e.alpha = 1;
      if (dp < 430) { const sp = (e.act2State === "surface" ? 105 : 72) * slowMul; e.x += dx * sp * dt; e.y += dy * sp * .72 * dt; e.facing = dx >= 0 ? 1 : -1; }
      else home();
      act2EnemyTouch(e, 60, () => { p.slowT = Math.max(p.slowT || 0, 1.4); });
    }
  } else if (e.kind === "kromka") {
    // Dzika kromka podskakuje i wyskakuje z tostera z hukiem
    e.act2State = e.act2State || "hop";
    if (e.act2State === "hop") {
      e.act2Fly = -Math.abs(Math.sin(e.phase * 3.2)) * 30;
      if (dp < 450) { e.x += dx * 108 * slowMul * dt; e.y += dy * 80 * slowMul * dt; e.facing = dx >= 0 ? 1 : -1; }
      else home();
      if (e.act2T <= 0 && dp < 340) { e.act2State = "warn"; e.act2T = .5; }
      act2EnemyTouch(e, 56);
    } else if (e.act2State === "warn") {
      e.act2Rot = Math.sin(e.phase * 14) * .12;
      if (e.act2T <= 0) { e.act2State = "pop"; e.act2T = .45; comicFloater(e.x, e.y - 140, "🍞 CHRUP!"); beep(520, .1, "square", .035); }
    } else if (e.act2State === "pop") {
      e.act2Fly = -Math.sin((1 - Math.max(0, e.act2T) / .45) * Math.PI) * 125;
      e.act2Rot = (1 - Math.max(0, e.act2T) / .45) * TAU * (e.facing || 1);
      if (e.act2T <= 0) {
        e.act2State = "hop"; e.act2T = 2.6 + Math.random() * 1.4;
        burst(e.x, e.y - 25, "#ffb347", 16); addShake(2.5);
        if (Math.hypot(p.x - e.x, (p.y - e.y) * 1.4) < 98) { hurtPlayer(e.x); knockPlayer(e.x, e.y, 95); }
      }
    }
  } else if (e.kind === "ognik") {
    // Ognik przypraw trzyma dystans i rzuca gorące przyprawy
    e.act2Fly = -34 + Math.sin(e.phase * 2.2) * 14;
    if (dp < 470) {
      const want = dp < 235 ? -1 : dp > 330 ? 1 : 0;
      const orbit = Math.sin(e.phase * .9) * 70;
      e.x += (dx * want * 105 - dy * orbit) * slowMul * dt;
      e.y += (dy * want * 78 + dx * orbit * .6) * slowMul * dt;
      e.facing = dx >= 0 ? 1 : -1;
      if (e.act2T <= 0) {
        e.act2T = 3.1 + Math.random() * 1.2;
        addHazard({ kind: "bomb", source: "ognik", x: p.x, y: p.y, r: 96, delay: .95, dur: .35, color: "#ff8a5c" });
        comicFloater(e.x, e.y - 150, "🔥 PRZYPRAWY!");
      }
    } else home();
    act2EnemyTouch(e, 54);
  } else if (e.kind === "meduza") {
    // Meduza dryfuje, pulsuje i spowalnia dotykiem
    e.act2Fly = -22 + Math.sin(e.phase * 1.8) * 16;
    const drift = Math.sin(e.phase * 1.3) * 62;
    if (dp < 470) {
      e.x += (dx * 52 - dy * drift) * slowMul * dt;
      e.y += (dy * 40 + dx * drift * .55) * slowMul * dt;
      e.facing = dx >= 0 ? 1 : -1;
      if (e.act2T <= 0) {
        e.act2T = 3.6;
        burst(e.x, e.y - 60, "#7a6cff", 18);
        if (dp < 195) { p.slowT = Math.max(p.slowT || 0, 1.7); knockPlayer(e.x, e.y, 55); comicFloater(p.x, p.y - 150, "🪼 PULS MEDUZY!"); }
      }
    } else home();
    act2EnemyTouch(e, 62, () => { p.slowT = Math.max(p.slowT || 0, 2); });
  } else if (e.kind === "pingwin") {
    // Pingwin ślizga się z bezwładnością po lodzie Arki
    e.vx = e.vx || 0; e.vy = e.vy || 0;
    if (dp < 500) { e.vx += dx * 300 * slowMul * dt; e.vy += dy * 220 * slowMul * dt; }
    else { e.vx += (e.homeX - e.x) * .35 * dt; e.vy += (e.homeY - e.y) * .35 * dt; }
    const fr = Math.pow(.42, dt); // mały opór: długi ślizg
    e.vx *= fr; e.vy *= fr;
    const sp = Math.hypot(e.vx, e.vy), max = 315;
    if (sp > max) { e.vx *= max / sp; e.vy *= max / sp; }
    e.x += e.vx * dt; e.y += e.vy * dt;
    if (e.x < 110 || e.x > ZW - 110) e.vx *= -.72;
    if (e.y < 340 || e.y > ZH - 80) e.vy *= -.72;
    e.facing = e.vx >= 0 ? 1 : -1;
    e.act2Rot = clamp(e.vx / 900, -.3, .3);
    act2EnemyTouch(e, 60);
  } else if (e.kind === "kluska") {
    // Kluska bojowa wiruje i prycha parą z garnka
    e.act2Rot = e.phase * 2.4;
    if (dp < 460) {
      e.x += dx * 82 * slowMul * dt; e.y += dy * 62 * slowMul * dt;
      e.facing = dx >= 0 ? 1 : -1;
      if (e.act2T <= 0 && dp > 120 && dp < 400) {
        e.act2T = 3.3 + Math.random();
        addHazard({ kind: "cone", source: "kluska", x: e.x, y: e.y - 55, angle: Math.atan2(dy, dx), r: 300, delay: .55, dur: .32, color: "#ffffff", effect: "gust" });
        comicFloater(e.x, e.y - 150, "🍝 PARA!");
      }
    } else home();
    act2EnemyTouch(e, 58);
  }
  e.x = clamp(e.x, 90, ZW - 90);
  e.y = clamp(e.y, 320, ZH - 70);
  return true;
}
/* ---------- Rysowanie poziomów Aktu II ---------- */
function drawAct2LevelGround(time, visible) {
  if (!state || state.act !== 2 || !ACT2_ZONE_IDS.includes(state.zoneId)) return;
  const m = ensureAct2Mech(), def = ACT2_MECH_DEFS[state.zoneId] || {}, t = time / 1000;
  const R = (seed) => { const v = Math.sin(seed * 127.1) * 43758.5453; return v - Math.floor(v); };
  // Pulsujące pierścienie pod interaktywnymi obiektami
  for (const prop of zone().props) {
    if (!prop.act2Id || !visible(prop.x, prop.y)) continue;
    const pulse = 1 + Math.sin(t * 3 + prop.x) * .1;
    ctx.strokeStyle = "rgba(255,210,63,.65)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(prop.x, prop.y + 10, 52 * pulse, 17 * pulse, 0, 0, TAU); ctx.stroke();
  }
  if (state.zoneId === "port") {
    // Pomost z desek + woda przy brzegu + kołyszące się łodzie
    ctx.fillStyle = "rgba(70,130,170,.35)"; ctx.fillRect(0, 950, ZW, 150);
    ctx.fillStyle = "#8a6a48";
    for (let i = 0; i < 9; i++) ctx.fillRect(520 + i * 34, 545 + Math.sin(t * 2 + i) * 2, 30, 130);
    ctx.strokeStyle = "rgba(190,235,255,.6)"; ctx.lineWidth = 2.4;
    for (let i = 0; i < 26; i++) {
      const wx = R(i + 901) * ZW, wy = 965 + R(i + 911) * 110;
      if (!visible(wx, wy)) continue;
      ctx.globalAlpha = .3 + .5 * Math.abs(Math.sin(t * 2 + i));
      ctx.beginPath(); ctx.moveTo(wx - 26, wy); ctx.lineTo(wx + 26, wy); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.font = "54px serif"; ctx.textAlign = "center";
    for (let i = 0; i < 3; i++) {
      const bx = 420 + i * 760, by = 1015 + Math.sin(t * 1.6 + i * 2) * 7;
      if (visible(bx, by)) ctx.fillText("⛵", bx, by);
    }
    // Dźwig: ramię i skrzynia na linie
    const crane = zone().props.find((pr) => pr.act2Id === "portCrane");
    if (crane && visible(crane.x, crane.y)) {
      const lift = m.craneT > 0 ? Math.sin((2.4 - m.craneT) / 2.4 * Math.PI) : 0;
      ctx.strokeStyle = "#5c4630"; ctx.lineWidth = 9; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(crane.x, crane.y - 40); ctx.lineTo(crane.x, crane.y - 230); ctx.lineTo(crane.x + 190, crane.y - 230); ctx.stroke();
      ctx.lineWidth = 3; ctx.strokeStyle = "rgba(40,30,20,.8)";
      const crateY = crane.y - 120 + lift * 105;
      ctx.beginPath(); ctx.moveTo(crane.x + 175, crane.y - 230); ctx.lineTo(crane.x + 175, crateY - 34); ctx.stroke();
      ctx.font = "58px serif"; ctx.textAlign = "center"; ctx.fillText("📦", crane.x + 175, crateY);
    }
  }
  if (state.zoneId === "jungle") {
    for (const r of def.lianas || []) {
      ctx.fillStyle = "rgba(90,180,90,.13)"; ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = "rgba(120,220,120,.5)"; ctx.lineWidth = 4;
      for (let i = 0; i < 6; i++) {
        const lx = r.x + 30 + i * (r.w - 60) / 5;
        ctx.beginPath(); ctx.moveTo(lx, r.y - 130);
        ctx.quadraticCurveTo(lx + Math.sin(t * 1.8 + i) * 26, r.y + 40, lx + Math.sin(t * 1.8 + i + 1) * 34, r.y + 120);
        ctx.stroke();
      }
      ctx.font = "30px serif"; ctx.textAlign = "center";
      ctx.fillText("🌿 liany: szybciej!", r.x + r.w / 2, r.y + 26);
    }
    for (const peel of m.peels) {
      if (!visible(peel.x, peel.y)) continue;
      ctx.globalAlpha = peel.cd > 0 ? .35 : 1;
      ctx.font = "40px serif"; ctx.textAlign = "center";
      ctx.fillText("🍌", peel.x, peel.y + Math.sin(t * 4 + peel.x) * 2);
      ctx.globalAlpha = 1;
    }
    // Motyle dżungli
    ctx.font = "24px serif"; ctx.textAlign = "center";
    for (let i = 0; i < 8; i++) {
      const bx = (R(i + 1001) * ZW + Math.sin(t * .9 + i * 2.4) * 90) % ZW;
      const by = 480 + R(i + 1011) * 420 + Math.cos(t * 1.7 + i) * 26;
      if (visible(bx, by)) ctx.fillText("🦋", bx, by);
    }
  }
  if (state.zoneId === "desert") {
    const o = def.oasis;
    if (o) {
      ctx.fillStyle = "rgba(90,190,230,.30)";
      ctx.beginPath(); ctx.ellipse(o.x, o.y + 55, o.r, o.r * .4, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = "rgba(190,240,255,.7)"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(o.x, o.y + 55, o.r * (.82 + Math.sin(t * 2.4) * .05), o.r * .34, 0, 0, TAU); ctx.stroke();
      ctx.font = "28px serif"; ctx.textAlign = "center"; ctx.fillText("💧 oaza leczy", o.x, o.y + 128);
    }
    for (const mir of m.mirages) {
      if (!mir.active || !visible(mir.x, mir.y)) continue;
      const shimmer = .35 + .25 * Math.sin(t * 6 + mir.x);
      ctx.globalAlpha = shimmer;
      ctx.fillStyle = "rgba(120,210,245,.55)";
      ctx.beginPath(); ctx.ellipse(mir.x, mir.y + 26, 120, 34, 0, 0, TAU); ctx.fill();
      ctx.font = "62px serif"; ctx.textAlign = "center";
      ctx.fillText("🌴", mir.x - 55, mir.y + 18);
      ctx.fillText("⛲", mir.x + 45, mir.y + 22);
      ctx.globalAlpha = 1;
    }
    // Fale gorąca nad piaskiem
    ctx.strokeStyle = "rgba(255,240,210,.35)"; ctx.lineWidth = 2;
    for (let i = 0; i < 18; i++) {
      const hx = R(i + 1101) * ZW, hy = 620 + R(i + 1111) * 380;
      if (!visible(hx, hy)) continue;
      ctx.beginPath();
      ctx.moveTo(hx - 34, hy);
      ctx.quadraticCurveTo(hx, hy - 12 - Math.sin(t * 5 + i) * 6, hx + 34, hy);
      ctx.stroke();
    }
  }
  if (state.zoneId === "toasttown") {
    for (const lane of def.lanes || []) {
      ctx.fillStyle = "rgba(60,48,38,.55)"; ctx.fillRect(0, lane.y - 46, ZW, 92);
      ctx.fillStyle = "rgba(255,240,200,.75)";
      for (let x = 30; x < ZW; x += 130) ctx.fillRect(x, lane.y - 4, 62, 8);
    }
    // Światła okien domów
    for (let i = 0; i < 22; i++) {
      const wx = 140 + i * 104, wy = 300 + (i % 3) * 46;
      if (!visible(wx, wy)) continue;
      ctx.fillStyle = `rgba(255,214,120,${.35 + .35 * Math.abs(Math.sin(t * 1.8 + i * 2.2))})`;
      ctx.fillRect(wx, wy, 20, 26);
    }
  }
  if (state.zoneId === "pineapple") {
    for (const lv of def.lava || []) {
      const glow = .55 + .2 * Math.sin(t * 3.4 + lv.x);
      ctx.fillStyle = `rgba(255,110,50,${glow})`;
      ctx.beginPath(); ctx.ellipse(lv.x, lv.y, lv.rx, lv.ry, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = "rgba(255,210,90,.8)";
      for (let i = 0; i < 7; i++) {
        const bx = lv.x + Math.sin(i * 2.7 + t) * lv.rx * .66;
        const by = lv.y + Math.cos(i * 3.1 + t * 1.4) * lv.ry * .55;
        ctx.beginPath(); ctx.arc(bx, by, 7 + Math.sin(t * 5 + i) * 3, 0, TAU); ctx.fill();
      }
      ctx.font = "28px serif"; ctx.textAlign = "center"; ctx.fillText("🔥 lawa przypraw", lv.x, lv.y - lv.ry - 12);
    }
    for (const g of m.geysers) {
      if (!visible(g.x, g.y)) continue;
      ctx.fillStyle = "rgba(120,90,70,.8)";
      ctx.beginPath(); ctx.ellipse(g.x, g.y + 8, 58, 20, 0, 0, TAU); ctx.fill();
      if (g.phase === "warn") {
        ctx.strokeStyle = "rgba(255,93,143,.95)"; ctx.lineWidth = 4;
        const pulse = 1 + Math.sin(t * 14) * .12;
        ctx.beginPath(); ctx.ellipse(g.x, g.y + 6, 82 * pulse, 30 * pulse, 0, 0, TAU); ctx.stroke();
        ctx.font = "34px serif"; ctx.textAlign = "center"; ctx.fillText("⚠️", g.x, g.y - 44);
      }
    }
    // Iskry wulkanu
    ctx.fillStyle = "rgba(255,170,90,.85)";
    for (let i = 0; i < 24; i++) {
      const ex = 1750 + Math.sin(i * 3.3 + t * .7) * 190;
      const ey = 470 - ((R(i + 1201) * 340 + t * (26 + R(i) * 30)) % 360);
      if (visible(ex, ey)) { ctx.beginPath(); ctx.arc(ex, ey, 2.6, 0, TAU); ctx.fill(); }
    }
  }
  if (state.zoneId === "deep") {
    for (const c of def.currents || []) {
      ctx.fillStyle = c.dir > 0 ? "rgba(90,200,255,.12)" : "rgba(140,120,255,.12)";
      ctx.fillRect(0, c.y, ZW, c.h);
      ctx.strokeStyle = "rgba(190,240,255,.65)"; ctx.lineWidth = 4; ctx.lineCap = "round";
      for (let i = 0; i < 16; i++) {
        const ax = ((i * 173 + t * 190 * c.dir) % (ZW + 160) + ZW + 160) % (ZW + 160) - 80;
        const ay = c.y + 30 + (i % 4) * (c.h - 55) / 3;
        if (!visible(ax, ay)) continue;
        ctx.beginPath();
        ctx.moveTo(ax - c.dir * 34, ay); ctx.lineTo(ax + c.dir * 34, ay);
        ctx.lineTo(ax + c.dir * 16, ay - 11); ctx.moveTo(ax + c.dir * 34, ay); ctx.lineTo(ax + c.dir * 16, ay + 11);
        ctx.stroke();
      }
      ctx.font = "27px serif"; ctx.textAlign = "center";
      ctx.fillText(c.dir > 0 ? "🌊 prąd → bonus prędkości" : "🌊 ← prąd: bonus prędkości", 1200, c.y + 30);
    }
    for (const b of m.bubbles) {
      if (!visible(b.x, b.y)) continue;
      ctx.strokeStyle = "rgba(190,240,255,.4)"; ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        const by = b.y - ((t * 55 + i * 37 + b.phase * 30) % 170);
        ctx.beginPath(); ctx.arc(b.x + Math.sin(t * 3 + i) * 14, by, 5 + i * 1.6, 0, TAU); ctx.stroke();
      }
      if (b.active) {
        const bob = Math.sin(t * 3.2 + b.phase) * 8;
        const g = ctx.createRadialGradient(b.x, b.y - 52 + bob, 4, b.x, b.y - 52 + bob, 62);
        g.addColorStop(0, "rgba(160,230,255,.55)"); g.addColorStop(1, "rgba(160,230,255,0)");
        ctx.fillStyle = g; ctx.fillRect(b.x - 62, b.y - 114 + bob, 124, 124);
        ctx.font = "52px serif"; ctx.textAlign = "center"; ctx.fillText("🫧", b.x, b.y - 30 + bob);
      }
    }
    // Plankton i sylwetki meduz w tle
    ctx.fillStyle = "rgba(170,230,255,.7)";
    for (let i = 0; i < 34; i++) {
      const px2 = R(i + 1301) * ZW + Math.sin(t + i) * 22;
      const py2 = 400 + R(i + 1311) * 600 + Math.cos(t * .8 + i) * 18;
      if (visible(px2, py2)) { ctx.globalAlpha = .25 + .55 * Math.abs(Math.sin(t * 2 + i * 2.6)); ctx.beginPath(); ctx.arc(px2, py2, 2.4, 0, TAU); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    ctx.font = "46px serif"; ctx.textAlign = "center";
    for (let i = 0; i < 5; i++) {
      const jx = (R(i + 1401) * ZW + Math.sin(t * .5 + i * 2) * 70) % ZW;
      const jy = 420 + R(i + 1411) * 260 + Math.sin(t * 1.6 + i * 1.8) * 20;
      if (visible(jx, jy)) { ctx.globalAlpha = .4; ctx.fillText("🪼", jx, jy); ctx.globalAlpha = 1; }
    }
  }
  if (state.zoneId === "ark") {
    // Lodowa tafla z rysami
    ctx.strokeStyle = "rgba(220,245,255,.4)"; ctx.lineWidth = 2;
    for (let i = 0; i < 26; i++) {
      const ix = R(i + 1501) * ZW, iy = 560 + R(i + 1511) * 470;
      if (!visible(ix, iy)) continue;
      ctx.beginPath(); ctx.moveTo(ix - 60, iy);
      ctx.lineTo(ix - 18, iy + Math.sin(i) * 12); ctx.lineTo(ix + 26, iy - 8); ctx.lineTo(ix + 66, iy + 10);
      ctx.stroke();
    }
    for (const pd of def.puddles || []) {
      const frozen = act2PuddleFrozen(pd);
      ctx.fillStyle = frozen ? "rgba(200,240,255,.75)" : "rgba(80,150,210,.6)";
      ctx.beginPath(); ctx.ellipse(pd.x, pd.y, pd.rx, pd.ry, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = frozen ? "rgba(255,255,255,.9)" : "rgba(170,225,255,.8)"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(pd.x, pd.y, pd.rx * .86, pd.ry * .8, 0, 0, TAU); ctx.stroke();
      if (frozen) {
        ctx.strokeStyle = "rgba(120,190,235,.9)"; ctx.lineWidth = 2;
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath(); ctx.moveTo(pd.x + i * 42 - 26, pd.y + 8);
          ctx.lineTo(pd.x + i * 42, pd.y - 12); ctx.lineTo(pd.x + i * 42 + 28, pd.y + 6); ctx.stroke();
        }
      }
      ctx.font = "26px serif"; ctx.textAlign = "center";
      ctx.fillText(frozen ? "🧊 zamrożona kałuża: ślisko!" : "💧 kałuża: wolniej…", pd.x, pd.y - pd.ry - 10);
    }
    // Zorza nad Arką
    for (let band = 0; band < 3; band++) {
      ctx.strokeStyle = `hsla(${150 + band * 45},90%,70%,.28)`; ctx.lineWidth = 20 - band * 5;
      ctx.beginPath();
      for (let x = 0; x <= ZW; x += 90) {
        const y = 110 + band * 42 + Math.sin(x / 340 + t * .8 + band) * 34;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  if (state.zoneId === "kitchen") {
    for (const belt of def.belts || []) {
      ctx.fillStyle = "rgba(70,58,48,.85)"; ctx.fillRect(belt.x, belt.y, belt.w, belt.h);
      ctx.fillStyle = "rgba(255,200,110,.9)";
      const dir = belt.dir * m.beltDir;
      for (let i = 0; i < 24; i++) {
        const cx = belt.x + ((i * 82 + t * 155 * dir) % belt.w + belt.w) % belt.w;
        const cy = belt.y + belt.h / 2;
        ctx.beginPath();
        ctx.moveTo(cx + dir * 20, cy); ctx.lineTo(cx - dir * 12, cy - 17); ctx.lineTo(cx - dir * 12, cy + 17);
        ctx.closePath(); ctx.fill();
      }
      ctx.font = "27px serif"; ctx.textAlign = "center";
      ctx.fillText(dir > 0 ? "🍲 taśma →" : "← taśma 🍲", belt.x + belt.w / 2, belt.y - 12);
    }
    // Wiszące garnki i chochle
    ctx.font = "42px serif"; ctx.textAlign = "center";
    for (let i = 0; i < 9; i++) {
      const hx = 260 + i * 240, hy = 330 + Math.sin(t * 1.7 + i * 1.9) * 9;
      if (!visible(hx, hy)) continue;
      ctx.strokeStyle = "rgba(60,44,30,.7)"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(hx, 240); ctx.lineTo(hx, hy - 34); ctx.stroke();
      ctx.fillText(["🍲", "🥄", "🍳", "🫖"][i % 4], hx, hy);
    }
  }
}
function drawAct2LevelFx(time, visible) {
  if (!state || state.act !== 2 || !ACT2_ZONE_IDS.includes(state.zoneId)) return;
  const m = ensureAct2Mech(), t = time / 1000, p = state.player;
  // Sekret: delikatny błysk, mocniejszy z bliska
  const s = ACT2_SECRETS[state.zoneId];
  if (s && !(state.act2.secretsFound || []).includes(s.id) && visible(s.x, s.y)) {
    const d = Math.hypot(p.x - s.x, p.y - s.y);
    const alpha = d < 300 ? .95 : .38 + .2 * Math.sin(t * 3);
    ctx.globalAlpha = alpha;
    const g = ctx.createRadialGradient(s.x, s.y - 36, 4, s.x, s.y - 36, 76);
    g.addColorStop(0, "rgba(255,210,63,.55)"); g.addColorStop(1, "rgba(255,210,63,0)");
    ctx.fillStyle = g; ctx.fillRect(s.x - 76, s.y - 112, 152, 152);
    ctx.font = "46px serif"; ctx.textAlign = "center";
    ctx.fillText(s.icon, s.x, s.y + Math.sin(t * 3.4) * 6);
    if (d < 300) label(s.x, s.y - 86, "✨ sekret strefy");
    ctx.globalAlpha = 1;
  }
  if (state.zoneId === "toasttown") {
    for (const tr of m.toasters) {
      if (!visible(tr.x, tr.y)) continue;
      const bob = Math.abs(Math.sin(t * 9 + tr.x / 60)) * 5;
      drawShadow(tr.x, tr.y + 34, 62);
      ctx.font = "74px serif"; ctx.textAlign = "center";
      ctx.save(); ctx.translate(tr.x, tr.y - bob); if (tr.dir < 0) ctx.scale(-1, 1);
      ctx.fillText("🚗", 0, 26);
      ctx.font = "44px serif"; ctx.fillText("🍞", -6, -34 - Math.abs(Math.sin(t * 6 + tr.x / 80)) * 12);
      ctx.restore();
      label(tr.x, tr.y - 86, "tosterowy ruch");
    }
  }
  if (state.zoneId === "pineapple") {
    for (const g of m.geysers) {
      if (g.phase !== "erupt" || !visible(g.x, g.y)) continue;
      const hgt = 190 + Math.sin(t * 22 + g.x) * 26;
      const grad = ctx.createLinearGradient(g.x, g.y, g.x, g.y - hgt);
      grad.addColorStop(0, "rgba(255,140,60,.85)"); grad.addColorStop(1, "rgba(255,220,150,.15)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(g.x - 34, g.y + 6);
      ctx.quadraticCurveTo(g.x - 12, g.y - hgt * .6, g.x, g.y - hgt);
      ctx.quadraticCurveTo(g.x + 12, g.y - hgt * .6, g.x + 34, g.y + 6);
      ctx.closePath(); ctx.fill();
      ctx.font = "40px serif"; ctx.textAlign = "center"; ctx.fillText("🌋", g.x, g.y - hgt - 8);
    }
    for (const c of m.coconuts) {
      if (!visible(c.x, c.y)) continue;
      ctx.fillStyle = "rgba(0,0,0,.4)";
      ctx.beginPath(); ctx.ellipse(c.x, c.y + 8, c.phase === "warn" ? 30 + Math.sin(t * 12) * 6 : 40, 13, 0, 0, TAU); ctx.fill();
      if (c.phase === "warn") {
        ctx.strokeStyle = "rgba(255,93,143,.9)"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(c.x, c.y + 8, 52, 19, 0, 0, TAU); ctx.stroke();
        ctx.font = "30px serif"; ctx.textAlign = "center"; ctx.fillText("⚠️🥥", c.x, c.y - 120);
      } else if (c.phase === "fall") {
        const k = 1 - Math.max(0, c.t) / .35;
        ctx.font = "48px serif"; ctx.textAlign = "center";
        ctx.fillText("🥥", c.x, c.y - 190 * (1 - k) - 10);
      }
    }
  }
  if (state.zoneId === "kitchen") {
    for (const sp of m.steamPots) {
      if (!visible(sp.x, sp.y)) continue;
      ctx.font = "72px serif"; ctx.textAlign = "center";
      ctx.fillText("🍲", sp.x, sp.y + 18);
      if (sp.phase === "warn") {
        ctx.strokeStyle = "rgba(255,93,143,.9)"; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(sp.x, sp.y + 14, 92, 32, 0, 0, TAU); ctx.stroke();
        ctx.font = "32px serif"; ctx.fillText("⚠️ para!", sp.x, sp.y - 74);
      } else if (sp.phase === "jet") {
        for (let i = 0; i < 6; i++) {
          const u = (t * 1.8 + i / 6) % 1;
          ctx.fillStyle = `rgba(250,250,255,${.5 * (1 - u)})`;
          ctx.beginPath(); ctx.arc(sp.x + Math.sin(u * 9 + i) * 26, sp.y - 60 - u * 170, 18 + u * 42, 0, TAU); ctx.fill();
        }
      } else {
        const u = (t * .5 + sp.x / 500) % 1;
        ctx.fillStyle = `rgba(250,250,255,${.22 * (1 - u)})`;
        ctx.beginPath(); ctx.arc(sp.x, sp.y - 66 - u * 80, 14 + u * 30, 0, TAU); ctx.fill();
      }
    }
  }
  if (state.zoneId === "desert" && m.storm.phase !== "calm") {
    // Burza piaskowa: nakładka widoczności + smugi piasku (bez wpływu na ruch drużyny)
    const k = m.storm.phase === "warn" ? .18 : .46;
    ctx.fillStyle = `rgba(216,178,110,${k})`;
    ctx.fillRect(cam.x - 40, cam.y - 40, view.w + 80, view.h + 80);
    ctx.strokeStyle = `rgba(255,230,180,${k + .25})`; ctx.lineWidth = 3; ctx.lineCap = "round";
    const speed = m.storm.phase === "warn" ? 260 : 720;
    for (let i = 0; i < 42; i++) {
      const sx = cam.x + ((i * 197 + t * speed * (1 + (i % 5) * .16)) % (view.w + 320)) - 160;
      const sy = cam.y + ((i * 89) % Math.max(200, view.h)) + Math.sin(t * 7 + i) * 14;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 74 + (i % 4) * 22, sy - 9); ctx.stroke();
    }
    if (m.storm.phase === "storm") label(p.x, p.y - 190, "🏜️ burza piaskowa — trzymajcie się razem");
  }
}

/* --- Animacja przejścia Akt I -> Akt II: mapa blaknie, atrament
       przepisów zalewa ją i układa w archipelag w pełnych kolorach --- */
let actTransition = null;
function startAct2Transition() {
  ensureAudio();
  actTransition = { t: 0, dur: ptReduced() ? 1.6 : 6.4, done: false };
  state.mode = "actTransition";
  stopMapAnim(); $("#worldMap").hidden = true;
  $("#titleScreen").hidden = true; $("#pauseMenu").hidden = true; $("#hud").hidden = false;
  startMusicEngine();
  fanfare();
}
function skipActTransition() {
  if (actTransition && actTransition.t > 1) actTransition.t = actTransition.dur;
}
function finishActTransition() {
  actTransition = null;
  state.act = 2;
  state.act2.started = true;
  if (state.v6) state.v6.dayT = 8; // świt po Pasterce: Port Smaków budzi się do życia
  unlockAchievement("act2Start");
  if (!state.unlocked.includes("port")) state.unlocked.push("port");
  state.mode = "playing";
  travelTo(state.act2.lastZone2 && zoneById(state.act2.lastZone2) ? state.act2.lastZone2 : "port", false, { instant: true });
  bigBanner("🍲 AKT II — WIELKA KSIĘGA SMAKÓW 🍲", 2.6);
  saveGame(true);
  if (state.act2.questIdx === 0) setTimeout(() => { if (state.mode === "playing") talkLucyferAct2(); }, 900);
}
function drawActTransition(time) {
  const tr = actTransition; if (!tr) return;
  const W = view.w, H = view.h, k = clamp(tr.t / tr.dur, 0, 1);
  ctx.save();
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  const cover = (img, alpha, gray) => {
    if (!imgReady(img)) return;
    const sc = Math.max(W / imgW(img), H / imgH(img));
    const w = imgW(img) * sc, h = imgH(img) * sc;
    ctx.globalAlpha = alpha;
    try { ctx.filter = gray > 0 ? `grayscale(${gray}) sepia(${gray * .4})` : "none"; } catch (_) {}
    ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
    try { ctx.filter = "none"; } catch (_) {}
    ctx.globalAlpha = 1;
  };
  // faza 1: mapa Aktu I blaknie i traci kolor
  const fade1 = clamp(k / .34, 0, 1);
  ctx.fillStyle = "#0a1020"; ctx.fillRect(0, 0, W, H);
  cover(images.mapAct1, 1, fade1);
  // faza 2: atrament przepisów zalewa mapę falami od dołu
  const flood = clamp((k - .3) / .38, 0, 1);
  if (flood > 0) {
    const level = H * (1 - flood * 1.08);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 24) ctx.lineTo(x, level + Math.sin(x / 90 + time / 260) * 16 + Math.sin(x / 37 + time / 170) * 7);
    ctx.lineTo(W, H); ctx.closePath(); ctx.clip();
    cover(images.mapAct2, 1, 0);
    ctx.fillStyle = "rgba(20,90,140,.25)"; ctx.fillRect(0, 0, W, H);
    ctx.restore();
    // piana i iskry smaków na linii fali
    for (let i = 0; i < 46; i++) {
      const seed = i * 61.7;
      const x = (seed % 1) * W + Math.sin(time / 300 + seed) * 20;
      const y = level + Math.sin(x / 90 + time / 260) * 16 - (seed % 40);
      ctx.fillStyle = `hsla(${(i * 47 + time / 14) % 360},95%,72%,.85)`;
      ctx.beginPath(); ctx.arc(x, y, 2.6 + (seed % 3), 0, TAU); ctx.fill();
    }
  }
  // faza 3: archipelag w pełnych kolorach + tytuł
  const titleK = clamp((k - .68) / .2, 0, 1);
  if (titleK > 0) {
    ctx.fillStyle = `rgba(6,10,24,${.42 * titleK})`; ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = titleK; ctx.textAlign = "center";
    ctx.fillStyle = "#ffd98a"; ctx.font = `900 ${Math.round(H * .052)}px system-ui`;
    ctx.fillText("AKT II", W / 2, H * .42);
    ctx.fillStyle = "#ffffff"; ctx.font = `900 ${Math.round(H * .068)}px system-ui`;
    ctx.fillText("Wielka Księga Smaków", W / 2, H * .52);
    ctx.font = `${Math.round(H * .028)}px system-ui`; ctx.fillStyle = "#ffe9c4";
    ctx.fillText("Świat traci smak i kolor. Drużyna gotuje rzeczywistość od nowa.", W / 2, H * .6);
    ctx.globalAlpha = 1;
  }
  if (k < .3) {
    ctx.globalAlpha = Math.sin(clamp(k / .3, 0, 1) * Math.PI); ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff"; ctx.font = `700 ${Math.round(H * .034)}px system-ui`;
    ctx.fillText("Po finale… zupa zaczęła smakować jak woda.", W / 2, H * .86);
    ctx.globalAlpha = 1;
  }
  if (tr.t > 1 && k < 1) {
    ctx.globalAlpha = .75; ctx.textAlign = "right"; ctx.fillStyle = "#ffffff";
    ctx.font = `${Math.round(H * .024)}px system-ui`;
    ctx.fillText("klik / klawisz — pomiń", W - 22, H - 20);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
function enterAct2() {
  const save = loadSave();
  if (!act2Unlocked(save)) {
    toast("🔒 Akt II odblokuje się po ukończeniu Aktu I (finał w Bazylice).");
    return false;
  }
  if (!state || state.mode === "title") { applySave(save); }
  if (state.act === 2 && state.act2.started) { // kontynuacja Aktu II bez animacji
    state.mode = "playing";
    $("#titleScreen").hidden = true; $("#hud").hidden = false; $("#pauseMenu").hidden = true;
    startMusicEngine();
    travelTo(zoneById(state.zoneId) && zoneById(state.zoneId).act === 2 ? state.zoneId : "port", false, { instant: true });
    return true;
  }
  state.act2.lastZone1 = state.zoneId && zoneById(state.zoneId) && zoneById(state.zoneId).act !== 2 ? state.zoneId : "basilica";
  startAct2Transition();
  return true;
}
function switchAct(target) {
  if (target === state.act) return;
  if (target === 2) { enterAct2(); return; }
  state.act2.lastZone2 = state.zoneId;
  state.act = 1;
  stopMapAnim(); $("#worldMap").hidden = true;
  if (state.mode === "map") state.mode = "playing";
  travelTo(state.act2.lastZone1 || "basilica", false, { instant: true });
  toast("🌙 Akt I — Ziarno Północy. Postępy Aktu II zachowane.");
  saveGame(true);
}

/* Przyciski 6.0 */
$("#journalButton").onclick = () => toggleV6Panel("journal");
$("#backpackButton").onclick = () => toggleV6Panel("backpack");
$("#v6Close").onclick = closeV6Panel;
document.querySelectorAll("[data-v6tab]").forEach((b) => { b.onclick = () => openV6Panel(b.dataset.v6tab); });
document.querySelectorAll("[data-radial]").forEach((b) => { b.onclick = () => radialAction(Number(b.dataset.radial)); });
$("#survivalButton").onclick = () => { closeActivities(); startSurvival(); };
document.querySelectorAll("#textScaleSeg button").forEach((b) => {
  b.onclick = () => { settings.textScale = Number(b.dataset.scale); saveSettings(); syncSettingsUi(); };
});
$("#contrastToggle").onchange = (e) => { settings.highContrast = e.target.checked; saveSettings(); syncSettingsUi(); };
$("#reduceShakeToggle").onchange = (e) => { settings.shake = !e.target.checked; saveSettings(); syncSettingsUi(); };
document.querySelectorAll("[data-remap]").forEach((b) => {
  b.onclick = () => { remapAction = b.dataset.remap; toast(`⌨️ Naciśnij nowy klawisz dla: ${remapAction}`); };
});
[1, 2, 3].forEach((n) => {
  const saveBtn = document.getElementById(`slotSave${n}`);
  const loadBtn = document.getElementById(`slotLoad${n}`);
  if (saveBtn) saveBtn.onclick = () => saveToSlot(n);
  if (loadBtn) loadBtn.onclick = () => loadSlot(n);
});
$("#exportSaveButton").onclick = () => { $("#saveCode").value = exportSaveCode(); toast("📋 Kod zapisu gotowy — skopiuj go w bezpieczne miejsce"); };
$("#importSaveButton").onclick = () => { if (importSaveCode($("#saveCode").value)) toast("📥 Zapis wczytany z kodu"); };

/* ---------- Inicjalizacja ---------- */
state = freshState();
state.mode = "title";
resize();
syncSettingsUi();
if (loadSave()) $("#continueButton").hidden = false;
{ const at = $("#act2TitleButton");
  if (at) { const unlocked = act2Unlocked();
    at.hidden = false;
    at.textContent = unlocked ? "🍲 Akt II: Wielka Księga Smaków" : "🔒 Akt II (ukończ Akt I)";
    at.classList.toggle("locked", !unlocked); } }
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
  // wersja 6.0
  SIDE_QUESTS, ITEM_DEFS, RECIPES, HOME_ITEMS, gainXp, addItem, useItem, craftItem, canCraftHere,
  addRelation, relationLevel, giveGift, acceptSideQuest, sideProgress, completeSideQuest, sideQuestTalk,
  buyHomeItem, openV6Panel, closeV6Panel, toggleV6Panel, toggleRadial, radialAction,
  ensureChallenges, challengeProgress, claimChallenge, startSurvival, endSurvival,
  buySkill, shopDiscount, saveToSlot, loadSlot, exportSaveCode, importSaveCode, ensureEnemy, talkNpc,
  get dialogCurrent() { return dialogCurrent; }, nextDialog, chooseDialog,
  saveToSlot, loadSlot, exportSaveCode, importSaveCode, applyAccessibility, festivalGame,
  npcSchedulePoint, shopOpenNow, shopDiscount, seeSpecies, onEnterZone, updateV6,
  defeatedTurkeyNpc, ensureDefeatedTurkey, talkDefeatedTurkey, effectiveQuestTarget, npcVisible,
  BRAINROT, brainrotState, brainrotAllies, brainrotFragments, brainrotAlly, brainrotFight, brainrotTalk, brainrotFinaleLines,
  // wersja 8.0
  CHARACTER_PROFILES, TRIAL_DEFS, defaultV8State, mergeV8State, serializeV8, ensureV8,
  useAllyPower, nextAllyPowerId, startBrainrotTrial, finishBrainrotTrial, triggerSahur, updateV8,
  addHazard, damageEnemy, enemySpecialId, combatThreat, musicTick, MUSIC_TRACKS, COMBAT_MUSIC, MUSIC_INSTRUMENTS, startMusicEngine, applyMusicVolume, startMapMusic, stopMapMusic, codexStatus, speakSetka, stopSetkaVoice, renderSetka,
  SIGNATURE_VOICES, playSignatureVoice, applyHudSettings, toggleHud, settings, stopSignatureVoice, preloadSignatureVoices, collectPickup, updateNpcs, updateEnemies, movePlayer,
  // wersja 9.0 Akt II
  QUESTS2, ACT2_CHARS, act2CharState, act2Seals, act2Allies, act2Ally, act2Fight, act2Talk, act2Finale, winAct2,
  enterAct2, switchAct, act2Unlocked, defaultAct2State, mergeAct2State, serializeAct2, drawMapAnim, drawMapAnim2,
  MAP2_SHIP_ROUTE, startAct2Transition, finishActTransition, applySave, serializeState,
  get actTransition() { return actTransition; },
  // poziomy Aktu II: sekrety, mechaniki, nowi wrogowie i zadania poboczne
  ACT2_ZONE_IDS, ACT2_ENEMY_DEFS, ACT2_SECRETS, ACT2_MECH_DEFS, ACT2_LEVEL_NPCS,
  updateAct2Levels, drawAct2LevelGround, drawAct2LevelFx, act2LevelInteract, act2LevelNpcTalk,
  act2MoveSpeedMul, act2OnIce, act2OnFrozenPuddle, act2PuddleFrozen, updateAct2Enemy, act2CheckSecret,
  get act2Mech() { return act2Mech; },
};
