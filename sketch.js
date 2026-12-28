import * as THREE from './lib/three.module.js';

const container = document.getElementById('three-container');
const assetRoot = './assets/範例素材/';
const levelData = [
  {
    name: '知識村莊',
    tint: 0x9bd5f4,
    ground: 0x77b96a,
    theme: 'village',
    portal: 0x78e9ff
  },
  {
    name: '奇幻山谷',
    tint: 0x9dd4e8,
    ground: 0x79ae6a,
    theme: 'fantasy',
    portal: 0x9af081
  },
  {
    name: '雪峰村道',
    tint: 0xb5dff0,
    ground: 0xc8d8d4,
    theme: 'alpine',
    portal: 0x8deaff
  },
  {
    name: '陽光農莊',
    tint: 0xf3c7a2,
    ground: 0x83a95b,
    theme: 'farm',
    portal: 0xffdf77
  },
  {
    name: '月光村落',
    tint: 0x4b5271,
    ground: 0x424b3e,
    theme: 'night',
    portal: 0xb79cff
  },
  {
    name: '糖果群島',
    tint: 0xf6c6e8,
    ground: 0xe8bbd4,
    theme: 'candy',
    portal: 0xff94dc
  },
  {
    name: '翡翠水宮',
    tint: 0x8edce0,
    ground: 0x86b89a,
    theme: 'water-temple',
    portal: 0x5be8ff
  },
  {
    name: '智慧森林',
    tint: 0x9ccfba,
    ground: 0x315c42,
    theme: 'forest',
    portal: 0xa9f779
  },
  {
    name: '知識神殿',
    tint: 0xaadcf4,
    ground: 0x747e86,
    theme: 'temple',
    portal: 0xf8cd71
  }
];
const TOTAL_LEVELS = levelData.length;
const TOTAL_QUESTIONS = 5;
const MEDAL_STAGE = TOTAL_LEVELS + 1;
const PROGRESS_STORAGE_KEY = 'knowledge-island-world-progress';
const sceneNames = [
  '知識之島入口',
  ...levelData.map(level => level.name),
  '榮耀頒獎台'
];
const medalWorldData = {
  name: '榮耀頒獎台',
  tint: 0xf2d99a,
  ground: 0x7ca47a,
  theme: 'fantasy',
  portal: 0xf4c85d
};

function loadWorldProgress() {
  const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
  if (!raw) return { completed: [], stars: Array(TOTAL_LEVELS).fill(0) };

  try {
    const saved = JSON.parse(raw);
    const completed = Array.isArray(saved.completed)
      ? [...new Set(saved.completed.filter(
        stage => Number.isInteger(stage) && stage >= 1 && stage <= TOTAL_LEVELS
      ))]
      : [];
    const stars = Array.from({ length: TOTAL_LEVELS }, (_, index) => {
      const value = Array.isArray(saved.stars) ? saved.stars[index] : 0;
      return Number.isInteger(value) ? THREE.MathUtils.clamp(value, 0, 3) : 0;
    });
    return { completed, stars };
  } catch (error) {
    console.warn('世界進度資料無法讀取，將以全新進度開始：', error);
    return { completed: [], stars: Array(TOTAL_LEVELS).fill(0) };
  }
}

const savedWorldProgress = loadWorldProgress();
const completedWorlds = new Set(savedWorldProgress.completed);
const worldStars = savedWorldProgress.stars;

let scene;
let camera;
let renderer;
let player;
let owl;
const cameraFollowTarget = new THREE.Vector3();
const cameraLookTarget = new THREE.Vector3();
let questions = [];
let selectedWorldQuestions = [];
let currentQuestion = null;
let questionCount = 0;
let score = 0;
let currentStage = 0;
let activeNPC = -1;
let gameStarted = false;
let gameEnded = false;
let dialogOpen = false;
let answered = false;
let transitioning = false;
let transitionSequence = 0;
let questionsLoaded = false;
let settingsOpen = false;
let correctAnswerCount = 0;
let medalCeremonyStarted = false;
let medalCeremonyComplete = false;
let medalCeremonyElapsed = 0;
let language = localStorage.getItem('knowledge-island-language') === 'en'
  ? 'en'
  : 'zh-Hant';
const savedVolume = Number(localStorage.getItem('knowledge-island-volume') ?? 0.5);
let gameVolume = Number.isFinite(savedVolume)
  ? THREE.MathUtils.clamp(savedVolume, 0, 1)
  : 0.5;
let audioContext = null;
let awardMedal = null;
let awardTrophy = null;

const mapGroups = [];
const npcObjects = [];
const portalObjects = [];
const candyClouds = [];
const podiumCrowd = [];
const askedQuestionIds = new Set();
const keys = Object.create(null);
const particles = [];
const playerSpeed = 8.5;
const clock = new THREE.Clock();
const ambience = new Audio(`${assetRoot}sounds/街景音.mp3`);
const answerSounds = {
  correct: new Audio(`${assetRoot}sounds/correct.wav`),
  wrong: new Audio(`${assetRoot}sounds/wrong.wav`)
};
const gameText = {
  'zh-Hant': {
    score: '⭐ 分數：',
    question: '📖 題目：',
    start: '選擇世界',
    restart: '再玩一次',
    home: '回主頁',
    worldMenu: '世界選單',
    resultWorldMenu: '回世界選單',
    resetProgress: '重置遊戲進度',
    resetProgressConfirm: '確定要清除九個世界的完成紀錄和星星嗎？此操作無法復原。',
    resetProgressDone: '遊戲進度已重置。',
    medalLocked: '完成九個世界後解鎖頒獎台',
    medalUnlocked: '🏅 頒獎台已解鎖・前往領取獎牌',
    worldProgress: '已完成 {done} / {total} 個世界',
    starsLabel: '最佳星星：',
    medalUnlockedMessage: '恭喜！九個世界都已完成，榮耀頒獎台已解鎖！',
    chooseWorld: '選擇世界',
    worldMenuTitle: '選擇冒險世界',
    worldMenuCopy: '自由選擇世界，每關五題，依答題分數收集最多三顆星。完成九個世界即可解鎖頒獎台。',
    settings: '設定',
    volume: '音量',
    language: '語言',
    exit: '離開遊戲',
    close: '返回遊戲',
    instruction: '每個世界五題・按 E 開啟世界選單',
    result: '你的分數：{score} / 100 分',
    medalPrompt: '九個世界的挑戰者，請按下 E 開始頒獎典禮！',
    medalCelebrating: '守護者與大家正在為你歡呼拍手！',
    medalComplete: '獎牌與獎盃已頒發！按下 E 返回世界選單。',
    medalFooterStart: '按 E 開始頒獎典禮',
    medalFooterComplete: '按 E 返回世界選單',
    medalFooterRunning: '榮耀頒獎典禮進行中'
  },
  en: {
    score: '⭐ Score: ',
    question: '📖 Questions: ',
    start: 'Choose a World',
    restart: 'Play Again',
    home: 'Home',
    worldMenu: 'World Select',
    resultWorldMenu: 'World Select',
    resetProgress: 'Reset Game Progress',
    resetProgressConfirm: 'Clear all nine world completion records and stars? This cannot be undone.',
    resetProgressDone: 'Game progress has been reset.',
    medalLocked: 'Complete all nine worlds to unlock',
    medalUnlocked: '🏅 Medal podium unlocked · claim your medal',
    worldProgress: '{done} / {total} worlds completed',
    starsLabel: 'Best stars: ',
    medalUnlockedMessage: 'Congratulations! You completed all nine worlds and unlocked the medal podium!',
    chooseWorld: 'Choose a World',
    worldMenuTitle: 'Choose an Adventure World',
    worldMenuCopy: 'Choose any world. Earn up to three stars from five questions; complete all nine to unlock the medal podium.',
    settings: 'Settings',
    volume: 'Volume',
    language: 'Language',
    exit: 'Exit Game',
    close: 'Resume Game',
    instruction: 'Five questions per world · Press E for world select',
    result: 'Your score: {score} / 100',
    medalPrompt: 'Champion of all nine worlds, press E to begin the award ceremony!',
    medalCelebrating: 'The guardians and crowd are cheering for you!',
    medalComplete: 'Your medal and trophy have been awarded! Press E for world select.',
    medalFooterStart: 'Press E to begin the ceremony',
    medalFooterComplete: 'Press E for world select',
    medalFooterRunning: 'Award ceremony in progress'
  }
};

const npcData = [
  {
    name: '🌼 村長',
    color: 0xe9a85b
  },
  {
    name: '📚 森林學者',
    color: 0x75a9d2
  },
  {
    name: '🛡️ 神殿守護者',
    color: 0xb18acb
  }
];

for (const sound of Object.values(answerSounds)) {
  sound.preload = 'auto';
  sound.volume = gameVolume;
  sound.addEventListener('error', () => {
    console.warn(`音效載入失敗：${sound.src}`);
  });
}
ambience.loop = true;
ambience.preload = 'auto';
ambience.volume = gameVolume * 0.55;
ambience.addEventListener('error', () => {
  console.warn(`環境音載入失敗：${ambience.src}`);
});

function parseCSVLine(line) {
  const result = [];
  let value = '';
  let insideQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '"') {
      if (insideQuotes && line[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (char === ',' && !insideQuotes) {
      result.push(value.trim());
      value = '';
    } else {
      value += char;
    }
  }

  result.push(value.trim());
  return result;
}

async function loadQuestions() {
  try {
    const response = await fetch('./data/questions.csv');
    if (!response.ok) {
      throw new Error(`CSV 載入失敗：${response.status}`);
    }

    const lines = (await response.text())
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .filter(line => line.trim() !== '');

    if (lines.length < 2) {
      throw new Error('題庫沒有足夠的題目。');
    }

    const headers = parseCSVLine(lines[0]);
    const requiredHeaders = [
      '題目', '選項A', '選項B', '選項C',
      '選項D', '答案', '提示'
    ];

    for (const header of requiredHeaders) {
      if (!headers.includes(header)) {
        throw new Error(`CSV 缺少欄位：${header}`);
      }
    }

    const column = name => headers.indexOf(name);
    questions = lines.slice(1).map((line, index) => {
      const row = parseCSVLine(line);
      const answerLetter = row[column('答案')].toUpperCase();
      const correct = ['A', 'B', 'C', 'D'].indexOf(answerLetter);
      const question = {
        id: index,
        q: row[column('題目')],
        a: [
          row[column('選項A')],
          row[column('選項B')],
          row[column('選項C')],
          row[column('選項D')]
        ],
        correct,
        hint: row[column('提示')],
        explain: `正確答案是：${row[column(`選項${answerLetter}`)] || ''}`
      };

      if (
        !question.q ||
        question.a.some(answer => !answer) ||
        correct < 0
      ) {
        throw new Error(`第 ${index + 2} 列題目資料不完整，請檢查 CSV。`);
      }
      return question;
    });

    if (questions.length < 10) {
      throw new Error(`題庫至少需要 10 題，目前只有 ${questions.length} 題。`);
    }

    questionsLoaded = true;
    console.info(`成功載入 ${questions.length} 題。`);
  } catch (error) {
    console.error(error);
    alert(
      '題庫載入失敗！請確認 data/questions.csv 是否存在，' +
      '以及第一列欄位名稱是否正確。\n\n' + error.message
    );
  }
}

function makeMaterial(color, options = {}) {
  if (color === undefined) {
    throw new Error(`3D 材質缺少顏色：${new Error().stack}`);
  }
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.82,
    ...options
  });
}

function makeSurfaceMaterial(baseColor, repeatX, repeatY) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  const color = new THREE.Color(baseColor);
  const hex = `#${color.getHexString()}`;
  context.fillStyle = hex;
  context.fillRect(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < 1700; i++) {
    const light = Math.random() > 0.53;
    const opacity = 0.035 + Math.random() * 0.12;
    context.fillStyle = light
      ? `rgba(255,255,255,${opacity})`
      : `rgba(24,35,23,${opacity})`;
    const radius = 0.5 + Math.random() * 2.2;
    context.beginPath();
    context.arc(
      Math.random() * canvas.width,
      Math.random() * canvas.height,
      radius,
      0,
      Math.PI * 2
    );
    context.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  return makeMaterial(0xffffff, { map: texture, roughness: 1 });
}

function addBox(group, x, y, z, sx, sy, sz, color, options = {}) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(sx, sy, sz),
    makeMaterial(color, options)
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addSphere(group, x, y, z, radius, color, options = {}) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 16, 12),
    makeMaterial(color, options)
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}

function addCylinder(
  group, x, y, z, radiusTop, radiusBottom, height, color, options = {}
) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 14),
    makeMaterial(color, options)
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addGable(group, x, y, z, width, height, depth, color) {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const gable = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelSegments: 1,
      steps: 1,
      bevelSize: 0.035,
      bevelThickness: 0.035
    }),
    makeMaterial(color)
  );
  gable.position.set(x, y, z);
  gable.castShadow = true;
  gable.receiveShadow = true;
  group.add(gable);
  return gable;
}

function addWindow(group, x, y, z, width = 0.64, height = 0.68) {
  addBox(group, x, y, z, width, height, 0.16, 0x76513c);
  addBox(
    group,
    x,
    y,
    z + 0.095,
    width - 0.13,
    height - 0.13,
    0.06,
    0x9bd9ec,
    { metalness: 0.18, roughness: 0.28 }
  );
  addBox(group, x, y, z + 0.14, 0.065, height - 0.12, 0.06, 0xf3d7a0);
  addBox(group, x, y, z + 0.14, width - 0.12, 0.065, 0.06, 0xf3d7a0);
  addBox(group, x, y - height / 2 - 0.08, z + 0.04, width + 0.14, 0.13, 0.22, 0xe4c18b);
}

function addVillageHouse(group, x, z, scale = 1, colors = {}) {
  const house = new THREE.Group();
  house.position.set(x, 0, z);
  house.scale.setScalar(scale);
  group.add(house);

  const wall = colors.wall ?? 0xf2dfb5;
  const roof = colors.roof ?? 0x2778ce;
  const trim = colors.trim ?? 0x79523a;
  const roofHighlight = new THREE.Color(roof).lerp(
    new THREE.Color(0xffffff),
    0.16
  ).getHex();
  const roofTrim = new THREE.Color(roof).lerp(
    new THREE.Color(0x20243b),
    0.3
  ).getHex();
  addBox(house, 0, 0.18, 0, 3.75, 0.36, 3.1, 0x92704b);
  addBox(house, 0, 1.28, 0, 3.24, 2.12, 2.6, wall);
  addBox(house, 0, 0.38, 1.34, 3.35, 0.28, 0.2, 0xd1b181);

  addGable(house, 0, 2.18, 1.3, 3.24, 1.1, 0.18, wall);
  addGable(house, 0, 2.18, -1.44, 3.24, 1.1, 0.18, wall);

  const leftRoof = addBox(house, -0.92, 2.82, 0, 2.34, 0.25, 3.15, roof);
  leftRoof.rotation.z = 0.49;
  const rightRoof = addBox(house, 0.92, 2.82, 0, 2.34, 0.25, 3.15, roof);
  rightRoof.rotation.z = -0.49;
  addBox(house, 0, 3.38, 0, 0.24, 0.24, 3.3, roofTrim);

  for (let row = 0; row < 3; row++) {
    const roofZ = -0.95 + row * 0.92;
    for (const side of [-1, 1]) {
      const tileRow = addBox(
        house,
        side * (0.9 - row * 0.12),
        3.14 - row * 0.3,
        roofZ,
        2.24 - row * 0.2,
        0.055,
        0.075,
        row % 2 ? roofHighlight : roof
      );
      tileRow.rotation.z = side * -0.49;
    }
  }

  addBox(house, 0, 2.38, 1.52, 3.5, 0.19, 0.2, roofTrim);
  addBox(house, -1.45, 1.28, 1.35, 0.2, 2.12, 0.2, trim);
  addBox(house, 1.45, 1.28, 1.35, 0.2, 2.12, 0.2, trim);
  addWindow(house, -1.02, 1.52, 1.36);
  addWindow(house, 1.02, 1.52, 1.36);

  addBox(house, 0, 1.02, 1.43, 0.82, 1.62, 0.2, 0x69452f);
  addBox(house, 0, 1.04, 1.56, 0.62, 1.39, 0.08, 0xa76743);
  addSphere(house, 0.21, 1, 1.62, 0.055, 0xffd26b, { metalness: 0.55 });
  addBox(house, 0, 0.2, 2, 1.25, 0.28, 0.82, 0xd8c39b);
  addBox(house, 0, 0.43, 2, 1.55, 0.18, 0.48, 0xe9d4ad);

  for (const side of [-1, 1]) {
    addBox(house, side * 1.63, 1.45, -0.15, 0.14, 0.72, 0.78, trim);
    addBox(house, side * 1.73, 1.45, -0.15, 0.08, 0.54, 0.58, 0x9bd9ec);
  }
  return house;
}

