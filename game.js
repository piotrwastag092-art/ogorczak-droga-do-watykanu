"use strict";

/*
  Ogórczak: Droga do Watykanu — wersja rozszerzona
  Przygodowa gra platformowa w siedmiu rozdziałach:
  1. Kurnik o świcie          5. Nocny pociąg do Rzymu
  2. Supermarket              6. Katakumby pod Rzymem
  3. Pierogowy Księżyc        7. Bazylika św. Piotra (finał)
  4. Las Skrótów
  Kot Lucyfer (Strażnik Skrótów) wymaga opieki: karmienia, głaskania,
  zabawy i snu. Więź z nim odblokowuje premie. Walka łyżką (J),
  sklep za jajka, trzy poziomy trudności, osiągnięcia i muzyka.
*/

const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");
const chapterEl = document.querySelector("#chapterName");
const heroEl = document.querySelector("#heroName");
const spoonsEl = document.querySelector("#spoons");
const eggsEl = document.querySelector("#eggs");
const livesEl = document.querySelector("#lives");
const questEl = document.querySelector("#quest");
const progressBar = document.querySelector("#progressBar");
const captionEl = document.querySelector("#caption");
const overlay = document.querySelector("#overlay");
const overlayTitle = document.querySelector("#overlayTitle");
const overlayText = document.querySelector("#overlayText");
const startButton = document.querySelector("#startButton");
const newGameButton = document.querySelector("#newGameButton");
const timerEl = document.querySelector("#timer");
const scoreEl = document.querySelector("#score");
const comboEl = document.querySelector("#combo");
const toastEl = document.querySelector("#toast");
const achListEl = document.querySelector("#achievementsList");
const careEls = {
  hunger: document.querySelector("#careHunger"),
  happiness: document.querySelector("#careHappiness"),
  energy: document.querySelector("#careEnergy"),
  bond: document.querySelector("#careBond"),
  bondLevel: document.querySelector("#careBondLevel"),
  inventory: document.querySelector("#careInventory"),
  mood: document.querySelector("#careMood"),
};

const W = canvas.width;
const H = canvas.height;
const SAVE_KEY = "ogorczak-droga-do-watykanu-save-v2";
const SAVE_KEY_V1 = "ogorczak-droga-do-watykanu-save-v1";
const CARE_KEY = "ogorczak-lucyfer-care-v1";
const ACH_KEY = "ogorczak-osiagniecia-v1";
const DIFF_KEY = "ogorczak-trudnosc-v1";

const images = {
  ogorczak: loadImage("assets/ogorczak-3d.png"),
  piotr: loadImage("assets/piotr-sprite.png"),
  marcin: loadImage("assets/marcin-sprite.png"),
  lucyfer: loadImage("assets/lucyfer.png"),
  farm: loadImage("assets/bg-kurnik.jpg"),
  market: loadImage("assets/bg-supermarket.jpg"),
  moon: loadImage("assets/bg-ksiezyc.jpg"),
  forest: loadImage("assets/bg-las.jpg"),
  train: loadImage("assets/bg-pociag.jpg"),
  catacombs: loadImage("assets/bg-katakumby.jpg"),
  basilica: loadImage("assets/bg-bazylika.jpg"),
  vatican: loadImage("assets/bg-watykan.jpg"),
  chicken: loadImage("assets/kura.png"),
  duck: loadImage("assets/kaczka.png"),
  goose: loadImage("assets/ges.png"),
  turkey: loadImage("assets/indyk.png"),
  fish: loadImage("assets/ryba.png"),
  yarn: loadImage("assets/wloczka.png"),
  spoonImg: loadImage("assets/lyzka.png"),
  golden: loadImage("assets/zlote-jajko.png"),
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
const ENEMY_STATS = {
  chicken: { w: 58, h: 58, hp: 1 },
  duck: { w: 60, h: 56, hp: 2 },
  goose: { w: 66, h: 78, hp: 3 },
  turkey: { w: 104, h: 104, hp: 9 },
};
const E = (x, y, kind, min, max, speed = 70) => {
  const st = ENEMY_STATS[kind] || ENEMY_STATS.chicken;
  return {
    x, y: 470 - st.h, kind, min, max, speed, dir: 1, w: st.w, h: st.h,
    alive: true, hp: st.hp, maxHp: st.hp, baseSpeed: speed,
    phase: Math.random() * Math.PI * 2, hurtTimer: 0, flash: 0, kb: 0, kbDir: 0,
  };
};
const C = (x, y, kind) => ({ x, y, kind, taken: false, phase: Math.random() * Math.PI * 2 });

const CHAPTERS = [
  {
    name: "1. Kurnik o świcie",
    short: "1. Kurnik",
    theme: "farm",
    width: 3500,
    gravity: 1750,
    introTitle: "Rozdział 1: Kurnik o świcie",
    intro: "PROLOG. Raz na sto lat, dokładnie o północy pasterki, Matka Kura wybiera nowych Strażników Skrótów — tych, którzy pilnują dróg między miejscami, które nie powinny się łączyć. Dziś w nocy ktoś ukradł Ziarno Północy, a bez niego północ nigdy nie nadejdzie. Kot Lucyfer, najstarszy Strażnik, wysyła Ogórczakowi bilet i trzy zadania. Piotr twierdzi, że zna skrót, bo Lucyfer pokazał mu go we śnie. Marcin twierdzi, że to zdanie nigdy nie kończy się dobrze. Znajdź pierwszą Łyżkę Legendy — klucz do Drzwi Północy — i dotrzyj do lodówkowego tramwaju, zanim kury z kurnika doniosą o was boss-indykowi.",
    objective: "Cel: znajdź 1. Łyżkę Legendy i dotrzyj do lodówkowego tramwaju. Lucyfer czeka przy kurniku.",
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
      C(2565, 205, "spoon"), C(2870, 301, "egg"), C(3115, 225, "heart"), C(1690, 430, "note"),
    ],
    npcs: [
      { x: 300, y: 470, emoji: "🐈‍⬛", kind: "lucyfer", name: "Lucyfer", lines: ["Lucyfer: „Jestem Lucyfer. Strażnik Skrótów. Tak, kot. Nie, nie tłumaczę się”.", "Lucyfer: „Ukradziono Ziarno Północy. Bez niego pasterka nigdy się nie zacznie, a świat utknie w wieczorze”.", "Lucyfer: „Trzy Łyżki Legendy otwierają Drzwi Północy. Pierwsza jest w tym kurniku. Idźcie. Ja będę waszym cieniem”.", "Marcin: „Kot mówi”. Piotr: „Wiedziałem”. Lucyfer: „Nie wiedziałeś, Piotrku”."] },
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
    intro: "Lodówkowy tramwaj nie jedzie ulicami — jedzie skrótami, a każdy skrót ma swoją strażniczkę. W supermarkecie rządzi Gęś-kontrolerka: bez biletu nikt nie przejdzie dalej, nawet ratownicy północy. Marcin oczywiście zgubił bilet. Lucyfer twierdzi, że gęś nie jest zła — ona po prostu pilnuje reguł, bo raz, dawno temu, przepuściła kogoś bez biletu. Tym kimś był boss-indyk. Znajdź bilet, okaż gęsi szacunek i zdobądź drugą Łyżkę Legendy z najwyższej półki.",
    objective: "Cel: odzyskaj bilet Marcina, pokaż go Gęsi-kontrolerce i zdobądź 2. Łyżkę Legendy.",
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
      C(2645, 300, "egg"), C(3005, 205, "spoon"), C(3385, 296, "heart"), C(1875, 430, "note"),
    ],
    npcs: [
      { x: 300, y: 470, emoji: "🐈‍⬛", kind: "lucyfer", name: "Lucyfer", lines: ["Lucyfer: „Gęś-kontrolerka kiedyś przepuściła boss-indyka bez biletu. Od stu lat próbuje to naprawić”.", "Lucyfer: „Nie walczcie z nią. Pokażcie bilet i okażcie szacunek. Strażnicy reguł też mają serca”."] },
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
    intro: "Portal w lodówce wyrzuca drużynę na Pierogowy Księżyc — miejsce, gdzie skróty się kończą, a zaczyna cisza. Tu ukrył się boss-indyk z Ziarnem Północy i trzecią Łyżką Legendy. Nie chce władzy. Chce, żeby północ nigdy nie nadeszła, bo o północy Matka Kura wybierze nowych Strażników, a on — po stu latach służby — boi się, że zostanie zapomniany. Lucyfer zna ten strach. Sam stracił kiedyś swoje miejsce. Ale strach nie usprawiedliwia kradzieży czasu. Odbierz trzecią Łyżkę. Skacz bossowi na głowę — czasem rozmowa potrzebuje akcentu.",
    objective: "Cel: pokonaj boss-indyka (ma fazy i przyzywa kury!) i odbierz 3. Łyżkę Legendy oraz Ziarno Północy. Atak łyżką: J.",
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
      C(2485, 284, "egg"), C(2810, 196, "egg"), C(1770, 430, "note"),
    ],
    npcs: [
      { x: 300, y: 470, emoji: "🐈‍⬛", kind: "lucyfer", name: "Lucyfer", lines: ["Lucyfer: „Boss-indyk nie jest potworem. Jest starym strażnikiem, który boi się zapomnienia”.", "Lucyfer: „Rozumiem go lepiej, niż chciałbym. Ale północ należy do wszystkich. Odbierzcie Łyżkę”."] },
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
    intro: "Plac Świętego Piotra, tuż przed pasterką. Drzwi Północy są ukryte w bazylice, a otworzą je tylko trzy Łyżki Legendy włożone jednocześnie — i serce Strażnika, który odda coś własnego. Lucyfer milczy. Na jego obroży od stu lat wisi mała złota łyżeczka. Piotr wreszcie rozumie swój sen. Marcin po raz pierwszy nie panikuje. Ogórczak poprawia dziób. Z bazyliki dobiega uroczyste gdakanie: Matka Kura już czeka. Czas oddać północ światu.",
    objective: "Cel: dotrzyj do bazyliki z trzema Łyżkami. Lucyfer ma ostatnie zadanie.",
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
      C(2685, 300, "egg"), C(1955, 430, "note"),
    ],
    npcs: [
      { x: 560, y: 470, emoji: "🦆", name: "Kaczka-GPS", text: "Kaczka-GPS: „Przystanek Watykan. Nadal zupełny przypadek”." },
      { x: 2860, y: 470, emoji: "🐔", name: "Papież-kura", text: "Z bazyliki dobiega uroczyste: „Ko ko ko”. Piotr kiwa głową: „Wiedziałem”." },
    ],
    checkpoints: [120, 1760, 2600],
  },
];

