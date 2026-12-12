import type { TextureKey } from '../core/index.ts';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [canvas, ctx];
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

function drawBgSky(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(320, 180);
  // SFC 夜空階梯漸層（深靛紫 -> 藏青 -> 暮藍）
  const bands = [
    '#090817', '#0d0c22', '#121230', '#18183e',
    '#1f224d', '#252e5c', '#293b69', '#2b4770',
  ];
  bands.forEach((col, i) => {
    px(ctx, 0, i * 23, 320, 24, col);
  });

  // 像素星點
  const stars = [
    [18, 14], [42, 28], [67, 10], [95, 34], [122, 16], [150, 24],
    [184, 12], [208, 38], [288, 18], [306, 44], [28, 56], [134, 52],
    [172, 60], [298, 72], [58, 68], [108, 76], [202, 58],
  ];
  stars.forEach(([sx, sy], idx) => {
    px(ctx, sx, sy, idx % 3 === 0 ? 2 : 1, idx % 3 === 0 ? 2 : 1, idx % 2 === 0 ? '#fef9c3' : '#bfdbfe');
  });

  // 經典滿月 + 淡暈
  px(ctx, 224, 16, 48, 48, 'rgba(254, 243, 199, 0.14)');
  px(ctx, 230, 22, 36, 36, 'rgba(254, 243, 199, 0.25)');
  px(ctx, 234, 26, 28, 28, '#fef3c7');
  px(ctx, 238, 22, 20, 36, '#fef3c7');
  px(ctx, 230, 30, 36, 20, '#fef3c7');
  // 月面陰影
  px(ctx, 238, 30, 6, 4, '#fde68a');
  px(ctx, 250, 42, 8, 6, '#fde68a');
  px(ctx, 242, 46, 5, 4, '#fcd34d');

  // 層狀像素雲
  const clouds = [
    [10, 44, 68, 8], [24, 38, 38, 6],
    [136, 62, 76, 8], [154, 56, 40, 6],
    [214, 50, 84, 7], [248, 45, 36, 5],
  ];
  clouds.forEach(([cx, cy, cw, ch]) => {
    px(ctx, cx, cy, cw, ch, 'rgba(56, 73, 118, 0.65)');
    px(ctx, cx + 6, cy + ch - 2, cw - 12, 2, 'rgba(148, 163, 184, 0.25)');
  });

  return c;
}

function drawBgFar(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(320, 180);

  // 遠山輪廓
  for (let x = 0; x < 320; x++) {
    const ridge = Math.round(
      118 - Math.sin(x * 0.025) * 18 - Math.cos(x * 0.06) * 8 - Math.sin(x * 0.011) * 10,
    );
    px(ctx, x, ridge, 1, 180 - ridge, '#102030');
    px(ctx, x, ridge, 1, 2, '#1e3a4c');
  }

  // 和風天守閣城樓剪影（SFC 影子傳說指標性遠景）
  const cx = 66;
  px(ctx, cx, 102, 54, 78, '#0b1622'); // 底座石垣
  px(ctx, cx - 10, 96, 74, 8, '#0f2230'); // 一層飛簷
  px(ctx, cx - 14, 94, 82, 3, '#1e3a4c');
  px(ctx, cx + 6, 80, 42, 16, '#0b1622'); // 二層
  px(ctx, cx - 2, 74, 58, 7, '#0f2230'); // 二層飛簷
  px(ctx, cx - 6, 72, 66, 3, '#1e3a4c');
  px(ctx, cx + 14, 60, 26, 14, '#0b1622'); // 頂層
  px(ctx, cx + 8, 55, 38, 6, '#0f2230'); // 頂層屋簷
  px(ctx, cx + 22, 48, 10, 7, '#0b1622');
  // 城樓微光窗
  px(ctx, cx + 12, 85, 6, 5, '#fbbf24');
  px(ctx, cx + 36, 85, 6, 5, '#fbbf24');
  px(ctx, cx + 24, 65, 6, 5, '#fde68a');

  // 遠方鳥居剪影
  const tx = 228;
  px(ctx, tx, 108, 4, 34, '#7f1d1d');
  px(ctx, tx + 22, 108, 4, 34, '#7f1d1d');
  px(ctx, tx - 6, 104, 38, 4, '#991b1b');
  px(ctx, tx - 4, 111, 34, 3, '#7f1d1d');
  px(ctx, tx + 11, 106, 4, 6, '#b91c1c');

  // 前景矮山霧層
  for (let x = 0; x < 320; x++) {
    const hill = Math.round(142 - Math.sin(x * 0.038 + 1.2) * 10 - Math.cos(x * 0.09) * 4);
    px(ctx, x, hill, 1, 180 - hill, '#0d1b24');
  }

  return c;
}