function addGameShop(group, x, z) {
  const shop = new THREE.Group();
  shop.position.set(x, 0, z);
  group.add(shop);

  addBox(shop, 0, 0.2, 0, 4.1, 0.4, 3.3, 0x79513d);
  addBox(shop, 0, 1.45, 0, 3.65, 2.3, 2.8, 0xf0d9ad);
  addBox(shop, 0, 2.76, 0, 3.95, 0.26, 3.05, 0xb95545);
  addBox(shop, 0, 2.42, 1.56, 3.8, 0.54, 0.64, 0xcf6250);
  for (let i = 0; i < 9; i++) {
    const xStripe = -1.68 + i * 0.42;
    addBox(
      shop,
      xStripe,
      2.4,
      1.63,
      0.39,
      0.56,
      0.64,
      i % 2 ? 0xffe7bd : 0xd75850
    );
    addSphere(shop, xStripe, 2.13, 1.92, 0.2, i % 2 ? 0xffe7bd : 0xd75850);
  }

  addBox(shop, 0, 3.25, 1.51, 2.45, 0.72, 0.24, 0x254c7b);
  addBox(shop, 0, 3.25, 1.66, 2.08, 0.45, 0.09, 0xf4b941);
  addBox(shop, 0, 3.94, 1.5, 1.4, 0.2, 0.92, 0x3068b5);
  for (const side of [-1, 1]) {
    addSphere(shop, side * 0.42, 4.04, 1.98, 0.1, 0xffd351, { emissive: 0xcc8428 });
    addSphere(shop, side * 0.2, 4.04, 2.06, 0.07, 0xe96055);
  }
  addWindow(shop, -1.08, 1.3, 1.43, 0.86, 0.9);
  addWindow(shop, 1.08, 1.3, 1.43, 0.86, 0.9);
  addBox(shop, 0, 1.04, 1.47, 0.72, 1.7, 0.22, 0x4b6679);
  addBox(shop, 0, 1.06, 1.61, 0.55, 1.47, 0.08, 0x4f9fb8);
  addSphere(shop, 0.18, 1.06, 1.68, 0.045, 0xffd65c);
  addBox(shop, -2, 0.85, 1.3, 0.17, 1.45, 0.18, 0x9d6847);
  addBox(shop, 2, 0.85, 1.3, 0.17, 1.45, 0.18, 0x9d6847);
  return shop;
}

function addVillageHall(group, x, z) {
  const hall = new THREE.Group();
  hall.position.set(x, 0, z);
  group.add(hall);
  addBox(hall, 0, 0.22, 0, 5.2, 0.44, 3.2, 0x8f6b46);
  addBox(hall, 0, 1.65, 0, 4.7, 2.45, 2.8, 0xffedcc);
  addBox(hall, 0, 2.98, 0, 5, 0.2, 3.05, 0x3172bb);
  addBox(hall, 0, 3.35, 0, 2.2, 0.5, 1.7, 0xffedcc);
  addGable(hall, 0, 3.55, 0.86, 2.2, 0.72, 0.18, 0xffedcc);
  addBox(hall, 0, 3.97, 0, 2.6, 0.18, 2.05, 0x3b76b8);

  for (const xPos of [-1.5, 0, 1.5]) {
    for (const yPos of [1.1, 2.05]) {
      if (xPos === 0 && yPos === 1.1) continue;
      addWindow(hall, xPos, yPos, 1.44, 0.56, 0.58);
    }
  }
  addBox(hall, 0, 0.97, 1.5, 0.94, 1.55, 0.2, 0x805435);
  addBox(hall, 0, 1, 1.64, 0.72, 1.32, 0.08, 0x9a633e);
  addBox(hall, 0, 0.22, 2.15, 1.6, 0.3, 0.86, 0xd7c39b);
  addBox(hall, 0, 3.67, 1.01, 0.68, 0.68, 0.15, 0xead29a);
  addCylinder(hall, 0, 3.67, 1.12, 0.25, 0.25, 0.08, 0xf8edcf);
  addBox(hall, 0, 3.67, 1.18, 0.025, 0.16, 0.03, 0x79513d);
  addBox(hall, 0.06, 3.7, 1.18, 0.16, 0.025, 0.03, 0x79513d);
  return hall;
}

function addMarketStall(group, x, z, roofColor, trimColor = 0xf5dfb6) {
  const stall = new THREE.Group();
  stall.position.set(x, 0, z);
  group.add(stall);
  addBox(stall, 0, 0.65, 0, 2.5, 1.2, 1.45, 0x875b3d);
  addBox(stall, 0, 1.04, 0.77, 2.58, 0.18, 0.12, 0xf2dcb2);
  for (const side of [-1, 1]) {
    addBox(stall, side * 1.08, 1.95, -0.48, 0.16, 2.5, 0.16, 0x87603f);
  }
  addBox(stall, 0, 3.18, -0.48, 2.9, 0.18, 1.9, 0x805a46);
  for (let stripe = 0; stripe < 7; stripe++) {
    const width = 2.86 / 7;
    addBox(
      stall,
      -1.43 + width * (stripe + 0.5),
      3.06,
      -0.48,
      width,
      0.09,
      1.86,
      stripe % 2 ? trimColor : roofColor
    );
  }
  addBox(stall, 0, 2.92, 0.52, 2.65, 0.24, 0.08, roofColor);
  addBox(stall, 0, 1.45, 0.86, 2.25, 0.12, 0.1, 0xe4c18b);
  return stall;
}

function addBackground(group, groundColor, theme, stage) {
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1200, 1200),
    makeSurfaceMaterial(groundColor, 420, 420)
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.12, -3);
  ground.receiveShadow = true;
  group.add(ground);

  const pathMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 500),
    makeSurfaceMaterial(theme === 'night' ? 0x82775d : 0xd9bd84, 2, 250)
  );
  pathMesh.rotation.x = -Math.PI / 2;
  pathMesh.position.set(0, -0.035, -4);
  group.add(pathMesh);

  const crossPath = new THREE.Mesh(
    new THREE.PlaneGeometry(500, 3.2),
    makeSurfaceMaterial(theme === 'night' ? 0x71694f : 0xc8ae7d, 250, 2)
  );
  crossPath.rotation.x = -Math.PI / 2;
  crossPath.position.set(0, -0.04, 0);
  group.add(crossPath);

  const palette = theme === 'alpine'
    ? { foliage: 0x477e89, rock: 0xb6c9c8, grass: 0xe8f0ea }
    : theme === 'night'
      ? { foliage: 0x354c46, rock: 0x555361, grass: 0x70694b }
      : theme === 'candy'
        ? { foliage: 0xd985bd, rock: 0xb08bd0, grass: 0xe6c6d4 }
        : theme === 'water-temple'
          ? { foliage: 0x44a978, rock: 0x759e98, grass: 0x83b49a }
          : { foliage: 0x538c4f, rock: 0x85867b, grass: 0x9fbb79 };
  for (let i = 0; i < 28; i++) {
    const angle = (i / 28) * Math.PI * 2 + stage * 0.31;
    const radius = 25 + (i % 4) * 5.5;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius - 5;
    if (i % 3 === 0) {
      addTerrainHill(
        group,
        x,
        z,
        4.5 + (i % 4),
        1.8 + (i % 3) * 0.7,
        5 + (i % 3),
        palette.grass
      );
    }
    if (i % 2 === 0) {
      const scale = 1 + (i % 3) * 0.18;
      if (theme === 'alpine' || theme === 'forest') {
        addPineTree(group, x, z, scale, palette.foliage);
      } else {
        addTree(group, x, z, scale, palette.foliage);
      }
    } else {
      addRock(group, x, z, 0.85 + (i % 3) * 0.25, palette.rock);
      if (i % 5 === 1) addFlowers(group, x + 1.1, z + 0.8, palette.foliage);
    }
  }
}

function addTree(group, x, z, scale, color) {
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16 * scale, 0.25 * scale, 1.25 * scale, 9),
    makeMaterial(0x73513a)
  );
  trunk.position.set(x, 0.62 * scale, z);
  trunk.castShadow = true;
  group.add(trunk);

  const crown = new THREE.Group();
  crown.position.set(x, 1.35 * scale, z);
  for (let i = 0; i < 3; i++) {
    const leaves = new THREE.Mesh(
      new THREE.SphereGeometry((0.7 - i * 0.12) * scale, 14, 11),
      makeMaterial(color, { flatShading: true })
    );
    leaves.position.set(
      (i % 2 ? 0.28 : -0.22) * scale,
      i * 0.47 * scale,
      (i % 2 ? -0.12 : 0.16) * scale
    );
    leaves.castShadow = true;
    crown.add(leaves);
  }
  group.add(crown);
}

function addPineTree(group, x, z, scale = 1, color = 0x34754b) {
  addCylinder(
    group,
    x,
    0.72 * scale,
    z,
    0.13 * scale,
    0.23 * scale,
    1.45 * scale,
    0x75543a
  );
  for (let tier = 0; tier < 4; tier++) {
    const leaves = new THREE.Mesh(
      new THREE.ConeGeometry(
        (1.02 - tier * 0.16) * scale,
        (1.42 - tier * 0.12) * scale,
        9,
        2
      ),
      makeMaterial(tier % 2 ? color : 0x28653f, { flatShading: true })
    );
    leaves.position.set(
      x,
      (1.1 + tier * 0.52) * scale,
      z
    );
    leaves.castShadow = true;
    leaves.receiveShadow = true;
    group.add(leaves);
  }
}

function addRock(group, x, z, scale, color = 0x777c76) {
  const rock = new THREE.Mesh(
    new THREE.DodecahedronGeometry(scale, 0),
    makeMaterial(color, { flatShading: true, roughness: 1 })
  );
  rock.position.set(x, scale * 0.62, z);
  rock.scale.set(1.2, 0.82, 0.92);
  rock.rotation.set(
    0.14 + Math.sin(x) * 0.16,
    z * 0.18,
    Math.cos(z) * 0.12
  );
  rock.castShadow = true;
  rock.receiveShadow = true;
  group.add(rock);
  return rock;
}

function addTerrainHill(group, x, z, width, height, depth, color) {
  const hill = new THREE.Mesh(
    new THREE.SphereGeometry(1, 22, 14),
    makeMaterial(color, { roughness: 1 })
  );
  hill.position.set(x, height * 0.5 - 0.12, z);
  hill.scale.set(width, height, depth);
  hill.castShadow = true;
  hill.receiveShadow = true;
  group.add(hill);
  return hill;
}

function addFence(group, x, z, length, rotation = 0) {
  const fence = new THREE.Group();
  fence.position.set(x, 0, z);
  fence.rotation.y = rotation;
  group.add(fence);
  const postCount = Math.max(2, Math.floor(length / 0.72) + 1);
  for (let i = 0; i < postCount; i++) {
    const postX = -length / 2 + (length * i) / (postCount - 1);
    addBox(fence, postX, 0.47, 0, 0.13, 0.94, 0.15, 0x93633d);
    addBox(fence, postX, 0.94, 0, 0.19, 0.12, 0.2, 0xb17a4a);
  }
  addBox(fence, 0, 0.68, 0, length, 0.12, 0.1, 0xb17a4a);
  addBox(fence, 0, 0.34, 0, length, 0.11, 0.1, 0xb17a4a);
  return fence;
}

function addFlowers(group, x, z, color) {
  for (let i = 0; i < 7; i++) {
    const offsetX = Math.sin(i * 2.4) * 0.6;
    const offsetZ = Math.cos(i * 1.8) * 0.45;
    addSphere(group, x + offsetX, 0.24, z + offsetZ, 0.16, color);
    addSphere(group, x + offsetX, 0.35, z + offsetZ, 0.055, 0xffe7a0);
  }
}

function addStreetLamp(group, x, z, color = 0xffd58b, frame = 0x514b45) {
  const lamp = new THREE.Group();
  lamp.position.set(x, 0, z);
  group.add(lamp);
  addCylinder(lamp, 0, 1.42, 0, 0.055, 0.08, 2.84, frame);
  addBox(lamp, 0, 2.79, 0, 0.52, 0.13, 0.48, frame);
  addSphere(lamp, 0, 2.57, 0, 0.24, color, {
    emissive: color,
    emissiveIntensity: 0.8
  });
  addCylinder(lamp, 0, 2.34, 0, 0.2, 0.27, 0.08, frame);
  const glow = new THREE.PointLight(color, 0.65, 7);
  glow.position.set(0, 2.48, 0);
  lamp.add(glow);
  return lamp;
}

function addCookie(group, x, z, scale = 1, icing = 0xf3d7a0) {
  const cookie = new THREE.Group();
  cookie.position.set(x, 0, z);
  cookie.scale.setScalar(scale);
  group.add(cookie);
  addCylinder(cookie, 0, 0.13, 0, 0.52, 0.49, 0.22, 0xc88d50);
  addCylinder(cookie, 0, 0.245, 0, 0.42, 0.4, 0.035, icing);
  for (const [chipX, chipZ] of [
    [-0.22, -0.15], [0.1, -0.25], [0.25, 0.06],
    [-0.13, 0.2], [0.02, 0.04], [-0.32, 0.02]
  ]) {
    addSphere(cookie, chipX, 0.27, chipZ, 0.065, 0x69452f);
  }
  return cookie;
}

function addPumpkin(group, x, z, color = 0xe98f3a, scale = 1) {
  const pumpkin = addSphere(group, x, 0.4 * scale, z, 0.53 * scale, color);
  pumpkin.scale.set(1, 0.78, 1);
  for (let ridge = 0; ridge < 5; ridge++) {
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(0.37 * scale, 0.045 * scale, 7, 16),
      makeMaterial(color === 0xe98f3a ? 0xc97331 : 0xb77747)
    );
    rib.position.set(x, 0.39 * scale, z);
    rib.rotation.y = ridge * Math.PI / 5;
    rib.scale.set(1, 0.76, 1);
    group.add(rib);
  }
  addCylinder(group, x, 0.85 * scale, z, 0.07 * scale, 0.1 * scale, 0.24 * scale, 0x557b3e);
  return pumpkin;
}

function addHayBale(group, x, z, scale = 1) {
  const bale = addCylinder(
    group, x, 0.48 * scale, z, 0.54 * scale, 0.54 * scale, 1.02 * scale, 0xd2a957
  );
  bale.rotation.z = Math.PI / 2;
  addCylinder(group, x - 0.52 * scale, 0.48 * scale, z, 0.42 * scale, 0.42 * scale, 0.045 * scale, 0xe7c879);
  addCylinder(group, x + 0.52 * scale, 0.48 * scale, z, 0.42 * scale, 0.42 * scale, 0.045 * scale, 0xe7c879);
}

function addPortal(group, z, color) {
  const portal = new THREE.Group();
  portal.position.set(0, 1.8, z);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.05, 0.13, 14, 48),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.1,
      metalness: 0.35,
      roughness: 0.28
    })
  );
  portal.add(ring);

  const core = new THREE.Mesh(
    new THREE.CircleGeometry(0.88, 48),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide
    })
  );
  core.position.z = -0.02;
  portal.add(core);

  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI * 2 * i) / 6;
    addSphere(
      portal,
      Math.cos(angle) * 1.35,
      Math.sin(angle) * 1.35,
      0,
      0.09,
      0xffe8a5,
      { emissive: 0xf6ba4d, emissiveIntensity: 1.4 }
    );
  }

  group.add(portal);
  portal.userData.baseScale = 1;
  portal.userData.ring = ring;
  portal.userData.core = core;
  portalObjects.push(portal);
  return portal;
}

function addCharacterArm(character, side, sleeveColor, skinColor) {
  const arm = new THREE.Group();
  arm.position.set(side * 0.39, 1.57, 0);
  arm.rotation.z = side * 0.12;
  addCylinder(arm, 0, -0.25, 0, 0.12, 0.105, 0.48, sleeveColor);
  addSphere(arm, 0, -0.49, 0, 0.115, sleeveColor);
  addCylinder(arm, 0, -0.69, 0.015, 0.09, 0.075, 0.38, skinColor);
  addSphere(arm, 0, -0.91, 0.04, 0.12, skinColor);
  character.add(arm);
  return arm;
}

function addCharacterLeg(character, side, pantsColor, shoeColor) {
  const leg = new THREE.Group();
  leg.position.set(side * 0.17, 0.83, 0);
  addCylinder(leg, 0, -0.22, 0, 0.145, 0.12, 0.44, pantsColor);
  addSphere(leg, 0, -0.44, 0, 0.13, pantsColor);
  addCylinder(leg, 0, -0.62, 0, 0.11, 0.09, 0.34, pantsColor);
  addBox(leg, 0, -0.78, 0.08, 0.3, 0.17, 0.43, shoeColor);
  addBox(leg, 0, -0.82, 0.23, 0.27, 0.06, 0.1, 0xd2d6d0);
  character.add(leg);
  return leg;
}