// ---------- Generator długich rozdziałów (4-6) ----------
function buildLongChapter(cfg) {
  const width = cfg.width;
  const platforms = [];
  const enemies = [];
  const pickups = [];
  const springs = [];
  const spikes = [];
  const checkpoints = [120];
  const kinds = cfg.enemyKinds;
  let ki = 0;
  // grunt w segmentach z przeskakiwalnymi przerwami
  for (let x = -80; x < width; x += 780) {
    platforms.push(P(x, 470, 690, 90, cfg.platformType));
  }
  // platformy wiszące — naprzemienne wysokości, czasem ruchome
  let pi = 0;
  for (let x = 320; x < width - 420; x += 330, pi += 1) {
    const y = [356, 268, 330, 240][pi % 4];
    if (pi % 4 === 3) {
      platforms.push(P(x, y + 60, 160, 22, "moving", { axis: pi % 8 === 3 ? "y" : "x", range: 64, speed: 1.15 + (pi % 3) * 0.18, phase: pi }));
    } else {
      platforms.push(P(x, y, 200, 26, cfg.platformType));
    }
    pickups.push(C(x + 100, y - 46, pi % 5 === 4 ? "golden" : "egg"));
    if (pi % 3 === 1) pickups.push(C(x + 40, y - 46, "egg"));
  }
  // wrogowie, pułapki, sprężyny, checkpointy
  for (let x = 850; x < width - 500; x += 620, ki += 1) {
    const kind = kinds[ki % kinds.length];
    enemies.push(E(x, 416, kind, x - 190, x + 260, 78 + (ki % 4) * 14));
    if (ki % 2 === 0) enemies.push(E(x + 330, 416, kinds[(ki + 1) % kinds.length], x + 190, x + 520, 88 + (ki % 3) * 12));
    if (ki % 2 === 1) spikes.push({ x: x + 150, y: 438, w: 76 });
    if (ki % 3 === 0) springs.push({ x: x - 260, y: 442 });
    if (x % 1860 < 620) checkpoints.push(x - 300);
  }
  // zapasy dla Lucyfera i nagrody
  for (let x = 620; x < width - 600; x += 1150) {
    pickups.push(C(x, 424, "fish"));
    pickups.push(C(x + 420, 300, "yarn"));
    pickups.push(C(x + 760, 424, "egg"));
  }
  pickups.push(C(Math.floor(width * 0.52), 424, "note"));
  pickups.push(C(Math.floor(width * 0.78), 220, "heart"));
  pickups.push(C(Math.floor(width * 0.34), 210, "golden"));
  return {
    name: cfg.name, short: cfg.short, theme: cfg.theme, width,
    gravity: cfg.gravity || 1750,
    introTitle: cfg.introTitle, intro: cfg.intro, objective: cfg.objective,
    goalLabel: cfg.goalLabel, goalX: width - 340,
    platforms, springs, spikes, enemies, pickups,
    npcs: cfg.npcs, checkpoints: [...new Set(checkpoints)].sort((a, b) => a - b),
  };
}

const LUCY = (x, lines) => ({ x, y: 470, emoji: "🐈‍⬛", kind: "lucyfer", name: "Lucyfer", lines });

CHAPTERS.splice(3, 0,
  buildLongChapter({
    name: "4. Las Skrótów", short: "4. Las", theme: "forest", width: 5600,
    platformType: "ground", enemyKinds: ["chicken", "duck", "goose", "chicken"],
    introTitle: "Rozdział 4: Las Skrótów",
    intro: "Rakieta z lodówki ląduje miękko w Lesie Skrótów — miejscu, gdzie każda ścieżka prowadzi gdzie indziej, a drzewa pamiętają wszystkich Strażników. Lucyfer idzie wolniej niż zwykle. Dawno temu, przed boss-indykiem, był tu inny strażnik: stary kruk, który nauczył Lucyfera, że skrót to nie ucieczka, tylko obietnica powrotu. Kruka już nie ma, ale las nadal szepcze jego imię. Drużyna musi przejść przez las do stacji, zanim mgła zamknie ścieżki. Uważajcie na dziki drób — w lesie nikt nie pilnuje reguł.",
    objective: "Cel: przejdź przez Las Skrótów do stacji. Zbieraj ryby i włóczki dla Lucyfera (V/C/B).",
    goalLabel: "Stacja w lesie",
    npcs: [
      LUCY(300, ["Lucyfer: „Las Skrótów. Tu uczyłem się być Strażnikiem. Mój nauczyciel, stary kruk, mawiał: skrót to obietnica powrotu”.", "Lucyfer: „Nie ma go już od pięćdziesięciu lat. Las pamięta. Ja też. Idziemy, zanim mgła się obudzi”."]),
      { x: 2400, y: 470, emoji: "🦆", name: "Kaczka-GPS", text: "Kaczka-GPS: „W lesie każda trasa ma 2137 metrów. Nie pytajcie, jak to liczę”." },
      { x: 4300, y: 470, emoji: "🦉", name: "Sowa-archiwistka", text: "Sowa: „Lucyferze, kruk zostawił ci w dziupli rybę. Na czarną godzinę. Chyba właśnie nadeszła”." },
    ],
  }),
  buildLongChapter({
    name: "5. Nocny pociąg do Rzymu", short: "5. Pociąg", theme: "train", width: 5800,
    platformType: "floor", enemyKinds: ["duck", "goose", "chicken", "goose"],
    introTitle: "Rozdział 5: Nocny pociąg do Rzymu",
    intro: "Na leśnej stacji czeka nocny pociąg do Rzymu — jedyny, który jeździ skrótami i zatrzymuje się tylko tam, gdzie ktoś naprawdę musi dotrzeć. W wagonie restauracyjnym czeka niespodzianka: Gęś-kontrolerka. Tym razem nie żąda biletu. Przyszła pomóc, bo sto lat winy to dość, a boss-indyk był kiedyś jej przyjacielem. Pociąg pędzi przez noc, za oknami śnieg, a w wagonach grasuje drób, który nie kupił biletów. Przejdź przez cały skład do lokomotywy, zanim pociąg dojedzie do Rzymu bez was.",
    objective: "Cel: przejdź przez wagony nocnego pociągu do lokomotywy. Gęś-kontrolerka jest teraz sojuszniczką.",
    goalLabel: "Lokomotywa",
    npcs: [
      LUCY(300, ["Lucyfer: „Pociąg do Rzymu. Jedyny skład, który zna wszystkie skróty. I jedyny, w którym wolno mi spać na siedzeniu”.", "Lucyfer: „Czuję zapach gęsi. Spokojnie. Tym razem to dobra wiadomość”."]),
      { x: 1500, y: 470, emoji: "🪿", name: "Gęś-kontrolerka", lines: ["Gęś-kontrolerka: „Bileciki… żartuję. Dziś jadę z wami”.", "Gęś-kontrolerka: „Boss-indyk był moim przyjacielem. Jeśli da się go uratować, chcę przy tym być. A drób bez biletów? Tym zajmę się ja”."] },
      { x: 3600, y: 470, emoji: "🦆", name: "Kaczka-GPS", text: "Kaczka-GPS: „Do Rzymu: 40 minut, 3 skróty i jeden tunel, którego nie ma na mapie”." },
    ],
  }),
  buildLongChapter({
    name: "6. Katakumby pod Rzymem", short: "6. Katakumby", theme: "catacombs", width: 6000,
    platformType: "marble", enemyKinds: ["goose", "chicken", "duck", "turkey"],
    introTitle: "Rozdział 6: Katakumby pod Rzymem",
    intro: "Pociąg wysadza drużynę pod Rzymem, w katakumbach starszych niż wszystkie skróty. Tu, w ciemności, widać ślady boss-indyka: pióra, okruszki ziarna i napisy na ścianach. „Przepraszam”. „Nie chciałem”. „Czy ktoś jeszcze pamięta moje imię?”. Lucyfer czyta je w milczeniu. Ziarno Północy nie jest już u indyka — oddał je ciemności, bo bał się, że sam je zgubi. Drużyna musi zejść najgłębiej, odzyskać Ziarno i wyjść prosto pod Bazylikę św. Piotra. Czasu jest coraz mniej: wieczór trwa już za długo.",
    objective: "Cel: zejdź przez katakumby, odzyskaj Ziarno Północy i wyjdź pod bazylikę. Uważaj na indyki-strażników.",
    goalLabel: "Wyjście pod bazylikę",
    npcs: [
      LUCY(300, ["Lucyfer: „Katakumby. Tu skróty się rodzą i tu umierają. Trzymajcie się blisko”.", "Lucyfer: „Widzicie napisy? Boss-indyk przeprasza ściany. Ściany mu wybaczyły. My też powinniśmy”."]),
      { x: 2900, y: 470, emoji: "🪿", name: "Gęś-kontrolerka", lines: ["Gęś-kontrolerka: „Znalazłam jego pióro. Zawsze je gubił, gdy się denerwował”.", "Gęś-kontrolerka: „Idźcie dalej. Ja zostanę i przypilnuję wyjścia. I jego. Gdy wróci”."] },
      { x: 4700, y: 470, emoji: "🦆", name: "Kaczka-GPS", text: "Kaczka-GPS: „Sygnał słaby, ale bazylika jest dokładnie nad nami. Przeliczam… tak, nad nami”." },
    ],
  }),
);