function drawBgMid(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(256, 180);

  // 遠層細竹（較暗青）
  const backBamboos = [14, 38, 72, 106, 140, 178, 212, 238];
  backBamboos.forEach((bx, idx) => {
    const w = 3;
    px(ctx, bx, 0, w, 180, '#0f2f2b');
    px(ctx, bx + 1, 0, 1, 180, '#14423b');
    for (let y = (idx * 13) % 24; y < 180; y += 22) {
      px(ctx, bx - 1, y, w + 2, 2, '#1f5e52');
    }
  });

  // 前層粗竹（墨綠剪影 + 亮邊）
  const frontBamboos = [26, 92, 162, 224];
  frontBamboos.forEach((bx, idx) => {
    const w = 7;
    px(ctx, bx, 0, w, 180, '#081e1c');
    px(ctx, bx + 1, 0, 2, 180, '#134e4a');
    px(ctx, bx + 5, 0, 1, 180, '#051412');
    for (let y = (idx * 17) % 28; y < 180; y += 28) {
      px(ctx, bx - 1, y, w + 2, 2, '#042f2e');
      px(ctx, bx, y + 2, w, 1, '#115e59');
      // 竹葉叢
      if (y > 20 && y < 150) {
        const dir = (idx + y) % 2 === 0 ? 1 : -1;
        px(ctx, bx + (dir > 0 ? w : -14), y - 2, 14, 3, '#0f3d36');
        px(ctx, bx + (dir > 0 ? w + 4 : -18), y + 1, 14, 2, '#155e50');
        px(ctx, bx + (dir > 0 ? w + 2 : -12), y - 5, 10, 2, '#115e59');
      }
    }
  });

  // 底部暗草叢霧氣
  for (let x = 0; x < 256; x += 6) {
    const gh = 8 + ((x * 7) % 10);
    px(ctx, x, 180 - gh, 6, gh, '#061314');
  }

  return c;
}

function drawPlayer(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(32, 40);
  // 飄揚赤紅圍巾（經典影子傳說紅衣忍者感）
  px(ctx, 2, 12, 10, 4, '#dc2626');
  px(ctx, 0, 15, 7, 3, '#991b1b');
  px(ctx, 8, 10, 6, 3, '#ef4444');

  // 頭部 & 頭巾
  px(ctx, 13, 4, 12, 10, '#1e293b');
  px(ctx, 13, 6, 12, 3, '#dc2626'); // 紅額帶
  px(ctx, 17, 9, 7, 3, '#fed7aa'); // 露眼膚色
  px(ctx, 21, 10, 2, 2, '#0f172a'); // 銳利眼神

  // 身體（深藍忍者服 + 赤紅腰甲）
  px(ctx, 11, 14, 14, 14, '#1e3a8a');
  px(ctx, 12, 14, 12, 4, '#dc2626'); // 赤紅肩襟
  px(ctx, 11, 24, 14, 3, '#b91c1c'); // 腰帶
  px(ctx, 16, 24, 4, 3, '#facc15'); // 金扣

  // 奔跑雙腳
  px(ctx, 10, 28, 6, 10, '#0f172a');
  px(ctx, 18, 28, 6, 9, '#1e293b');
  px(ctx, 8, 36, 7, 3, '#475569');
  px(ctx, 18, 35, 8, 3, '#64748b');

  // 手持亮銀太刀
  px(ctx, 22, 18, 4, 3, '#facc15'); // 刀鍔
  px(ctx, 25, 13, 3, 6, '#e2e8f0');
  px(ctx, 27, 8, 3, 6, '#f8fafc');
  px(ctx, 29, 4, 2, 5, '#ffffff');
  return c;
}