function createChibiCharacter(role) {
  const palettes = [
    { coat: 0x427fc2, accent: 0xf3ead0, pants: 0x354b6d, hair: 0x473128, shoes: 0xf5f1e5 },
    { coat: 0x6a8051, accent: 0xd2a259, pants: 0x514232, hair: 0xd9d3c2, shoes: 0x75563c },
    { coat: 0x344f85, accent: 0xe8d49c, pants: 0x32364b, hair: 0x342721, shoes: 0x403f51 },
    { coat: 0xb4453e, accent: 0xe9b84f, pants: 0x33323c, hair: 0x30241e, shoes: 0x3b3030 }
  ];
  const palette = palettes[role];
  const character = new THREE.Group();
  const rig = {};

  addSphere(character, 0, 1.3, -0.1, 0.36, palette.accent);
  const tunic = new THREE.Mesh(
    new THREE.CylinderGeometry(0.29, 0.39, 0.78, 12),
    makeMaterial(palette.coat)
  );
  tunic.position.set(0, 1.24, 0);
  tunic.castShadow = true;
  character.add(tunic);
  rig.body = tunic;

  addCylinder(character, 0, 0.91, 0, 0.39, 0.34, 0.17, palette.accent);
  addBox(character, 0, 1.25, 0.292, 0.14, 0.62, 0.045, palette.accent);
  addBox(character, -0.13, 1.57, 0.18, 0.28, 0.13, 0.1, palette.accent);
  addBox(character, 0.13, 1.57, 0.18, 0.28, 0.13, 0.1, palette.accent);

  rig.leftLeg = addCharacterLeg(character, -1, palette.pants, palette.shoes);
  rig.rightLeg = addCharacterLeg(character, 1, palette.pants, palette.shoes);
  rig.leftArm = addCharacterArm(character, -1, palette.coat, 0xffd3ae);
  rig.rightArm = addCharacterArm(character, 1, palette.coat, 0xffd3ae);

  const head = new THREE.Group();
  head.position.set(0, 2.02, 0);
  character.add(head);
  rig.head = head;
  addSphere(head, 0, 0, 0, 0.47, 0xffd8b6);
  addSphere(head, -0.45, -0.02, 0, 0.13, 0xffd8b6);
  addSphere(head, 0.45, -0.02, 0, 0.13, 0xffd8b6);

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(
      0.49, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56
    ),
    makeMaterial(palette.hair)
  );
  hairCap.position.y = 0.08;
  hairCap.castShadow = true;
  head.add(hairCap);
  addSphere(head, -0.3, 0.09, -0.04, 0.22, palette.hair);
  addSphere(head, 0.3, 0.09, -0.04, 0.22, palette.hair);

  for (const side of [-1, 1]) {
    addSphere(head, side * 0.17, 0.015, 0.385, 0.095, 0xffffff);
    addSphere(head, side * 0.17, 0.015, 0.458, 0.053, 0x352820);
    addSphere(head, side * 0.185, 0.04, 0.499, 0.018, 0xffffff);
    addSphere(head, side * 0.27, -0.17, 0.365, 0.055, 0xf09b8e);
  }
  addSphere(head, 0, -0.12, 0.439, 0.04, 0xb66a61);

  if (role === 1) {
    addCylinder(head, 0, 0.42, 0, 0.34, 0.37, 0.09, 0xc9944f);
    addCylinder(head, 0, 0.61, 0, 0.26, 0.31, 0.34, 0xa9783f);
    addSphere(head, 0, -0.3, 0.28, 0.2, 0xe7e1d2);
    addSphere(head, 0, 0.47, 0, 0.07, 0xffdf9b);
  } else if (role === 2) {
    addSphere(head, 0, 0.43, -0.08, 0.2, palette.hair);
    for (const side of [-1, 1]) {
      const glasses = new THREE.Mesh(
        new THREE.TorusGeometry(0.125, 0.022, 8, 18),
        makeMaterial(0x4b443f, { metalness: 0.35 })
      );
      glasses.position.set(side * 0.17, 0.015, 0.46);
      head.add(glasses);
    }
    addBox(head, 0, 0.015, 0.46, 0.1, 0.035, 0.035, 0x4b443f);
    const book = new THREE.Group();
    book.position.set(-0.39, 0.98, 0.32);
    book.rotation.z = -0.18;
    addBox(book, 0, 0, 0, 0.38, 0.48, 0.12, 0x8d4f69);
    addBox(book, 0, 0, 0.075, 0.3, 0.39, 0.025, 0xf3dfad);
    character.add(book);
  } else if (role === 3) {
    addBox(head, 0, 0.23, 0.36, 0.87, 0.11, 0.16, 0xb9423d);
    addBox(head, -0.46, 0.19, 0.13, 0.42, 0.08, 0.13, 0xb9423d);
    addBox(head, 0.46, 0.19, 0.13, 0.42, 0.08, 0.13, 0xb9423d);
    addCylinder(head, 0, -0.31, 0.27, 0.14, 0.18, 0.24, 0x383034);
  } else {
    addBox(character, 0, 1.31, -0.34, 0.56, 0.62, 0.2, 0x765344);
    addBox(character, 0, 1.48, -0.45, 0.44, 0.23, 0.08, 0xb77a58);
  }

  rig.leftArm.userData.restZ = -0.12;
  rig.rightArm.userData.restZ = 0.12;
  character.userData.rig = rig;
  character.userData.role = role;
  return character;
}

function createOwlModel() {
  const owlGroup = new THREE.Group();
  const wings = [];
  addSphere(owlGroup, 0, 0.68, 0, 0.52, 0x916540);
  addSphere(owlGroup, 0, 0.78, 0.28, 0.4, 0xf0dfbc);
  addSphere(owlGroup, 0, 1.04, 0.04, 0.42, 0xa97c4f);
  addSphere(owlGroup, 0, 0.91, 0.34, 0.28, 0xfff0d1);

  for (const side of [-1, 1]) {
    addSphere(owlGroup, side * 0.18, 1.09, 0.39, 0.17, 0xffffff);
    addSphere(owlGroup, side * 0.18, 1.09, 0.52, 0.085, 0x342b24);
    addSphere(owlGroup, side * 0.2, 1.12, 0.58, 0.026, 0xffffff);
    addSphere(owlGroup, side * 0.26, 1.48, 0.04, 0.13, 0xa97c4f);
    const wing = new THREE.Group();
    wing.position.set(side * 0.43, 0.8, 0.04);
    const feather = addSphere(wing, side * 0.16, 0, 0, 0.27, 0x765238);
    feather.scale.set(0.72, 1.2, 0.55);
    owlGroup.add(wing);
    wings.push(wing);
    addCylinder(owlGroup, side * 0.19, 0.15, 0.1, 0.035, 0.045, 0.22, 0xe9aa45);
  }

  const beak = new THREE.Mesh(
    new THREE.ConeGeometry(0.1, 0.22, 6),
    makeMaterial(0xe9a33a)
  );
  beak.position.set(0, 0.91, 0.57);
  beak.rotation.x = Math.PI / 2;
  owlGroup.add(beak);
  addBox(owlGroup, 0, 1.55, 0, 0.82, 0.1, 0.72, 0x303139);
  addBox(owlGroup, 0, 1.64, 0, 0.34, 0.14, 0.36, 0x393a43);
  owlGroup.userData.wings = wings;
  owlGroup.visible = false;
  return owlGroup;
}

function getNPCDisplayName(index) {
  return language === 'en'
    ? ['Village Chief', 'Forest Scholar', 'Temple Guardian'][index]
    : npcData[index].name;
}

function updateNPCNameplates() {
  npcObjects.forEach(npc => {
    if (npc) drawNPCNameplate(npc);
  });
}

function drawNPCNameplate(npc) {
  const label = getNPCDisplayName(npc.userData.npcIndex);
  if (npc.userData.nameplate?.userData.label === label) return;

  let sprite = npc.userData.nameplate;
  if (!sprite) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 112;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false
    }));
    sprite.position.set(0, 3.18, 0);
    sprite.scale.set(3.8, 0.74, 1);
    sprite.frustumCulled = false;
    sprite.userData.canvas = canvas;
    sprite.userData.context = canvas.getContext('2d');
    npc.userData.nameplate = sprite;
    npc.add(sprite);
  }

  const canvas = sprite.userData.canvas;
  const context = sprite.userData.context;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#173729ed';
  context.fillRect(8, 8, canvas.width - 16, canvas.height - 16);
  context.strokeStyle = `#${new THREE.Color(npcData[npc.userData.npcIndex].color).getHexString()}`;
  context.lineWidth = 8;
  context.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  context.fillStyle = '#fff6d8';
  context.font = 'bold 45px "Noto Sans TC", sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(label, canvas.width / 2, canvas.height / 2, canvas.width - 40);
  sprite.material.map.needsUpdate = true;
  sprite.userData.label = label;
}

function updateNPCPatrol(npc, delta) {
  const patrol = npc.userData.patrol;
  if (npc.userData.stage === TOTAL_LEVELS) return false;
  if (!patrol || dialogOpen || transitioning || settingsOpen || !gameStarted) {
    return false;
  }
  if (patrol.wait > 0) {
    patrol.wait -= delta;
    return false;
  }

  const dx = patrol.targetX - npc.position.x;
  const dz = patrol.targetZ - npc.position.z;
  const distance = Math.hypot(dx, dz);
  if (distance < 0.2) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 1.5 + Math.random() * 4;
    patrol.targetX = patrol.centerX + Math.cos(angle) * radius;
    patrol.targetZ = patrol.centerZ + Math.sin(angle) * radius;
    patrol.wait = 0.65 + Math.random() * 1.25;
    return false;
  }

  const step = Math.min(distance, 1.15 * delta);
  npc.position.x += (dx / distance) * step;
  npc.position.z += (dz / distance) * step;
  npc.rotation.y = Math.atan2(dx, dz);
  return true;
}

function addNPC(group, stage, x, z) {
  const index = (stage - 1) % npcData.length;
  const npc = createChibiCharacter(index + 1);
  npc.position.set(x, 0, z);
  npc.userData.npcIndex = index;
  npc.userData.stage = stage;
  npc.userData.patrol = {
    centerX: x,
    centerZ: z,
    targetX: x,
    targetZ: z,
    wait: 0.8 + Math.random() * 0.8
  };
  group.add(npc);
  npcObjects[stage] = npc;

  const marker = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.32, 4),
    new THREE.MeshBasicMaterial({ color: npcData[index].color })
  );
  marker.position.set(0, 2.96, 0);
  marker.rotation.y = Math.PI / 4;
  npc.add(marker);
  drawNPCNameplate(npc);
}

function addVillageMap(group) {
  addTerrainHill(group, -13.8, -8.5, 3.2, 1.7, 4, 0x6a9b58);
  addTerrainHill(group, 13.8, -9.5, 3.4, 1.9, 4.1, 0x79a85e);
  addTerrainHill(group, -13.5, 4, 3.1, 1.35, 3.5, 0x6e9d58);
  addTerrainHill(group, 13.4, 4.5, 3.5, 1.55, 3.7, 0x639455);
  addVillageHouse(group, -6.5, -7.8, 1, {
    wall: 0xf2dfb5,
    roof: 0x2778ce,
    trim: 0x79523a
  });
  addGameShop(group, 6.5, -7.8);
  addVillageHall(group, 0, -16);
  addVillageHouse(group, -12.5, -18.7, 0.74, {
    wall: 0xf2e5c6,
    roof: 0x9b684e,
    trim: 0x76513c
  });
  addVillageHouse(group, 12.5, -18.7, 0.74, {
    wall: 0xe4d7b7,
    roof: 0x58907a,
    trim: 0x785844
  });
  addMarketStall(group, -4.8, 2.7, 0xd85f55);
  addMarketStall(group, 4.8, 2.7, 0x547eb4);

  [
    [-10, -12, 1.15], [10, -12, 1.15],
    [-10, -5.2, 1.05], [10, -5.2, 1.05],
    [-10.5, 1.4, 1.25], [10.5, 1.4, 1.25],
    [-7.8, 5.8, 0.9], [7.8, 5.8, 0.9]
  ].forEach(([x, z, scale], index) => {
    addTree(group, x, z, scale, index % 2 ? 0x579451 : 0x6ca76b);
  });

  addFence(group, -6.5, -5.7, 3.7, 0);
  addFence(group, -8.5, -7.7, 2.5, Math.PI / 2);
  addFence(group, 6.5, -5.7, 3.7, 0);
  addFence(group, 8.5, -7.7, 2.5, Math.PI / 2);

  for (let z = -10; z < 3; z += 3.2) {
    for (const x of [-3.05, 3.05]) {
      addSphere(group, x, 0.12, z, 0.12, 0xe8d7a7);
    }
  }

  for (const x of [-8.4, 8.4]) addStreetLamp(group, x, -2.2);
  for (const z of [-13.5, 4.2]) {
    addStreetLamp(group, -11.2, z, 0xffdf9b, 0x65513d);
    addStreetLamp(group, 11.2, z, 0xffdf9b, 0x65513d);
  }
  addFlowers(group, -3.5, -7.5, 0xff8a79);
  addFlowers(group, 3.5, -8.5, 0xffd769);
  addFlowers(group, -6.5, 1.5, 0xffa8ba);
  addFlowers(group, 6.5, 2, 0xffd769);
}

function addFantasyMap(group) {
  addVillageHouse(group, -7, -8, 0.82, {
    wall: 0xf5e0b4,
    roof: 0x23a8b4,
    trim: 0x715141
  });
  addGameShop(group, 7, -8);
  addVillageHall(group, 0, -16);
  addVillageHouse(group, -12.2, -18.5, 0.72, {
    wall: 0xe9cfa7,
    roof: 0xb95e54,
    trim: 0x79523a
  });
  addVillageHouse(group, 12.2, -18.5, 0.72, {
    wall: 0xd8dfbb,
    roof: 0x8364ae,
    trim: 0x70503a
  });
  const treeColors = [0xf2a84b, 0x9f6cbb, 0x69a9a3, 0xe4c64e];
  const trees = [
    [-10, -9], [-9, -2], [-11, 4], [10, -11], [11, -4], [9, 4],
    [-5, -13], [5, -14]
  ];
  trees.forEach(([x, z], index) => {
    addTree(group, x, z, 0.9 + (index % 3) * 0.14, treeColors[index % treeColors.length]);
  });
  for (const x of [-8.8, 8.8]) {
    addStreetLamp(group, x, -2.5, 0xf8da8a, 0x655083);
    addStreetLamp(group, x * 1.3, 5.2, 0xb9e7f3, 0x655083);
  }
  addRock(group, -4.8, -5.2, 0.72, 0x8d84a0);
  addRock(group, 4.8, -8.3, 0.8, 0x9187a1);
  addFlowers(group, -3.7, -6.5, 0xd886e4);
  addFlowers(group, 3.9, -10, 0xffc75e);

  for (let i = 0; i < 5; i++) {
    const x = i % 2 ? -4.4 : 4.4;
    const z = -12.5 + i * 1.7;
    addCylinder(group, x, 0.22, z, 0.22, 0.32, 0.44, 0x8c6d50);
    addSphere(group, x, 0.66, z, 0.25, treeColors[i % treeColors.length], {
      emissive: treeColors[i % treeColors.length],
      emissiveIntensity: 0.12
    });
  }
}