// Finał: dawny rozdział 4 staje się rozdziałem 7 — wnętrze bazyliki
Object.assign(CHAPTERS[6], {
  name: "7. Bazylika św. Piotra",
  short: "7. Bazylika",
  theme: "basilica",
  introTitle: "Rozdział 7: Bazylika św. Piotra — finał",
  intro: "Drużyna wychodzi z katakumb prosto do wnętrza Bazyliki św. Piotra. Trwa pasterka, świece płoną, chór śpiewa, a wieczór — ten za długi wieczór — wreszcie drży, gotów ustąpić północy. Drzwi Północy są za ołtarzem. Otworzą je tylko trzy Łyżki Legendy włożone jednocześnie — i serce Strażnika, który odda coś własnego. Lucyfer milczy. Na jego obroży od stu lat wisi mała złota łyżeczka. Piotr wreszcie rozumie swój sen. Marcin po raz pierwszy nie panikuje. Ogórczak poprawia dziób. Z chóru dobiega uroczyste gdakanie: Matka Kura już czeka. Czas oddać północ światu.",
  objective: "Cel: dotrzyj do Drzwi Północy z trzema Łyżkami. Lucyfer ma ostatnie zadanie.",
  goalLabel: "Drzwi Północy",
});
CHAPTERS[6].npcs = [
  LUCY(300, ["Lucyfer: „Trzy Łyżki macie. Zostaje serce Strażnika”.", "Lucyfer: „Moja zawieszka to czwarta łyżeczka. Nosiłem ją sto lat. Dziś oddam ją Drzwiom Północy”.", "Marcin: „Lucyfer…”. Lucyfer: „Nie płacz, Marcin. Koty nie lubią mokrych pożegnań. Idziemy”."]),
  { x: 560, y: 470, emoji: "🦆", name: "Kaczka-GPS", text: "Kaczka-GPS: „Przystanek: bazylika. Nadal zupełny przypadek. Piękny przypadek”." },
  { x: 2860, y: 470, emoji: "🐔", name: "Papież-kura", text: "Z chóru dobiega uroczyste: „Ko ko ko”. Piotr kiwa głową: „Wiedziałem”." },
];


// ---------- Trudność ----------
const DIFFICULTIES = {
  easy: { label: "Łatwy", enemySpeed: 0.78, hpBonus: -1, lives: 5, chase: 240, invuln: 1.6, bossDamage: 1, density: 0.66 },
  normal: { label: "Normalny", enemySpeed: 1.18, hpBonus: 0, lives: 3, chase: 360, invuln: 1.1, bossDamage: 1, density: 1 },
  hardcore: { label: "Hardkor", enemySpeed: 1.5, hpBonus: 1, lives: 2, chase: 480, invuln: 0.8, bossDamage: 2, density: 1.35 },
};
let difficulty = "normal";
try {
  const savedDiff = localStorage.getItem(DIFF_KEY);
  if (DIFFICULTIES[savedDiff]) difficulty = savedDiff;
} catch (_) {}
function diff() { return DIFFICULTIES[difficulty]; }
function setDifficulty(name) {
  if (!DIFFICULTIES[name]) return;
  difficulty = name;
  try { localStorage.setItem(DIFF_KEY, name); } catch (_) {}
  for (const key of Object.keys(DIFFICULTIES)) {
    const btn = document.querySelector("#diff-" + key);
    if (btn) btn.classList.toggle("active", key === name);
  }
  queueDialogue(`Poziom trudności: ${DIFFICULTIES[name].label}. Zmiana działa od następnego rozdziału.`);
  if (state) updateHud();
}

// ---------- Opieka nad Lucyferem ----------
const BOND_THRESHOLDS = [0, 30, 70, 120]; // poziomy więzi 1-4
let care = { hunger: 78, happiness: 72, energy: 85, bond: 12, fish: 1, yarn: 1 };
try {
  const savedCare = JSON.parse(localStorage.getItem(CARE_KEY));
  if (savedCare && typeof savedCare === "object") care = { ...care, ...savedCare };
} catch (_) {}
function bondLevel() {
  let level = 1;
  BOND_THRESHOLDS.forEach((t, i) => { if (care.bond >= t) level = i + 1; });
  return level;
}
function saveCare() {
  try { localStorage.setItem(CARE_KEY, JSON.stringify(care)); } catch (_) {}
}
function addBond(amount, reason) {
  const before = bondLevel();
  care.bond = Math.max(0, Math.min(160, care.bond + amount));
  const after = bondLevel();
  if (after > before) {
    const perks = {
      2: "Lucyfer zbiera pobliskie jajka!",
      3: "Lucyfer daje tarczę raz na rozdział!",
      4: "Dodatkowe serce na start każdego rozdziału!",
    };
    queueDialogue(`❤️ Więź z Lucyferem: poziom ${after}! ${perks[after] || ""}`);
    burst(state.player.x + 23, state.player.y, ["❤️", "🐈‍⬛", "✨"], 26);
    fanfare();
    if (after >= 3) unlockAchievement("bond3");
    if (state && after >= 3) state.shield = true;
  } else if (reason) {
    queueDialogue(reason);
  }
  saveCare();
  if (state) updateHud();
}
function lucyferPos() {
  const snap = state.trail[Math.min(state.trail.length - 1, 58)];
  return snap ? { x: snap.x + 23, y: snap.y + 40 } : { x: state.player.x, y: state.player.y };
}
function feedLucifer() {
  if (!state || state.mode !== "playing") return;
  if (care.fish <= 0) { queueDialogue("Lucyfer: „Nie masz ryb. Sklep albo poziomy, człowieku”."); return; }
  if (care.hunger > 92) { queueDialogue("Lucyfer: „Najedzony. Zachowaj rybę na gorszą godzinę”."); return; }
  care.fish -= 1;
  care.hunger = Math.min(100, care.hunger + 42);
  care.happiness = Math.min(100, care.happiness + 8);
  const pos = lucyferPos();
  burst(pos.x, pos.y, ["🐟", "❤️"], 14);
  beep(660, 0.1, "triangle");
  unlockAchievement("feed");
  addBond(6, "Lucyfer: „Ryba. Dobra ryba. Może jednak macie szansę”.");
}
function petLucifer() {
  if (!state || state.mode !== "playing") return;
  if (state.petCooldown > 0) { queueDialogue("Lucyfer: „Wystarczy. Mam godność”. (odczekaj chwilę)"); return; }
  state.petCooldown = 6;
  care.happiness = Math.min(100, care.happiness + 16);
  care.energy = Math.max(0, care.energy - 2);
  const pos = lucyferPos();
  burst(pos.x, pos.y, ["❤️", "✨", "🐾"], 16);
  beep(880, 0.12, "sine");
  addBond(4, "Lucyfer mruczy. Głośno. Jak mały traktor północy.");
}
function playLucifer() {
  if (!state || state.mode !== "playing") return;
  if (care.yarn <= 0) { queueDialogue("Lucyfer: „Brak włóczki. Tragedia. Sklep ratuje”."); return; }
  if (care.energy < 18) { queueDialogue("Lucyfer: „Jestem zmęczony. Sen przy checkpoincie (N)”."); return; }
  care.yarn -= 1;
  care.happiness = Math.min(100, care.happiness + 26);
  care.energy = Math.max(0, care.energy - 18);
  care.hunger = Math.max(0, care.hunger - 6);
  const pos = lucyferPos();
  burst(pos.x, pos.y, ["🧶", "❤️", "✨"], 22);
  beep(1040, 0.12, "triangle");
  addBond(7, "Lucyfer poluje na włóczkę jak na Ziarno Północy. Wygrywa.");
}
function sleepLucifer() {
  if (!state || state.mode !== "playing") return;
  const nearCheckpoint = Math.abs(state.player.x - state.checkpoint.x) < 190;
  if (!nearCheckpoint) { queueDialogue("Lucyfer: „Spać mogę tylko przy punkcie kontrolnym 🚩”."); return; }
  if (care.energy > 88) { queueDialogue("Lucyfer: „Wyspany. Idziemy dalej”."); return; }
  care.energy = 100;
  care.happiness = Math.min(100, care.happiness + 10);
  const pos = lucyferPos();
  burst(pos.x, pos.y, ["💤", "🌙", "❤️"], 18);
  beep(440, 0.2, "sine");
  if (bondLevel() >= 3 && state.lives < 6) {
    state.lives += 1;
    queueDialogue("Lucyfer spał na twoich kolanach. +1 życie ❤️");
  } else {
    queueDialogue("Lucyfer śpi. Drużyna też łapie oddech.");
  }
  addBond(3);
  updateHud();
}

// ---------- Osiągnięcia ----------
const ACHIEVEMENTS = [
  { id: "doublejump", name: "Podwójny skok", desc: "Wykonaj podwójny skok Ogórczaka" },
  { id: "feed", name: "Karmiciel Lucyfera", desc: "Nakarm Lucyfera rybą" },
  { id: "bond3", name: "Przyjaciel Strażnika", desc: "Osiągnij 3. poziom więzi z Lucyferem" },
  { id: "boss", name: "Pogromca boss-indyka", desc: "Pokonaj boss-indyka na Księżycu" },
  { id: "eggs100", name: "Stówka jajek", desc: "Zbierz łącznie 100 jajek" },
  { id: "nodamage", name: "Bez draśnięcia", desc: "Ukończ rozdział bez obrażeń" },
  { id: "hardcore", name: "Hardkorowy Strażnik", desc: "Ukończ rozdział na poziomie Hardkor" },
  { id: "notes", name: "Archiwista Lucyfera", desc: "Znajdź wszystkie notatki Lucyfera (7)" },
  { id: "combo10", name: "Łyżkowe combo", desc: "Zdobądź combo x10 w walce łyżką" },
  { id: "win", name: "Północ uratowana", desc: "Ukończ całą grę" },
];
let achievements = new Set();
try {
  const saved = JSON.parse(localStorage.getItem(ACH_KEY));
  if (Array.isArray(saved)) achievements = new Set(saved);
} catch (_) {}
let toastTimer = null;
function unlockAchievement(id) {
  if (achievements.has(id)) return;
  achievements.add(id);
  try { localStorage.setItem(ACH_KEY, JSON.stringify([...achievements])); } catch (_) {}
  const ach = ACHIEVEMENTS.find((a) => a.id === id);
  if (ach && toastEl) {
    toastEl.textContent = `🏆 Osiągnięcie: ${ach.name} — ${ach.desc}`;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 4200);
  }
  renderAchievements();
}
function renderAchievements() {
  if (!achListEl) return;
  achListEl.innerHTML = ACHIEVEMENTS.map((a) => {
    const got = achievements.has(a.id);
    return `<li class="${got ? "got" : ""}">${got ? "🏆" : "🔒"} <strong>${a.name}</strong> — ${a.desc}</li>`;
  }).join("");
}