function drawPlatformSolid(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(32, 32);
  // 灰青石垣底色
  px(ctx, 0, 0, 32, 32, '#1f2937');
  // 頂層苔蘚與石沿
  px(ctx, 0, 0, 32, 4, '#15803d');
  px(ctx, 0, 3, 32, 2, '#166534');
  px(ctx, 2, 0, 6, 2, '#22c55e');
  px(ctx, 18, 0, 8, 2, '#22c55e');

  // 錯落石磚
  const bricks = [
    [1, 6, 14, 11], [17, 6, 14, 11],
    [0, 19, 8, 12], [10, 19, 14, 12], [26, 19, 6, 12],
  ];
  bricks.forEach(([x, y, w, h]) => {
    px(ctx, x, y, w, h, '#334155');
    px(ctx, x, y, w, 2, '#475569'); // 高光
    px(ctx, x, y + h - 2, w, 2, '#0f172a'); // 陰影
  });
  return c;
}

function drawPlatformOneway(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(32, 16);
  // 朱紅和風竹木橋
  px(ctx, 0, 0, 32, 3, '#b91c1c');
  px(ctx, 0, 3, 32, 5, '#92400e');
  px(ctx, 0, 4, 32, 1, '#d97706');
  // 竹節豎紋與繩結
  px(ctx, 7, 2, 2, 7, '#facc15');
  px(ctx, 23, 2, 2, 7, '#facc15');
  px(ctx, 0, 8, 32, 2, '#451a03');
  return c;
}

function drawHazardSpike(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 20);
  // 削尖竹槍 / 鐵菱釘
  px(ctx, 7, 0, 2, 4, '#f8fafc');
  px(ctx, 6, 4, 4, 4, '#e2e8f0');
  px(ctx, 5, 8, 6, 4, '#94a3b8');
  px(ctx, 3, 12, 10, 4, '#dc2626');
  px(ctx, 1, 16, 14, 4, '#7f1d1d');
  return c;
}

function drawEnemyWalker(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(32, 36);
  // 浪人斗笠
  px(ctx, 4, 4, 24, 4, '#92400e');
  px(ctx, 8, 1, 16, 3, '#b45309');
  px(ctx, 2, 8, 28, 2, '#451a03');
  // 臉部與紅眼
  px(ctx, 10, 10, 12, 6, '#1e1b4b');
  px(ctx, 12, 12, 3, 2, '#ef4444');
  px(ctx, 17, 12, 3, 2, '#ef4444');
  // 暗墨和服
  px(ctx, 8, 16, 16, 14, '#312e81');
  px(ctx, 8, 22, 16, 3, '#dc2626');
  // 腿部
  px(ctx, 9, 30, 5, 6, '#0f172a');
  px(ctx, 18, 30, 5, 6, '#0f172a');
  // 持刀
  px(ctx, 2, 18, 6, 3, '#cbd5e1');
  px(ctx, 0, 12, 3, 7, '#f8fafc');
  return c;
}