function addAlpineMap(group) {
  addVillageHouse(group, -6.2, -8, 0.98, {
    wall: 0xe6eff0,
    roof: 0x3989bd,
    trim: 0x6a4f48
  });
  addVillageHouse(group, 6.2, -8, 0.88, {
    wall: 0xf0e7d2,
    roof: 0x4b9bbd,
    trim: 0x79614d
  });
  addVillageHouse(group, -11.8, -18.5, 0.72, {
    wall: 0xf0ede0,
    roof: 0x3b789e,
    trim: 0x6a4f48
  });
  addVillageHouse(group, 11.8, -18.5, 0.72, {
    wall: 0xe8e0cf,
    roof: 0x5a8fa6,
    trim: 0x79614d
  });
  addMarketStall(group, -4.5, 3, 0x5598b5, 0xf5f1e7);
  addMarketStall(group, 4.5, 3, 0x4b819f, 0xe2eff0);
  addPineTree(group, -10, -11, 1.45, 0x3b7184);
  addPineTree(group, -10.5, -3, 1.2, 0x467d8a);
  addPineTree(group, -9.5, 5, 1.4, 0x3d7585);
  addPineTree(group, 10, -10, 1.5, 0x3c6b80);
  addPineTree(group, 10.3, -2, 1.25, 0x477e89);
  addPineTree(group, 9.2, 5, 1.38, 0x3d7185);
  addTerrainHill(group, -13, -9, 4.2, 2.5, 4.8, 0xe6f1ed);
  addTerrainHill(group, 13, -10, 4.3, 2.8, 4.9, 0xd5e7e5);
  addTerrainHill(group, -12.8, 3, 4.2, 2.1, 4.2, 0xe6f1ed);
  addTerrainHill(group, 13, 4, 4.5, 2.5, 4.3, 0xd7e8e6);
  addRock(group, -4.8, -8.5, 0.72, 0x91afb7);
  addRock(group, 4.8, -10.2, 0.8, 0xa8c4ca);
  addVillageHall(group, 0, -16);
  for (const x of [-8.4, 8.4]) {
    addStreetLamp(group, x, -2.3, 0xb9f2ff, 0x526875);
    addStreetLamp(group, x * 1.28, 4.2, 0xd2f5ff, 0x526875);
  }

  for (const [x, z] of [[-3.8, -5], [3.8, -8], [-5.2, 1], [5, 3]]) {
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.72, 0),
      makeMaterial(0x91e5f3, {
        emissive: 0x3aa9c6,
        emissiveIntensity: 0.38,
        metalness: 0.3,
        roughness: 0.3
      })
    );
    crystal.position.set(x, 0.86, z);
    crystal.scale.y = 1.75;
    crystal.castShadow = true;
    group.add(crystal);
  }
  addFlowers(group, -3, -11.5, 0xdaf7ff);
  addFlowers(group, 3, -13, 0xffffff);
}

function addFarmMap(group) {
  addVillageHouse(group, -7, -9, 1.06, {
    wall: 0xffe4bd,
    roof: 0xe7ba4e,
    trim: 0x78533a
  });
  addVillageHouse(group, 7, -12, 0.86, {
    wall: 0xf4e6bf,
    roof: 0xd69c42,
    trim: 0x76543a
  });
  addVillageHouse(group, -12, -18.3, 0.77, {
    wall: 0xf1dab3,
    roof: 0xb85443,
    trim: 0x76513b
  });
  addVillageHouse(group, 12, -18.3, 0.77, {
    wall: 0xe9d8b6,
    roof: 0x9b5744,
    trim: 0x76513b
  });
  addVillageHall(group, 0, -17);
  addFence(group, -7, -6.3, 4.1);
  addFence(group, 7, -9.3, 4.2);

  for (const side of [-1, 1]) {
    for (let row = 0; row < 4; row++) {
      const x = side * (4.1 + (row % 2) * 1.15);
      const z = -11 + row * 2.6;
      addBox(group, x, 0.12, z, 0.86, 0.2, 2.25, 0x926744);
      for (let plant = 0; plant < 5; plant++) {
        const plantZ = z - 0.82 + plant * 0.41;
        addCylinder(group, x, 0.38, plantZ, 0.035, 0.05, 0.42, 0x538448);
        addSphere(group, x - 0.1, 0.54, plantZ, 0.13, 0x7eb64c);
        addSphere(group, x + 0.11, 0.51, plantZ + 0.08, 0.11, 0xd0a83d);
      }
    }
  }

  for (const side of [-1, 1]) {
    for (let row = 0; row < 4; row++) {
      const x = side * 8.8;
      const z = -3.8 + row * 2.1;
      addBox(group, x, 0.12, z, 1.05, 0.2, 1.72, 0x997044);
      for (let plant = 0; plant < 3; plant++) {
        const plantZ = z - 0.45 + plant * 0.45;
        addCylinder(group, x, 0.72, plantZ, 0.045, 0.065, 1.15, 0x588744);
        addSphere(group, x - 0.18, 0.88, plantZ + 0.08, 0.2, 0x78a94c);
        addSphere(group, x + 0.19, 0.7, plantZ - 0.08, 0.16, 0xd5aa3b);
      }
    }
  }

  addPumpkin(group, -8.5, 3.9, 0xe98f3a, 1.05);
  addPumpkin(group, 8.5, 3.7, 0xe98f3a, 1.08);
  addPumpkin(group, -10.2, 1.9, 0xc77a43, 0.78);
  addPumpkin(group, 10.2, 1.8, 0xc77a43, 0.82);
  addHayBale(group, -10.8, -5.9, 0.9);
  addHayBale(group, 10.8, -6.1, 0.9);
  addVillageHouse(group, -12.2, -7.8, 0.62, {
    wall: 0xf0d9ad,
    roof: 0x99523e,
    trim: 0x714c36
  });
  addVillageHouse(group, 12.2, -7.8, 0.62, {
    wall: 0xead7af,
    roof: 0x9f6042,
    trim: 0x714c36
  });
  for (const x of [-10.8, 10.8]) {
    addStreetLamp(group, x, -1.5, 0xffe0a0, 0x65503b);
    addStreetLamp(group, x, 5.2, 0xffe0a0, 0x65503b);
  }

  const windmill = new THREE.Group();
  windmill.position.set(-9.8, 0, -14);
  group.add(windmill);
  addCylinder(windmill, 0, 1.35, 0, 0.55, 0.8, 2.7, 0xe4d0a6);
  const millRoof = new THREE.Mesh(
    new THREE.ConeGeometry(0.92, 0.9, 8),
    makeMaterial(0x9f633d)
  );
  millRoof.position.y = 3.1;
  millRoof.castShadow = true;
  windmill.add(millRoof);
  const sails = new THREE.Group();
  sails.position.set(0, 2.45, 0.58);
  addBox(sails, 0, 0, 0, 0.18, 3.2, 0.16, 0xf4e5c4);
  addBox(sails, 0, 0, 0.02, 3.2, 0.18, 0.16, 0xf4e5c4);
  addSphere(sails, 0, 0, 0.14, 0.2, 0x9f633d);
  windmill.add(sails);
  addFlowers(group, -3.2, -7, 0xff9a78);
  addFlowers(group, 3.2, -9, 0xffdc61);
}

function addNightVillageMap(group) {
  addVillageHouse(group, -6.7, -8, 1, {
    wall: 0x8a8295,
    roof: 0x584669,
    trim: 0x3c3540
  });
  addGameShop(group, 6.7, -8);
  addVillageHall(group, 0, -16);
  addVillageHouse(group, -12.4, -18.4, 0.74, {
    wall: 0x8d8897,
    roof: 0x574a68,
    trim: 0x3c3540
  });
  addVillageHouse(group, 12.4, -18.4, 0.74, {
    wall: 0x797c86,
    roof: 0x4d526b,
    trim: 0x3c3540
  });
  for (const [x, z] of [[-10, -11], [-10.5, -3], [-10, 5], [10, -12], [10.5, -3], [10, 5]]) {
    addTree(group, x, z, 1.15, 0x374b48);
  }

  for (const x of [-8.2, -3.4, 3.4, 8.2]) {
    addStreetLamp(group, x, -4.2, 0xffd179, 0x45404f);
  }
  for (const x of [-10.4, 10.4]) {
    addStreetLamp(group, x, 3.8, 0xffcf79, 0x45404f);
  }

  addSphere(group, 7, 8.2, -18, 1.15, 0xffe7b8, {
    emissive: 0xd8b76e,
    emissiveIntensity: 0.5
  });
  for (let i = 0; i < 18; i++) {
    const x = ((i * 13) % 27) - 13;
    const z = -17 + ((i * 7) % 10);
    addSphere(group, x, 5 + (i % 4) * 0.6, z, 0.045 + (i % 3) * 0.018, 0xffe8a1, {
      emissive: 0xffd65b,
      emissiveIntensity: 0.8
    });
  }
  addFlowers(group, -3, -10, 0xb393da);
  addFlowers(group, 3, -12, 0xffc777);
}

function addCandyCake(group, x, z, scale, colors) {
  const cake = new THREE.Group();
  cake.position.set(x, 0, z);
  cake.scale.setScalar(scale);
  group.add(cake);
  addCylinder(cake, 0, 0.15, 0, 1.38, 1.38, 0.18, 0xffe7f3);
  addCylinder(cake, 0, 0.48, 0, 0.96, 1.12, 0.56, colors.sponge);
  addCylinder(cake, 0, 0.78, 0, 1.08, 1.04, 0.16, colors.icing);
  addCylinder(cake, 0, 1.16, 0, 0.69, 0.81, 0.54, colors.sponge);
  const frosting = addSphere(cake, 0, 1.47, 0, 0.74, colors.icing);
  frosting.scale.y = 0.3;
  for (let sprinkle = 0; sprinkle < 9; sprinkle++) {
    const angle = (sprinkle / 9) * Math.PI * 2;
    const decoration = addBox(
      cake,
      Math.cos(angle) * 0.59,
      1.5 + (sprinkle % 2) * 0.025,
      Math.sin(angle) * 0.59,
      0.18,
      0.065,
      0.075,
      colors.sprinkles[sprinkle % colors.sprinkles.length]
    );
    decoration.rotation.y = -angle;
  }
  addSphere(cake, 0, 1.78, 0, 0.2, 0xd9476e, {
    emissive: 0x8f203d,
    emissiveIntensity: 0.14
  });
  addFlowers(group, x + 1.5 * scale, z + 0.8 * scale, colors.icing);
  return cake;
}

function addCupcake(group, x, z, color, scale = 1) {
  const cupcake = new THREE.Group();
  cupcake.position.set(x, 0, z);
  cupcake.scale.setScalar(scale);
  group.add(cupcake);
  addCylinder(cupcake, 0, 0.36, 0, 0.36, 0.43, 0.65, 0xd5a06f);
  addCylinder(cupcake, 0, 0.12, 0, 0.46, 0.42, 0.12, 0xf3d8b2);
  const icing = addSphere(cupcake, 0, 0.78, 0, 0.49, color);
  icing.scale.y = 0.84;
  addSphere(cupcake, 0, 1.14, 0, 0.13, 0xffe39a);
  for (let i = 0; i < 5; i++) {
    const sprinkle = addSphere(
      cupcake,
      Math.cos(i * 1.26) * 0.34,
      0.86 + (i % 2) * 0.13,
      Math.sin(i * 1.26) * 0.34,
      0.055,
      [0xffe992, 0x7ad8e8, 0xf56da4][i % 3]
    );
    sprinkle.scale.set(1, 0.55, 1);
  }
  return cupcake;
}

function addDonut(group, x, z, color, scale = 1) {
  const donut = new THREE.Group();
  donut.position.set(x, 0.65, z);
  donut.scale.setScalar(scale);
  group.add(donut);
  const base = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.23, 12, 32),
    makeMaterial(0xd99a5f)
  );
  base.rotation.x = Math.PI / 2;
  base.castShadow = true;
  donut.add(base);
  const icing = new THREE.Mesh(
    new THREE.TorusGeometry(0.6, 0.19, 12, 32),
    makeMaterial(color, { roughness: 0.48 })
  );
  icing.rotation.x = Math.PI / 2;
  icing.position.y = 0.13;
  icing.castShadow = true;
  donut.add(icing);
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2;
    addSphere(
      donut,
      Math.cos(angle) * 0.68,
      0.24 + (i % 2) * 0.025,
      Math.sin(angle) * 0.68,
      0.055,
      [0xffe790, 0x78d6eb, 0xff8db5][i % 3]
    );
  }
}

function addCandyCloud(group, x, y, z, scale = 1) {
  const cloud = new THREE.Group();
  cloud.position.set(x, y, z);
  cloud.scale.setScalar(scale);
  group.add(cloud);
  for (const [px, py, pz, radius] of [
    [-0.78, 0, 0, 0.65],
    [-0.32, 0.32, 0, 0.78],
    [0.3, 0.2, 0.02, 0.72],
    [0.78, -0.02, 0, 0.55]
  ]) {
    const puff = addSphere(cloud, px, py, pz, radius, 0xfff9ff);
    puff.scale.y = 0.72;
    puff.material.color.setHex(0xfff9ff);
  }
  cloud.userData.baseY = y;
  candyClouds.push(cloud);
  return cloud;
}

function addRainbow(group, x, y, z, scale = 1) {
  const rainbow = new THREE.Group();
  rainbow.position.set(x, y, z);
  rainbow.scale.setScalar(scale);
  group.add(rainbow);
  const colors = [0xf15d73, 0xffa75e, 0xffe36e, 0x7dd58b, 0x65bde9, 0x8176d8];
  colors.forEach((color, index) => {
    const radius = 4.1 - index * 0.34;
    const points = [];
    for (let i = 0; i <= 24; i++) {
      const angle = (i / 24) * Math.PI;
      points.push(new THREE.Vector3(
        Math.cos(angle) * radius,
        Math.sin(angle) * radius + 0.35,
        0
      ));
    }
    const arch = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(points),
        48,
        0.13,
        8,
        false
      ),
      makeMaterial(color, { roughness: 0.42, emissive: color, emissiveIntensity: 0.08 })
    );
    arch.castShadow = true;
    rainbow.add(arch);
  });
  addCandyCloud(rainbow, -3.9, 0.5, 0, 0.86);
  addCandyCloud(rainbow, 3.9, 0.5, 0, 0.86);
  return rainbow;
}

function addCandyMap(group) {
  for (const [x, z, color] of [
    [-6, -12, 0xd88bd3], [6, -14, 0x83c8ea], [-7, 0, 0xe9a466], [7, 2, 0x9fcf78]
  ]) {
    const castle = new THREE.Group();
    castle.position.set(x, 0, z);
    group.add(castle);
    addBox(castle, 0, 1.2, 0, 2.7, 2.3, 2.4, color);
    addBox(castle, 0, 2.43, 0, 2.95, 0.22, 2.65, 0xffd9ed);
    for (const side of [-1, 1]) {
      addCylinder(castle, side * 1.1, 2.05, 0.45, 0.36, 0.44, 1.9, 0xffe5a9);
      const turret = new THREE.Mesh(
        new THREE.ConeGeometry(0.52, 0.8, 8),
        makeMaterial(side < 0 ? 0xee87bd : 0x78c5df)
      );
      turret.position.set(side * 1.1, 3.38, 0.45);
      castle.add(turret);
    }
    addBox(castle, 0, 0.9, 1.24, 0.68, 1.7, 0.15, 0x594168);
  }

  for (const [x, z, color] of [
    [-10, -10, 0xed91bf], [-9, -2, 0xffc45d], [-10, 5, 0x84c8e6],
    [10, -11, 0x9c82d4], [10, -3, 0xf0a465], [9, 5, 0x81c98f]
  ]) {
    addCylinder(group, x, 1.05, z, 0.16, 0.24, 2.1, 0xf8d6ae);
    addSphere(group, x, 2.42, z, 0.78, color);
    addSphere(group, x, 2.42, z + 0.63, 0.12, 0xfff0d1);
  }

  addVillageHouse(group, -12.2, -18, 0.72, {
    wall: 0xffe6ce,
    roof: 0xec8fb9,
    trim: 0xb5698d
  });
  addVillageHouse(group, 12.2, -18, 0.72, {
    wall: 0xe4f3ef,
    roof: 0x76bbdc,
    trim: 0x6687a0
  });
  addMarketStall(group, -8.4, 2.6, 0xed7da9, 0xffeac7);
  addMarketStall(group, 8.4, 2.6, 0x79bde2, 0xfff0c8);
  addCandyCake(group, -9.7, -13.8, 1.08, {
    sponge: 0xe7ac72,
    icing: 0xf28db6,
    sprinkles: [0xffed77, 0x83d8ec, 0xfff5ed]
  });
  addCandyCake(group, 9.7, -14, 0.96, {
    sponge: 0xd89966,
    icing: 0x8c78d8,
    sprinkles: [0xffe47a, 0x80dce7, 0xfff4d8]
  });
  addCandyCake(group, -5.1, -20.4, 1.08, {
    sponge: 0xe8b16e,
    icing: 0x80d7e8,
    sprinkles: [0xffef82, 0xf58bb7, 0xfff5df]
  });
  addCandyCake(group, 5.1, -20.4, 1.08, {
    sponge: 0xdca071,
    icing: 0xf39a75,
    sprinkles: [0xffed7d, 0x8de2d3, 0xfff2de]
  });
  addCandyCake(group, -8.2, -24.2, 1.24, {
    sponge: 0xf0c07e,
    icing: 0xff8db8,
    sprinkles: [0xffef77, 0x8cdff0, 0xfff5df]
  });
  addCandyCake(group, 8.2, -24.2, 1.24, {
    sponge: 0xf0c07e,
    icing: 0x9e8be8,
    sprinkles: [0xffef77, 0x8cdff0, 0xfff5df]
  });
  addCupcake(group, -5.5, 4.3, 0xff9ac4, 1.05);
  addCupcake(group, -3.7, 5.2, 0x8ed9ed, 0.86);
  addCupcake(group, 5.3, 4.7, 0xb89ce9, 1.02);
  addCupcake(group, 3.5, 5.5, 0xffdc87, 0.82);
  addDonut(group, -7.1, -3.2, 0xf38ab6, 1.1);
  addDonut(group, 7.2, -4.3, 0x8b7ade, 0.98);
  addRainbow(group, 0, 0.1, -25.5, 1.22);
  addCandyCloud(group, -12, 5.6, -17, 1.3);
  addCandyCloud(group, 12, 6.3, -21, 1.45);
  addCandyCloud(group, 0, 8.5, -31, 1.05);
  for (const x of [-11.8, 11.8]) {
    addStreetLamp(group, x, -2.6, 0xffc9ec, 0x84618b);
    addStreetLamp(group, x * 0.92, 6.8, 0xffe49a, 0x84618b);
  }
  addCookie(group, -3.1, -3.3, 1.12, 0xffc8dc);
  addCookie(group, 3.1, -4.2, 1.05, 0xc8e9f4);
  addCookie(group, -2.7, 7.4, 0.92, 0xf3d7a0);
  addCookie(group, 2.9, 7.8, 0.9, 0xf3d7a0);

  for (let i = 0; i < 5; i++) {
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.8 + (i % 2) * 0.2, 0),
      makeMaterial([0x78d8ee, 0xf293c7, 0xb5e77a][i % 3], {
        emissive: [0x4bb6d3, 0xc75d9e, 0x78ad4b][i % 3],
        emissiveIntensity: 0.55,
        metalness: 0.18,
        roughness: 0.3
      })
    );
    crystal.position.set(i % 2 ? 4.7 : -4.7, 0.9, -5 + i * 2.4);
    crystal.scale.y = 1.65;
    crystal.castShadow = true;
    group.add(crystal);
  }
  addFlowers(group, -3.4, -7, 0xff87c8);
  addFlowers(group, 3.5, -9, 0x8edbf0);
}