let state;
let keys = new Set();
let touch = { left: false, right: false };
let lastTime = 0;
let animationId = null;
let audioContext = null;
let soundOn = true;

function extendChapter(chapter, index) {
  // Dodatkowa sekcja dla pierwotnych rozdziałów (1,2,3,7): +1500 px gry
  if (![0, 1, 2, 6].includes(index)) return;
  const startX = chapter.goalX - 120;
  const types = { farm: "ground", market: "floor", moon: "moon", basilica: "marble" };
  const type = types[chapter.theme] || "ground";
  chapter.platforms.push(P(startX, 470, 1750, 90, type));
  const heights = [356, 262, 332, 244];
  for (let i = 0; i < 4; i += 1) {
    const x = startX + 240 + i * 360;
    if (i === 2) chapter.platforms.push(P(x, 392, 160, 22, "moving", { axis: "y", range: 62, speed: 1.3, phase: i }));
    else chapter.platforms.push(P(x, heights[i], 210, 26, type));
    chapter.pickups.push(C(x + 105, heights[i] - 46, i === 3 ? "golden" : "egg"));
  }
  chapter.pickups.push(C(startX + 520, 424, "fish"), C(startX + 980, 300, "yarn"), C(startX + 1300, 424, "egg"));
  const kinds = [["chicken", "duck"], ["duck", "goose"], ["goose", "chicken"], ["goose", "duck"]][index === 6 ? 3 : index];
  chapter.enemies.push(
    E(startX + 620, 416, kinds[0], startX + 420, startX + 860, 96),
    E(startX + 1120, 416, kinds[1], startX + 920, startX + 1360, 104),
  );
  chapter.spikes = chapter.spikes || [];
  chapter.spikes.push({ x: startX + 880, y: 438, w: 76 });
  chapter.springs = chapter.springs || [];
  chapter.springs.push({ x: startX + 180, y: 442 });
  chapter.checkpoints = [...(chapter.checkpoints || []), startX + 60];
  chapter.goalX += 1500;
  chapter.width += 1500;
}

function cloneChapter(index) {
  const chapter = structuredClone(CHAPTERS[index]);
  extendChapter(chapter, index);
  const d = diff();
  // gęstość wrogów wg trudności
  if (d.density < 1) chapter.enemies = chapter.enemies.filter((_, i) => i % 3 !== 2);
  if (d.density > 1) {
    const extra = chapter.enemies.filter((_, i) => i % 3 === 0).map((e) => ({
      ...e, x: Math.min(e.max, e.x + 180), phase: Math.random() * 6,
    }));
    chapter.enemies.push(...extra);
  }
  const scaleEnemy = (enemy) => {
    enemy.speed = enemy.baseSpeed * d.enemySpeed;
    enemy.hp = Math.max(1, enemy.maxHp + (enemy.kind === "turkey" ? d.hpBonus * 2 : d.hpBonus));
    enemy.maxHp = enemy.hp;
  };
  chapter.enemies.forEach(scaleEnemy);
  if (chapter.boss) scaleEnemy(chapter.boss);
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
    lives: Math.min(6, (carry.lives ?? diff().lives) + (bondLevel() >= 4 ? 1 : 0)),
    eggs: carry.eggs ?? 0,
    spoons: carry.spoons ?? 0,
    score: carry.score ?? 0,
    timer: carry.timer ?? 0,
    chapterTimer: 0,
    notes: carry.notes ?? 0,
    shield: carry.shield ?? bondLevel() >= 3,
    magnet: carry.magnet ?? false,
    combo: 0,
    comboTimer: 0,
    damageTaken: 0,
    petCooldown: 0,
    careWarnTimer: 0,
    floaters: [],
    weather: [],
    bossPhase: 1,
    hasTicket: false,
    bossDefeated: false,
    player: {
      x: 120, y: 386, w: 46, h: 84, vx: 0, vy: 0,
      facing: 1, grounded: false, jumps: 0, invulnerable: 0,
      dashTimer: 0, abilityCooldown: 0, freezeTimer: 0,
      coyote: 0, jumpBuffer: 0, attackCd: 0, attackAnim: 0,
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
    // migracja zapisu v1 (4 rozdziały): stary finał (3) = nowy rozdział 7 (6)
    const old = JSON.parse(localStorage.getItem(SAVE_KEY_V1));
    if (old && Number.isInteger(old.chapterIndex) && old.chapterIndex > 0) {
      return { ...old, chapterIndex: old.chapterIndex >= 3 ? 6 : old.chapterIndex };
    }
  } catch (_) {
    // Zapis jest opcjonalny; gra działa też bez niego.
  }
  return null;
}
function carryFromState() {
  return {
    eggs: state.eggs, spoons: state.spoons, lives: Math.max(1, state.lives),
    score: state.score, timer: state.timer, notes: state.notes,
    shield: state.shield, magnet: state.magnet,
  };
}

function saveProgress() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      chapterIndex: state.chapterIndex,
      ...carryFromState(),
    }));
  } catch (_) {
    // Brak zapisu nie blokuje gry.
  }
}

function clearSave() {
  try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem(SAVE_KEY_V1); } catch (_) {}
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const sec = Math.floor(seconds % 60);
  return `${m}:${String(sec).padStart(2, "0")}`;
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
    "Piotr: „Znam skrót”. Marcin: „To nie jest skrót”. Lucyfer: „Zobaczymy”.",
    "Marcin: „Zgubiłem bilet”. Gęś: „Wiedziałam”.",
    "Ogórczak patrzy na Księżyc. Księżyc jest pierogiem.",
    "Lucyfer: „Las pamięta. Idziemy cicho”.",
    "Gęś-kontrolerka: „Dziś jadę z wami”. Marcin: „Świat się kończy”.",
    "Lucyfer: „Ściany wybaczyły boss-indykowi. My też powinniśmy”.",
    "Piotr: „Wiedziałem”. Marcin: „NIE WIEDZIAŁEŚ!”. Lucyfer: „Północ czeka”.",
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
  if (state.damageTaken === 0) unlockAchievement("nodamage");
  if (difficulty === "hardcore") unlockAchievement("hardcore");
  state.score += 500 + Math.max(0, 300 - Math.floor(state.chapterTimer));
  const carry = carryFromState();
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
  unlockAchievement("win");
  const achNames = ACHIEVEMENTS.filter((a) => achievements.has(a.id)).map((a) => a.name).join(", ");
  overlayText.textContent = `Trzy Łyżki Legendy obróciły się w Drzwiach Północy, a Lucyfer oddał swoją złotą zawieszkę — serce Strażnika. Ziarno Północy wróciło na miejsce i zegar wreszcie wybił północ. W bazylice, wśród świateł pasterki, Matka Kura — papież-kura — wybrała nowych Strażników Skrótów: Ogórczaka, Piotra i Marcina. Boss-indyk dostał przebaczenie i ciepły kurnik. Gęś-kontrolerka dostała kwiaty. A Lucyfer? Lucyfer został. Bo dom to nie miejsce. Dom to drużyna. ⏱️ Czas: ${formatTime(state.timer)} · ⭐ Wynik: ${state.score} · 🥚 Jajka: ${state.eggs} · ❤️ Więź z Lucyferem: poziom ${bondLevel()} · 🏆 Osiągnięcia (${achievements.size}/${ACHIEVEMENTS.length}): ${achNames}. Piotr: „Wiedziałem”. Marcin: „NIE WIEDZIAŁEŚ!”. Lucyfer: „Wiedział. Tylko trochę”.`;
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
  overlayText.textContent = `Drużyna musi odpocząć, zjeść pieroga i spróbować jeszcze raz. Lucyfer siada obok i czeka — koty nie zostawiają swoich. ⏱️ Czas: ${formatTime(state.timer)} · ⭐ Wynik: ${state.score} · ❤️ Więź z Lucyferem: poziom ${bondLevel()}.`;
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
  const canGroundJump = player.grounded || player.coyote > 0;
  if (canGroundJump || player.jumps < maxJumps) {
    if (!canGroundJump && player.jumps >= 1) unlockAchievement("doublejump");
    player.vy = -hero().jump;
    player.grounded = false;
    player.coyote = 0;
    player.jumpBuffer = 0;
    player.jumps = canGroundJump ? 1 : player.jumps + 1;
    burst(player.x + 23, player.y + player.h, ["💨"], 5);
    beep(player.jumps > 1 ? 920 : 620, 0.07, "sine");
  } else {
    player.jumpBuffer = 0.14; // bufor skoku: zadziała tuż po lądowaniu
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

// ---------- Walka łyżką ----------
function attack() {
  if (!state || state.mode !== "playing") return;
  const player = state.player;
  if (player.attackCd > 0) return;
  player.attackCd = 0.34;
  player.attackAnim = 0.22;
  beep(1250, 0.06, "square", 0.03);
  const box = {
    x: player.facing > 0 ? player.x + player.w - 6 : player.x - 74,
    y: player.y - 6, w: 80, h: player.h + 12,
  };
  const enemies = [...state.chapter.enemies];
  if (state.chapter.boss && state.chapter.boss.alive) enemies.push(state.chapter.boss);
  let hitAny = false;
  for (const enemy of enemies) {
    if (enemy.alive && overlap(box, enemy)) {
      hitAny = true;
      hitEnemy(enemy, state.combo >= 8 ? 2 : 1, player.facing);
    }
  }
  if (!hitAny) burst(box.x + box.w / 2, box.y + 30, ["💨"], 3);
}

function hitEnemy(enemy, damage, knockDir = 1) {
  if (!enemy.alive) return;
  enemy.hp -= damage;
  enemy.hurtTimer = 0.45;
  enemy.flash = 0.18;
  enemy.kb = 0.22;
  enemy.kbDir = knockDir;
  state.combo += 1;
  state.comboTimer = 2.6;
  if (state.combo >= 10) unlockAchievement("combo10");
  const gained = 25 * damage + state.combo * 5;
  state.score += gained;
  addFloater(enemy.x + enemy.w / 2, enemy.y - 8, `-${damage} HP`, "#ffd23f");
  addFloater(enemy.x + enemy.w / 2, enemy.y - 34, `+${gained}`, "#a7f3a0");
  burst(enemy.x + enemy.w / 2, enemy.y + 14, ["🪶", "💥"], 14);
  if (enemy.hp <= 0) {
    enemy.alive = false;
    state.eggs += enemy.kind === "turkey" ? 15 : 2;
    state.score += enemy.kind === "turkey" ? 1000 : 100;
    if (state.eggs >= 100) unlockAchievement("eggs100");
    if (enemy.kind === "turkey" && state.chapter.boss === enemy) {
      state.bossDefeated = true;
      state.spoons = Math.max(state.spoons, 3);
      unlockAchievement("boss");
      queueDialogue("Boss-indyk siada ciężko: „Dobra… ziarno może poczekać. Przepraszam”. Zdobyto trzecią Łyżkę Legendy!");
      burst(enemy.x + 46, enemy.y + 30, ["🥄", "✨", "🪶"], 40);
      fanfare();
    } else {
      queueDialogue("Drób pokonany łyżką. Ogórczak nie mruga.");
      cluck();
    }
  } else if (enemy.kind === "turkey" && state.chapter.boss === enemy) {
    queueDialogue(`Boss-indyk ma jeszcze ${enemy.hp} HP!`);
    cluck();
  } else {
    cluck();
  }
  updateHud();
}

function addFloater(x, y, text, color) {
  state.floaters.push({ x, y, text, color, life: 1.1 });
}

// ---------- Sklep za jajka ----------
const SHOP = {
  heart: { cost: 15, label: "Serce" },
  shield: { cost: 20, label: "Tarcza" },
  magnet: { cost: 25, label: "Magnes jajek" },
  fish: { cost: 5, label: "Ryba dla Lucyfera" },
  yarn: { cost: 5, label: "Włóczka dla Lucyfera" },
};
function buy(item) {
  if (!state) return;
  const offer = SHOP[item];
  if (!offer) return;
  if (state.eggs < offer.cost) {
    queueDialogue(`Sklep: „${offer.label} kosztuje ${offer.cost}🥚, masz ${state.eggs}🥚”.`);
    beep(220, 0.12, "square", 0.04);
    return;
  }
  if (item === "magnet" && state.magnet) { queueDialogue("Sklep: „Magnes już masz”."); return; }
  if (item === "shield" && state.shield) { queueDialogue("Sklep: „Tarcza już aktywna”."); return; }
  state.eggs -= offer.cost;
  if (item === "heart") state.lives = Math.min(6, state.lives + 1);
  if (item === "shield") state.shield = true;
  if (item === "magnet") state.magnet = true;
  if (item === "fish") { care.fish += 1; saveCare(); }
  if (item === "yarn") { care.yarn += 1; saveCare(); }
  queueDialogue(`Kupiono: ${offer.label} (-${offer.cost}🥚)`);
  burst(state.player.x + 23, state.player.y, ["✨", "🛒"], 14);
  beep(990, 0.1, "triangle");
  updateHud();
}

function queueDialogue(text) {
  state.dialogueQueue.push(text);
  if (state.dialogueTimer <= 0) nextDialogue();
}

function nextDialogue() {
  const text = state.dialogueQueue.shift();
  if (!text) return;
  setCaption(text);
  state.dialogueTimer = Math.max(3.2, Math.min(6.5, text.length / 28));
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
  state.timer += dt;
  state.chapterTimer += dt;
  state.petCooldown = Math.max(0, state.petCooldown - dt);
  player.attackCd = Math.max(0, player.attackCd - dt);
  player.attackAnim = Math.max(0, player.attackAnim - dt);
  player.coyote = Math.max(0, player.coyote - dt);
  player.jumpBuffer = Math.max(0, player.jumpBuffer - dt);
  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) state.combo = 0;
  }
  updateCare(dt);
  updateWeather(dt);
  updateMusic(dt);
  for (const f of state.floaters) { f.y -= 46 * dt; f.life -= dt; }
  state.floaters = state.floaters.filter((f) => f.life > 0);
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