function drawEnemyFlyer(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(32, 28);
  // 烏天狗飛忍（展開羽翼）
  px(ctx, 0, 6, 10, 6, '#1e293b');
  px(ctx, 2, 12, 8, 5, '#0f172a');
  px(ctx, 22, 6, 10, 6, '#1e293b');
  px(ctx, 22, 12, 8, 5, '#0f172a');
  // 赤面本體
  px(ctx, 10, 6, 12, 14, '#991b1b');
  px(ctx, 12, 10, 3, 3, '#fef08a');
  px(ctx, 17, 10, 3, 3, '#fef08a');
  px(ctx, 14, 14, 4, 4, '#dc2626'); // 天狗鼻
  // 尾羽
  px(ctx, 11, 20, 10, 6, '#334155');
  return c;
}

function drawEnemyCharger(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(36, 36);
  // 疾風赤忍（前傾衝鋒）
  px(ctx, 22, 6, 12, 4, '#f97316'); // 飄動頭帶
  px(ctx, 12, 6, 12, 10, '#7c2d12');
  px(ctx, 12, 10, 8, 3, '#fef08a'); // 警示眼
  px(ctx, 10, 16, 16, 12, '#c2410c');
  px(ctx, 8, 22, 18, 3, '#facc15');
  // 前突雙刀
  px(ctx, 0, 18, 12, 3, '#f8fafc');
  px(ctx, 2, 24, 10, 3, '#cbd5e1');
  // 疾跑腳
  px(ctx, 10, 28, 6, 8, '#431407');
  px(ctx, 22, 28, 6, 7, '#431407');
  return c;
}

function drawEnemyTurret(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(32, 38);
  // 忍法石燈砲台
  px(ctx, 4, 30, 24, 8, '#334155');
  px(ctx, 8, 16, 16, 14, '#475569');
  px(ctx, 6, 4, 20, 12, '#1e293b');
  px(ctx, 4, 2, 24, 4, '#64748b'); // 屋簷
  // 砲口與火光
  px(ctx, 0, 12, 10, 6, '#581c87');
  px(ctx, 0, 13, 3, 4, '#f43f5e');
  // 符咒亮燈
  px(ctx, 13, 8, 6, 6, '#facc15');
  px(ctx, 14, 9, 4, 4, '#f97316');
  return c;
}

function drawWeaponCore(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(24, 24);
  // 秘傳卷軸（青藍玉軸）
  px(ctx, 4, 6, 16, 12, '#e0f2fe');
  px(ctx, 2, 4, 4, 16, '#0284c7');
  px(ctx, 18, 4, 4, 16, '#0284c7');
  px(ctx, 10, 6, 4, 12, '#06b6d4'); // 束帶
  px(ctx, 6, 10, 12, 4, '#22d3ee');
  px(ctx, 11, 11, 2, 2, '#facc15');
  return c;
}

function drawUltimateCore(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(24, 24);
  // 金紫勾玉寶珠
  px(ctx, 6, 2, 12, 4, '#c084fc');
  px(ctx, 4, 6, 16, 12, '#9333ea');
  px(ctx, 6, 18, 12, 4, '#7e22ce');
  px(ctx, 8, 6, 8, 8, '#facc15');
  px(ctx, 10, 8, 4, 4, '#fef9c3');
  return c;
}

function drawHeal(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(24, 24);
  // 翠綠藥葫蘆御守
  px(ctx, 9, 2, 6, 3, '#b45309');
  px(ctx, 7, 5, 10, 6, '#10b981');
  px(ctx, 5, 11, 14, 10, '#059669');
  px(ctx, 10, 13, 4, 6, '#ffffff');
  px(ctx, 8, 14, 8, 3, '#ffffff');
  return c;
}

function drawGem(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(24, 24);
  // 江戶小判金幣
  px(ctx, 7, 2, 10, 20, '#d97706');
  px(ctx, 5, 5, 14, 14, '#f59e0b');
  px(ctx, 7, 5, 10, 14, '#facc15');
  px(ctx, 9, 10, 6, 4, '#fef08a');
  px(ctx, 10, 11, 4, 2, '#b45309');
  return c;
}