function addPalmTree(group, x, z, scale = 1) {
  const palm = new THREE.Group();
  palm.position.set(x, 0, z);
  palm.scale.setScalar(scale);
  group.add(palm);
  const trunk = addCylinder(palm, 0, 1.65, 0, 0.22, 0.35, 3.3, 0x96633d);
  trunk.rotation.z = -0.08;
  for (let i = 0; i < 7; i++) {
    const frond = new THREE.Mesh(
      new THREE.SphereGeometry(0.72, 10, 7),
      makeMaterial(i % 2 ? 0x43a76a : 0x63bd72)
    );
    const angle = (i * Math.PI * 2) / 7;
    frond.position.set(Math.cos(angle) * 0.68, 3.2 + Math.sin(angle) * 0.28, Math.sin(angle) * 0.68);
    frond.scale.set(0.88, 0.14, 0.3);
    frond.rotation.y = -angle;
    palm.add(frond);
  }
  addSphere(palm, 0, 3.1, 0, 0.34, 0x5a9c55);
}

function addWaterTempleMap(group) {
  addTempleMap(group);
  addVillageHouse(group, -9.2, -13.8, 0.72, {
    wall: 0xd6eee0,
    roof: 0x47aeb3,
    trim: 0x567765
  });
  addVillageHouse(group, 9.2, -13.8, 0.72, {
    wall: 0xd5e9dc,
    roof: 0x398e9e,
    trim: 0x567765
  });
  addVillageHouse(group, -12.2, -19.2, 0.54, {
    wall: 0xd8eee0,
    roof: 0x4da9a8,
    trim: 0x567765
  });
  addVillageHouse(group, 12.2, -19.2, 0.54, {
    wall: 0xd2e8df,
    roof: 0x438d9c,
    trim: 0x567765
  });
  for (const x of [-10.5, 10.5]) {
    addPalmTree(group, x, -6.5, 1.05);
    addPalmTree(group, x * 0.88, 2.8, 0.86);
    addStreetLamp(group, x * 1.13, 4.1, 0xbaf8f0, 0x547b78);
    addStreetLamp(group, x * 1.13, -19.1, 0xbaf8f0, 0x547b78);
  }

  for (const x of [-5.8, 5.8]) {
    const water = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 0.07, 14),
      new THREE.MeshStandardMaterial({
        color: 0x52cfe0,
        transparent: true,
        opacity: 0.74,
        roughness: 0.24,
        metalness: 0.22
      })
    );
    water.position.set(x, 0.015, -7);
    water.receiveShadow = true;
    group.add(water);
    const waterfall = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 3.5, 0.16),
      makeMaterial(0x6ce4ee, {
        transparent: true,
        opacity: 0.68,
        emissive: 0x178a9a,
        emissiveIntensity: 0.32,
        roughness: 0.2
      })
    );
    waterfall.position.set(x, 1.78, -9.7);
    group.add(waterfall);
    addRock(group, x - 0.82, -9.5, 0.76, 0x687f74);
    addRock(group, x + 0.82, -9.2, 0.9, 0x748b7c);

    for (let bridge = 0; bridge < 3; bridge++) {
      const bridgeZ = -12 + bridge * 4.5;
      addBox(group, x, 0.16, bridgeZ, 2.15, 0.24, 1.1, 0xd9c294);
      for (const side of [-0.82, 0.82]) {
        addBox(group, x + side, 0.51, bridgeZ - 0.38, 0.12, 0.55, 0.12, 0x987c55);
        addBox(group, x + side, 0.51, bridgeZ + 0.38, 0.12, 0.55, 0.12, 0x987c55);
        addBox(group, x + side, 0.78, bridgeZ, 0.12, 0.12, 0.9, 0xb89a69);
      }
    }
  }
  addBox(group, 0, 0.05, -5.8, 2.1, 0.12, 8.5, 0x4ab9c9);
  addFlowers(group, -4, 1, 0xffd366);
  addFlowers(group, 4, -1, 0x85e6e2);
}

function addForestMap(group) {
  addVillageHouse(group, -7.8, -17.8, 0.74, {
    wall: 0x97714f,
    roof: 0x466c4f,
    trim: 0x66452f
  });
  addVillageHouse(group, 7.8, -17.8, 0.74, {
    wall: 0x8c704d,
    roof: 0x3c6448,
    trim: 0x66452f
  });
  addVillageHouse(group, -12.4, -18.8, 0.56, {
    wall: 0x9b8059,
    roof: 0x3f6247,
    trim: 0x634b35
  });
  addVillageHouse(group, 12.4, -18.8, 0.56, {
    wall: 0x9b8059,
    roof: 0x436b4a,
    trim: 0x634b35
  });
  addMarketStall(group, -5.2, 3.1, 0x527e56, 0xd9c39b);
  addMarketStall(group, 5.2, 3.1, 0x426b4d, 0xc7b48c);
  for (const x of [-12.1, 12.1]) {
    addStreetLamp(group, x, -4.7, 0xd7e89a, 0x4d6149);
    addStreetLamp(group, x, 6.2, 0xc7e6a2, 0x4d6149);
  }
  addTerrainHill(group, -13.2, -8.5, 4.2, 2.5, 4.5, 0x315f3e);
  addTerrainHill(group, 13.5, -9, 4.4, 2.7, 4.7, 0x3b6c44);
  addTerrainHill(group, -13.8, 2, 4.1, 2.2, 4.3, 0x376a43);
  addTerrainHill(group, 13.5, 3.5, 4.4, 2.35, 4.2, 0x315f40);
  addTerrainHill(group, -6.8, -15, 3.8, 2, 3.7, 0x416f47);
  addTerrainHill(group, 7.2, -15, 4, 2.2, 4.2, 0x356444);
  const treePositions = [
    [-10, -12], [-7.5, -10], [-11, -6], [-8.2, -2],
    [-11, 2.5], [-7.2, 6], [-4.7, -13], [4.7, -13],
    [7.5, -10], [10.8, -7], [8.2, -3], [11, 1.5], [7.5, 5.5]
  ];
  treePositions.forEach(([x, z], index) => {
    if (index % 3 === 1) {
      addPineTree(group, x, z, 0.9 + (index % 2) * 0.18);
    } else {
      const foliage = [0x347a4c, 0x438a55, 0x568d59, 0x758850][index % 4];
      addTree(group, x, z, 1.05 + (index % 3) * 0.12, foliage);
    }
  });

  const rockPositions = [
    [-5.4, -11.8], [5.3, -11.1], [-9.2, -8], [9.3, -5],
    [-5.4, -2], [5.6, 0.5], [-9, 4], [9, 5]
  ];
  rockPositions.forEach(([x, z], index) => {
    addRock(group, x, z, 0.52 + (index % 3) * 0.18, index % 2 ? 0x7b8984 : 0x65756d);
  });

  addPineTree(group, -4.8, -14.5, 1.55, 0x276846);
  addTree(group, 4.8, -14.7, 1.4, 0x568d59);
  const log = addCylinder(group, -4.6, 0.42, -5.8, 0.38, 0.38, 3.2, 0x795338);
  log.rotation.z = Math.PI / 2;
  log.rotation.y = 0.18;
  for (const x of [-2.1, 2.1]) {
    addBox(group, x, 1.45, -12.3, 0.2, 2.9, 0.24, 0x865a39);
    addBox(group, x, 3, -12.3, 0.38, 0.22, 0.4, 0xc28b50);
  }
  addBox(group, 0, 3.02, -12.3, 4.55, 0.25, 0.38, 0xb47843);
  addBox(group, 0, 2.5, -12.3, 3.4, 0.12, 0.2, 0x93603a);
  addBox(group, 0, 0.08, -12.5, 0.45, 0.16, 0.1, 0xffd07a, {
    emissive: 0x8f4e15,
    emissiveIntensity: 0.5
  });

  addFlowers(group, -3.2, -5.5, 0xe7a4e6);
  addFlowers(group, 3.1, -8, 0xffdd74);
  addFlowers(group, -5.2, 2.4, 0xffdb6f);
  addFlowers(group, 5.1, 4, 0xff8f81);
}

function addTempleMap(group) {
  addTerrainHill(group, -12.2, -10, 3.1, 1.4, 3.8, 0x626d74);
  addTerrainHill(group, 12.3, -10, 3.3, 1.7, 4, 0x737e83);
  addTerrainHill(group, -12, 3, 3.2, 1.3, 3.5, 0x67727a);
  addTerrainHill(group, 12.3, 3.5, 3.2, 1.45, 3.6, 0x626d74);
  const temple = new THREE.Group();
  temple.position.set(0, 0, -10.3);
  group.add(temple);
  addBox(temple, 0, 0.3, 0, 9, 0.6, 6.2, 0x777c87);
  addBox(temple, 0, 0.67, 0, 8.5, 0.18, 5.8, 0xd9c99f);

  addBox(temple, 0, 2.45, -0.5, 7.25, 3.35, 3.55, 0x8f8a9b);
  addBox(temple, 0, 2.35, 1.32, 2.16, 2.65, 0.22, 0x332f49);
  addBox(temple, 0, 2.22, 1.45, 1.55, 2.23, 0.14, 0x171d34);
  addBox(temple, 0, 3.45, 1.52, 1.82, 0.22, 0.16, 0xd5c18e);
  addBox(temple, 0, 1.03, 1.5, 2.85, 0.2, 0.9, 0xd3bf96);

  for (const x of [-3.2, -2.05, 2.05, 3.2]) {
    addCylinder(temple, x, 2.38, 1.45, 0.27, 0.36, 3.1, 0xd6c89f);
    addCylinder(temple, x, 0.83, 1.45, 0.52, 0.52, 0.23, 0xb6a47f);
    addCylinder(temple, x, 3.92, 1.45, 0.45, 0.4, 0.24, 0xe2d0a3);
    addCylinder(temple, x, 4.09, 1.45, 0.26, 0.26, 0.12, 0x65ddf5, {
      emissive: 0x28c8f6,
      emissiveIntensity: 1.8
    });
  }

  for (const x of [-1.85, 1.85]) {
    addBox(temple, x, 2.62, 1.36, 0.38, 1.75, 0.16, 0x68667b);
    addBox(temple, x, 2.62, 1.47, 0.09, 1.42, 0.06, 0x72dff0, {
      emissive: 0x2785a4,
      emissiveIntensity: 0.45
    });
    addSphere(temple, x, 3.58, 1.48, 0.12, 0xe6c779, {
      emissive: 0xd29239,
      emissiveIntensity: 0.3
    });
  }

  addBox(temple, 0, 4.13, -0.15, 8.3, 0.35, 4.6, 0x414153);
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(5.1, 1.4, 4),
    makeMaterial(0x39374b, { metalness: 0.18, roughness: 0.68 })
  );
  roof.position.set(0, 4.92, -0.15);
  roof.rotation.y = Math.PI / 4;
  roof.scale.z = 0.72;
  roof.castShadow = true;
  temple.add(roof);
  const upperRoof = new THREE.Mesh(
    new THREE.ConeGeometry(2.6, 0.78, 4),
    makeMaterial(0x4b465f, { metalness: 0.18, roughness: 0.64 })
  );
  upperRoof.position.set(0, 5.75, -0.15);
  upperRoof.rotation.y = Math.PI / 4;
  upperRoof.scale.z = 0.72;
  upperRoof.castShadow = true;
  temple.add(upperRoof);
  addCylinder(temple, 0, 6.15, -0.15, 0.09, 0.14, 0.42, 0xc8a85e);
  addSphere(temple, 0, 6.45, -0.15, 0.2, 0x6de5ff, {
    emissive: 0x2bbef3,
    emissiveIntensity: 1.7
  });

  for (let i = 0; i < 6; i++) {
    const width = 5.6 - i * 0.55;
    addBox(
      group,
      0,
      0.14 + i * 0.22,
      -4.5 - i * 0.58,
      width,
      0.25,
      0.65,
      i % 2 ? 0xb9ab92 : 0xd1c19d
    );
  }

  addTempleShrine(group, -8.1, -12.5, 0x68cfe0);
  addTempleShrine(group, 8.1, -12.5, 0xf0c86c);
  addTempleShrine(group, -11.2, -20.2, 0x89d9e3);
  addTempleShrine(group, 11.2, -20.2, 0xe8cc81);
  for (const x of [-8.2, 8.2]) {
    addStreetLamp(group, x, -1.4, 0x9eefff, 0x57576d);
    addStreetLamp(group, x * 1.35, 5.2, 0xffdc90, 0x57576d);
  }

  const portal = addPortal(group, -8.25, 0x55dcff);
  portal.position.y = 2.35;
  portal.userData.baseScale = 0.7;
  portal.scale.setScalar(0.7);
  addBox(group, 0, 0.55, -9.7, 2.6, 0.22, 0.62, 0x87734e);

  const light = new THREE.PointLight(0x67dfff, 3.2, 16);
  light.position.set(0, 3, -8.1);
  group.add(light);
  addFlowers(group, -6.4, -5, 0x89e8ff);
  addFlowers(group, 6.4, -5, 0xffd874);
  addRock(group, -5.4, -9.7, 0.58, 0x777c82);
  addRock(group, 5.4, -9.8, 0.58, 0x777c82);
}

function createAwardMedal() {
  const medal = new THREE.Group();
  addBox(medal, -0.13, 0.28, -0.05, 0.18, 0.62, 0.075, 0xd94e5b);
  addBox(medal, 0.13, 0.28, -0.05, 0.18, 0.62, 0.075, 0x4b83c5);
  const disk = addCylinder(medal, 0, 0, 0, 0.37, 0.37, 0.12, 0xffd56b, {
    metalness: 0.72,
    roughness: 0.22,
    emissive: 0xc47b16,
    emissiveIntensity: 0.25
  });
  disk.rotation.x = Math.PI / 2;
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.31, 0.035, 10, 32),
    makeMaterial(0xfff0b5, { metalness: 0.64, roughness: 0.24 })
  );
  rim.position.z = 0.07;
  medal.add(rim);
  const star = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    makeMaterial(0xfff4c4, { metalness: 0.45, roughness: 0.25 })
  );
  star.position.z = 0.09;
  medal.add(star);
  return medal;
}

function getPodiumSurfaceHeight(z) {
  if (z > -2.76) return z < -2 ? 0.64 : 0;
  if (z >= -6.58) {
    const progress = THREE.MathUtils.clamp((-z - 2.76) / 3.82, 0, 1);
    return 0.78 + progress * 0.76;
  }
  return 0.64;
}