function updateCare(dt) {
  care.hunger = Math.max(0, care.hunger - dt * 0.5);
  care.happiness = Math.max(0, care.happiness - dt * 0.38);
  care.energy = Math.max(0, care.energy - dt * 0.3);
  state.careWarnTimer -= dt;
  if (state.careWarnTimer <= 0) {
    if (care.hunger < 22) { queueDialogue("Lucyfer: „Głodny jestem. Ryba (V) albo sklep”."); state.careWarnTimer = 26; }
    else if (care.happiness < 22) { queueDialogue("Lucyfer jest smutny. Pogłaszcz go (C) albo pobaw się włóczką (B)."); state.careWarnTimer = 26; }
    else if (care.energy < 18) { queueDialogue("Lucyfer ziewa: „Sen przy checkpoincie (N), proszę”."); state.careWarnTimer = 26; }
    else state.careWarnTimer = 4;
    saveCare();
  }
}

const WEATHER_BY_THEME = {
  farm: "petals", market: "dust", moon: "stars", forest: "fireflies",
  train: "snow", catacombs: "dust", basilica: "gold", vatican: "gold",
};
function initWeather() {
  state.weather = Array.from({ length: 80 }, () => ({
    x: Math.random() * W, y: Math.random() * H,
    r: 1 + Math.random() * 2.6, phase: Math.random() * Math.PI * 2,
    speed: 14 + Math.random() * 42,
  }));
}
function updateWeather(dt) {
  if (!state.weather.length) initWeather();
  const kind = WEATHER_BY_THEME[state.chapter.theme] || "dust";
  for (const w of state.weather) {
    w.phase += dt * 2;
    if (kind === "snow") { w.y += w.speed * 1.7 * dt; w.x += Math.sin(w.phase) * 26 * dt - 18 * dt; }
    else if (kind === "fireflies") { w.x += Math.sin(w.phase) * 30 * dt; w.y += Math.cos(w.phase * 0.8) * 20 * dt; }
    else if (kind === "petals") { w.y += w.speed * dt; w.x += Math.sin(w.phase) * 34 * dt; }
    else { w.y -= w.speed * 0.35 * dt; w.x += Math.sin(w.phase) * 14 * dt; }
    if (w.y > H + 6) { w.y = -6; w.x = Math.random() * W; }
    if (w.y < -8) { w.y = H + 6; w.x = Math.random() * W; }
    if (w.x > W + 6) w.x = -6;
    if (w.x < -6) w.x = W + 6;
  }
}

// ---------- Muzyka proceduralna ----------
let musicOn = true;
let musicTimer = 0;
let musicStep = 0;
const MUSIC_SCALES = {
  farm: [262, 294, 330, 392, 440, 523],
  market: [220, 262, 311, 349, 415, 466],
  moon: [196, 233, 262, 311, 392, 466],
  forest: [247, 294, 330, 370, 440, 494],
  train: [233, 277, 311, 370, 415, 554],
  catacombs: [175, 208, 233, 262, 311, 349],
  basilica: [262, 330, 392, 523, 659, 784],
  vatican: [262, 330, 392, 523, 659, 784],
};
function updateMusic(dt) {
  if (!musicOn || !audioContext) return;
  musicTimer -= dt;
  if (musicTimer > 0) return;
  musicTimer = 0.42;
  musicStep += 1;
  const scale = MUSIC_SCALES[state.chapter.theme] || MUSIC_SCALES.farm;
  const pattern = [0, 2, 4, 3, 5, 4, 2, 1];
  const note = scale[pattern[musicStep % pattern.length] % scale.length];
  beep(note, 0.34, "triangle", 0.018, true);
  if (musicStep % 4 === 0) beep(scale[0] / 2, 0.7, "sine", 0.03, true);
  if (musicStep % 8 === 4) beep(scale[2] / 2, 0.7, "sine", 0.026, true);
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
  if (player.grounded) {
    player.jumps = 0;
    player.coyote = 0.12;
    if (player.jumpBuffer > 0) jump();
  } else if (wasGrounded && player.vy > 0) {
    player.jumps = Math.max(player.jumps, 1);
  }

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
  const playerCx = state.player.x + state.player.w / 2;

  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    enemy.phase += dt * 8;
    enemy.hurtTimer = Math.max(0, enemy.hurtTimer - dt);
    enemy.flash = Math.max(0, enemy.flash - dt);
    const isBoss = state.chapter.boss === enemy;
    if (!frozen) {
      if (enemy.kb > 0) {
        enemy.kb -= dt;
        enemy.x += enemy.kbDir * 330 * dt;
      } else {
        const dx = playerCx - (enemy.x + enemy.w / 2);
        const chasing = Math.abs(dx) < diff().chase && Math.abs(state.player.y - enemy.y) < 170;
        let speed = enemy.speed;
        if (isBoss) speed *= state.bossPhase === 3 ? 1.75 : state.bossPhase === 2 ? 1.4 : 1.1;
        if (chasing) {
          enemy.dir = dx > 0 ? 1 : -1;
          speed *= 1.55;
        }
        enemy.x += enemy.dir * speed * dt;
      }
      const lo = isBoss ? enemy.min - 60 : enemy.min - 140;
      const hi = isBoss ? enemy.max + 60 : enemy.max + 140;
      if (enemy.x < lo) { enemy.x = lo; enemy.dir = 1; }
      if (enemy.x > hi) { enemy.x = hi; enemy.dir = -1; }
    }

    // fazy bossa: przyzywanie kur
    if (isBoss && enemy.alive) {
      const frac = enemy.hp / enemy.maxHp;
      const phase = frac <= 0.34 ? 3 : frac <= 0.67 ? 2 : 1;
      if (phase > state.bossPhase) {
        state.bossPhase = phase;
        queueDialogue(phase === 2
          ? "Boss-indyk: „Kury! Do mnie!”. Faza 2 — przyzywa posiłki!"
          : "Boss-indyk wpada w szał! Faza 3 — jest szybszy!");
        for (let i = 0; i < phase + 1; i += 1) {
          const minion = E(enemy.x + (i - 1) * 130, 416, "chicken", enemy.min, enemy.max, 110);
          minion.speed = minion.baseSpeed * diff().enemySpeed;
          state.chapter.enemies.push(minion);
          burst(minion.x + 29, minion.y + 20, ["🐔", "🪶"], 12);
        }
        state.shake = 10;
        cluck();
      }
    }

    if (!overlap(state.player, enemy)) continue;
    const stomping = state.player.vy > 120 && state.player.y + state.player.h - enemy.y < 38;
    if (stomping) {
      state.player.vy = -720;
      state.player.jumps = 1;
      hitEnemy(enemy, 1, state.player.facing);
    } else {
      hurtPlayer(false, enemy.x + enemy.w / 2, isBoss ? diff().bossDamage : 1);
    }
  }
}