function drawBossShogun(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(64, 64);
  // 黃金雙角兜（前立）
  px(ctx, 14, 4, 6, 12, '#facc15');
  px(ctx, 10, 2, 6, 5, '#fef08a');
  px(ctx, 44, 4, 6, 12, '#facc15');
  px(ctx, 48, 2, 6, 5, '#fef08a');
  px(ctx, 29, 4, 6, 10, '#facc15'); // 中央日輪

  // 魔影武士頭盔
  px(ctx, 18, 12, 28, 14, '#1e1b4b');
  px(ctx, 14, 18, 36, 6, '#312e81');
  px(ctx, 20, 18, 24, 6, '#0f172a');
  // 鬼面與赤眼
  px(ctx, 22, 19, 6, 4, '#ef4444');
  px(ctx, 36, 19, 6, 4, '#ef4444');
  px(ctx, 24, 20, 2, 2, '#fef08a');
  px(ctx, 38, 20, 2, 2, '#fef08a');
  px(ctx, 26, 25, 12, 3, '#cbd5e1'); // 獠牙面罩

  // 大鎧與披風
  px(ctx, 8, 28, 48, 24, '#450a0a'); // 披風
  px(ctx, 14, 26, 36, 22, '#7f1d1d'); // 朱紅大鎧
  px(ctx, 10, 26, 10, 14, '#991b1b'); // 左肩鎧
  px(ctx, 44, 26, 10, 14, '#991b1b'); // 右肩鎧
  px(ctx, 12, 30, 8, 2, '#facc15');
  px(ctx, 44, 30, 8, 2, '#facc15');
  px(ctx, 20, 34, 24, 3, '#facc15'); // 胸甲金飾
  px(ctx, 16, 44, 32, 6, '#1e1b4b'); // 陣羽織腰甲

  // 雙腿
  px(ctx, 18, 50, 11, 14, '#0f172a');
  px(ctx, 35, 50, 11, 14, '#0f172a');
  px(ctx, 18, 58, 11, 6, '#475569');
  px(ctx, 35, 58, 11, 6, '#475569');

  // 巨型魔刀
  px(ctx, 2, 34, 14, 4, '#facc15');
  px(ctx, 0, 14, 5, 22, '#e2e8f0');
  px(ctx, 1, 10, 3, 24, '#c084fc');
  px(ctx, 2, 6, 2, 6, '#ffffff');
  return c;
}

function drawBossOni(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(64, 64);
  // 鬼角
  px(ctx, 18, 4, 5, 10, '#fef08a');
  px(ctx, 41, 4, 5, 10, '#fef08a');
  px(ctx, 20, 2, 3, 4, '#ffffff');
  px(ctx, 41, 2, 3, 4, '#ffffff');

  // 爆炸紫黑鬼髮
  px(ctx, 14, 10, 36, 12, '#3b0764');
  px(ctx, 10, 14, 44, 10, '#581c87');

  // 紅蓮鬼面
  px(ctx, 18, 16, 28, 16, '#b91c1c');
  px(ctx, 21, 20, 7, 4, '#fef08a');
  px(ctx, 36, 20, 7, 4, '#fef08a');
  px(ctx, 24, 21, 2, 2, '#0f172a');
  px(ctx, 38, 21, 2, 2, '#0f172a');
  // 巨口與獠牙
  px(ctx, 22, 27, 20, 5, '#0f172a');
  px(ctx, 24, 27, 3, 3, '#ffffff');
  px(ctx, 37, 27, 3, 3, '#ffffff');

  // 壯碩軀幹與虎皮腰布
  px(ctx, 12, 32, 40, 18, '#dc2626');
  px(ctx, 6, 32, 10, 18, '#991b1b');
  px(ctx, 48, 32, 10, 18, '#991b1b');
  px(ctx, 16, 46, 32, 8, '#facc15'); // 虎皮
  px(ctx, 20, 48, 4, 4, '#0f172a');
  px(ctx, 30, 47, 5, 5, '#0f172a');
  px(ctx, 40, 48, 4, 4, '#0f172a');

  // 雙腿
  px(ctx, 18, 54, 10, 10, '#7f1d1d');
  px(ctx, 36, 54, 10, 10, '#7f1d1d');

  // 鐵金碎棒（右側）
  px(ctx, 54, 10, 8, 36, '#334155');
  px(ctx, 56, 12, 4, 32, '#475569');
  px(ctx, 52, 14, 2, 3, '#f8fafc');
  px(ctx, 62, 20, 2, 3, '#f8fafc');
  px(ctx, 52, 26, 2, 3, '#f8fafc');
  px(ctx, 62, 32, 2, 3, '#f8fafc');
  return c;
}