function addPodiumMap(group) {
  addTerrainHill(group, -15, -12, 5.5, 2.5, 5.2, 0x64895d);
  addTerrainHill(group, 15, -12, 5.7, 2.8, 5.5, 0x6c925f);
  addPineTree(group, -11, -7, 1.7, 0x427747);
  addTree(group, 11, -7, 1.65, 0x5e9758);

  addBox(group, 0, 0.27, -10, 24, 0.54, 16, 0xd8c491);
  addBox(group, 0, 0.57, -10, 21.5, 0.14, 14, 0xf2e2bd);
  for (const x of [-9.3, 9.3]) {
    addBox(group, x, 2.25, -14.5, 0.8, 4.1, 0.8, 0xd5c18e);
    addCylinder(group, x, 4.36, -14.5, 0.68, 0.68, 0.28, 0xffdf8a, {
      emissive: 0xd39432,
      emissiveIntensity: 0.35
    });
    addSphere(group, x, 4.7, -14.5, 0.36, 0xffd76a, {
      emissive: 0xf0aa34,
      emissiveIntensity: 0.5
    });
  }

  for (let step = 0; step < 5; step++) {
    addBox(
      group,
      0,
      0.68 + step * 0.19,
      -3.15 - step * 0.76,
      12 - step * 0.7,
      0.2,
      0.78,
      step % 2 ? 0xc3ad7d : 0xe8d5a9
    );
  }

  const podiumXs = [-4.25, 0, 4.25];
  const podiumHeights = [1.45, 2.35, 1.85];
  const podiumColors = [0xb6784d, 0xd3a83e, 0x9b718f];
  podiumXs.forEach((x, index) => {
    const height = podiumHeights[index];
    const color = podiumColors[index];
    addBox(group, x, 0.8 + height / 2, -10, 3.25, height, 3.4, color, {
      metalness: 0.12,
      roughness: 0.48
    });
    addBox(group, x, 0.84 + height, -10, 3.55, 0.2, 3.65, 0xf3dfad, {
      metalness: 0.18
    });
    const trophyY = 1.02 + height;
    const trophy = new THREE.Group();
    trophy.position.set(x, 0, -10);
    group.add(trophy);
    addCylinder(trophy, 0, trophyY + 0.18, 0, 0.22, 0.3, 0.28, 0xc08a3d, {
      metalness: 0.62,
      roughness: 0.3
    });
    addCylinder(trophy, 0, trophyY + 0.63, 0, 0.32, 0.42, 0.72, 0xffd56b, {
      metalness: 0.7,
      roughness: 0.24,
      emissive: 0x95601c,
      emissiveIntensity: 0.2
    });
    for (const side of [-1, 1]) {
      const handle = new THREE.Mesh(
        new THREE.TorusGeometry(0.29, 0.075, 10, 20, Math.PI),
        makeMaterial(0xffdd83, { metalness: 0.65, roughness: 0.26 })
      );
      handle.position.set(side * 0.32, trophyY + 0.68, 0);
      handle.rotation.z = side < 0 ? Math.PI : 0;
      trophy.add(handle);
    }
    addSphere(trophy, 0, trophyY + 1.08, 0, 0.25, 0xffedaa, {
      emissive: 0xffc740,
      emissiveIntensity: 0.5
    });
    if (index === 1) awardTrophy = trophy;
  });

  awardMedal = createAwardMedal();
  awardMedal.position.set(0, 5.25, -7.7);
  awardMedal.visible = false;
  group.add(awardMedal);

  const crowdPositions = [
    [-4.8, -2.4], [-6.1, -3.6], [-4.5, -5], [-6.8, -5.8], [-4.5, -7.2],
    [4.8, -2.4], [6.1, -3.6], [4.5, -5], [6.8, -5.8], [4.5, -7.2]
  ];
  crowdPositions.forEach(([x, z], index) => {
    const spectator = createChibiCharacter((index % 3) + 1);
    spectator.scale.setScalar(index < 8 ? 0.82 : 0.76);
    spectator.position.set(x, getPodiumSurfaceHeight(z), z);
    spectator.rotation.y = Math.atan2(-x, -10 - z);
    spectator.userData.crowdPhase = index * 0.77;
    spectator.userData.baseY = spectator.position.y;
    group.add(spectator);
    podiumCrowd.push(spectator);
  });

  for (let index = 0; index < 20; index++) {
    const angle = (index / 20) * Math.PI * 2;
    const x = Math.cos(angle) * 6.3;
    const z = -10 + Math.sin(angle) * 5.2;
    if (Math.abs(x) < 4.4) continue;
    const leaf = addSphere(group, x, 1.15 + (index % 3) * 0.28, z, 0.24, index % 2 ? 0x538952 : 0x76a85e);
    leaf.scale.set(0.8, 1.3, 0.7);
  }

  const light = new THREE.PointLight(0xffd36d, 3.8, 34);
  light.position.set(0, 7, -9);
  group.add(light);
  for (let index = 0; index < 18; index++) {
    const colors = [0xffd56a, 0xf38ca4, 0x8dd9f0, 0xb9e77c];
    const confetti = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.12 + (index % 3) * 0.035, 0),
      makeMaterial(colors[index % colors.length], {
        emissive: colors[index % colors.length],
        emissiveIntensity: 0.18
      })
    );
    confetti.position.set(
      ((index * 17) % 24) - 12,
      3.5 + (index % 5) * 0.72,
      -15 + ((index * 11) % 12)
    );
    confetti.rotation.set(index * 0.23, index * 0.41, index * 0.17);
    group.add(confetti);
  }
}

function addTempleShrine(group, x, z, accent) {
  const shrine = new THREE.Group();
  shrine.position.set(x, 0, z);
  group.add(shrine);
  addBox(shrine, 0, 0.18, 0, 3.5, 0.36, 2.8, 0x9f947c);
  addBox(shrine, 0, 0.42, 0, 3.15, 0.14, 2.5, 0xe4d4ad);
  for (const sideX of [-1.15, 1.15]) {
    for (const sideZ of [-0.78, 0.78]) {
      addCylinder(shrine, sideX, 1.58, sideZ, 0.13, 0.19, 2.25, 0xe5d5b0);
      addCylinder(shrine, sideX, 2.78, sideZ, 0.26, 0.22, 0.18, accent);
    }
  }
  addBox(shrine, 0, 2.82, 0, 3.65, 0.2, 3.05, accent);
  addBox(shrine, 0, 3.03, 0, 3.25, 0.16, 2.7, 0xf0dfbc);
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(2.5, 1.15, 4),
    makeMaterial(0x4b4b61, { roughness: 0.68 })
  );
  roof.position.set(0, 3.62, 0);
  roof.rotation.y = Math.PI / 4;
  roof.scale.z = 0.78;
  roof.castShadow = true;
  shrine.add(roof);
  addSphere(shrine, 0, 4.26, 0, 0.18, accent, {
    emissive: accent,
    emissiveIntensity: 0.5
  });
  addBox(shrine, 0, 1.12, 1.32, 0.62, 1.3, 0.12, 0x44394b);
  addBox(shrine, 0, 0.52, 1.95, 1.3, 0.18, 0.8, 0xc8b68e);
  return shrine;
}

function addEntranceMap(group) {
  addTerrainHill(group, -13.5, -8, 3.4, 1.5, 3.8, 0x76a962);
  addTerrainHill(group, 13.5, -8, 3.6, 1.7, 4, 0x689b5b);
  addTree(group, -8.5, -5, 1.2, 0x609451);
  addTree(group, 8.5, -5, 1.2, 0x609451);
  addVillageHouse(group, -6.3, -10.3, 0.86, {
    wall: 0xffe7c1,
    roof: 0x3786c4,
    trim: 0x79523a
  });
  addGameShop(group, 6.3, -10.3);
  for (const x of [-3.2, 3.2]) {
    addBox(group, x, 1.55, -7.5, 0.72, 3.1, 0.72, 0xd6ba82);
    addBox(group, x, 3.18, -7.5, 1.05, 0.32, 1.05, 0x9f7249);
    addCylinder(group, x, 3.38, -7.5, 0.24, 0.28, 0.15, 0x6f9b7b);
  }
  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(3.05, 0.28, 12, 48, Math.PI),
    makeMaterial(0xc89a5d, { metalness: 0.3 })
  );
  arch.position.set(0, 2.82, -7.5);
  group.add(arch);
  addPortal(group, -7.45, 0x64dbff);
}

function makeMap(stage) {
  const level = stage === 0
    ? levelData[0]
    : stage <= TOTAL_LEVELS
      ? levelData[stage - 1]
      : medalWorldData;
  const group = new THREE.Group();
  group.name = sceneNames[stage];
  group.visible = false;
  scene.add(group);
  mapGroups[stage] = group;
  addBackground(group, level.ground, level.theme, stage);

  if (stage === 0) {
    addEntranceMap(group);
  } else if (stage === MEDAL_STAGE) {
    addPodiumMap(group);
  } else {
    switch (level.theme) {
      case 'village':
        addVillageMap(group);
        break;
      case 'fantasy':
        addFantasyMap(group);
        break;
      case 'alpine':
        addAlpineMap(group);
        break;
      case 'farm':
        addFarmMap(group);
        break;
      case 'night':
        addNightVillageMap(group);
        break;
      case 'candy':
        addCandyMap(group);
        break;
      case 'water-temple':
        addWaterTempleMap(group);
        break;
      case 'forest':
        addForestMap(group);
        break;
      case 'temple':
        addTempleMap(group);
        break;
      default:
        throw new Error(`未知的關卡主題：${level.theme}`);
    }

    if (stage <= TOTAL_LEVELS) {
      addNPC(group, stage, 0, -2.7);
      if (stage < TOTAL_LEVELS) {
        addPortal(group, -12.2, level.portal);
      }
    }
  }
}

function createWorld() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xb9d9ee);
  scene.fog = new THREE.Fog(0xcde1d5, 170, 480);

  camera = new THREE.PerspectiveCamera(
    45,
    container.clientWidth / container.clientHeight,
    0.1,
    650
  );
  camera.position.set(0, 10, 15);
  camera.lookAt(0, 1, -2);

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  container.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x58734b, 2.2));
  const sun = new THREE.DirectionalLight(0xfff0d1, 2.4);
  sun.position.set(-8, 16, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -20;
  sun.shadow.camera.right = 20;
  sun.shadow.camera.top = 20;
  sun.shadow.camera.bottom = -20;
  sun.shadow.camera.far = 60;
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun);

  for (let stage = 0; stage <= MEDAL_STAGE; stage++) {
    makeMap(stage);
  }

  player = createChibiCharacter(0);
  player.position.set(0, 0, 5);
  player.rotation.y = Math.PI;
  player.visible = false;
  scene.add(player);

  owl = createOwlModel();
  owl.position.set(0, 2, 0);
  scene.add(owl);

  mapGroups[0].visible = true;
  window.addEventListener('resize', resizeGame);
  animate();
}

function resizeGame() {
  if (!camera || !renderer) return;
  const width = container.clientWidth;
  const height = container.clientHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
}

function animate() {
  requestAnimationFrame(animate);
  if (!renderer) return;

  const delta = Math.min(clock.getDelta(), 0.05);
  const time = performance.now() * 0.001;
  updateMedalCeremony(delta);
  const canMove = gameStarted && !gameEnded && !transitioning && !settingsOpen &&
    (!dialogOpen || answered) &&
    !(currentStage === MEDAL_STAGE && medalCeremonyStarted);

  if (canMove) {
    movePlayer(delta);
    checkNPC();
  } else if (player) {
    player.userData.walking = false;
  }
  updateGuidance();

  if (player) {
    const moving = canMove && player.userData.walking;
    const stride = moving ? Math.sin(time * 10.5) : 0;
    const surfaceHeight = currentStage === MEDAL_STAGE
      ? getPodiumSurfaceHeight(player.position.z)
      : 0;
    player.position.y = surfaceHeight + (
      moving ? Math.abs(stride) * 0.055 : Math.sin(time * 2.1) * 0.025
    );
    const rig = player.userData.rig;
    rig.leftArm.rotation.x = -stride * 0.55;
    rig.rightArm.rotation.x = stride * 0.55;
    rig.leftLeg.rotation.x = stride * 0.58;
    rig.rightLeg.rotation.x = -stride * 0.58;
    rig.leftArm.rotation.z = rig.leftArm.userData.restZ;
    rig.rightArm.rotation.z = rig.rightArm.userData.restZ;
    rig.body.scale.y = moving ? 1 + Math.abs(stride) * 0.025 : 1;
    rig.head.rotation.z = moving ? Math.sin(time * 5.25) * 0.025 : 0;
    if (currentStage === MEDAL_STAGE && medalCeremonyStarted) {
      const walkProgress = THREE.MathUtils.clamp(medalCeremonyElapsed / 1.45, 0, 1);
      if (walkProgress < 1) {
        const stridePhase = Math.sin(time * 10.5);
        rig.leftArm.rotation.x = -stridePhase * 0.55;
        rig.rightArm.rotation.x = stridePhase * 0.55;
        rig.leftLeg.rotation.x = stridePhase * 0.58;
        rig.rightLeg.rotation.x = -stridePhase * 0.58;
      } else if (medalCeremonyElapsed < 4.1) {
        rig.leftArm.rotation.x = -1.45 + Math.sin(time * 7) * 0.24;
        rig.rightArm.rotation.x = -0.75;
        rig.leftArm.rotation.z = 0.38;
        rig.rightArm.rotation.z = rig.rightArm.userData.restZ;
      } else {
        rig.leftArm.rotation.x = -2.35 + Math.sin(time * 7) * 0.13;
        rig.rightArm.rotation.x = -1.35 + Math.sin(time * 5) * 0.08;
        rig.leftArm.rotation.z = 0.5;
        rig.rightArm.rotation.z = -0.22;
        rig.body.scale.y = 1 + Math.sin(time * 8) * 0.025;
      }
    }

    const ceremonyView = currentStage === MEDAL_STAGE && medalCeremonyStarted;
    cameraFollowTarget.set(
      player.position.x,
      player.position.y + (ceremonyView ? 9.2 : 6.8),
      player.position.z + (ceremonyView ? 16 : 9.5)
    );
    camera.position.lerp(
      cameraFollowTarget,
      1 - Math.exp(-(transitioning ? 3 : ceremonyView ? 4 : 8) * delta)
    );
    cameraLookTarget.set(
      player.position.x,
      player.position.y + 1.15,
      player.position.z - (ceremonyView ? 3.4 : 2.6)
    );
    camera.lookAt(cameraLookTarget);
  }

  npcObjects.forEach((npc, index) => {
    if (!npc || !npc.visible) return;
    const idle = Math.sin(time * 2 + index * 1.7);
    const rig = npc.userData.rig;
    const interacting = npc.userData.npcIndex === activeNPC && dialogOpen;
    const walking = updateNPCPatrol(npc, delta);
    const stride = walking ? Math.sin(time * 8 + index) : 0;
    npc.position.y = idle * 0.025;
    rig.leftArm.rotation.x = interacting
      ? -0.8 + Math.sin(time * 5) * 0.18
      : -stride * 0.48 + Math.sin(time * 1.5 + index) * 0.025;
    rig.rightArm.rotation.x = interacting
      ? Math.sin(time * 5) * 0.12
      : stride * 0.48 + Math.sin(time * 1.5 + index + 1) * 0.025;
    rig.leftLeg.rotation.x = stride * 0.52;
    rig.rightLeg.rotation.x = -stride * 0.52;
    rig.body.scale.y = 1 + Math.sin(time * 2 + index) * 0.012;
    rig.head.rotation.z = Math.sin(time * 1.4 + index) * 0.018;
  });

  podiumCrowd.forEach(spectator => {
    const phase = spectator.userData.crowdPhase;
    const rig = spectator.userData.rig;
    if (medalCeremonyStarted) {
      const clap = (Math.sin(time * 12 + phase) + 1) * 0.5;
      spectator.position.y =
        spectator.userData.baseY + Math.max(0, Math.sin(time * 6 + phase)) * 0.15;
      rig.leftArm.rotation.x = -1.75 - clap * 0.6;
      rig.rightArm.rotation.x = -1.75 - clap * 0.6;
      rig.leftArm.rotation.z = 0.68;
      rig.rightArm.rotation.z = -0.68;
      rig.head.rotation.z = Math.sin(time * 5 + phase) * 0.04;
    } else {
      spectator.position.y =
        spectator.userData.baseY + Math.sin(time * 1.8 + phase) * 0.025;
    }
  });

  candyClouds.forEach((cloud, index) => {
    cloud.position.y =
      cloud.userData.baseY + Math.sin(time * 0.7 + index * 1.9) * 0.18;
  });

  if (owl && owl.visible && player) {
    owl.position.set(
      player.position.x + 1.05,
      player.position.y + 1.9 + Math.sin(time * 3) * 0.12,
      player.position.z
    );
    owl.rotation.y = Math.sin(time * 1.4) * 0.12;
    owl.userData.wings.forEach((wing, index) => {
      wing.rotation.z = (index ? -1 : 1) * Math.sin(time * 10) * 0.28;
    });
  }

  portalObjects.forEach((portal, index) => {
    if (!portal.visible || !portal.parent.visible) return;
    portal.userData.ring.rotation.z = Math.sin(time * 0.7 + index) * 0.12;
    portal.scale.y =
      portal.userData.baseScale * (1 + Math.sin(time * 2.2 + index) * 0.035);
    portal.userData.core.material.opacity =
      0.16 + (Math.sin(time * 2.5 + index) + 1) * 0.06;
  });

  updateParticles();
  renderer.render(scene, camera);
}