function updatePickups() {
  const cat = lucyferPos();
  for (const pickup of state.chapter.pickups) {
    if (pickup.taken) continue;
    // magnes jajek / Lucyfer poziom więzi 2 zbiera pobliskie jajka
    const attract = (state.magnet && (pickup.kind === "egg" || pickup.kind === "golden"))
      || (bondLevel() >= 2 && pickup.kind === "egg");
    if (attract) {
      const target = state.magnet ? { x: state.player.x + 23, y: state.player.y + 40 } : cat;
      const dx = target.x - pickup.x;
      const dy = target.y - pickup.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 260 && dist > 4) {
        pickup.x += (dx / dist) * 340 * (1 / 60);
        pickup.y += (dy / dist) * 340 * (1 / 60);
      }
    }
    const box = { x: pickup.x - 26, y: pickup.y - 26, w: 52, h: 52 };
    if (!overlap(state.player, box)) continue;
    pickup.taken = true;
    if (pickup.kind === "egg") {
      state.eggs += 1;
      state.score += 10;
      if (state.eggs >= 100) unlockAchievement("eggs100");
      beep(880, 0.07, "triangle");
    } else if (pickup.kind === "golden") {
      state.eggs += 10;
      state.score += 250;
      if (state.eggs >= 100) unlockAchievement("eggs100");
      queueDialogue("🌟 Złote jajko! +10🥚");
      addFloater(pickup.x, pickup.y - 30, "+10🥚", "#ffd23f");
      fanfare();
    } else if (pickup.kind === "fish") {
      care.fish += 1;
      saveCare();
      queueDialogue(`🐟 Ryba dla Lucyfera (masz: ${care.fish}). Karmienie: V`);
      beep(760, 0.09, "triangle");
    } else if (pickup.kind === "yarn") {
      care.yarn += 1;
      saveCare();
      queueDialogue(`🧶 Włóczka dla Lucyfera (masz: ${care.yarn}). Zabawa: B`);
      beep(820, 0.09, "triangle");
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
    } else if (pickup.kind === "note") {
      state.notes += 1;
      state.score += 150;
      if (state.notes >= 7) unlockAchievement("notes");
      const lore = [
        "🪶 Notatka Lucyfera (1/7): „Skrót to nie oszustwo. To obietnica, że istnieje krótsza droga do domu”.",
        "🪶 Notatka Lucyfera (2/7): „Gęś liczy bilety, bo boi się liczyć lata. Bądźcie dla niej mili”.",
        "🪶 Notatka Lucyfera (3/7): „Boss-indyk co noc patrzy na Ziemię. Tęskni za kurnikiem, z którego go wygnano”.",
        "🪶 Notatka Lucyfera (4/7): „Kruk nauczył mnie: strażnik, który nie wraca, to tylko turysta z kluczem”.",
        "🪶 Notatka Lucyfera (5/7): „Pociągi nocne pachną śniegiem i przebaczeniem. Gęś chrapie. Nie mówcie jej”.",
        "🪶 Notatka Lucyfera (6/7): „W katakumbach boss-indyk napisał: przepraszam. Ściany odpowiedziały: wiemy”.",
        "🪶 Notatka Lucyfera (7/7): „Jeśli to czytasz, doszliśmy razem dalej, niż ktokolwiek wierzył. Dziękuję”.",
      ][state.chapterIndex];
      queueDialogue(lore);
      beep(740, 0.14, "sine");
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
  return { egg: "🥚", pierogi: "🥟", heart: "❤️", ticket: "🎟️", spoon: "🥄", note: "🪶", fish: "🐟", yarn: "🧶", golden: "🌟" }[kind] || "✨";
}

function updateNpcs() {
  for (const npc of state.chapter.npcs || []) {
    if (state.seenNpcs.has(npc.name + npc.x)) continue;
    if (Math.abs(state.player.x - npc.x) < 120) {
      state.seenNpcs.add(npc.name + npc.x);
      if (npc.lines) npc.lines.forEach((line) => queueDialogue(line));
      else queueDialogue(npc.text);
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

function hurtPlayer(fell, sourceX = null, damage = 1) {
  const player = state.player;
  if (player.invulnerable > 0 && !fell) return;
  if (state.shield && !fell) {
    state.shield = false;
    player.invulnerable = 1.4;
    player.vy = -520;
    player.vx = sourceX !== null && player.x + player.w / 2 < sourceX ? -330 : 330;
    queueDialogue("🛡️ Tarcza Lucyfera pochłonęła trafienie!");
    burst(player.x + 23, player.y + 35, ["🛡️", "✨"], 18);
    beep(1320, 0.14, "sine");
    updateHud();
    return;
  }
  state.lives -= damage;
  state.damageTaken += damage;
  state.combo = 0;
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
    player.invulnerable = diff().invuln;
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
  if (index === CHAPTERS.length - 1 && state.spoons < 3) {
    queueDialogue("Drzwi Północy potrzebują trzech Łyżek Legendy.");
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
  if (questEl) questEl.textContent = state.chapter.objective || "";
  if (timerEl) timerEl.textContent = formatTime(state.timer);
  if (scoreEl) scoreEl.textContent = state.score;
  if (comboEl) comboEl.textContent = state.combo > 1 ? `x${state.combo} 🔥` : "—";
  updateCarePanel();
  progressBar.style.width = `${Math.min(100, (state.player.x / state.chapter.goalX) * 100)}%`;
}

function updateCarePanel() {
  const setBar = (el, value) => { if (el) el.style.width = `${Math.max(0, Math.min(100, value))}%`; };
  setBar(careEls.hunger, care.hunger);
  setBar(careEls.happiness, care.happiness);
  setBar(careEls.energy, care.energy);
  const level = bondLevel();
  const next = BOND_THRESHOLDS[level] ?? 160;
  const prev = BOND_THRESHOLDS[level - 1] ?? 0;
  setBar(careEls.bond, ((care.bond - prev) / Math.max(1, next - prev)) * 100);
  if (careEls.bondLevel) careEls.bondLevel.textContent = `❤️ Poziom ${level}/4`;
  if (careEls.inventory) careEls.inventory.textContent = `🐟 Ryby: ${care.fish} · 🧶 Włóczki: ${care.yarn}${state && state.shield ? " · 🛡️ Tarcza" : ""}${state && state.magnet ? " · 🧲 Magnes" : ""}`;
  if (careEls.mood) {
    careEls.mood.textContent = care.hunger < 22 ? "😿 Lucyfer jest głodny"
      : care.happiness < 22 ? "😿 Lucyfer jest smutny"
      : care.energy < 18 ? "🥱 Lucyfer jest zmęczony"
      : level >= 4 ? "😻 Lucyfer cię uwielbia"
      : level >= 3 ? "😸 Lucyfer ci ufa"
      : level >= 2 ? "🐱 Lucyfer cię lubi" : "🐈‍⬛ Lucyfer obserwuje";
  }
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
  drawFloaters();
  ctx.restore();
  drawDynamicLight(time);
  drawWeather(time);
  drawForeground(time);
  drawVignette();
  if (state.player.freezeTimer > 0) {
    ctx.fillStyle = "rgba(160,225,255,0.13)";
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

function drawFloaters() {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "900 19px system-ui, sans-serif";
  for (const f of state.floaters) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.fillStyle = f.color;
    ctx.strokeStyle = "rgba(0,0,0,0.65)";
    ctx.lineWidth = 4;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillText(f.text, f.x, f.y);
    ctx.restore();
  }
}

function drawWeather(time) {
  const kind = WEATHER_BY_THEME[state.chapter.theme] || "dust";
  ctx.save();
  for (const w of state.weather) {
    if (kind === "fireflies") {
      const glow = 0.45 + Math.abs(Math.sin(w.phase)) * 0.55;
      ctx.globalAlpha = glow;
      ctx.fillStyle = "#ffe98a";
      ctx.shadowColor = "#ffdf6b";
      ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2); ctx.fill();
    } else if (kind === "snow") {
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = "#ffffff";
      ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2); ctx.fill();
    } else if (kind === "gold") {
      ctx.globalAlpha = 0.35 + Math.abs(Math.sin(w.phase)) * 0.6;
      ctx.fillStyle = "#ffd76b";
      ctx.shadowColor = "#ffb84d";
      ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(w.x, w.y, w.r * 0.8, 0, Math.PI * 2); ctx.fill();
    } else if (kind === "petals") {
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = "#ffd9e8";
      ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.ellipse(w.x, w.y, w.r * 1.7, w.r, w.phase, 0, Math.PI * 2); ctx.fill();
    } else if (kind === "stars") {
      ctx.globalAlpha = 0.3 + Math.abs(Math.sin(w.phase)) * 0.7;
      ctx.fillStyle = "#dfe9ff";
      ctx.shadowBlur = 0;
      ctx.fillRect(w.x, w.y, 2.2, 2.2);
    } else {
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = "#e8dcc8";
      ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.arc(w.x, w.y, w.r * 0.75, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function drawDynamicLight(time) {
  const dark = ["catacombs", "basilica", "forest", "train"].includes(state.chapter.theme);
  if (!dark) return;
  const px = state.player.x - state.cameraX + 23;
  const py = state.player.y + 42;
  const flicker = state.chapter.theme === "catacombs" || state.chapter.theme === "basilica"
    ? Math.sin(time / 90) * 14 : 0;
  ctx.save();
  ctx.fillStyle = state.chapter.theme === "basilica" ? "rgba(10,6,20,0.20)" : "rgba(4,6,16,0.34)";
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = "lighter";
  const grad = ctx.createRadialGradient(px, py, 30, px, py, 330 + flicker);
  grad.addColorStop(0, "rgba(255,196,96,0.34)");
  grad.addColorStop(0.55, "rgba(255,170,80,0.13)");
  grad.addColorStop(1, "rgba(255,170,80,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // poświata Lucyfera
  const cat = lucyferPos();
  const cx = cat.x - state.cameraX;
  const grad2 = ctx.createRadialGradient(cx, cat.y, 8, cx, cat.y, 130);
  grad2.addColorStop(0, "rgba(255,180,90,0.22)");
  grad2.addColorStop(1, "rgba(255,180,90,0)");
  ctx.fillStyle = grad2;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

function drawForeground(time) {
  // sylwetki pierwszego planu (parallax szybszy niż kamera)
  const theme = state.chapter.theme;
  ctx.save();
  ctx.fillStyle = "rgba(5,8,14,0.55)";
  const spacing = theme === "train" ? 300 : 380;
  let offset = -((state.cameraX * 1.35) % spacing);
  if (offset > 0) offset -= spacing;
  for (let x = offset; x < W + spacing; x += spacing) {
    if (theme === "forest" || theme === "farm") {
      ctx.fillRect(x + 30, H - 190, 16, 190);
      ctx.beginPath();
      ctx.moveTo(x - 24, H - 170); ctx.lineTo(x + 38, H - 300); ctx.lineTo(x + 100, H - 170);
      ctx.closePath(); ctx.fill();
    } else if (theme === "train") {
      ctx.fillRect(x, 0, 26, H);
      ctx.fillRect(x, 54, spacing, 12);
    } else if (theme === "catacombs" || theme === "basilica") {
      ctx.fillRect(x + 10, 0, 44, H);
      ctx.fillRect(x - 4, 0, 72, 34);
      ctx.fillRect(x - 4, H - 30, 72, 30);
    } else if (theme === "moon") {
      ctx.beginPath();
      ctx.ellipse(x + 90, H + 26, 150, 74, 0, Math.PI, 0);
      ctx.fill();
    } else {
      ctx.fillRect(x + 20, H - 120, 90, 120);
    }
  }
  ctx.restore();
}

function themeColors() {
  return {
    farm: ["#79c7e3", "#cdeac0", "#f7d774", "#4d7c4d"],
    market: ["#2b2d5c", "#5b4b8a", "#f2a65a", "#3d348b"],
    moon: ["#171735", "#3d348b", "#8d6e9f", "#d9c7e7"],
    forest: ["#0d2b1e", "#1d4d33", "#7fb069", "#123524"],
    train: ["#10182e", "#26355c", "#f2a65a", "#1a2440"],
    catacombs: ["#14100c", "#2e2418", "#8a6d3b", "#1d160f"],
    basilica: ["#241a2e", "#57406b", "#ffd76b", "#33254a"],
    vatican: ["#1d2a5c", "#6d597a", "#f2a65a", "#3d348b"],
  }[state.chapter.theme];
}

function drawBackground(time) {
  const image = images[state.chapter.theme];
  if (image && image.complete && image.naturalWidth) {
    const scale = H / image.naturalHeight;
    const w = image.naturalWidth * scale;
    let offset = -(state.cameraX * 0.25) % w;
    if (offset > 0) offset -= w;
    for (let x = offset; x < W; x += w) ctx.drawImage(image, x, 0, w, H);
    const shade = ctx.createLinearGradient(0, 0, 0, H);
    shade.addColorStop(0, "rgba(5,8,20,0.18)");
    shade.addColorStop(0.55, "rgba(5,8,20,0.05)");
    shade.addColorStop(1, "rgba(5,8,20,0.42)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);
    // mgła / światło
    ctx.save();
    ctx.globalAlpha = 0.10;
    ctx.fillStyle = "#ffffff";
    for (let i = 0; i < 5; i += 1) {
      const fx = ((i * 260 - state.cameraX * 0.12 - time / 90) % (W + 320) + W + 320) % (W + 320) - 160;
      ctx.beginPath();
      ctx.ellipse(fx, 430 + (i % 3) * 26, 190, 26, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }
  const colors = themeColors();
  const gradient = ctx.createLinearGradient(0, 0, 0, H);
  gradient.addColorStop(0, colors[0]);
  gradient.addColorStop(0.62, colors[1]);
  gradient.addColorStop(1, colors[2]);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);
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
  const forestSigns = [[300, "LAS SKRÓTÓW"], [2100, "ŚCIEŻKA KRUKA"], [3900, "MGŁA →"], [5000, "STACJA"]];
  const trainSigns = [[300, "POCIĄG DO RZYMU"], [1900, "WAGON RESTAURACYJNY"], [3700, "BILETY? ŻARTUJĘ"], [5200, "LOKOMOTYWA"]];
  const catacombSigns = [[300, "KATAKUMBY"], [2200, "ŚLADY BOSS-INYKA"], [4200, "PRZEPRASZAM →"], [5450, "WYJŚCIE ↑"]];
  const basilicaSigns = [[300, "BAZYLIKA ŚW. PIOTRA"], [1500, "PASTERKA"], [2860, "DRZWI PÓŁNOCY"]];
  const list = [signs, marketSigns, moonSigns, forestSigns, trainSigns, catacombSigns, basilicaSigns][state.chapterIndex] || signs;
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
    const grad = ctx.createLinearGradient(0, platform.y, 0, platform.y + platform.h);
    grad.addColorStop(0, colors[0]);
    grad.addColorStop(0.25, colors[1]);
    grad.addColorStop(1, "rgba(10,10,18,0.92)");
    roundRect(platform.x, platform.y, platform.w, platform.h, 10, grad, "rgba(0,0,0,0.45)", 2);
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillRect(platform.x + 6, platform.y + 2, platform.w - 12, 3);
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
  const imgFor = { fish: images.fish, yarn: images.yarn, spoon: images.spoonImg, golden: images.golden };
  for (const pickup of state.chapter.pickups) {
    if (pickup.taken) continue;
    const y = pickup.y + Math.sin(time / 260 + pickup.phase) * 6;
    const img = imgFor[pickup.kind];
    ctx.save();
    const special = ["spoon", "ticket", "golden", "note"].includes(pickup.kind);
    ctx.shadowColor = special ? "#ffd23f" : "rgba(0,0,0,0.35)";
    ctx.shadowBlur = special ? 24 : 8;
    if (img && img.complete && img.naturalWidth) {
      const size = pickup.kind === "spoon" ? 62 : 50;
      const w = size * (img.naturalWidth / img.naturalHeight);
      ctx.drawImage(img, pickup.x - w / 2, y - size / 2, w, size);
    } else {
      ctx.font = pickup.kind === "spoon" ? "52px serif" : "42px serif";
      ctx.fillText(pickupEmoji(pickup.kind), pickup.x, y);
    }
    ctx.restore();
  }
}

function drawNpcs(time) {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const npc of state.chapter.npcs || []) {
    if (npc.kind === "lucyfer" && images.lucyfer.complete && images.lucyfer.naturalWidth) {
      const hgt = 96;
      const wid = hgt * (images.lucyfer.naturalWidth / images.lucyfer.naturalHeight);
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath(); ctx.ellipse(npc.x, npc.y + 2, 34, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      ctx.shadowColor = "rgba(255,180,60,0.55)"; ctx.shadowBlur = 18;
      ctx.drawImage(images.lucyfer, npc.x - wid / 2, npc.y - hgt + Math.sin(time / 420) * 2, wid, hgt);
      ctx.restore();
    } else {
      ctx.font = "58px serif";
      ctx.fillText(npc.emoji, npc.x, npc.y - 34 + Math.sin(time / 320 + npc.x) * 3);
    }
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
  const idx = state.chapterIndex;
  ctx.save();
  ctx.translate(x, 470);
  ctx.textAlign = "center";
  if (idx === 6) {
    // Drzwi Północy w bazylice
    ctx.fillStyle = "#e9e4d8";
    ctx.fillRect(-30, -270, 210, 270);
    ctx.beginPath(); ctx.arc(75, -270, 92, Math.PI, 0); ctx.fill();
    ctx.font = "36px serif"; ctx.fillText("✨", 75, -386 + Math.sin(time / 300) * 4);
    const open = state.spoons >= 3;
    roundRect(18, -190, 114, 190, 52, open ? "#ffd23f" : "#6d597a", "#34251d", 5);
    ctx.save();
    ctx.shadowColor = "#ffd23f"; ctx.shadowBlur = open ? 34 : 8;
    ctx.font = "58px serif"; ctx.fillText("🐔", 75, -112 + Math.sin(time / 300) * 3);
    ctx.restore();
    ctx.font = "30px serif"; ctx.fillText("🥄🥄🥄", 75, -34);
  } else if (idx === 0) {
    roundRect(-10, -150, 190, 150, 24, "#f4fbff", "#25213f", 5);
    roundRect(-10, -150, 190, 42, 20, "#52e6ff", "#25213f", 4);
    ctx.fillStyle = "#25213f"; ctx.font = "900 20px system-ui";
    ctx.fillText("LODÓWKA 2137", 85, -128);
    ctx.font = "58px serif"; ctx.fillText("🚪", 85, -58);
  } else if (idx === 1) {
    roundRect(0, -190, 150, 190, 24, "#dff6ff", "#355070", 5);
    ctx.font = "72px serif"; ctx.fillText("🌀", 75, -105 + Math.sin(time / 240) * 4);
    ctx.fillStyle = "#355070"; ctx.font = "900 18px system-ui"; ctx.fillText("PORTAL", 75, -28);
  } else if (idx === 2) {
    ctx.font = "120px serif"; ctx.fillText("🚀", 75, -105);
    ctx.fillStyle = "#fff"; ctx.font = "900 18px system-ui"; ctx.fillText("RAKIETA", 75, -18);
  } else if (idx === 3) {
    ctx.font = "96px serif"; ctx.fillText("🚉", 75, -92);
    ctx.font = "44px serif"; ctx.fillText("🌲🪧🌲", 75, -196 + Math.sin(time / 400) * 3);
    ctx.fillStyle = "#fff"; ctx.font = "900 18px system-ui"; ctx.fillText("STACJA", 75, -18);
  } else if (idx === 4) {
    ctx.font = "110px serif"; ctx.fillText("🚂", 75, -92);
    ctx.font = "40px serif"; ctx.fillText("💨", 30, -196 + Math.sin(time / 200) * 5);
    ctx.fillStyle = "#fff"; ctx.font = "900 18px system-ui"; ctx.fillText("LOKOMOTYWA", 75, -18);
  } else {
    ctx.font = "96px serif"; ctx.fillText("🕯️", 75, -92 + Math.sin(time / 160) * 3);
    ctx.font = "52px serif"; ctx.fillText("⬆️", 75, -206 + Math.sin(time / 300) * 5);
    ctx.fillStyle = "#ffe9a8"; ctx.font = "900 18px system-ui"; ctx.fillText("WYJŚCIE", 75, -18);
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
    const bobY = Math.abs(Math.sin(enemy.phase)) * -4;
    const wobble = Math.sin(enemy.phase) * 0.05;
    ctx.save();
    ctx.translate(enemy.x + enemy.w / 2, enemy.y + enemy.h);
    ctx.fillStyle = "rgba(0,0,0,0.38)";
    ctx.beginPath(); ctx.ellipse(0, 4, enemy.w * 0.46, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.scale(enemy.dir, 1);
    ctx.rotate(wobble);
    if (enemy.hurtTimer > 0) ctx.globalAlpha = 0.72;
    const img = images[enemy.kind];
    const height = enemy.kind === "turkey" ? 128 : enemy.kind === "goose" ? 96 : 76;
    if (img && img.complete && img.naturalWidth) {
      const width = height * (img.naturalWidth / img.naturalHeight);
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 5;
      ctx.drawImage(img, -width / 2, -height + bobY, width, height);
      ctx.restore();
      if (enemy.flash > 0) {
        ctx.globalAlpha = Math.min(0.75, enemy.flash * 4);
        ctx.globalCompositeOperation = "lighter";
        ctx.drawImage(img, -width / 2, -height + bobY, width, height);
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
      }
    } else {
      const emoji = { chicken: "🐔", duck: "🦆", goose: "🪿", turkey: "🦃" }[enemy.kind];
      ctx.font = `${height}px serif`;
      ctx.fillText(emoji, 0, -height / 2 + bobY);
    }
    ctx.restore();
    if (state.player.freezeTimer > 0) {
      ctx.font = "30px serif";
      ctx.fillText("❄️", enemy.x + enemy.w / 2, enemy.y - 16);
    }
    if (enemy.maxHp > 1 && enemy.kind !== "turkey") {
      const bw = 52;
      roundRect(enemy.x + enemy.w / 2 - bw / 2, enemy.y - 24, bw, 8, 4, "rgba(0,0,0,0.55)", null, 0);
      roundRect(enemy.x + enemy.w / 2 - bw / 2 + 1, enemy.y - 23, (bw - 2) * Math.max(0, enemy.hp / enemy.maxHp), 6, 3, "#ff5d8f", null, 0);
    }
    if (enemy.kind === "turkey" && state.chapter.boss === enemy) drawBossBar(enemy);
  }
}

function drawBossBar(enemy) {
  const x = enemy.x - 18;
  const y = enemy.y - 42;
  roundRect(x, y, 128, 16, 8, "rgba(0,0,0,0.55)", "#fff", 2);
  roundRect(x + 3, y + 3, 122 * Math.max(0, enemy.hp / enemy.maxHp), 10, 5, "#ff5d8f", null, 0);
  ctx.fillStyle = "#fff";
  ctx.font = "900 13px system-ui";
  ctx.textAlign = "center";
  ctx.fillText(`BOSS-INDYK · FAZA ${state.bossPhase}`, x + 64, y - 14);
}

function drawTeam(time) {
  const order = [0, 1, 2].filter((index) => index !== state.heroIndex);
  order.forEach((heroIndex, i) => {
    const snapshot = state.trail[Math.min(state.trail.length - 1, 18 + i * 18)];
    if (snapshot) drawHero(heroIndex, snapshot.x, snapshot.y, snapshot.facing, time, 0.82);
  });
  drawHero(state.heroIndex, state.player.x, state.player.y, state.player.facing, time, 1);
  // Lucyfer podąża za drużyną jako cień Strażnika
  const catSnap = state.trail[Math.min(state.trail.length - 1, 58)];
  if (catSnap && images.lucyfer.complete && images.lucyfer.naturalWidth) {
    const hgt = 62;
    const wid = hgt * (images.lucyfer.naturalWidth / images.lucyfer.naturalHeight);
    ctx.save();
    ctx.translate(catSnap.x + 23, catSnap.y + 84);
    ctx.scale(catSnap.facing, 1);
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath(); ctx.ellipse(0, 3, 26, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.shadowColor = "rgba(255,180,60,0.5)"; ctx.shadowBlur = 14;
    ctx.drawImage(images.lucyfer, -wid / 2, -hgt + Math.abs(Math.sin(time / 160)) * -3, wid, hgt);
    ctx.restore();
  }
}

function drawHero(heroIndex, x, y, facing, time, scale) {
  const current = HEROES[heroIndex];
  const isLeader = heroIndex === state.heroIndex;
  const speed = isLeader ? Math.abs(state.player.vx) : 160;
  const moving = speed > 30;
  const bob = moving ? Math.abs(Math.sin(time / 95 + heroIndex * 2)) * -6 : Math.sin(time / 420 + heroIndex) * 2;
  const tilt = moving ? Math.min(0.10, speed / 5200) : 0;
  ctx.save();
  ctx.translate(x + 23, y + 84);
  ctx.scale(facing * scale, scale);
  ctx.rotate(tilt);
  if (state.player.invulnerable > 0 && isLeader && Math.floor(time / 90) % 2 === 0) ctx.globalAlpha = 0.45;
  ctx.fillStyle = "rgba(0,0,0,0.38)";
  ctx.beginPath();
  ctx.ellipse(0, 4, 36, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  const image = images[current.id];
  if (image && image.complete && image.naturalWidth) {
    const height = current.id === "ogorczak" ? 118 : 126;
    const width = height * (image.naturalWidth / image.naturalHeight);
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 5;
    ctx.drawImage(image, -width / 2, -height + bob, width, height);
    ctx.restore();
  } else {
    ctx.font = "82px serif"; ctx.textAlign = "center"; ctx.fillText("🥒", 0, -42);
  }
  if (isLeader && state.player.attackAnim > 0) {
    const t = 1 - state.player.attackAnim / 0.22;
    const angle = -1.9 + t * 2.6;
    ctx.save();
    ctx.translate(18, -72);
    ctx.rotate(angle);
    ctx.strokeStyle = "rgba(255,215,107,0.85)";
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(0, 0, 62, -0.5, 0.7); ctx.stroke();
    const spoon = images.spoonImg;
    if (spoon && spoon.complete && spoon.naturalWidth) {
      ctx.drawImage(spoon, 34, -34, 56, 56);
    } else {
      ctx.font = "44px serif"; ctx.textAlign = "center"; ctx.fillText("🥄", 52, 0);
    }
    ctx.restore();
  }
  if (isLeader && state.shield) {
    ctx.save();
    ctx.globalAlpha = 0.35 + Math.sin(time / 240) * 0.12;
    ctx.strokeStyle = "#7be7ff";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, -62, 62, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  if (isLeader) {
    ctx.font = "20px serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd23f";
    ctx.fillText("▼", 0, -140 + Math.sin(time / 220) * 4);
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

function beep(frequency, duration, type = "sine", volume = 0.05, force = false) {
  if (!soundOn && !force) return;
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
  if (!event.repeat && key === "l" && state.mode === "playing") {
    queueDialogue(`Lucyfer: „${state.chapter.objective.replace("Cel: ", "")}”`);
    burst(state.player.x + 23, state.player.y, ["🐈‍⬛", "✨"], 12);
    beep(520, 0.12, "sine");
  }
  if (!event.repeat && key === "j") attack();
  if (!event.repeat && key === "v") feedLucifer();
  if (!event.repeat && key === "c") petLucifer();
  if (!event.repeat && key === "b") playLucifer();
  if (!event.repeat && key === "n") sleepLucifer();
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

function bindClick(id, fn) {
  const el = document.querySelector(id);
  if (el) el.addEventListener("click", fn);
}
bindClick("#attackButton", attack);
bindClick("#petButton", petLucifer);
bindClick("#petButtonPanel", petLucifer);
bindClick("#feedButton", feedLucifer);
bindClick("#playButton", playLucifer);
bindClick("#sleepButton", sleepLucifer);
bindClick("#shop-heart", () => buy("heart"));
bindClick("#shop-shield", () => buy("shield"));
bindClick("#shop-magnet", () => buy("magnet"));
bindClick("#shop-fish", () => buy("fish"));
bindClick("#shop-yarn", () => buy("yarn"));
bindClick("#diff-easy", () => setDifficulty("easy"));
bindClick("#diff-normal", () => setDifficulty("normal"));
bindClick("#diff-hardcore", () => setDifficulty("hardcore"));
bindClick("#musicButton", (event) => {
  musicOn = !musicOn;
  event.currentTarget.textContent = musicOn ? "🎵" : "🔇";
  if (musicOn) ensureAudio();
});
bindClick("#fullscreenButton", () => {
  const doc = document;
  if (doc.fullscreenElement) doc.exitFullscreen?.();
  else doc.documentElement?.requestFullscreen?.();
});

showIntro(0);
renderAchievements();
for (const key of Object.keys(DIFFICULTIES)) {
  const btn = document.querySelector("#diff-" + key);
  if (btn && btn.classList) btn.classList.toggle("active", key === difficulty);
}
updateCarePanel();