function drawSunnySky(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(320, 180);
  // 晴空藍天階梯漸層（天青 -> 蔚藍 -> 淡白地平線）
  const bands = [
    '#0284c7', '#0ea5e9', '#38bdf8', '#60a5fa',
    '#7dd3fc', '#bae6fd', '#e0f2fe', '#fef3c7',
  ];
  bands.forEach((col, i) => {
    px(ctx, 0, i * 23, 320, 24, col);
  });

  // 旭日與柔光暈
  px(ctx, 226, 20, 44, 44, 'rgba(254, 249, 195, 0.28)');
  px(ctx, 232, 26, 32, 32, '#fef9c3');
  px(ctx, 236, 30, 24, 24, '#ffffff');

  // 蓬鬆像素白雲
  const clouds = [
    [18, 34, 62, 10], [30, 26, 38, 8], [40, 22, 18, 4],
    [128, 48, 74, 10], [142, 40, 44, 8],
    [252, 62, 56, 8], [264, 56, 32, 6],
  ];
  clouds.forEach(([cx, cy, cw, ch]) => {
    px(ctx, cx, cy, cw, ch, '#ffffff');
    px(ctx, cx + 2, cy + ch - 3, cw - 4, 3, '#cbd5e1');
  });

  return c;
}

function drawSunnyFar(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(320, 180);

  // 遠方高聳岩山（赭石 / 暖灰層次）
  for (let x = 0; x < 320; x++) {
    const peak = Math.round(
      98 - Math.abs(Math.sin(x * 0.019)) * 42 - Math.cos(x * 0.055) * 8,
    );
    px(ctx, x, peak, 1, 180 - peak, '#78716c');
    // 左側受光面
    if (Math.sin(x * 0.038) > 0) {
      px(ctx, x, peak, 1, Math.min(28, 180 - peak), '#a8a29e');
    }
    // 山稜高光
    px(ctx, x, peak, 1, 2, '#d6d3d1');
  }

  // 遠方五重塔剪影
  const pxTower = 186;
  px(ctx, pxTower + 6, 62, 12, 60, '#7f1d1d');
  for (let lv = 0; lv < 4; lv++) {
    const ry = 66 + lv * 12;
    const rw = 24 + lv * 4;
    px(ctx, pxTower + 12 - rw / 2, ry, rw, 4, '#451a03');
    px(ctx, pxTower + 12 - rw / 2 + 2, ry - 1, rw - 4, 2, '#991b1b');
  }
  px(ctx, pxTower + 11, 50, 2, 14, '#facc15');

  // 近層赭褐山丘
  for (let x = 0; x < 320; x++) {
    const ridge = Math.round(134 - Math.sin(x * 0.032 + 0.8) * 14 - Math.cos(x * 0.07) * 5);
    px(ctx, x, ridge, 1, 180 - ridge, '#57534e');
    px(ctx, x, ridge, 1, 3, '#4d7c0f');
    px(ctx, x, ridge + 3, 1, 2, '#3f6212');
  }

  return c;
}