function movePlayer(delta) {
  player.userData.walking = false;
  let dx = 0;
  let dz = 0;
  if (keys.ArrowUp || keys.w || keys.W) dz -= 1;
  if (keys.ArrowDown || keys.s || keys.S) dz += 1;
  if (keys.ArrowLeft || keys.a || keys.A) dx -= 1;
  if (keys.ArrowRight || keys.d || keys.D) dx += 1;
  if (!dx && !dz) return;

  const length = Math.hypot(dx, dz);
  const previousX = player.position.x;
  const previousZ = player.position.z;
  player.position.x += (dx / length) * playerSpeed * delta;
  player.position.z += (dz / length) * playerSpeed * delta;
  player.rotation.y = Math.atan2(dx, dz);
  player.userData.walking =
    player.position.x !== previousX || player.position.z !== previousZ;
}

function updateSceneLabel() {
  const name = getStageName(currentStage);
  document.getElementById('scene-label').textContent = currentStage === 0
    ? name
    : language === 'en'
      ? `World ${currentStage} · ${name}`
      : `世界 ${currentStage}｜${name}`;
}

function getStageName(stage) {
  if (language !== 'en') return sceneNames[stage];
  return [
    'Knowledge Island Entrance',
    'Knowledge Village',
    'Fantasy Valley',
    'Snowpeak Trail',
    'Sunny Farm',
    'Moonlit Village',
    'Candy Isles',
    'Emerald Water Palace',
    'Wisdom Forest',
    'Knowledge Temple',
    'Medal Podium'
  ][stage];
}

function getText(key) {
  return gameText[language][key];
}

function checkNPC() {
  if (
    dialogOpen ||
    currentQuestion ||
    currentStage < 1 ||
    questionCount >= TOTAL_QUESTIONS
  ) return;
  const npc = npcObjects[currentStage];
  if (!npc) return;

  if (player.position.distanceTo(npc.position) < 2.25) {
    startNPCQuestions(npc.userData.npcIndex);
  }
}

function startNPCQuestions(npcIndex) {
  if (dialogOpen || currentQuestion || gameEnded || transitioning) return;
  const question = selectedWorldQuestions[questionCount];
  if (!question) {
    throw new Error(`世界 ${currentStage} 缺少第 ${questionCount + 1} 題。`);
  }
  if (askedQuestionIds.has(question.id)) {
    throw new Error(`題目 ${question.id} 在同一個世界中重複使用。`);
  }
  if (npcIndex < 0 || npcIndex >= npcData.length) {
    throw new Error(`無效的提問者索引：${npcIndex}`);
  }

  activeNPC = npcIndex;
  showQuestion(question);
}

function showQuestion(question) {
  currentQuestion = question;
  answered = false;
  dialogOpen = true;
  owl.visible = false;

  document.getElementById('npc-name').textContent =
    language === 'en'
      ? ['Village Guide', 'Forest Scholar', 'Temple Guardian'][activeNPC]
      : npcData[activeNPC].name;
  document.getElementById('question-text').textContent = question.q;
  document.getElementById('hint-text').textContent = '';
  document.getElementById('feedback').textContent = '';
  document.getElementById('feedback').className = '';
  document.getElementById('hint-button').classList.remove('hidden');
  document.getElementById('next-button').classList.add('hidden');

  const buttons = document.getElementById('answer-buttons');
  buttons.innerHTML = '';
  question.a.forEach((answer, index) => {
    const button = document.createElement('button');
    button.textContent = `${String.fromCharCode(65 + index)}. ${answer}`;
    button.addEventListener('click', () => chooseAnswer(index));
    buttons.appendChild(button);
  });

  document.getElementById('dialog-panel').classList.remove('hidden');
}

function playSound(kind) {
  const sound = answerSounds[kind];
  sound.currentTime = 0;
  sound.play().catch(error => {
    console.warn(`${kind} 音效無法播放：`, error);
    playTone(kind === 'correct' ? 660 : 220, 0.22);
  });
}

function hasUnlockedMedal() {
  return completedWorlds.size === TOTAL_LEVELS;
}

function getStarsForScore(value) {
  if (value >= 100) return 3;
  if (value >= 60) return 2;
  return value > 0 ? 1 : 0;
}

function formatStars(count) {
  return '★'.repeat(count) + '☆'.repeat(3 - count);
}

function saveWorldResult(stage) {
  if (stage < 1 || stage > TOTAL_LEVELS) {
    throw new Error(`無法儲存非挑戰世界的紀錄：${stage}`);
  }
  const stars = getStarsForScore(score);
  completedWorlds.add(stage);
  worldStars[stage - 1] = Math.max(worldStars[stage - 1], stars);
  localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({
    completed: [...completedWorlds].sort((a, b) => a - b),
    stars: worldStars
  }));
  return stars;
}

function populateWorldMenu() {
  const list = document.getElementById('world-list');
  list.replaceChildren();
  const worldProgress = getText('worldProgress')
    .replace('{done}', completedWorlds.size)
    .replace('{total}', TOTAL_LEVELS);
  document.getElementById('world-progress').textContent = worldProgress;

  for (let stage = 1; stage <= MEDAL_STAGE; stage++) {
    const isPodium = stage === MEDAL_STAGE;
    const level = isPodium ? medalWorldData : levelData[stage - 1];
    const isUnlocked = !isPodium || hasUnlockedMedal();
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'world-choice';
    button.disabled = !isUnlocked;
    button.classList.toggle('world-choice-locked', !isUnlocked);
    button.style.setProperty(
      '--world-accent',
      `#${level.portal.toString(16).padStart(6, '0')}`
    );
    button.setAttribute('aria-label', getStageName(stage));

    const name = document.createElement('span');
    name.className = 'world-choice-name';
    name.textContent = getStageName(stage);
    const stars = document.createElement('span');
    stars.className = 'world-choice-stars';
    stars.textContent = isPodium
      ? isUnlocked ? '🏅' : '🔒'
      : formatStars(worldStars[stage - 1]);
    const detail = document.createElement('span');
    detail.className = 'world-choice-detail';
    if (isPodium) {
      detail.textContent = isUnlocked
        ? getText('medalUnlocked')
        : getText('medalLocked');
    } else if (completedWorlds.has(stage)) {
      detail.textContent = `${getText('starsLabel')}${formatStars(worldStars[stage - 1])}`;
    } else {
      detail.textContent = language === 'en'
        ? '5 random questions · explore freely'
        : '五道隨機題目・自由探索';
    }
    button.append(name, stars, detail);
    button.addEventListener('click', () => {
      if (isPodium) enterMedalPodium();
      else startWorld(stage);
    });
    list.appendChild(button);
  }
}

function applyLanguage() {
  const strings = gameText[language];
  const english = language === 'en';
  document.documentElement.lang = language;
  document.getElementById('settings-button').textContent =
    `⚙ ${strings.settings}`;
  document.getElementById('start-button').textContent = strings.start;
  document.getElementById('restart-button').textContent = strings.restart;
  document.getElementById('world-menu-button').textContent =
    `🌍 ${strings.worldMenu}`;
  document.getElementById('world-menu-title').textContent = strings.worldMenuTitle;
  document.getElementById('world-menu-copy').textContent = strings.worldMenuCopy;
  document.getElementById('world-menu-home').textContent = strings.home;
  document.getElementById('result-home-button').textContent = strings.home;
  document.getElementById('result-world-menu-button').textContent =
    strings.resultWorldMenu;
  document.getElementById('reset-progress-button').textContent = strings.resetProgress;
  document.getElementById('result-stars').setAttribute(
    'aria-label',
    english ? 'Stars earned in this world' : '本次獲得的星星'
  );
  document.getElementById('settings-title').textContent = strings.settings;
  document.getElementById('volume-label').textContent = strings.volume;
  document.getElementById('language-label').textContent = strings.language;
  document.getElementById('exit-button').textContent = strings.exit;
  document.getElementById('close-settings-button').textContent = strings.close;
  document.getElementById('footer-instruction').textContent = strings.instruction;
  document.querySelector('.instructions').textContent = english
    ? 'Computer: Move with WASD or arrow keys and approach a guide to answer. Press E to open world select. Mobile: Use the directional buttons and tap World Select to change worlds.'
    : '電腦：WASD／方向鍵移動，靠近提問者即可答題，按 E 開啟世界選單。手機：使用下方方向按鈕移動，點擊上方世界選單自由換世界。';
  document.getElementById('intro-copy').textContent = english
    ? 'Choose any of nine unique worlds and answer five questions in each standalone challenge!'
    : '選擇九個世界中的任一世界，每個世界獨立挑戰五題！';
  const footer = document.querySelectorAll('footer span');
  footer[0].textContent = english ? 'Move with WASD / arrow keys' : 'WASD／方向鍵移動';
  footer[1].textContent = english ? 'Five questions in each world' : '每個世界獨立五題';
  document.getElementById('hint-button').textContent =
    language === 'en' ? '🦉 Ask the wise owl for a hint' : '🦉 請智慧貓頭鷹提示';
  document.getElementById('next-button').textContent =
    language === 'en' ? 'Continue' : '繼續冒險';
  document.getElementById('volume-control').value = String(gameVolume);
  document.getElementById('language-control').value = language;
  document.querySelector('#language-control option[value="zh-Hant"]').textContent =
    english ? 'Traditional Chinese' : '繁體中文';
  updateNPCNameplates();
  populateWorldMenu();
  updateStatus();
  updateSceneLabel();
  updateGuidance();
}

function openSettings() {
  settingsOpen = true;
  clearKeys();
  document.getElementById('settings-panel').classList.remove('hidden');
}

function closeSettings() {
  settingsOpen = false;
  document.getElementById('settings-panel').classList.add('hidden');
}

function updateGameVolume(value) {
  gameVolume = Number(value);
  answerSounds.correct.volume = gameVolume;
  answerSounds.wrong.volume = gameVolume;
  ambience.volume = gameVolume * 0.55;
  localStorage.setItem('knowledge-island-volume', String(gameVolume));
}

function resetWorldProgress() {
  if (!window.confirm(getText('resetProgressConfirm'))) return;
  completedWorlds.clear();
  worldStars.fill(0);
  localStorage.removeItem(PROGRESS_STORAGE_KEY);
  populateWorldMenu();
  window.alert(getText('resetProgressDone'));
  if (currentStage === MEDAL_STAGE) showWorldMenu();
}

function resetRunState() {
  closeSettings();
  transitionSequence++;
  ambience.pause();
  ambience.currentTime = 0;
  currentStage = 0;
  currentQuestion = null;
  selectedWorldQuestions = [];
  questionCount = 0;
  correctAnswerCount = 0;
  score = 0;
  activeNPC = -1;
  answered = false;
  dialogOpen = false;
  gameStarted = false;
  gameEnded = false;
  medalCeremonyStarted = false;
  medalCeremonyComplete = false;
  medalCeremonyElapsed = 0;
  if (awardMedal) {
    awardMedal.visible = false;
    awardMedal.position.set(0, 5.25, -7.7);
    awardMedal.rotation.set(0, 0, 0);
  }
  if (awardTrophy) {
    awardTrophy.visible = true;
    awardTrophy.position.set(0, 0, -10);
    awardTrophy.rotation.set(0, 0, 0);
    awardTrophy.scale.setScalar(1);
  }
  transitioning = false;
  askedQuestionIds.clear();
  clearKeys();
  mapGroups.forEach((group, index) => {
    group.visible = index === 0;
  });
  npcObjects.forEach(npc => {
    if (npc) npc.visible = false;
  });
  player.userData.walking = false;
  player.position.set(0, 0, 5);
  player.rotation.y = Math.PI;
  player.visible = false;
  owl.visible = false;
  updateStatus();
  updateSceneLabel();
  document.getElementById('game-screen').classList.add('menu-open');
  document.getElementById('dialog-panel').classList.add('hidden');
  document.getElementById('result-panel').classList.add('hidden');
  document.getElementById('world-menu-button').classList.add('hidden');
  document.getElementById('transition-overlay').classList.remove('fade-out');
  scene.background.setHex(0xb9d9ee);
  scene.fog.color.setHex(0xcde1d5);
  camera.position.set(0, 10, 15);
  camera.lookAt(0, 1, -2);
  updateGuidance();
}

function showWorldMenu() {
  if (!questionsLoaded) {
    alert('題庫還在載入中，或載入失敗，請稍後再試。');
    return;
  }
  resetRunState();
  populateWorldMenu();
  document.getElementById('welcome-panel').classList.add('hidden');
  document.getElementById('world-menu-panel').classList.remove('hidden');
}

function exitToTitle() {
  resetRunState();
  document.getElementById('world-menu-panel').classList.add('hidden');
  document.getElementById('welcome-panel').classList.remove('hidden');
}

function chooseAnswer(index) {
  if (answered || !currentQuestion) return;

  answered = true;
  const correct = index === currentQuestion.correct;
  const feedback = document.getElementById('feedback');
  const buttons = [...document.querySelectorAll('#answer-buttons button')];
  buttons.forEach((button, buttonIndex) => {
    button.disabled = true;
    if (buttonIndex === currentQuestion.correct) {
      button.classList.add('answer-correct');
    } else if (buttonIndex === index) {
      button.classList.add('answer-wrong');
    }
  });

  if (correct) {
    correctAnswerCount++;
    score = Math.round((correctAnswerCount * 100) / TOTAL_QUESTIONS);
    feedback.textContent = language === 'en'
      ? `🎉 Correct! ${currentQuestion.explain}`
      : `🎉 答對了！${currentQuestion.explain}`;
    feedback.className = 'feedback-correct';
    playSound('correct');
    createBurst(player.position, 0xffd24b);
  } else {
    feedback.textContent = language === 'en'
      ? `💡 Try again next time! ${currentQuestion.explain}`
      : `💡 再加油！${currentQuestion.explain}`;
    feedback.className = 'feedback-wrong';
    playSound('wrong');
    createBurst(player.position, 0xff655b);
  }

  askedQuestionIds.add(currentQuestion.id);
  questionCount++;
  updateStatus();
  document.getElementById('hint-button').classList.add('hidden');
  document.getElementById('next-button').classList.remove('hidden');
  document.getElementById('next-button').textContent =
    questionCount === TOTAL_QUESTIONS
      ? language === 'en' ? 'View Results' : '查看冒險結果'
      : language === 'en' ? 'Continue Exploring' : '繼續探索';
}

function updateStatus() {
  document.getElementById('score').textContent = currentStage === MEDAL_STAGE
    ? language === 'en' ? '🏅 Nine worlds complete' : '🏅 九界通關'
    : `${getText('score')}${score}`;
  document.getElementById('progress').textContent = currentStage === MEDAL_STAGE
    ? language === 'en' ? '🏅 Medal podium' : '🏅 榮耀頒獎台'
    : `${getText('question')}${questionCount} / ${TOTAL_QUESTIONS}`;
}

function showHint() {
  if (!currentQuestion || answered) return;
  owl.visible = true;
  document.getElementById('hint-text').textContent =
    language === 'en'
      ? `🦉 Wise Owl hint: ${currentQuestion.hint}`
      : `🦉 智慧貓頭鷹：${currentQuestion.hint}`;
  document.getElementById('hint-button').classList.add('hidden');
}

function nextQuestion() {
  if (!answered) return;
  if (questionCount >= TOTAL_QUESTIONS) {
    currentQuestion = null;
    activeNPC = -1;
    dialogOpen = false;
    answered = false;
    owl.visible = false;
    document.getElementById('dialog-panel').classList.add('hidden');
    finishGame();
    return;
  }
  currentQuestion = null;
  const next = selectedWorldQuestions[questionCount];
  if (!next) {
    throw new Error(`世界 ${currentStage} 缺少第 ${questionCount + 1} 題。`);
  }
  showQuestion(next);
}

function getDirectionLabel(dx, dz) {
  if (Math.hypot(dx, dz) < 0.75) {
    return language === 'en' ? 'nearby' : '身旁';
  }
  const horizontal = Math.abs(dx);
  const vertical = Math.abs(dz);
  if (horizontal > vertical * 1.5) {
    if (dx > 0) return language === 'en' ? 'east' : '東方';
    return language === 'en' ? 'west' : '西方';
  }
  if (vertical > horizontal * 1.5) {
    if (dz > 0) return language === 'en' ? 'south' : '南方';
    return language === 'en' ? 'north' : '北方';
  }
  if (dx > 0) {
    return dz > 0
      ? language === 'en' ? 'southeast' : '東南方'
      : language === 'en' ? 'northeast' : '東北方';
  }
  return dz > 0
    ? language === 'en' ? 'southwest' : '西南方'
    : language === 'en' ? 'northwest' : '西北方';
}