function drawSunnyMid(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(256, 180);

  // 山坡岩石與蒼翠松樹
  for (let x = 0; x < 256; x++) {
    const ground = Math.round(156 - Math.sin(x * 0.04) * 8);
    px(ctx, x, ground, 1, 180 - ground, '#365314');
    px(ctx, x, ground, 1, 3, '#65a30d');
  }

  const pines = [22, 86, 152, 214];
  pines.forEach((tx, idx) => {
    const baseH = 92 + (idx % 2) * 16;
    // 樹幹
    px(ctx, tx + 6, baseH + 18, 6, 180 - (baseH + 18), '#78350f');
    px(ctx, tx + 7, baseH + 18, 2, 180 - (baseH + 18), '#92400e');
    // 層狀松針
    px(ctx, tx - 14, baseH + 14, 46, 8, '#14532d');
    px(ctx, tx - 10, baseH + 6, 38, 8, '#166534');
    px(ctx, tx - 4, baseH - 2, 26, 8, '#15803d');
    px(ctx, tx + 2, baseH - 8, 14, 6, '#22c55e');
  });

  // 岩塊點綴
  px(ctx, 50, 146, 22, 20, '#57534e');
  px(ctx, 52, 146, 16, 4, '#a8a29e');
  px(ctx, 180, 150, 26, 18, '#44403c');
  px(ctx, 182, 150, 18, 4, '#78716c');

  return c;
}

function drawCastleSky(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(320, 180);
  // 暮紫血月黃昏漸層
  const bands = [
    '#14050e', '#1f0918', '#2d0c24', '#3f112c',
    '#521530', '#691c32', '#7f1d1d', '#991b1b',
  ];
  bands.forEach((col, i) => {
    px(ctx, 0, i * 23, 320, 24, col);
  });

  // 血紅滿月
  px(ctx, 212, 18, 52, 52, 'rgba(239, 68, 68, 0.22)');
  px(ctx, 220, 26, 36, 36, '#dc2626');
  px(ctx, 224, 22, 28, 44, '#ef4444');
  px(ctx, 220, 30, 36, 28, '#ef4444');
  px(ctx, 228, 30, 10, 6, '#b91c1c');
  px(ctx, 240, 44, 8, 6, '#991b1b');

  // 飄散暗紅暮雲
  const clouds = [
    [8, 40, 80, 8], [26, 34, 40, 6],
    [118, 56, 92, 9], [140, 50, 44, 6],
    [220, 64, 86, 7],
  ];
  clouds.forEach(([cx, cy, cw, ch]) => {
    px(ctx, cx, cy, cw, ch, 'rgba(30, 10, 20, 0.72)');
    px(ctx, cx + 6, cy + ch - 2, cw - 12, 2, 'rgba(248, 113, 113, 0.28)');
  });

  // 餘燼火點
  const embers = [[42, 88], [94, 66], [160, 92], [202, 74], [286, 96], [128, 30]];
  embers.forEach(([ex, ey]) => px(ctx, ex, ey, 2, 2, '#fb923c'));

  return c;
}

function drawCastleFar(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(320, 180);

  // 遠方殘破山丘
  for (let x = 0; x < 320; x++) {
    const ridge = Math.round(126 - Math.sin(x * 0.022) * 14 - Math.cos(x * 0.05) * 6);
    px(ctx, x, ridge, 1, 180 - ridge, '#1c1018');
  }

  // 傾頹古堡主城（缺角屋頂與破洞牆面）
  const cx = 84;
  px(ctx, cx, 92, 68, 88, '#180c14');
  px(ctx, cx - 12, 86, 84, 7, '#271420'); // 歪斜飛簷
  px(ctx, cx + 8, 66, 52, 20, '#180c14');
  px(ctx, cx + 4, 60, 48, 7, '#271420'); // 殘缺右半
  px(ctx, cx + 16, 44, 24, 16, '#180c14');
  px(ctx, cx + 12, 40, 20, 5, '#271420'); // 斷頂
  // 幽暗紅光破窗
  px(ctx, cx + 16, 72, 6, 6, '#f97316');
  px(ctx, cx + 40, 72, 6, 6, '#ef4444');
  px(ctx, cx + 24, 50, 5, 5, '#fb923c');
  // 崩塌缺口
  px(ctx, cx + 52, 92, 12, 14, '#0f060c');

  // 遠處斷裂城牆
  px(ctx, 210, 114, 54, 66, '#1a0e16');
  px(ctx, 210, 108, 14, 6, '#1a0e16');
  px(ctx, 234, 104, 16, 10, '#1a0e16');
  px(ctx, 256, 110, 8, 4, '#1a0e16');

  return c;
}