function updateGuidance() {
  const tracker = document.getElementById('guide-tracker');
  const subtitle = document.getElementById('objective-subtitle');
  if (!gameStarted || gameEnded || currentStage < 1) {
    tracker.classList.add('hidden');
    subtitle.classList.add('hidden');
    return;
  }

  if (currentStage === MEDAL_STAGE) {
    const strings = gameText[language];
    tracker.classList.add('hidden');
    subtitle.classList.remove('hidden');
    tracker.textContent = language === 'en'
      ? '🏆 Medal Podium'
      : '🏆 榮耀頒獎台';
    subtitle.textContent = medalCeremonyComplete
      ? strings.medalComplete
      : medalCeremonyStarted
        ? strings.medalCelebrating
        : strings.medalPrompt;
    document.getElementById('footer-instruction').textContent =
      medalCeremonyComplete
        ? strings.medalFooterComplete
        : medalCeremonyStarted
          ? strings.medalFooterRunning
          : strings.medalFooterStart;
    return;
  }

  document.getElementById('footer-instruction').textContent =
    getText('instruction');
  const npc = npcObjects[currentStage];
  if (!npc) {
    tracker.classList.add('hidden');
    subtitle.classList.add('hidden');
    return;
  }

  const name = getNPCDisplayName(npc.userData.npcIndex);
  const dx = npc.position.x - player.position.x;
  const dz = npc.position.z - player.position.z;
  const distance = Math.round(Math.hypot(dx, dz));
  tracker.classList.remove('hidden');
  subtitle.classList.remove('hidden');

  tracker.textContent = language === 'en'
    ? `📍 ${name} · ${distance}m · ${getDirectionLabel(dx, dz)}`
    : `📍 ${name}・約 ${distance} 公尺・${getDirectionLabel(dx, dz)}`;

  if (dialogOpen && answered) {
    subtitle.textContent = questionCount >= TOTAL_QUESTIONS
      ? language === 'en'
        ? 'All five questions are complete. Tap View Results to see your score.'
        : '五題已全部完成！按下「查看冒險結果」查看分數。'
      : language === 'en'
        ? `Answer recorded (${questionCount}/${TOTAL_QUESTIONS}). Tap Continue for the next question.`
        : `答案已記錄（${questionCount}/${TOTAL_QUESTIONS}）。按下「繼續」查看下一題。`;
  } else if (dialogOpen) {
    subtitle.textContent = language === 'en'
      ? 'Choose an answer below. Ask the wise owl if you need a hint.'
      : '請選擇下方答案；需要幫忙時，可以請智慧貓頭鷹提示。';
  } else {
    subtitle.textContent = language === 'en'
      ? `Question ${questionCount + 1}/${TOTAL_QUESTIONS}: find ${name}, about ${distance}m ${getDirectionLabel(dx, dz)}.`
      : `第 ${questionCount + 1}/${TOTAL_QUESTIONS} 題：尋找提問者「${name}」，約 ${distance} 公尺，在${getDirectionLabel(dx, dz)}；靠近即可答題。`;
  }
}

function transitionToStage(stage) {
  if (transitioning || !mapGroups[stage]) return;
  transitioning = true;
  const transitionId = ++transitionSequence;
  clearKeys();
  document.getElementById('transition-overlay').classList.add('fade-out');

  window.setTimeout(() => {
    if (transitionId !== transitionSequence) return;
    mapGroups[currentStage].visible = false;
    currentStage = stage;
    mapGroups[stage].visible = true;
    player.position.set(0, 0, 5);
    player.position.y = 0;
    player.rotation.y = Math.PI;
    player.visible = stage > 0;
    owl.visible = false;
    npcObjects.forEach((npc, index) => {
      if (npc) npc.visible = index === stage;
    });
    updateSceneLabel();
    updateStatus();
    const tint = stage === MEDAL_STAGE
      ? medalWorldData.tint
      : levelData[stage - 1].tint;
    scene.background.setHex(tint);
    scene.fog.color.setHex(tint);
    camera.position.set(0, 10, 15);
    camera.lookAt(0, 1, 0);
    document.getElementById('game-screen').classList.remove('menu-open');

    window.setTimeout(() => {
      if (transitionId !== transitionSequence) return;
      document.getElementById('transition-overlay').classList.remove('fade-out');
      transitioning = false;
      updateGuidance();
    }, 120);
  }, 380);
}

function finishGame() {
  transitioning = true;
  const transitionId = ++transitionSequence;
  gameEnded = true;
  gameStarted = false;
  ambience.pause();
  clearKeys();
  document.getElementById('world-menu-button').classList.add('hidden');
  document.getElementById('transition-overlay').classList.add('fade-out');

  window.setTimeout(() => {
    if (transitionId !== transitionSequence) return;
    const wasMedalUnlocked = hasUnlockedMedal();
    const stars = saveWorldResult(currentStage);
    const medalJustUnlocked = !wasMedalUnlocked && hasUnlockedMedal();
    document.getElementById('result-title').textContent = medalJustUnlocked
      ? language === 'en' ? '🏆 All Nine Worlds Complete!' : '🏆 九界全制霸！'
      : language === 'en' ? '🏁 World Challenge Complete!' : '🏁 世界挑戰完成！';
    document.getElementById('result-stars').textContent = formatStars(stars);
    document.getElementById('result-message').textContent = medalJustUnlocked
      ? getText('medalUnlockedMessage')
      : language === 'en'
        ? `${getStageName(currentStage)} complete! You earned ${stars} star${stars === 1 ? '' : 's'}. ${completedWorlds.size}/${TOTAL_LEVELS} worlds completed.`
        : `「${getStageName(currentStage)}」完成！本次獲得 ${stars} 顆星，已完成 ${completedWorlds.size}/${TOTAL_LEVELS} 個世界。`;
    document.getElementById('final-score').textContent =
      getText('result').replace('{score}', score);
    populateWorldMenu();
    document.getElementById('game-screen').classList.add('menu-open');
    document.getElementById('result-panel').classList.remove('hidden');
    document.getElementById('transition-overlay').classList.remove('fade-out');
    transitioning = false;
    updateGuidance();
  }, 380);
}

function playTone(frequency, duration) {
  audioContext ??= new (
    window.AudioContext || window.webkitAudioContext
  )();
  if (audioContext.state === 'suspended') {
    audioContext.resume().catch(error => {
      console.warn('音效音訊環境無法啟用：', error);
    });
  }

  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.frequency.value = frequency;
  oscillator.type = 'sine';
  gain.gain.setValueAtTime(0.12, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(
    0.001,
    audioContext.currentTime + duration
  );
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + duration);
}

function createBurst(position, color) {
  const count = 28;
  const positions = new Float32Array(count * 3);
  const velocities = [];
  for (let i = 0; i < count; i++) {
    positions[i * 3] = position.x;
    positions[i * 3 + 1] = position.y + 1.2;
    positions[i * 3 + 2] = position.z;
    velocities.push(new THREE.Vector3(
      (Math.random() - 0.5) * 0.16,
      Math.random() * 0.16 + 0.04,
      (Math.random() - 0.5) * 0.16
    ));
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color,
    size: 0.15,
    transparent: true,
    opacity: 1,
    depthWrite: false
  });
  const points = new THREE.Points(geometry, material);
  scene.add(points);
  particles.push({
    points,
    velocities,
    created: performance.now(),
    lifetime: 1100
  });
}

function updateParticles() {
  const now = performance.now();
  for (let i = particles.length - 1; i >= 0; i--) {
    const particle = particles[i];
    const age = now - particle.created;
    if (age >= particle.lifetime) {
      scene.remove(particle.points);
      particle.points.geometry.dispose();
      particle.points.material.dispose();
      particles.splice(i, 1);
      continue;
    }

    const positions = particle.points.geometry.attributes.position.array;
    particle.velocities.forEach((velocity, index) => {
      velocity.y -= 0.003;
      positions[index * 3] += velocity.x;
      positions[index * 3 + 1] += velocity.y;
      positions[index * 3 + 2] += velocity.z;
    });
    particle.points.geometry.attributes.position.needsUpdate = true;
    particle.points.material.opacity = 1 - age / particle.lifetime;
  }
}

function startGame() {
  if (!questionsLoaded) {
    alert('題庫還在載入中，或載入失敗，請稍後再試。');
    return;
  }

  resetRunState();
  populateWorldMenu();
  document.getElementById('welcome-panel').classList.add('hidden');
  document.getElementById('world-menu-panel').classList.remove('hidden');
}

function startWorld(stage) {
  if (!questionsLoaded) {
    alert('題庫還在載入中，或載入失敗，請稍後再試。');
    return;
  }
  if (!Number.isInteger(stage) || stage < 1 || stage > TOTAL_LEVELS) {
    throw new Error(`無效的世界編號：${stage}`);
  }

  const shuffled = [...questions];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[randomIndex]] =
      [shuffled[randomIndex], shuffled[index]];
  }
  resetRunState();
  selectedWorldQuestions = shuffled.slice(0, TOTAL_QUESTIONS);
  currentStage = 0;
  mapGroups[0].visible = true;
  score = 0;
  questionCount = 0;
  correctAnswerCount = 0;
  currentQuestion = null;
  activeNPC = -1;
  answered = false;
  dialogOpen = false;
  gameEnded = false;
  gameStarted = true;
  askedQuestionIds.clear();
  ambience.currentTime = 0;
  ambience.play().catch(error => {
    console.warn('環境音無法播放：', error);
  });
  clearKeys();
  npcObjects.forEach((npc, index) => {
    if (!npc) return;
    const patrol = npc.userData.patrol;
    npc.position.set(patrol.centerX, 0, patrol.centerZ);
    patrol.targetX = patrol.centerX;
    patrol.targetZ = patrol.centerZ;
    patrol.wait = 0.6;
    npc.visible = false;
  });
  updateStatus();
  document.getElementById('welcome-panel').classList.add('hidden');
  document.getElementById('world-menu-panel').classList.add('hidden');
  document.getElementById('result-panel').classList.add('hidden');
  document.getElementById('dialog-panel').classList.add('hidden');
  document.getElementById('world-menu-button').classList.remove('hidden');
  transitionToStage(stage);
}

function enterMedalPodium() {
  if (!hasUnlockedMedal()) return;
  resetRunState();
  gameStarted = true;
  document.getElementById('welcome-panel').classList.add('hidden');
  document.getElementById('world-menu-panel').classList.add('hidden');
  document.getElementById('result-panel').classList.add('hidden');
  document.getElementById('world-menu-button').classList.remove('hidden');
  ambience.currentTime = 0;
  ambience.play().catch(error => {
    console.warn('環境音無法播放：', error);
  });
  transitionToStage(MEDAL_STAGE);
}

function startMedalCeremony() {
  if (
    currentStage !== MEDAL_STAGE ||
    medalCeremonyStarted ||
    !player ||
    !awardMedal ||
    !awardTrophy
  ) return;

  medalCeremonyStarted = true;
  medalCeremonyComplete = false;
  medalCeremonyElapsed = 0;
  player.userData.ceremonyStartPosition = player.position.clone();
  player.userData.ceremonyStartRotation = player.rotation.y;
  awardMedal.visible = true;
  awardMedal.position.set(0, 5.25, -7.7);
  awardMedal.rotation.set(0, 0, 0);
  awardTrophy.visible = true;
  awardTrophy.position.set(0, 0, -10);
  awardTrophy.rotation.set(0, 0, 0);
  awardTrophy.scale.setScalar(1);
  createBurst(new THREE.Vector3(-4, 0, -10), 0xffd45e);
  createBurst(new THREE.Vector3(4, 0, -10), 0xf58da9);
  updateGuidance();
}

function updateMedalCeremony(delta) {
  if (!medalCeremonyStarted || medalCeremonyComplete || !player) return;

  const previousElapsed = medalCeremonyElapsed;
  medalCeremonyElapsed = Math.min(medalCeremonyElapsed + delta, 6.4);
  const ease = progress => {
    const amount = THREE.MathUtils.clamp(progress, 0, 1);
    return amount * amount * (3 - 2 * amount);
  };
  const start = player.userData.ceremonyStartPosition;
  const walk = ease(medalCeremonyElapsed / 1.45);
  const playerZ = THREE.MathUtils.lerp(start.z, -6.15, walk);
  player.position.set(
    THREE.MathUtils.lerp(start.x, 0, walk),
    getPodiumSurfaceHeight(playerZ),
    playerZ
  );
  player.rotation.y = THREE.MathUtils.lerp(
    player.userData.ceremonyStartRotation,
    0,
    walk
  );

  const medalProgress = ease((medalCeremonyElapsed - 1.05) / 1.1);
  awardMedal.visible = medalCeremonyElapsed >= 1.05;
  awardMedal.position.set(
    player.position.x,
    THREE.MathUtils.lerp(5.25, player.position.y + 1.45, medalProgress),
    THREE.MathUtils.lerp(-7.7, player.position.z + 0.42, medalProgress)
  );
  awardMedal.rotation.y = Math.sin(medalCeremonyElapsed * 7) * 0.12;

  const trophyProgress = ease((medalCeremonyElapsed - 3) / 1.25);
  awardTrophy.scale.setScalar(THREE.MathUtils.lerp(1, 0.7, trophyProgress));
  awardTrophy.position.set(
    THREE.MathUtils.lerp(0, player.position.x + 0.72, trophyProgress),
    THREE.MathUtils.lerp(0, player.position.y - 1.5, trophyProgress),
    THREE.MathUtils.lerp(-10, player.position.z + 0.34, trophyProgress)
  );
  awardTrophy.rotation.z = Math.sin(medalCeremonyElapsed * 3) * 0.08;

  if (previousElapsed < 2.25 && medalCeremonyElapsed >= 2.25) {
    createBurst(new THREE.Vector3(0, 0, -6.15), 0xffdc71);
  }
  if (previousElapsed < 4.55 && medalCeremonyElapsed >= 4.55) {
    createBurst(new THREE.Vector3(0.72, 0, -5.8), 0x8fdcf0);
  }
  if (medalCeremonyElapsed >= 6.4) medalCeremonyComplete = true;
}

function restartGame() {
  const stage = currentStage;
  startWorld(stage);
}

function clearKeys() {
  for (const key of Object.keys(keys)) {
    delete keys[key];
  }
}

document.addEventListener('keydown', event => {
  if (event.code === 'Escape' && settingsOpen) {
    closeSettings();
    return;
  }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
    event.preventDefault();
  }
  if (settingsOpen) return;
  keys[event.key] = true;
  if (event.code === 'KeyE' && gameStarted && !event.repeat) {
    event.preventDefault();
    if (currentStage === MEDAL_STAGE) {
      if (medalCeremonyComplete) showWorldMenu();
      else startMedalCeremony();
    } else {
      showWorldMenu();
    }
  }
});

document.addEventListener('keyup', event => {
  keys[event.key] = false;
});
window.addEventListener('blur', clearKeys);

const mobileDirections = {
  forward: 'ArrowUp',
  backward: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight'
};

document.querySelectorAll('#mobile-controls button').forEach(button => {
  const key = mobileDirections[button.dataset.move];
  button.addEventListener('pointerdown', event => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    keys[key] = true;
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => {
    button.addEventListener(type, () => {
      keys[key] = false;
    });
  });
});

document.getElementById('start-button').addEventListener('click', startGame);
document.getElementById('hint-button').addEventListener('click', showHint);
document.getElementById('next-button').addEventListener('click', nextQuestion);
document.getElementById('restart-button').addEventListener('click', restartGame);
document.getElementById('world-menu-button').addEventListener('click', showWorldMenu);
document.getElementById('world-menu-home').addEventListener('click', exitToTitle);
document.getElementById('result-home-button').addEventListener('click', exitToTitle);
document.getElementById('result-world-menu-button').addEventListener('click', showWorldMenu);
document.getElementById('settings-button').addEventListener('click', openSettings);
document.getElementById('close-settings-button').addEventListener('click', closeSettings);
document.getElementById('exit-button').addEventListener('click', exitToTitle);
document.getElementById('reset-progress-button').addEventListener('click', resetWorldProgress);
document.getElementById('volume-control').addEventListener('input', event => {
  updateGameVolume(event.currentTarget.value);
});
document.getElementById('language-control').addEventListener('change', event => {
  language = event.currentTarget.value;
  localStorage.setItem('knowledge-island-language', language);
  applyLanguage();
});

createWorld();
resizeGame();
applyLanguage();
loadQuestions();