function drawCastleMid(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(256, 180);

  // 倒塌石柱與斷垣
  px(ctx, 18, 96, 22, 84, '#272026');
  px(ctx, 16, 92, 26, 5, '#44403c');
  px(ctx, 122, 118, 30, 62, '#272026');
  px(ctx, 120, 114, 20, 5, '#44403c');

  // 枯樹剪影
  px(ctx, 74, 82, 8, 98, '#170d14');
  px(ctx, 60, 102, 16, 4, '#170d14');
  px(ctx, 54, 94, 8, 10, '#170d14');
  px(ctx, 82, 96, 16, 4, '#170d14');
  px(ctx, 96, 86, 6, 12, '#170d14');

  px(ctx, 198, 76, 10, 104, '#170d14');
  px(ctx, 180, 96, 20, 4, '#170d14');
  px(ctx, 206, 88, 18, 4, '#170d14');

  // 飄散鬼火
  const wisps = [[48, 86], [156, 98], [232, 112]];
  wisps.forEach(([wx, wy]) => {
    px(ctx, wx - 2, wy - 2, 8, 8, 'rgba(168, 85, 247, 0.35)');
    px(ctx, wx, wy, 4, 4, '#c084fc');
    px(ctx, wx + 1, wy + 1, 2, 2, '#f8fafc');
  });

  // 地面雜草
  for (let x = 0; x < 256; x += 6) {
    const gh = 10 + ((x * 11) % 12);
    px(ctx, x, 180 - gh, 6, gh, '#120810');
  }

  return c;
}

const GENERATORS: Record<TextureKey, () => HTMLCanvasElement> = {
  bg_sky: drawBgSky,
  bg_far: drawBgFar,
  bg_mid: drawBgMid,
  bg_sunny_sky: drawSunnySky,
  bg_sunny_far: drawSunnyFar,
  bg_sunny_mid: drawSunnyMid,
  bg_castle_sky: drawCastleSky,
  bg_castle_far: drawCastleFar,
  bg_castle_mid: drawCastleMid,
  player: drawPlayer,
  platform_solid: drawPlatformSolid,
  platform_oneway: drawPlatformOneway,
  hazard_spike: drawHazardSpike,
  enemy_walker: drawEnemyWalker,
  enemy_flyer: drawEnemyFlyer,
  enemy_charger: drawEnemyCharger,
  enemy_turret: drawEnemyTurret,
  boss_shogun: drawBossShogun,
  boss_oni: drawBossOni,
  treasure_weapon_core: drawWeaponCore,
  treasure_ultimate_core: drawUltimateCore,
  treasure_heal: drawHeal,
  treasure_gem: drawGem,
};

const dataUrlCache = new Map<TextureKey, string>();

/**
 * 取得指定槽位的 SFC《影子傳說》風格預設像素貼圖（PNG Data URL）。
 */
export function getDefaultTextureDataUrl(key: TextureKey): string {
  const cached = dataUrlCache.get(key);
  if (cached) return cached;
  const canvas = GENERATORS[key]();
  const url = canvas.toDataURL('image/png');
  dataUrlCache.set(key, url);
  return url;
}

/**
 * 生成指定槽位的原始 Canvas（供 PixiJS 直接載入使用）。
 */
export function createDefaultTextureCanvas(key: TextureKey): HTMLCanvasElement {
  return GENERATORS[key]();
}
