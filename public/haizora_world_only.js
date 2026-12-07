/* ============================================================================
 * 灰空の航路 (Haizora no Kouro) — ワールド専用切り出し版 (haizora_world_only.js)
 * ============================================================================
 * 他のゲーム・AI向けに「世界（地形・地域・全31POI・空・雲・海・景色演出・旧王都）」
 * だけを切り抜いた単体JSファイルです（Three.js r149 前提、1MB未満）。
 *
 * [含まれる機能]
 *  - 10_core_utils.js       : 数学・2D/3Dノイズ・乱数・グローバル名前空間 SKY
 *  - 11_data.js             : 世界境界 SKY.WORLD / 8地域 SKY.REGIONS / 全31POI SKY.POIS / 天候 SKY.WEATHER
 *  - 12_worldgen_terrain.js : ハイトマップ SKY.heightAt / SKY.groundAt / 配色 SKY.colorAt / 樹木岩生成
 *  - 13_worldgen_place.js   : 地域別チャンク配置ロジック
 *  - 13b_worldgen_detail.js : 地形ディテール補完
 *  - 14_worldgen_poi.js     : 全31箇所のPOI建築物（廃墟・塔・天文台・巨骨・駅・灯台など）
 *  - 20_gfx.js              : Three.jsシーン・チャンクメッシュ管理・ジオメトリBuilder
 *  - 24_gfx_sky.js          : 大気散乱風シェーダー空・2層/3層雲・波水面・高度霧
 *  - 25_gfx_scenery.js      : 虹・二重虹・太陽柱・オーロラ・流星群・ホタル・雪・雲海・平原緑化
 *  - 27_gfx_old_capital.js  : 灰の海の底に沈む「旧王都」((0, 7400), 半径235m)
 *
 * [除外したもの]
 *  - Three.js本体、飛行艇、バイク、ドラゴン、戦闘・敵AI、インベントリ・経済、UI、音響、異世界編、空鯨
 *
 * [主なエントリーポイント]
 *  - SKY.groundAt(x, z) / SKY.regionAt(x, z) / SKY.POIS
 *  - SKY.gfx.init({ canvas, headless }) / SKY.gfx.updateChunks(x, z)
 *  - SKY.gfx.updateEnvironment(env, camPos) / SKY.gfx.updateClouds(camPos, t)
 *  - SKY.oldCapital.ensureMesh() / SKY.oldCapital.update(x, z) / SKY.oldCapital.surfaceYAt(x, z)
 * ============================================================================ */

/* ==== 10_core_utils.js ====
 * 基本の道具（数学・乱数・ノイズ・圧縮）。DOMもTHREEも使わない
 * build.py が番号順につないで 灰空の航路.html を作る。どこに何があるかは README.md を参照。
 */
'use strict';
/* 灰空の航路 — core utilities (no DOM / no THREE) */
var SKY = (typeof window !== "undefined" ? (window.SKY = window.SKY || {}) : {});
(function (S) {
  S.VERSION = '7.22.0';  // v7: 第2ラウンドの大規模改善（8担当並列。progress.md 参照）
  S.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  S.lerp = (a, b, t) => a + (b - a) * t;
  S.smoothstep = (a, b, v) => { const t = S.clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  S.now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  S.mulberry32 = function (a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  S.hash2 = function (x, z, s) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul((s | 0) + 1013, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return h >>> 0;
  };
  S.hashStr = function (str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };
  S.rngFor = (x, z, s) => S.mulberry32(S.hash2(x, z, s));
  S.angDiff = function (a, b) { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

  // 2D simplex noise
  S.makeSimplex = function (seed) {
    const rnd = S.mulberry32(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
    const perm = new Uint8Array(512), pm = new Uint8Array(512);
    for (let i = 0; i < 512; i++) { perm[i] = p[i & 255]; pm[i] = (perm[i] % 12) * 2; }
    const G = [1, 1, -1, 1, 1, -1, -1, -1, 1, 0, -1, 0, 1, 0, -1, 0, 0, 1, 0, -1, 0, 1, 0, -1];
    const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
    return function (xin, yin) {
      let n0 = 0, n1 = 0, n2 = 0;
      const s = (xin + yin) * F2;
      const i = Math.floor(xin + s), j = Math.floor(yin + s);
      const t = (i + j) * G2;
      const x0 = xin - (i - t), y0 = yin - (j - t);
      let i1, j1;
      if (x0 > y0) { i1 = 1; j1 = 0; } else { i1 = 0; j1 = 1; }
      const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
      const ii = i & 255, jj = j & 255;
      let t0 = 0.5 - x0 * x0 - y0 * y0;
      if (t0 >= 0) { const g = pm[ii + perm[jj]]; t0 *= t0; n0 = t0 * t0 * (G[g] * x0 + G[g + 1] * y0); }
      let t1 = 0.5 - x1 * x1 - y1 * y1;
      if (t1 >= 0) { const g = pm[ii + i1 + perm[jj + j1]]; t1 *= t1; n1 = t1 * t1 * (G[g] * x1 + G[g + 1] * y1); }
      let t2 = 0.5 - x2 * x2 - y2 * y2;
      if (t2 >= 0) { const g = pm[ii + 1 + perm[jj + 1]]; t2 *= t2; n2 = t2 * t2 * (G[g] * x2 + G[g + 1] * y2); }
      return 70 * (n0 + n1 + n2);
    };
  };

  S.fbm = function (noise, x, z, oct) {
    let a = 1, f = 1, sum = 0, norm = 0;
    for (let o = 0; o < oct; o++) { sum += a * noise(x * f, z * f); norm += a; a *= 0.5; f *= 2.03; }
    return sum / norm;
  };
  S.ridged = function (noise, x, z, oct) {
    let a = 1, f = 1, sum = 0, norm = 0;
    for (let o = 0; o < oct; o++) { const n = 1 - Math.abs(noise(x * f, z * f)); sum += a * n * n; norm += a; a *= 0.5; f *= 2.1; }
    return sum / norm;
  };

  // RLE for Uint8Array -> base64
  S.rleEncode = function (arr) {
    const out = [];
    let i = 0;
    while (i < arr.length) {
      const v = arr[i]; let n = 1;
      while (i + n < arr.length && arr[i + n] === v && n < 255) n++;
      out.push(v, n); i += n;
    }
    let bin = '';
    for (let k = 0; k < out.length; k++) bin += String.fromCharCode(out[k]);
    return S.b64enc(bin);
  };
  S.rleDecode = function (b64, len) {
    const arr = new Uint8Array(len);
    if (!b64) return arr;
    const bin = S.b64dec(b64);
    let p = 0;
    for (let k = 0; k + 1 < bin.length; k += 2) {
      const v = bin.charCodeAt(k), n = bin.charCodeAt(k + 1);
      for (let q = 0; q < n && p < len; q++) arr[p++] = v;
    }
    return arr;
  };
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  S.b64enc = function (bin) {
    let out = '';
    for (let i = 0; i < bin.length; i += 3) {
      const a = bin.charCodeAt(i), b = i + 1 < bin.length ? bin.charCodeAt(i + 1) : 0, c = i + 2 < bin.length ? bin.charCodeAt(i + 2) : 0;
      const n = (a << 16) | (b << 8) | c;
      out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < bin.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < bin.length ? B64[n & 63] : '=');
    }
    return out;
  };
  S.b64dec = function (str) {
    let out = '';
    const clean = str.replace(/[^A-Za-z0-9+/]/g, '');
    for (let i = 0; i < clean.length; i += 4) {
      const a = B64.indexOf(clean[i]), b = B64.indexOf(clean[i + 1]);
      const c = i + 2 < clean.length ? B64.indexOf(clean[i + 2]) : -1, d = i + 3 < clean.length ? B64.indexOf(clean[i + 3]) : -1;
      const n = (a << 18) | (b << 12) | ((c < 0 ? 0 : c) << 6) | (d < 0 ? 0 : d);
      out += String.fromCharCode((n >> 16) & 255);
      if (c >= 0) out += String.fromCharCode((n >> 8) & 255);
      if (d >= 0) out += String.fromCharCode(n & 255);
    }
    return out;
  };
  // UTF-8 safe base64 for save codes
  S.utf8b64 = function (str) {
    const bytes = unescape(encodeURIComponent(str));
    return S.b64enc(bytes);
  };
  S.b64utf8 = function (b64) {
    return decodeURIComponent(escape(S.b64dec(b64)));
  };
})(SKY);

/* ==== 11_data.js ====
 * ゲームデータ：地域・天候・アイテム・強化・敵・武器・発見地点・ヒント・遠さの係数・バイクの性能
 * build.py が番号順につないで 灰空の航路.html を作る。どこに何があるかは README.md を参照。
 */
/* 灰空の航路 — game data */
(function (S) {
  S.SEED = 1337;
  S.CHUNK = 128;
  S.WATER = 0;
  S.WORLD = { minX: -6500, maxX: 6500, minZ: -6200, maxZ: 13800 };
  S.DAY_SECONDS = 1080; // 実時間18分で1日

  // 地形パラメータ: base + a1*大起伏 + a2*細部 + aR*山脈 + aD*砂丘 + aM*台地
  S.REGIONS = [
    { id: 'plains', name: '錆びた平原', sub: '旅のはじまりの土地', cx: 0, cz: 0, r: 2300, tier: 1,
      t: [16, 30, 4, 0, 0, 0], col: [0.56, 0.46, 0.33], col2: [0.44, 0.42, 0.29], fog: [0.74, 0.67, 0.58],
      hazard: null, enemies: ['dog'], eDensity: 0.08, loot: 3, weather: { clear: 5, cloudy: 4, fog: 1, rain: 1 } },
    { id: 'city', name: '廃墟都市', sub: '止まった時計の街', cx: 0, cz: -3300, r: 1700, tier: 2,
      t: [12, 6, 1, 0, 0, 0], col: [0.47, 0.45, 0.42], col2: [0.38, 0.37, 0.35], fog: [0.62, 0.62, 0.62],
      hazard: null, enemies: ['dog', 'drone'], eDensity: 0.12, loot: 5, weather: { clear: 4, cloudy: 4, fog: 2, rain: 1 } },
    { id: 'desert', name: '砂の高速道路', sub: '砂に呑まれた大動脈', cx: 3500, cz: 100, r: 1800, tier: 2,
      t: [22, 18, 2, 0, 16, 0], col: [0.80, 0.66, 0.44], col2: [0.72, 0.56, 0.36], fog: [0.86, 0.74, 0.56],
      hazard: null, enemies: ['dog'], eDensity: 0.08, loot: 3, weather: { clear: 5, cloudy: 1, sandstorm: 3 } },
    { id: 'drowned', name: '水没した街', sub: '屋根だけが残った港町', cx: -3300, cz: 700, r: 1600, tier: 2,
      t: [-7, 9, 3, 0, 0, 0], col: [0.42, 0.46, 0.40], col2: [0.34, 0.38, 0.34], fog: [0.60, 0.66, 0.68],
      hazard: 'water', enemies: ['drone'], eDensity: 0.1, loot: 4, weather: { cloudy: 4, fog: 3, rain: 1.5, clear: 2 } },
    { id: 'marsh', name: '毒の湿地', sub: '甘い匂いのする死の沼', cx: 2400, cz: 3100, r: 1500, tier: 3,
      t: [0.8, 3.5, 1.6, 0, 0, 0], col: [0.40, 0.44, 0.24], col2: [0.33, 0.32, 0.20], fog: [0.55, 0.62, 0.40],
      hazard: 'toxic', enemies: ['beetle'], eDensity: 0.1, loot: 5, weather: { fog: 2, toxicfog: 4, rain: 1, cloudy: 3 } },
    { id: 'snow', name: '雪の高地', sub: '空に近い白い山々', cx: -3100, cz: -3500, r: 1700, tier: 3,
      t: [430, 120, 10, 560, 0, 0], col: [0.90, 0.92, 0.95], col2: [0.52, 0.52, 0.54], fog: [0.80, 0.84, 0.90],
      hazard: 'cold', enemies: ['beetle', 'dog'], eDensity: 0.07, loot: 3, weather: { clear: 2, cloudy: 2, snow: 4, fog: 1 } },
    { id: 'ash', name: '灰の海', sub: '降り立つことのできない灰色の荒野', cx: 0, cz: 7400, r: 900, tier: 1,
      t: [6, 5, 2, 0, 4, 0], col: [0.46, 0.45, 0.44], col2: [0.36, 0.35, 0.35], fog: [0.52, 0.50, 0.49],
      hazard: 'ash', enemies: [], eDensity: 0, loot: 0.15, weather: { ashstorm: 5, cloudy: 1 } },
    { id: 'far', name: '最果ての地', sub: '灰の向こうに残された静かな台地', cx: 0, cz: 11500, r: 2100, tier: 4,
      t: [170, 70, 6, 0, 0, 220], col: [0.66, 0.50, 0.42], col2: [0.52, 0.40, 0.36], fog: [0.80, 0.70, 0.66],
      hazard: null, enemies: ['drone', 'beetle'], eDensity: 0.1, loot: 4, weather: { clear: 4, cloudy: 2, fog: 1 } }
  ];
  S.REGION_BY_ID = {};
  S.REGIONS.forEach((r, i) => { r.index = i; S.REGION_BY_ID[r.id] = r; });

  S.WEATHER = {
    clear: { name: '晴れ', fog: 1.0, dark: 0.0, wind: 0.2, particles: null, tint: null, hull: 0 },
    cloudy: { name: '曇り', fog: 0.8, dark: 0.18, wind: 0.35, particles: null, tint: null, hull: 0 },
    fog: { name: '霧', fog: 0.32, dark: 0.12, wind: 0.1, particles: null, tint: [0.78, 0.78, 0.78], hull: 0 },
    rain: { name: '雨', fog: 0.55, dark: 0.3, wind: 0.5, particles: 'rain', tint: [0.55, 0.58, 0.62], hull: 0 },
    sandstorm: { name: '砂嵐', fog: 0.16, dark: 0.2, wind: 1.0, particles: 'sand', tint: [0.82, 0.62, 0.38], hull: 0.5 },
    snow: { name: '吹雪', fog: 0.24, dark: 0.15, wind: 0.85, particles: 'snow', tint: [0.86, 0.9, 0.96], hull: 0.35 },
    toxicfog: { name: '毒霧', fog: 0.3, dark: 0.15, wind: 0.15, particles: 'spore', tint: [0.55, 0.66, 0.32], hull: 0 },
    ashstorm: { name: '灰嵐', fog: 0.3, dark: 0.22, wind: 0.9, particles: 'ash', tint: [0.5, 0.48, 0.46], hull: 0.45 }
  };

  S.ITEMS = {
    fuel: { name: '燃料', w: 0.2, unit: 'L', desc: '飛行艇の燃料。操縦席に座るか、保管庫で給油できる。' },
    hifuel: { name: '高純度燃料', w: 0.25, desc: '遠くの土地で見つかる旧文明の燃料。1本で燃料4L分になる。給油やバイクにそのまま使える。' },
    food: { name: '保存食', w: 0.5, desc: '食べると体力が30回復する。［1］キー' },
    water: { name: '水', w: 0.8, desc: '飲むと体力が12回復し、スタミナが全快する。［2］キー' },
    medkit: { name: '救急キット', w: 0.6, desc: '使うと体力が60回復する。［3］キー' },
    scrap: { name: 'スクラップ', w: 1.0, desc: '強化や修理に使う金属くず。' },
    parts: { name: '機械部品', w: 1.5, desc: '歯車やモーター。強化に使う。' },
    rare: { name: '希少パーツ', w: 2.0, desc: '旧文明の精密部品。上位の強化に必要。' },
    flare: { name: '信号弾', w: 0.15, desc: '信号弾銃の弾。作業台で作れる。' },
    booster: { name: 'ブースター缶', w: 0.8, desc: '飛行艇の操縦中に［G］で使うと、5秒間大きく加速・上昇する。作業台で作れる。' }
  };
  S.ITEM_ORDER = ['fuel', 'hifuel', 'food', 'water', 'medkit', 'scrap', 'parts', 'rare', 'flare', 'booster'];
  S.HIFUEL_L = 4; // 高純度燃料1本あたりの燃料量
  // ---- 物資の目印（20_gfx.js が使う。見た目だけで、物資の置き場所・中身・セーブには関係しない） ----
  // 珍しい物の判定は 15_rules.js の S.isRareLoot（いまは S.RARE_LOOT_ITEMS の物が入っている場所）
  S.LOOT_MARK = {
    size: 2.5,              // 前の目印（八面体・半径0.11m）に対する大きさの倍率。開発者ツールの倍率がさらに掛かる
    lift: 0.45,             // 物資の位置からどれだけ上に浮かせるか（m）。前は 0.18
    bob: 0.09, bobSpeed: 1.6,  // 上下に浮かぶ幅（m）と速さ
    spin: 0.9,              // 回る速さ（rad/秒）
    color: 0xffa83c,        // ふつうの物資の色（前は 0xff9a3a。少し明るくした）
    rareColor: 0x9fdcff,    // 珍しい物が入っている場所の色（青白い光）
    haloSize: 1.9,          // 外側の光の大きさ（本体に対する倍率）
    glowFar: 0.22,          // 外側の光の強さ: 15m より遠いとき
    glowNear: 0.55,         //   15m → 9m で、ここまで強くなる
    glowPick: 0.95,         //   拾える距離（9m）の中。脈打つ
    nearR: 15, pickR: 9,    // 光が強くなり始める距離・拾える距離（拾える距離は 40_game_core.js の Gm.AREA_R と同じ 9m）
    pulse: 6,               // 拾える距離での脈の速さ
    farShrinkFrom: 120, farShrink: 0.8,  // この距離より遠いものは少し小さく（街の中で画面がうるさくならないように）
    maxDist: 300,           // 見える距離の上限（m）。霧・夜に関係なく見えるので、遠すぎるものは出さない
    fadeFrom: 0.85,         // maxDist のこの割合から縮んで消える
    beam: false,            // 真上の光の筋（標準はオフ。開発者ツールで試せる）
    beamH: 9, beamW: 0.05, beamGlow: 0.35
  };

  // ---- 遠さによる報酬と危険 ----
  // 出発点（0,0）から600mを超えた分を km で数えた「遠さ」。最大11
  S.farK = (x, z) => Math.min(11, Math.max(0, Math.hypot(x, z) - 600) / 1000);
  S.farRewardMul = k => 1 + 0.1 * k;     // 報酬の量（11kmで約2.1倍）
  S.farEnemyHp = k => 1 + 0.05 * k;      // 敵の体力
  S.farEnemyDmg = k => 1 + 0.04 * k;     // 敵の攻撃力
  S.farHazard = k => 1 + 0.03 * k;       // 毒・寒さ・灰のダメージ
  S.farWeather = k => 1 + 0.06 * k;      // 悪天候の起こりやすさ
  S.LOOT_BULK = 1.4;                     // 1か所あたりの量（数を減らしたぶん増やす）

  // ---- バイク ----
  S.BIKE = { max: 24, boost: 33, acc: 10, brake: 22, rev: 5, turn: 1.9, tank: 12, rate: 0.05, boostRate: 0.12, hop: 5.2 };
  // 乗っているときの目の位置（バイクの原点＝地面の高さ・車体の真ん中から）。y: 高さ, back: 後ろへのずれ（前は -z）
  // シートの上（上面 0.955 より 0.445 上）。正面を向いたままハンドル（視線の約23°下）・ミラー・タンクの前が画面の下に入る高さ
  S.BIKE_EYE = { y: 1.40, back: 0.30 };
  // 乗っているときの見え方の調整値（41_game_bike.js・47_game_camera.js が使う）
  S.BIKE_VIEW = {
    lookMax: 1.2,       // 視線と車体の向きの差の上限（rad）。これ以上は横を向けない
    centerSpeed: 3,     // この速さ（m/s）より速いと、視線が進む向きへ戻り始める
    centerDelay: 0.45,  // マウス・矢印キーを止めてから戻り始めるまでの秒数
    centerTau: 0.35,    // 戻る速さ（秒）。小さいほど速く戻る
    // camRoll は S.BIKE_FEEL に移した
    steerMax: 0.38,     // ハンドルを切る見た目の最大角（rad）。速いほど小さくなる
    grace: 0.18,        // 小さな段差で浮いても、この秒数は地面にいるときと同じように操作できる
    chaseDist: 4.5, chaseUp: 1.8  // ［V］の外からの視点: 後ろへの距離と高さ
  };
  // バイクの乗り味の調整値（41_game_bike.js・20_gfx.js が使う）。ここだけ変えれば手触りを調整できる
  S.BIKE_FEEL = {
    leanMax: 0.2,        // 曲がるときの車体の傾きの最大（rad、0.2 ≒ 11°）。上げるほど深く倒れる。模型は 0.35 まで大丈夫
    leanSpeed: 20,       // この速さ（m/s）で傾きが最大になる。上げるほど、ゆっくり走っているときは倒れにくい
    leanRate: 4,         // 傾きが目標に近づく速さ（1/秒）。上げるほどキビキビ、下げるほどゆったり倒れる
    camRoll: 0.25,       // 車体の傾きに対して、カメラを傾ける割合（0.25 → 最大でも約3°）。0 で画面は傾かない
    standTilt: 0.12,     // 止めてあるとき、左のサイドスタンド側へ傾ける角度（rad）
    steerRise: 8,        // ［A/D］を押したとき、ハンドル入力が増える速さ（1/秒）。8 → 約0.11秒で90%
    steerReturn: 12,     // ［A/D］を離したとき・反対へ切り返すとき、入力が戻る速さ（1/秒）。上げるほど早くまっすぐに戻る
    turnMin: 0.2,        // 止まりかけのときの曲がりやすさ（最高を1とした割合）。上げるほど低速で小回りがきく
    turnFullSpeed: 5,    // この速さ（m/s）で曲がりやすさが最高になる
    turnHighDrop: 0.55,  // 速いときに曲がりにくくする割合の上限（0.55 → 最大55%減）。上げるほど高速で曲がりにくく、安定する
    turnHighSpeed: 40    // 曲がりにくさがこの速さ（m/s）で上限に届く。下げるほど早めに曲がりにくくなる
  };
  // バイクの乗り降りの動き（41_game_bike.js・47_game_camera.js・20_gfx.js が使う）。rt にだけ持つので、セーブには入らない
  S.BIKE_MOUNT = {
    mountTime: 0.45,     // 乗るときの動きの長さ（秒）。上げるほどゆっくりまたぐ。0 で前と同じく一瞬で乗る
    dismountTime: 0.4,   // 降りるときの動きの長さ（秒）
    arc: 0.12,           // またぐときに目線が持ち上がる高さ（m）。上げるほど大きく足を回す感じになる
    maxDist: 5.5         // 目線がこれより遠く動くとき（格納庫から出してすぐ乗るときなど）は、動きをつけずに一瞬で切り替える
  };
  // バイクの段差の扱い（41_game_bike.js が使う）
  S.BIKE_STEP = {
    jump: 0.02,          // 箱・岩などの上面へ、1フレームでこれ（m）より高く上がったら「段差」として乗り越え、上向きの勢いをつけない
                         // 上げると小さな段差では前のように跳ねる。地形の坂やジャンプ台の坂の勢いには関係しない
    rampBoost: 1.4       // ジャンプ台の上から飛び出すとき、上りの勢いを何倍にするか。上げるほど高く跳ぶ。1 で坂の傾きどおり
                         // （前は台の裏の支えに当たって偶然強く跳ねていた。その高さに近くなるように 1.4 にしてある）
  };
  S.STAMINA_MAX = 150;



  S.COST_SCALE = 0.85;
  S.UPGRADES = [
    { id: 'tank', name: '燃料タンク', desc: '燃料の最大量が増え、遠くまで飛べる。', levels: [100, 160, 240, 340, 460, 600, 760, 940, 1140, 1360], unit: 'L',
      costs: [[15, 3, 0], [30, 6, 0], [50, 10, 2], [75, 15, 4], [110, 22, 6], [150, 30, 9], [195, 38, 12], [245, 48, 16], [300, 58, 20]] },
    { id: 'engine', name: 'エンジン', desc: '最高速度が上がる。', levels: [45, 59, 71, 85, 98, 105, 112, 119, 126, 133], unit: 'm/s',
      costs: [[20, 6, 0], [40, 12, 1], [65, 18, 3], [100, 26, 5], [135, 34, 7], [175, 42, 10], [220, 52, 13], [270, 62, 17], [325, 74, 21]] },
    { id: 'lift', name: '浮力装置', desc: '飛べる高度の上限が上がる。高地へ行くには欠かせない。', levels: [260, 400, 560, 760, 1000, 1300, 1500, 1700, 1900, 2100], unit: 'm',
      costs: [[15, 4, 0], [32, 8, 1], [55, 13, 3], [85, 20, 5], [120, 28, 7], [160, 36, 9], [205, 45, 12], [255, 55, 16], [310, 66, 20]] },
    { id: 'storage', name: '保管庫', desc: '船に預けられる重さが増える。', levels: [120, 200, 300, 450, 650, 800, 950, 1100, 1250, 1400], unit: 'kg',
      costs: [[12, 2, 0], [26, 5, 0], [45, 9, 2], [70, 14, 3], [95, 19, 4], [125, 25, 6], [160, 32, 8], [200, 40, 10], [245, 48, 12]] },
    { id: 'hull', name: '装甲', desc: '船体の耐久が上がり、嵐や衝突の損傷が減る。', levels: [100, 150, 210, 280, 360, 430, 500, 570, 640, 720], unit: '',
      costs: [[15, 3, 0], [32, 7, 1], [55, 12, 3], [85, 18, 5], [115, 24, 7], [150, 31, 9], [190, 39, 12], [235, 48, 15], [285, 58, 18]] },
    { id: 'light', name: '探照灯', desc: '夜の視界が広がる。懐中電灯と船の灯りが強くなる。', levels: [0, 1, 2], unit: '',
      costs: [[10, 4, 0], [28, 9, 2]] },
    { id: 'pack', name: '背負い袋', desc: '徒歩で持てる重さが増える。', levels: [30, 40, 50, 62, 76, 90, 104, 118, 132, 146], unit: 'kg',
      costs: [[8, 2, 0], [22, 5, 0], [40, 9, 2], [62, 14, 3], [85, 19, 4], [110, 25, 5], [140, 31, 7], [175, 38, 9], [215, 46, 11]] },
    { id: 'filter', name: '防毒フィルター', desc: '毒の湿地と灰の毒によるダメージを減らす（Lv2で湿地は無効）。', levels: [0, 1, 2], unit: '',
      costs: [[18, 7, 1], [45, 14, 4]] },
    { id: 'thermal', name: '防寒装備', desc: '雪の高地の寒さによるダメージを減らす（Lv2で無効）。', levels: [0, 1, 2], unit: '',
      costs: [[18, 7, 1], [45, 14, 4]] },
    { id: 'hook', name: '回収フック', desc: '［E］長押しでまとめて拾う範囲と、飛行中の観測気球の回収距離が広がる。', levels: [0, 1, 2], unit: '',
      costs: [[14, 4, 0], [34, 10, 2]] }
  ];
  // 天界へ行ける条件（強化段階を増やす前の最大値のまま）
  S.HEAVEN_LV = { lift: 5, tank: 5 };
  S.UPGRADE_BY_ID = {};
  S.UPGRADES.forEach(u => { S.UPGRADE_BY_ID[u.id] = u; });

  S.CRAFTS = [
    { id: 'flares', name: '信号弾を作る（×3）', cost: { scrap: 2, parts: 1 } },
    { id: 'repair', name: '船体を修理する（+40）', cost: { scrap: 4 } },
    { id: 'refine', name: 'スクラップから燃料を精製する（+10L）', cost: { scrap: 5 } },
    { id: 'medkit', name: '救急キットを作る', cost: { food: 2, water: 1, parts: 1 } },
    { id: 'booster', name: 'ブースター缶を作る', cost: { scrap: 3, parts: 1, fuel: 4 } }
  ];

  // v6: windup = 攻撃の前にためる秒数（止まってこちらを向き、体を沈める・のけぞる・目が光る）、
  //     recover = 攻撃のあとの すき の秒数（動かない。この間に当てると 1.3倍）、lunge = 飛びかかる勢い、
  //     stagger = ためている最中に殴られると攻撃が止まるか（甲殻虫は硬くて止まらない。信号弾ならどれも止まる）
  S.ENEMIES = {
    dog: { name: '変異野犬', hp: 30, speed: 6.6, dmg: 6, range: 1.8, sight: 22, cd: 1.2, armor: 1, height: 0.5, radius: 0.6, windup: 0.45, recover: 0.55, lunge: 9, stagger: true,
      drops: { scrap: [0, 1], food: [0, 1] } },
    drone: { name: '暴走ドローン', hp: 22, speed: 5.2, dmg: 6, range: 7, sight: 26, cd: 1.8, armor: 1, height: 2.4, radius: 0.6, fly: true, windup: 0.8, recover: 0.6, lunge: 0, stagger: true,
      drops: { parts: [1, 2], scrap: [0, 2] } },
    beetle: { name: '甲殻虫', hp: 60, speed: 3.3, dmg: 13, range: 2.1, sight: 15, cd: 1.6, armor: 0.65, height: 0.6, radius: 1.0, windup: 0.8, recover: 0.9, lunge: 4, stagger: false,
      drops: { scrap: [1, 3], rare: [0, 1] } }
  };

  S.WEAPONS = {
    pipe: { name: '鉄パイプ', dmg: 12, cd: 0.55, range: 2.9, stamina: 8 },
    flaregun: { name: '信号弾銃', dmg: 45, cd: 0.9, speed: 46 },
    magic: { name: '初級魔法', dmg: 0, cd: 0.3 }
  };

  S.hwZ = x => 120 + 260 * Math.sin(x / 950);  // 砂の高速道路の中心線
  S.HW_X0 = 1300; S.HW_X1 = 6300;

  // 名前つきの発見地点
  S.POIS = [
    { id: 'water_tower', name: '錆びた給水塔', region: 'plains', x: 420, z: -380, flatR: 22, blendR: 60,
      desc: 'かつて町へ水を送っていた給水塔。梯子は途中で折れ、タンクには誰かが「まだ生きてる」と書き残している。' },
    { id: 'plane', name: '墜落した旅客機', region: 'plains', x: -900, z: 700, flatR: 60, blendR: 120,
      desc: '翼の片方を失った旅客機が、麦畑だった場所に横たわっている。座席には色あせたシートベルトがそのまま残る。' },
    { id: 'windmills', name: '風車の丘', region: 'plains', x: 1100, z: 900, flatR: 50, blendR: 140, targetH: 34,
      desc: '止まった風車が並ぶ丘。風の強い日には、一基だけがきしみながら回る。' },
    { id: 'silo', name: '廃農場のサイロ', region: 'plains', x: -1300, z: -600, flatR: 35, blendR: 90,
      desc: '穀物を蓄えていた円筒の塔。中は空っぽだが、上の方に鳥の巣がいくつもある。' },
    { id: 'radio_tower', name: '巨大な電波塔', region: 'city', x: 300, z: -3500, flatR: 30, blendR: 80,
      desc: '街のどこからでも見える鉄の塔。頂上の赤い灯だけが、誰もいない夜にも点滅を続けている。' },
    { id: 'hotel', name: '崩れた高層ホテル', region: 'city', x: -520, z: -3000, flatR: 40, blendR: 90,
      desc: '上半分が隣のビルにもたれかかったホテル。ロビーの案内板は、まだ最上階のラウンジを勧めている。' },
    { id: 'subway', name: '地下鉄の入口', region: 'city', x: 250, z: -2650, flatR: 25, blendR: 70,
      desc: '階段は水と瓦礫でふさがれている。入口の時刻表は、最後の列車が出た時刻で止まったまま。' },
    { id: 'library', name: '中央図書館', region: 'city', x: -250, z: -3900, flatR: 35, blendR: 90,
      desc: '屋根が落ちて空が見える閲覧室。本の多くは燃料代わりに燃やされたらしい。' },
    { id: 'mall', name: 'ショッピングモール', region: 'city', x: 850, z: -3150, flatR: 55, blendR: 110,
      desc: '巨大な駐車場に、持ち主を待つ車が並んだまま。看板の「全品半額」の文字が誇らしげに傾いている。' },
    { id: 'tollgate', name: '高速道路の料金所', region: 'desert', x: 2600, z: 222, flatR: 40, blendR: 100,
      desc: 'ゲートはすべて開いたまま。最後に通った車は、料金を払わずに砂の向こうへ消えた。' },
    { id: 'gas_station', name: '砂漠の給油所', region: 'desert', x: 3700, z: 12, flatR: 35, blendR: 90,
      desc: '屋根の下だけ砂が積もっていない給油所。地下タンクには、まだ少し燃料が残っているかもしれない。' },
    { id: 'cargo_ship', name: '座礁した貨物船', region: 'desert', x: 4300, z: -650, flatR: 80, blendR: 160,
      desc: '海から何キロも離れた砂丘に、巨大な貨物船が横たわっている。ここがかつて海だったという証拠だ。' },
    { id: 'airport', name: '旧空港', region: 'desert', x: 3450, z: 950, flatR: 90, blendR: 180,
      desc: '滑走路は砂に半分埋もれている。管制塔の窓からは、もう誰も来ない空がよく見える。飛行艇なら着陸は簡単だ。' },
    { id: 'church', name: '水没した教会', region: 'drowned', x: -3000, z: 350, flatR: 30, blendR: 80,
      desc: '鐘楼だけが水面から突き出している。波が揺れるたび、どこかで小さく鐘が鳴る気がする。' },
    { id: 'crane', name: '港のクレーン', region: 'drowned', x: -3750, z: 950, flatR: 35, blendR: 90,
      desc: '首を下げたまま錆びついた荷役クレーン。吊り下げたコンテナは、もう何年も宙に浮いている。' },
    { id: 'amusement', name: '沈んだ遊園地', region: 'drowned', x: -2600, z: 1250, flatR: 50, blendR: 110,
      desc: '観覧車が半分だけ水に沈んでいる。いちばん上のゴンドラからなら、街全体が見渡せそうだ。' },
    { id: 'water_plant', name: '浄水場', region: 'marsh', x: 2150, z: 2650, flatR: 45, blendR: 100, targetH: 1.6,
      desc: '湿地の水をきれいにするはずだった施設。今は沼の方が浄水場を飲みこもうとしている。' },
    { id: 'cooling_towers', name: '発電所の冷却塔', region: 'marsh', x: 2950, z: 3400, flatR: 70, blendR: 140, targetH: 1.6,
      desc: '巨大な冷却塔が三つ並ぶ。そのうちの一つからは、今もかすかに湯気が上がっている。' },
    { id: 'lab', name: '打ち捨てられた研究所', region: 'marsh', x: 1750, z: 3550, flatR: 40, blendR: 100, targetH: 1.8,
      desc: '扉に「関係者以外立入禁止」とある。湿地の毒は、ここから漏れ出したのかもしれない。' },
    { id: 'train', name: '雪に埋もれた列車', region: 'snow', x: -2150, z: -2450, flatR: 50, blendR: 120,
      desc: '峠を越えられなかった列車が、雪の中で長い眠りについている。客車の窓には霜の花が咲く。' },
    { id: 'cabins', name: '山小屋の集落', region: 'snow', x: -3150, z: -3000, flatR: 45, blendR: 220, targetH: 690,
      desc: '雪に囲まれた小さな集落。煙突のある小屋には、薪がきれいに積まれたまま残っている。' },
    { id: 'dam', name: '大ダム', region: 'snow', x: -2650, z: -4150, flatR: 70, blendR: 260, targetH: 640,
      desc: '谷をふさぐ巨大なコンクリートの壁。放水路は凍りつき、白い滝のまま時間が止まっている。' },
    { id: 'dome', name: '気象観測ドーム', region: 'snow', x: -3650, z: -3950, flatR: 28, blendR: 520, targetH: 1050,
      desc: '世界でいちばん空に近い場所に建つ白いドーム。観測記録は、灰が降り始めた日で途切れている。' },
    { id: 'lighthouse', name: '灰の岸の灯台', region: 'ash', x: -1500, z: 5300, flatR: 45, blendR: 160, targetH: 38, landable: true,
      desc: '灰の海に面した岩場に立つ灯台。この先は降りられる場所がない。ここで燃料を満たしておこう。' },
    { id: 'skeleton', name: '灰に眠る巨骨', region: 'ash', x: 1500, z: 7400, flatR: 60, blendR: 120,
      desc: '灰の中から巨大な肋骨のような構造物が突き出している。生き物なのか機械なのか、空からでは分からない。' },
    { id: 'launchpad', name: '宇宙港の発射台', region: 'far', x: 250, z: 11300, flatR: 70, blendR: 200,
      desc: '空へ向かったまま止まったロケット。灰の海を越えてここまで来たのは、たぶんあなたが最初だ。' },
    { id: 'statue', name: '巨大な像の残骸', region: 'far', x: -900, z: 10850, flatR: 45, blendR: 120,
      desc: '空を指さしていた巨像の腕だけが残っている。指の先には、もう何もない。' },
    { id: 'observatory', name: '静寂の天文台', region: 'far', x: 850, z: 12150, flatR: 40, blendR: 300, targetH: 480,
      desc: '台地の頂に建つ天文台。望遠鏡は、灰に覆われる前の最後の星空に向けられたままだ。' },
    { id: 'glass_garden', name: '沈んだガラス園', region: 'drowned', x: -3450, z: 200, flatR: 45, blendR: 100,
      desc: '濁った水面から植物園の巨大なガラスドームの上部が突き出ている。割れた天窓から枯れた大木の枝が伸び、残ったガラスが灰色の空を鈍く映す。' },
    { id: 'drivein_screen', name: '白い映写壁', region: 'desert', x: 3150, z: -550, flatR: 55, blendR: 120,
      desc: '砂に呑まれた野外映画館の巨大な白いスクリーン。赤く錆びた支柱の足元には、同じ方向を向いたまま砂に埋もれた車の列が並んでいる。' },
    { id: 'sound_mirror', name: '空を聴く集音壁', region: 'snow', x: -3800, z: -2950, flatR: 35, blendR: 200, targetH: 760,
      desc: '吹雪の吹き抜ける尾根に建つ、巨大な椀状のコンクリート壁。厚い雪と氷柱に縁取られながら、白い窪みは真っすぐ灰色の空を向いている。' }
  ];
  S.POI_BY_ID = {};
  S.POIS.forEach((p, i) => { p.index = i; S.POI_BY_ID[p.id] = p; });

  // ---- 発見地点の調査とお宝（v5・第1弾の6か所。仕組みは 48_game_survey.js、目印は 23_gfx_survey.js） ----
  // お宝は持ち物ではなく「持っている印」（st.relics）としてセーブに残る。強化のレベル（S.UPGRADES）とは別の上乗せで、
  // 天界の条件（S.HEAVEN_LV）には入らない。数値の根拠は README「変更履歴 v5」の「強化1段分の数値」
  S.RELICS = {
    antenna: { name: 'アンテナ部品', from: 'radio_tower', desc: '地図に映る範囲が2.5倍になり、その範囲のまだ見つけていない発見地点が地図とコンパスに「？」で出る。' },
    jet: { name: 'ジェットパーツ', from: 'airport', desc: '船の最高速度が +16m/s（約58km/h）上がる。エンジン強化の約2.3段分（後半の段なら約3段分）。' },
    core: { name: '発電機コア', from: 'dam', desc: '探照灯・懐中電灯・船の灯りが、探照灯の強化2.5段分強くなる（照らす距離と明るさ）。' },
    monocle: { name: '観測士の単眼鏡', from: 'drivein_screen', desc: '地図に映る範囲と発見地点の検知距離が25%広がる。' },
    chime: { name: '真鍮の風見チャイム', from: 'sound_mirror', desc: '雲間の光の柱から受ける加速とスタミナ回復が40%高まり、澄んだ鈴が鳴る。' },
    clue1: { name: '研究記録①', from: 'lab', clue: true, desc: '研究所の端末に残っていた記録。' },
    clue2: { name: '観測記録②', from: 'observatory', clue: true, desc: '天文台の観測機に残っていた記録。' },
    clue3: { name: '祈りの手紙③', from: 'church', clue: true, desc: '教会の祭壇の下にあった手紙。' }
  };
  S.RELIC_ORDER = ['antenna', 'jet', 'core', 'monocle', 'chime', 'clue1', 'clue2', 'clue3'];
  S.RELIC_FX = {
    jetSpeed: 16,      // ジェットパーツ: 最高速度に足す m/s（エンジン1段は平均 7m/s・後半は 5m/s）
    mapMul: 2.5,       // アンテナ部品: 地図に映る範囲の倍率（歩き 220m → 550m、飛行 最大900m → 2250m）
    lightSteps: 2.5,   // 発電機コア: 探照灯の強化に足す段数（最後の1段の伸びで先へ伸ばす）
    monocleMul: 1.25,  // 観測士の単眼鏡: 発見・検知範囲の倍率
    chimeMul: 1.4      // 真鍮の風見チャイム: 光の柱の加速・スタミナ回復補正
  };
  // 調べる場所。lx, lz, ry は発見地点の建物の向きに合わせたローカル座標（14_worldgen_poi.js の frame と同じ）。
  // y は目印の高さ（そのまま）、dy は発見地点の地面の高さ（p.h）からの高さ。hold は［E］を押し続ける秒数
  S.SURVEYS = [
    { id: 'radio_tower', relic: 'antenna', kind: '仕掛け', label: '塔の足元の制御盤', act: '非常電源を入れる', lx: 0, lz: 9.2, ry: 0, dy: 1.0, hold: 3.0,
      start: '非常電源のレバーに手をかけた。……重い。体重をかけて押し上げる',
      done: '塔の上の灯が一斉に点き、低いうなりとともに、遠くへ信号が飛んでいった。制御盤の奥から、まだ使えるアンテナ部品を外した。' },
    { id: 'airport', relic: 'jet', kind: '乗り物', label: '格納庫の壊れたエンジン', act: 'エンジンから部品を取り出す', lx: 45, lz: 24, ry: 0.25, dy: 1.0, hold: 4.0, enemies: { type: 'dog', n: 2, dist: 24 },
      start: '工具を差し込むと、金属のきしむ音が格納庫に響いた……何かが寄ってくる！',
      done: '焼けついたボルトがやっと外れた。エンジンの奥から、まだ生きているジェットパーツを引き抜いた。' },
    { id: 'dam', relic: 'core', kind: '仕掛け', label: '管理棟の発電機', act: '発電機を動かす', lx: -30, lz: -4.2, ry: 0.15, dy: 42.6, hold: 2.5,
      fuel: 2, holdNoFuel: 5.0, noFuelChance: 0.6,   // 燃料 2L で確実に動く。燃料がないと長く回すことになり、6割で動く（失敗してもやり直せる）
      start: '発電機のクランクを回す', fail: '発電機は咳き込んで止まった。燃料があれば確実に動きそうだ（もう一度やり直せる）',
      done: '発電機がうなりを上げ、管理棟の灯りがまたたいた。焼き切れる前に、発電機コアを取り外した。' },
    { id: 'lab', relic: 'clue1', kind: '危険', label: '奥の端末', act: '端末の記録を読む', lx: -10, lz: -2.5, ry: 0, dy: 1.0, hold: 3.0,
      poison: { r: 20, dmg: [2.4, 0.6, 0] },   // 端末のまわり 20m は毒の空気（防毒フィルター Lv0 / Lv1 / Lv2 の毎秒ダメージ）
      start: '端末の電源を入れた。息が苦しい……急ごう',
      done: '画面にかすれた文字が浮かんだ。「……観測気球が高度の限界付近で"白い光"を記録。計器はすべて正常。空の高いところに、何かがある」' },
    { id: 'observatory', relic: 'clue2', kind: '遺物', label: 'ドームの観測機', act: '観測機の記録を読む', lx: 0, lz: 11.4, ry: 0, dy: 1.0, hold: 3.0,
      night: { rare: 2, text: '夜空の一点だけ、雲が薄く光っている。……光は動かない。まるで誰かがそこで待っているようだ。浮力と燃料が足りれば、あそこまで行けるかもしれない。観測機の台座から、希少パーツを2つ外した。' },
      start: '観測機の記録を呼び出す',
      done: '記録には、雲の上に、星ではない光の点がいつも同じ場所にあると書かれていた。……夜にここへ来れば、もっと何か見えるかもしれない。' },
    { id: 'church', relic: 'clue3', kind: '人の跡', label: '祭壇の下', act: '祭壇の下を調べる', lx: -2.5, lz: 6.5, ry: 0.4, y: 13.4, hold: 2.5,
      supplies: { fuel: 12, food: 3, water: 3, medkit: 1 },
      start: '祭壇の下の石をずらす',
      done: '生き残りの手紙と、少しの備蓄が隠されていた。「女神さま。あの人の船は、天井の近くでしばらく浮かんでいたら、光に包まれて消えました。……どうか、あの人を返してください」' }
  ];
  S.SURVEY_BY_ID = {}; S.SURVEYS.forEach(s => { S.SURVEY_BY_ID[s.id] = s; });
  // 異世界の手がかり（日誌に出る。いくつ集めたかで文が変わる。手がかりがなくても入り方は今までどおり）
  S.CLUE_TEXTS = [
    '',
    '空の高いところに、何かがあるらしい。',
    '船の浮力装置と燃料タンクを鍛えれば、あそこまで行けるらしい。',
    '浮力装置と燃料タンクを鍛え、限界高度の近く（天井の近く）で、しばらく浮かんでいればいい。'
  ];
  // 調べる場所の目印（23_gfx_survey.js。物資の目印とは別の色）
  S.SURVEY_MARK = { color: 0xc59bff, doneColor: 0x6f6a80, size: 0.5, lift: 0.2, bob: 0.12, spin: 0.6, beamH: 40, beamW: 0.18, beamGlow: 0.32, maxDist: 900, nearR: 12 };

  S.TIPS = {
    start: '［E］で調べる・乗る。まずは近くの廃墟で物資を探そう。持ちきれない分は船の保管庫へ。',
    loot: '箱や車、ロッカーを［E］で調べると物資が手に入る。オレンジの小さな灯りが目印。',
    heavy: '荷物が重すぎる。船の保管庫に預けるか、［Tab］の持ち物から捨てよう。',
    fuelLow: '燃料が少ない。着陸して車やドラム缶から燃料を集めよう。',
    night: '夜になった。［F］で懐中電灯。船のベッドで休むと朝まで眠れる。',
    toxic: '毒の空気だ。体力が減り続ける。作業台で防毒フィルターを作ろう。',
    cold: '寒さで体力が減っていく。作業台で防寒装備を作ろう。',
    ash: '灰の地面は危険だ。飛行艇は灰の上に着陸できない。',
    ceiling: '浮力装置の限界高度だ。高い山を越えるには浮力装置を強化しよう。',
    upgrade: '船の作業台で強化ができる。スクラップと機械部品を集めよう。',
    enemy: '敵だ。［左クリック］で攻撃、［Q］で武器を切り替え。走って逃げるのも手だ。',
    water: '深い水の中では泳ぐしかない。スタミナが尽きると溺れてしまう。'
  };
})(SKY);

/* ==== 12_worldgen_terrain.js ====
 * 世界の生成（地形）：地域の重み・高さ・色・物資の中身・建物を組み立てる道具・ジャンプ台の形
 * build.py が番号順につないで 灰空の航路.html を作る。どこに何があるかは README.md を参照。
 */
/* 灰空の航路 — world generation (pure data, no THREE) */
(function (S) {
  const nA = S.makeSimplex(S.SEED), nB = S.makeSimplex(S.SEED + 1), nC = S.makeSimplex(S.SEED + 2);
  const nD = S.makeSimplex(S.SEED + 3), nW = S.makeSimplex(S.SEED + 4), nE = S.makeSimplex(S.SEED + 5);
  const nF = S.makeSimplex(S.SEED + 6);
  S.noise = { nA, nB, nC, nD, nW, nE, nF };
  const R = S.REGIONS, NR = R.length;
  const I_SNOW = S.REGION_BY_ID.snow.index, I_DESERT = S.REGION_BY_ID.desert.index, I_ASH = S.REGION_BY_ID.ash.index;
  const I_FAR = S.REGION_BY_ID.far.index, I_CITY = S.REGION_BY_ID.city.index, I_MARSH = S.REGION_BY_ID.marsh.index;
  const I_DROWNED = S.REGION_BY_ID.drowned.index, I_PLAINS = 0;
  S.RI = { snow: I_SNOW, desert: I_DESERT, ash: I_ASH, far: I_FAR, city: I_CITY, marsh: I_MARSH, drowned: I_DROWNED, plains: I_PLAINS };
  const wBuf = new Float32Array(NR);

  S.regionWeights = function (x, z, out) {
    out = out || wBuf;
    const wx = x + 380 * nW(x / 2400, z / 2400), wz = z + 380 * nW(x / 2400 + 31.7, z / 2400 - 12.3);
    let sum = 0;
    for (let i = 0; i < NR; i++) {
      const r = R[i];
      let d;
      if (i === I_ASH) d = Math.max(0, 5300 - wz) + Math.max(0, wz - 9300);
      else { const dx = wx - r.cx, dz = wz - r.cz; d = Math.sqrt(dx * dx + dz * dz); }
      const q = d / r.r;
      let w = q > 4 ? 0 : Math.exp(-q * q * 2.2);
      if (i === I_PLAINS) w += 0.002;
      out[i] = w; sum += w;
    }
    for (let i = 0; i < NR; i++) out[i] /= sum;
    return out;
  };
  S.regionIndexAt = function (x, z) {
    const w = S.regionWeights(x, z);
    let bi = 0;
    for (let i = 1; i < NR; i++) if (w[i] > w[bi]) bi = i;
    return bi;
  };
  S.regionAt = (x, z) => R[S.regionIndexAt(x, z)];

  // ---- height ----
  function heightBase(x, z, w) {
    const n1 = S.fbm(nA, x / 900, z / 900, 4), n2 = S.fbm(nB, x / 210, z / 210, 3);
    let r1 = 0, d1 = 0, m1 = 0;
    if (w[I_SNOW] > 0.0005) r1 = S.ridged(nC, x / 1300, z / 1300, 5);
    if (w[I_DESERT] + w[I_ASH] > 0.0005) d1 = S.ridged(nD, x / 170 + 0.3 * n1, z / 300, 2);
    if (w[I_FAR] > 0.0005) { const mm = S.fbm(nE, x / 700, z / 700, 3); m1 = S.smoothstep(0.05, 0.16, mm) + S.smoothstep(0.32, 0.42, mm) * 0.8; }
    let h = 0;
    for (let i = 0; i < NR; i++) {
      const wi = w[i];
      if (wi < 0.00005) continue;
      const t = R[i].t;
      h += wi * (t[0] + t[1] * n1 + t[2] * n2 + t[3] * r1 + t[4] * d1 + t[5] * m1);
    }
    return h;
  }
  S.roadInfo = function (x, z) {
    // 戻り値: 0..1 の道路度合い
    if (x < S.HW_X0 - 300 || x > S.HW_X1 + 300) return 0;
    const dz = Math.abs(z - S.hwZ(x));
    if (dz > 45) return 0;
    const ends = S.smoothstep(S.HW_X0 - 300, S.HW_X0, x) * (1 - S.smoothstep(S.HW_X1, S.HW_X1 + 300, x));
    const bury = S.smoothstep(0.3, 0.6, nD(x / 520, 3.3));
    return (1 - S.smoothstep(8, 40, dz)) * ends * (1 - bury);
  };
  S.roadH = x => 24 + 5 * Math.sin(x / 420);

  function heightNoPOI(x, z) {
    const w = S.regionWeights(x, z);
    let h = heightBase(x, z, w);
    const rk = S.roadInfo(x, z);
    if (rk > 0) h = S.lerp(h, S.roadH(x), rk * S.smoothstep(0.15, 0.45, w[I_DESERT]));
    return h;
  }
  // POIの基準高さ
  S.POIS.forEach(p => { p.h = (p.targetH !== undefined) ? p.targetH : heightNoPOI(p.x, p.z); p.reach2 = Math.pow(p.flatR + p.blendR, 2); });

  function heightRaw(x, z, wIn) {
    const w = wIn || S.regionWeights(x, z);
    let h = heightBase(x, z, w);
    const rk = S.roadInfo(x, z);
    if (rk > 0) h = S.lerp(h, S.roadH(x), rk * S.smoothstep(0.15, 0.45, w[I_DESERT]));
    const P = S.POIS;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      const dx = x - p.x, dz = z - p.z, d2 = dx * dx + dz * dz;
      if (d2 > p.reach2) continue;
      const d = Math.sqrt(d2);
      const k = 1 - S.smoothstep(p.flatR, p.flatR + p.blendR, d);
      h = S.lerp(h, p.h, k);
    }
    return h;
  }
  S.heightAtRaw = (x, z) => heightRaw(x, z);

  // ---- 高さと地域の重みの記憶（v6） ----
  // 4m格子の点（地形メッシュと groundAt が使う点）だけを覚える。中身は毎回計算した場合と完全に同じ値。
  // 1タイル = 32×32点 = 128m四方（チャンクと同じ区切り）。古いタイルから捨てる。
  const HC = S.hcache = { tiles: new Map(), wtiles: new Map(), max: 1600, wmax: 320, hits: 0, miss: 0, lastKey: -1, last: null, lastWKey: -1, lastW: null };
  const HKEY = (tx, tz) => (tx + 1024) * 4096 + (tz + 1024);
  function evict(map, max) {
    if (map.size < max) return false;
    let n = max >> 3;
    for (const k of map.keys()) { map.delete(k); if (--n <= 0) break; }
    return true;
  }
  function hTile(tx, tz) {
    const key = HKEY(tx, tz);
    if (key === HC.lastKey) return HC.last;
    let t = HC.tiles.get(key);
    if (!t) {
      if (evict(HC.tiles, HC.max)) HC.lastKey = -1;
      t = new Float64Array(1024).fill(NaN);
      HC.tiles.set(key, t);
    }
    HC.lastKey = key; HC.last = t;
    return t;
  }
  function wTile(tx, tz) {
    const key = HKEY(tx, tz);
    if (key === HC.lastWKey) return HC.lastW;
    let t = HC.wtiles.get(key);
    if (!t) {
      if (evict(HC.wtiles, HC.wmax)) HC.lastWKey = -1;
      t = new Float32Array(1024 * NR).fill(NaN);
      HC.wtiles.set(key, t);
    }
    HC.lastWKey = key; HC.lastW = t;
    return t;
  }
  S.heightAt = function (x, z, wHint) {
    const gx = x * 0.25, gz = z * 0.25;
    const ix = Math.floor(gx), iz = Math.floor(gz);
    if (ix !== gx || iz !== gz) return heightRaw(x, z);
    const tx = ix >> 5, tz = iz >> 5, t = hTile(tx, tz);
    const i = ((iz - (tz << 5)) << 5) + (ix - (tx << 5));
    let h = t[i];
    if (h !== h) { h = t[i] = heightRaw(x, z, wHint); HC.miss++; } else HC.hits++;
    return h;
  };
  // 4m格子の点の地域の重み（返すのは記憶の一部。書きかえないこと）。格子の点でなければ null
  S.gridWeights = function (x, z) {
    const gx = x * 0.25, gz = z * 0.25;
    const ix = Math.floor(gx), iz = Math.floor(gz);
    if (ix !== gx || iz !== gz) return null;
    const tx = ix >> 5, tz = iz >> 5, t = wTile(tx, tz);
    const o = (((iz - (tz << 5)) << 5) + (ix - (tx << 5))) * NR;
    const v = t.subarray(o, o + NR);
    if (v[0] !== v[0]) S.regionWeights(x, z, v);
    return v;
  };
  // チャンクの地形メッシュに要る点を、締め切り（S.now() の値）まで前もって計算しておく。全部そろえば true
  S.warmChunk = function (cx, cz, seg, deadline) {
    const CH = S.CHUNK, step = CH / seg, x0 = cx * CH, z0 = cz * CH;
    for (let j = 0; j <= seg; j++) {
      for (let i = 0; i <= seg; i++) { const x = x0 + i * step, z = z0 + j * step; S.heightAt(x, z, S.gridWeights(x, z)); }
      if (S.now() > deadline && j < seg) return false;
    }
    return true;
  };

  // メッシュと同じ三角形分割で補間した地面の高さ (4m格子)
  S.GRID = 4;
  S.groundAt = function (x, z) {
    const g = S.GRID;
    const ix = Math.floor(x / g), iz = Math.floor(z / g);
    const fx = x / g - ix, fz = z / g - iz;
    const x0 = ix * g, z0 = iz * g;
    const h10 = S.heightAt(x0 + g, z0), h01 = S.heightAt(x0, z0 + g);
    if (fx + fz <= 1) {
      const h00 = S.heightAt(x0, z0);
      return h00 + (h10 - h00) * fx + (h01 - h00) * fz;
    }
    const h11 = S.heightAt(x0 + g, z0 + g);
    return h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
  };
  S.slopeAt = function (x, z) {
    const e = 3;
    const hx = S.heightAt(x + e, z) - S.heightAt(x - e, z);
    const hz = S.heightAt(x, z + e) - S.heightAt(x, z - e);
    return Math.sqrt(hx * hx + hz * hz) / (2 * e);
  };

  // ---- color ----
  const ROCK = [0.42, 0.38, 0.34], MUD = [0.26, 0.24, 0.2], ASPH = [0.2, 0.2, 0.21], SNOWC = [0.92, 0.94, 0.97];
  // v7 景色: 地域ごとの岸の色・水の底の色・斑点（色の定数）
  const SHORE = { plains: [0.50, 0.42, 0.32], city: [0.40, 0.39, 0.37], desert: [0.74, 0.64, 0.46], drowned: [0.30, 0.34, 0.31], marsh: [0.26, 0.30, 0.18], snow: [0.62, 0.64, 0.66], ash: [0.34, 0.34, 0.34], far: [0.44, 0.36, 0.38] };
  const DEEP = { plains: [0.14, 0.15, 0.14], city: [0.12, 0.13, 0.14], desert: [0.20, 0.19, 0.16], drowned: [0.08, 0.13, 0.15], marsh: [0.10, 0.14, 0.08], snow: [0.14, 0.17, 0.2], ash: [0.10, 0.10, 0.11], far: [0.13, 0.11, 0.17] };
  const SHORE_A = [], DEEP_A = [];
  for (let i = 0; i < NR; i++) { SHORE_A.push(SHORE[R[i].id] || MUD); DEEP_A.push(DEEP[R[i].id] || MUD); }
  const RUST = [0.50, 0.30, 0.20], MOSS = [0.30, 0.38, 0.20], ASHC = [0.50, 0.49, 0.48], FARV = [0.46, 0.36, 0.50], STRIPE = [0.52, 0.44, 0.20];
  const _sm = S.smoothstep, _lp = S.lerp;
  S.colorAt = function (x, z, h, slope, out, wIn) {
    const w = wIn || S.regionWeights(x, z);
    const v = nF(x / 60, z / 60) * 0.5 + 0.5;
    const v2 = nF(x / 17 + 40, z / 17 - 9) * 0.5 + 0.5;       // 細かい斑
    const v3 = nF(x / 260 - 7, z / 260 + 3) * 0.5 + 0.5;     // 大きな色むら
    let r = 0, g = 0, b = 0;
    let sr = 0, sg = 0, sb = 0, dr = 0, dg = 0, db = 0;
    for (let i = 0; i < NR; i++) {
      const wi = w[i];
      if (wi < 0.002) continue;
      const c1 = R[i].col, c2 = R[i].col2;
      r += wi * _lp(c1[0], c2[0], v); g += wi * _lp(c1[1], c2[1], v); b += wi * _lp(c1[2], c2[2], v);
      const sh = SHORE_A[i], dp = DEEP_A[i];
      sr += wi * sh[0]; sg += wi * sh[1]; sb += wi * sh[2]; dr += wi * dp[0]; dg += wi * dp[1]; db += wi * dp[2];
    }
    // 大きな色むらと細かい斑（明るさを ±、ほんの少し暖色/寒色へ）
    { const lum = 1 + (v3 - 0.5) * 0.22 + (v2 - 0.5) * 0.12; r *= lum * (1 + (v3 - 0.5) * 0.06); g *= lum; b *= lum * (1 - (v3 - 0.5) * 0.06); }
    // 平原・最果て: 錆の斑 / 湿地・水没: 苔 / 最果て: 紫がかった岩
    if (w[I_PLAINS] > 0.05 || w[I_FAR] > 0.05) {
      const k = _sm(0.62, 0.8, v2 * 0.6 + v3 * 0.4 + nF(x / 33 + 5, z / 33) * 0.2) * (w[I_PLAINS] * 0.55 + w[I_FAR] * 0.35);
      r = _lp(r, RUST[0], k); g = _lp(g, RUST[1], k); b = _lp(b, RUST[2], k);
    }
    if (w[I_MARSH] > 0.05 || w[I_DROWNED] > 0.05) {
      const k = _sm(0.45, 0.75, v2) * (w[I_MARSH] * 0.7 + w[I_DROWNED] * 0.5);
      r = _lp(r, MOSS[0], k); g = _lp(g, MOSS[1], k); b = _lp(b, MOSS[2], k);
    }
    if (w[I_FAR] > 0.05) {
      const k = _sm(0.4, 0.8, v3) * w[I_FAR] * 0.45;
      r = _lp(r, FARV[0], k); g = _lp(g, FARV[1], k); b = _lp(b, FARV[2], k);
    }
    // 灰の積もり: 灰の海に近いほど、平らな場所に灰が積もる（斜面には積もらない）
    {
      const near = w[I_ASH];
      if (near > 0.02) {
        const k = near * (1 - _sm(0.25, 0.7, slope)) * (0.55 + 0.35 * v2);
        // 灰の砂紋（風の筋）と、湿って暗い灰の斑
        const dune = 0.5 + 0.5 * Math.sin(x * 0.045 + z * 0.018 + nF(x / 90, z / 90) * 5), dk = (0.86 + 0.2 * dune) * (1 - 0.18 * _sm(0.62, 0.8, v3));
        r = _lp(r, ASHC[0] * (0.9 + 0.15 * v) * dk, k); g = _lp(g, ASHC[1] * (0.9 + 0.15 * v) * dk, k); b = _lp(b, ASHC[2] * (0.9 + 0.15 * v) * dk, k);
      } else {
        const ak = nF(x / 140 + 90, z / 140 + 20) * 0.5 + 0.5;
        const k = _sm(0.66, 0.85, ak) * (1 - _sm(0.2, 0.55, slope)) * 0.35 * (w[I_SNOW] < 0.3 && w[I_DESERT] < 0.5 ? 1 : 0);
        if (k > 0) { r = _lp(r, 0.46, k); g = _lp(g, 0.45, k); b = _lp(b, 0.44, k); }
      }
    }
    // 雪の高地: 標高で雪線（ふち）。岩肌が雪線の下に出て、急斜面は雪が落ちて岩が見え、窪みに雪が溜まる
    if (w[I_SNOW] > 0.05) {
      const edge = nF(x / 90, z / 90) * 60 + nF(x / 28, z / 28) * 14;
      const snowK = _sm(380, 560, h + edge) * w[I_SNOW] * (1 - _sm(0.7, 1.3, slope) * 0.7);
      const grey = (1 - _sm(380, 560, h)) * w[I_SNOW];
      r = _lp(r, 0.5, grey * 0.7); g = _lp(g, 0.48, grey * 0.7); b = _lp(b, 0.45, grey * 0.7);
      const drift = _sm(0.15, 0.6, v2) * (1 - _sm(0.1, 0.5, slope)) * w[I_SNOW] * 0.25;
      r = _lp(r, SNOWC[0], Math.min(1, snowK + drift)); g = _lp(g, SNOWC[1], Math.min(1, snowK + drift)); b = _lp(b, SNOWC[2], Math.min(1, snowK + drift));
      // 雪の影（青みがかる）
      const sb2 = snowK * (1 - v2) * 0.10; r -= sb2 * 1.0; g -= sb2 * 0.6; b += sb2 * 0.2;
    }
    if (w[I_FAR] > 0.05) {
      const band = 0.85 + 0.15 * Math.sin(h * 0.12);
      r *= band; g *= band; b *= band;
    }
    if (w[I_CITY] > 0.3) {
      const mx = ((x % 64) + 64) % 64, mz = ((z % 64) + 64) % 64;
      if (mx < 14 || mz < 14) {
        const k = (w[I_CITY] - 0.3) / 0.7, cr = 0.9 + 0.2 * v2;
        r = _lp(r, ASPH[0] * cr, k); g = _lp(g, ASPH[1] * cr, k); b = _lp(b, ASPH[2] * cr, k);
        // 道の中央のかすれた線
        if ((mx > 6 && mx < 8 && mz >= 14) || (mz > 6 && mz < 8 && mx >= 14)) { const sk = k * 0.35 * (v2 > 0.45 ? 1 : 0.3); r = _lp(r, 0.5, sk); g = _lp(g, 0.48, sk); b = _lp(b, 0.42, sk); }
      }
    }
    const rk = S.roadInfo(x, z);
    if (rk > 0.5) {
      const k = _sm(0.5, 0.9, rk) * _sm(0.2, 0.5, w[I_DESERT]);
      const cr = 0.88 + 0.22 * v2;           // ひびと砂のむら
      r = _lp(r, ASPH[0] * cr, k); g = _lp(g, ASPH[1] * cr, k); b = _lp(b, ASPH[2] * cr, k);
      // 中央線（かすれた黄）と路肩の砂
      const dz = Math.abs(z - S.hwZ(x));
      if (dz < 0.5) { const lk = k * (v2 > 0.4 ? 0.55 : 0.12) * ((((x / 6) % 2) + 2) % 2 < 1 ? 1 : 0.25); r = _lp(r, STRIPE[0], lk); g = _lp(g, STRIPE[1], lk); b = _lp(b, STRIPE[2], lk); }
      if (rk < 0.75) { const sk = (0.75 - rk) / 0.25 * k * 0.5; r = _lp(r, 0.74, sk); g = _lp(g, 0.62, sk); b = _lp(b, 0.42, sk); }
    }
    const steep = _sm(0.55, 1.1, slope) * (1 - w[I_SNOW] * 0.4);
    // 岩は暗い層と明るい層が縞になる
    const rockV = 0.92 + 0.16 * Math.sin(h * 0.45 + v2 * 2.5);
    r = _lp(r, ROCK[0] * rockV, steep); g = _lp(g, ROCK[1] * rockV, steep); b = _lp(b, ROCK[2] * rockV, steep);
    // 水辺: 岸（濡れて暗い/地域の岸の色）→ 水の中（深いほど暗く）
    if (h < 3.2) {
      const wet = _sm(3.2, 0.6, h) * (1 - steep * 0.6);
      const sk = wet * 0.55; r = _lp(r, sr * (0.9 + 0.2 * v2), sk); g = _lp(g, sg * (0.9 + 0.2 * v2), sk); b = _lp(b, sb * (0.9 + 0.2 * v2), sk);
      r *= 1 - wet * 0.12; g *= 1 - wet * 0.12; b *= 1 - wet * 0.1;
    }
    if (h < 0.6) {
      const k = _sm(0.6, -2, h); r = _lp(r, MUD[0], k); g = _lp(g, MUD[1], k); b = _lp(b, MUD[2], k);
      const dk = _sm(-1.5, -9, h);
      r = _lp(r, dr, dk); g = _lp(g, dg, dk); b = _lp(b, db, dk);
    }
    out[0] = r < 0 ? 0 : r > 1 ? 1 : r; out[1] = g < 0 ? 0 : g > 1 ? 1 : g; out[2] = b < 0 ? 0 : b > 1 ? 1 : b;
    return out;
  };

  S.inWorld = (x, z) => x > S.WORLD.minX && x < S.WORLD.maxX && z > S.WORLD.minZ && z < S.WORLD.maxZ;
  S.nearPOI = function (x, z, extra) {
    for (const p of S.POIS) { const dx = x - p.x, dz = z - p.z; const rr = p.flatR + (extra || 0); if (dx * dx + dz * dz < rr * rr) return p; }
    return null;
  };

  // ---- loot ----
  S.LOOT_KINDS = {
    crate: '木箱', car: '車のトランク', locker: 'ロッカー', barrel: 'ドラム缶', cabinet: '戸棚', toolbox: '工具箱', cache: '隠された物資'
  };
  S.rollLoot = function (id, kind, tier, farK) {
    const rnd = S.mulberry32(S.hashStr(id) ^ 0x5bd1e995);
    const fk = farK || 0;
    const q = (a, b) => Math.floor(a + rnd() * (b - a + 1));
    const m = 1 + 0.35 * (tier - 1);
    const L = {};
    const add = (k, n) => { n = Math.round(n); if (n > 0) L[k] = (L[k] || 0) + n; };
    switch (kind) {
      case 'crate':
        add('scrap', q(2, 4) * m); if (rnd() < 0.5) add('parts', q(1, 2) * (tier >= 3 ? 1.5 : 1));
        if (rnd() < 0.25) add('food', q(1, 2)); if (rnd() < 0.03 * tier) add('rare', 1); break;
      case 'car':
        if (rnd() < 0.65) add('fuel', q(8, 18)); add('scrap', q(2, 4) * m); if (rnd() < 0.4) add('parts', q(1, 2)); break;
      case 'locker':
        if (rnd() < 0.6) add('food', q(1, 2)); if (rnd() < 0.55) add('water', q(1, 2)); if (rnd() < 0.2) add('medkit', 1);
        if (rnd() < 0.25) add('flare', q(2, 3)); add('scrap', q(1, 2) * m); if (rnd() < 0.04 * tier) add('rare', 1); break;
      case 'barrel':
        if (rnd() < 0.82) add('fuel', q(10, 24)); add('scrap', q(1, 2)); break;
      case 'cabinet':
        add('food', q(1, 3)); if (rnd() < 0.7) add('water', q(1, 2)); if (rnd() < 0.3) add('scrap', q(1, 3) * m); break;
      case 'toolbox':
        add('parts', q(1, 3) * m); add('scrap', q(1, 3)); if (rnd() < 0.08 * tier) add('rare', 1); break;
      case 'cache':
        add('scrap', q(5, 7) * m); add('parts', q(2, 3) * m); add('rare', q(1, 2) + Math.floor(tier / 3)); add('fuel', q(15, 25));
        if (rnd() < 0.6) add('flare', 3); if (rnd() < 0.5) add('medkit', 1); break;
    }
    if (kind === 'bike') return {};
    // 1か所あたりの量を増やし、出発点から遠いほどさらに増やす
    const mul = S.LOOT_BULK * S.farRewardMul(fk);
    for (const k of ['scrap', 'parts', 'fuel']) if (L[k]) L[k] = Math.max(1, Math.round(L[k] * mul));
    for (const k of ['food', 'water', 'flare']) if (L[k]) L[k] = Math.max(1, Math.round(L[k] * 1.35));
    if (L.rare) L.rare = Math.round(L.rare * (1 + 0.05 * fk));
    // 遠い土地だけで見つかる高級品
    const rareBonus = { crate: 1, locker: 0.8, toolbox: 1.6, cache: 2, car: 0.5, barrel: 0.3, cabinet: 0.4 }[kind] || 0;
    if (fk > 0 && rnd() < 0.012 * fk * rareBonus) add('rare', 1 + (rnd() < 0.02 * fk ? 1 : 0));
    const hiBonus = { car: 1, barrel: 1.3, cache: 2, crate: 0.4, toolbox: 0.3 }[kind] || 0;
    if (fk > 1.5 && rnd() < Math.min(0.6, 0.045 * fk * hiBonus)) add('hifuel', Math.round(q(1, 2) * (1 + 0.12 * fk)));
    if (Object.keys(L).length === 0) add('scrap', 1);
    return L;
  };

  // ---- chunk content builder ----
  function Ctx(key, tier) { this.key = key; this.tier = tier; this.prims = []; this.cols = []; this.loot = []; this.enemies = []; this.lights = []; this.ramps = []; this.n = 0; }
  const P = Ctx.prototype;
  P.box = function (x, y, z, w, h, d, ry, c, collide, rx, rz) {
    this.prims.push({ t: 'box', x, y, z, w, h, d, ry: ry || 0, rx: rx || 0, rz: rz || 0, c });
    if (collide) this.cols.push({ t: 'box', x, z, hw: w / 2, hd: d / 2, cs: Math.cos(ry || 0), sn: Math.sin(ry || 0), y0: y, y1: y + h });
  };
  P.colBox = function (x, y, z, w, h, d, ry) { this.cols.push({ t: 'box', x, z, hw: w / 2, hd: d / 2, cs: Math.cos(ry || 0), sn: Math.sin(ry || 0), y0: y, y1: y + h }); };
  P.cyl = function (x, y, z, rt, rb, h, seg, c, collide, rx, rz, ry) {
    this.prims.push({ t: 'cyl', x, y, z, rt, rb, h, seg: seg || 7, c, rx: rx || 0, rz: rz || 0, ry: ry || 0 });
    if (collide) this.cols.push({ t: 'cyl', x, z, r: Math.max(rt, rb), y0: y, y1: y + h });
  };
  P.rock = function (x, y, z, s, c, collide, sy) {
    this.prims.push({ t: 'rock', x, y, z, s, sy: sy || 0.75, c, ry: (x * 13.1 + z * 7.3) % 6.28 });
    if (collide) this.cols.push({ t: 'cyl', x, z, r: s * 0.85, y0: y - s, y1: y + s * (sy || 0.75) * 0.85 });
  };
  P.dome = function (x, y, z, r, c, collide) {
    this.prims.push({ t: 'dome', x, y, z, r, c });
    if (collide) this.cols.push({ t: 'cyl', x, z, r: r * 0.92, y0: y, y1: y + r * 0.9 });
  };
  P.addLoot = function (kind, x, y, z, tierBoost) {
    const id = this.key + '_' + (this.n++);
    this.loot.push({ id, kind, x, y, z, tier: Math.min(5, this.tier + (tierBoost || 0)) });
  };
  P.light = function (x, y, z, color, blink) { this.lights.push({ x, y, z, color, blink: !!blink }); };
  // ジャンプ台: (x,z) が中心、ry の向きの -z 側が高い。W 幅, L 長さ, rise 高さ
  P.ramp = function (x, z, ry, W, L, rise) {
    const g = S.groundAt(x, z);
    const cs = Math.cos(ry), sn = Math.sin(ry);
    const a = Math.atan2(rise, L), len = Math.hypot(L, rise);
    const wood = [0.5, 0.36, 0.22], dark = [0.3, 0.22, 0.15], stripe = [0.78, 0.42, 0.16];
    const tx = (lx, lz) => x + lx * cs + lz * sn, tz = (lx, lz) => z - lx * sn + lz * cs;
    // 斜めの板（中心を軸に傾ける）
    this.prims.push({ t: 'box', x, y: g + rise / 2 - 0.25, z, w: W, h: 0.3, d: len, ry, rx: a, rz: 0, c: wood });
    this.prims.push({ t: 'box', x: tx(0, -L / 2 + 0.25), y: g + rise - 0.2, z: tz(0, -L / 2 + 0.25), w: W + 0.05, h: 0.12, d: 0.4, ry, rx: a, rz: 0, c: stripe });
    // 高い側の支え
    this.prims.push({ t: 'box', x: tx(0, -L / 2 + 0.3), y: g - 0.3, z: tz(0, -L / 2 + 0.3), w: W, h: rise + 0.2, d: 0.6, ry, rx: 0, rz: 0, c: dark });
    for (const sx of [-1, 1]) this.prims.push({ t: 'box', x: tx(sx * (W / 2 - 0.1), -L / 4), y: g - 0.3, z: tz(sx * (W / 2 - 0.1), -L / 4), w: 0.2, h: rise * 0.55, d: L / 2, ry, rx: 0, rz: 0, c: dark });
    this.cols.push({ t: 'box', x: tx(0, -L / 2 + 0.3), z: tz(0, -L / 2 + 0.3), hw: W / 2, hd: 0.3, cs, sn, y0: g - 0.3, y1: g + rise - 0.1 });
    this.ramps.push({ x, z, cs, sn, hw: W / 2, hl: L / 2, rise, g });
  };
  // ローカル座標系（回転つき）
  P.frame = function (ox, oz, ry) {
    const cs = Math.cos(ry), sn = Math.sin(ry), self = this;
    // ローカル(lx,lz)→ワールド: x = ox + lx*cs + lz*sn, z = oz - lx*sn + lz*cs (three.js のY回転と一致)
    const tx = (lx, lz) => ox + lx * cs + lz * sn, tz = (lx, lz) => oz - lx * sn + lz * cs;
    return {
      x: tx, z: tz, ry,
      box(lx, y, lz, w, h, d, c, collide, lry, rx, rz) { self.box(tx(lx, lz), y, tz(lx, lz), w, h, d, ry + (lry || 0), c, collide, rx, rz); },
      cyl(lx, y, lz, rt, rb, h, seg, c, collide, rx, rz, lry) { self.cyl(tx(lx, lz), y, tz(lx, lz), rt, rb, h, seg, c, collide, rx, rz, ry + (lry || 0)); },
      loot(kind, lx, y, lz, tb) { self.addLoot(kind, tx(lx, lz), y, tz(lx, lz), tb); },
      rock(lx, y, lz, s, c, collide) { self.rock(tx(lx, lz), y, tz(lx, lz), s, c, collide); },
      dome(lx, y, lz, r, c, collide) { self.dome(tx(lx, lz), y, tz(lx, lz), r, c, collide); },
      light(lx, y, lz, color, blink) { self.light(tx(lx, lz), y, tz(lx, lz), color, blink); }
    };
  };
  S.Ctx = Ctx;

  const C = {
    wood: [0.45, 0.32, 0.2], woodD: [0.33, 0.24, 0.16], rust: [0.52, 0.3, 0.18], rustD: [0.38, 0.22, 0.14],
    conc: [0.6, 0.58, 0.55], concD: [0.45, 0.44, 0.42], glass: [0.16, 0.19, 0.22], metal: [0.48, 0.5, 0.52],
    metalD: [0.3, 0.31, 0.33], white: [0.88, 0.88, 0.86], red: [0.6, 0.18, 0.14], toxic: [0.42, 0.55, 0.16],
    bark: [0.3, 0.26, 0.22], pine: [0.18, 0.27, 0.2], snow: [0.93, 0.95, 0.98], sand: [0.78, 0.64, 0.42],
    asph: [0.22, 0.22, 0.23], blue: [0.28, 0.36, 0.45], green: [0.3, 0.4, 0.3], yellow: [0.72, 0.6, 0.22],
    bone: [0.8, 0.77, 0.7], black: [0.08, 0.08, 0.09], rock: [0.45, 0.41, 0.37], redrock: [0.58, 0.38, 0.3]
  };
  S.COL = C;
  const pick = (rnd, arr) => arr[Math.floor(rnd() * arr.length)];
  const jitter = (rnd, c, a) => [S.clamp(c[0] + (rnd() - 0.5) * a, 0, 1), S.clamp(c[1] + (rnd() - 0.5) * a, 0, 1), S.clamp(c[2] + (rnd() - 0.5) * a, 0, 1)];

  // 開いた廃屋（3面+入口つきの壁、屋根は一部）
  function ruin(ctx, rnd, x, z, w, d, hgt, ry, col, lootKinds, roofChance) {
    const g = S.groundAt(x, z);
    const f = ctx.frame(x, z, ry);
    const t = 0.4, y0 = g - 0.6, H = hgt + 0.6;
    f.box(0, y0, -d / 2 + t / 2, w, H, t, col, true);
    f.box(-w / 2 + t / 2, y0, 0, t, H, d, col, true);
    f.box(w / 2 - t / 2, y0, 0, t, H * (0.6 + rnd() * 0.4), d, col, true);
    const gap = 1.8, seg = (w - gap) / 2;
    f.box(-w / 2 + seg / 2, y0, d / 2 - t / 2, seg, H * (0.7 + rnd() * 0.3), t, col, true);
    f.box(w / 2 - seg / 2, y0, d / 2 - t / 2, seg, H, t, col, true);
    if (rnd() < (roofChance === undefined ? 0.45 : roofChance)) f.box(0, g + hgt, -d / 4, w + 0.4, 0.3, d / 2 + 0.4, jitter(rnd, C.woodD, 0.1), true);
    f.box(0, g - 0.55, 0, w - 0.2, 0.6, d - 0.2, C.concD, false); // 床
    const n = lootKinds.length;
    for (let i = 0; i < n; i++) {
      const lx = (i - (n - 1) / 2) * Math.min(1.6, (w - 1.6) / Math.max(1, n)), lz = -d / 2 + 0.9;
      const k = lootKinds[i];
      if (k === 'locker') f.box(lx, g, lz, 0.6, 1.9, 0.5, jitter(rnd, C.blue, 0.1), true);
      else if (k === 'cabinet') f.box(lx, g, lz, 1.0, 1.2, 0.5, jitter(rnd, C.wood, 0.1), true);
      else if (k === 'toolbox') { f.box(lx, g, lz, 1.2, 0.8, 0.6, C.woodD, true); f.box(lx, g + 0.8, lz, 0.5, 0.3, 0.3, C.red, false); }
      else f.box(lx, g, lz, 0.9, 0.9, 0.9, jitter(rnd, C.wood, 0.12), true);
      f.loot(k, lx, g + (k === 'toolbox' ? 1.0 : 0.9), lz);
    }
    return g;
  }
  function car(ctx, rnd, x, z, ry, sink, lootP) {
    const g = S.groundAt(x, z) - (sink || 0);
    const f = ctx.frame(x, z, ry);
    const col = jitter(rnd, pick(rnd, [C.rust, C.blue, C.red, C.white, C.yellow, C.green]), 0.12);
    f.box(0, g + 0.3, 0, 1.8, 0.8, 4.3, col, false);
    f.box(0, g + 1.1, 0.25, 1.6, 0.6, 2.2, jitter(rnd, col, 0.1), false);
    f.box(0, g + 1.15, -0.9, 1.5, 0.45, 0.06, C.glass, false);
    for (const sx of [-0.78, 1.02]) for (const sz of [-1.4, 1.4]) f.cyl(sx, g + 0.32, sz, 0.34, 0.34, 0.25, 6, C.black, false, 0, Math.PI / 2);
    ctx.colBox(x, g, z, 1.9, 1.7, 4.4, ry);
    if (rnd() < (lootP === undefined ? 0.8 : lootP)) f.loot('car', 0, g + 1.2, 2.2);
  }
  function crateAt(ctx, rnd, x, z, kind) {
    const g = S.groundAt(x, z);
    if (kind === 'barrel') { ctx.cyl(x, g, z, 0.36, 0.36, 0.95, 8, jitter(rnd, ctx._toxic ? C.toxic : C.rust, 0.1), true); ctx.addLoot('barrel', x, g + 1.0, z); }
    else if (kind === 'locker') { ctx.box(x, g, z, 0.6, 1.9, 0.5, rnd() * 6.28, jitter(rnd, C.blue, 0.1), true); ctx.addLoot('locker', x, g + 1.2, z); }
    else { ctx.box(x, g, z, 0.9, 0.9, 0.9, rnd() * 6.28, jitter(rnd, C.wood, 0.12), true); ctx.addLoot('crate', x, g + 0.95, z); }
  }
  function deadTree(ctx, rnd, x, z, col) {
    const g = S.groundAt(x, z), h = 4 + rnd() * 4;
    ctx.cyl(x, g - 0.3, z, 0.12, 0.28, h, 5, col || C.bark, true);
    const n = 2 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.28, y = g + h * (0.45 + rnd() * 0.45), L = 1.2 + rnd() * 1.8;
      ctx.box(x + Math.sin(a) * L * 0.4, y, z + Math.cos(a) * L * 0.4, 0.14, L, 0.14, a, col || C.bark, false, 0.9, 0);
    }
  }
  function pine(ctx, rnd, x, z, snowy) {
    const g = S.groundAt(x, z), h = 5 + rnd() * 5, r = 1.6 + rnd() * 1.2;
    ctx.cyl(x, g - 0.2, z, 0.2, 0.3, 1.6, 5, C.bark, true);
    ctx.cyl(x, g + 1.2, z, 0, r, h, 6, snowy ? jitter(rnd, [0.7, 0.76, 0.78], 0.06) : jitter(rnd, C.pine, 0.05), false);
    if (snowy) ctx.cyl(x, g + 1.2 + h * 0.55, z, 0, r * 0.5, h * 0.45, 6, C.snow, false);
  }
  function rockAt(ctx, rnd, x, z, s, col) {
    const g = S.groundAt(x, z);
    ctx.rock(x, g, z, s, jitter(rnd, col || C.rock, 0.08), s > 0.8, 0.6 + rnd() * 0.4);
  }
  function pole(ctx, rnd, x, z, ry) {
    const g = S.groundAt(x, z);
    ctx.cyl(x, g - 0.5, z, 0.13, 0.16, 8.5, 5, C.woodD, true, rnd() < 0.3 ? 0.15 : 0, 0);
    ctx.box(x, g + 7.2, z, 2.2, 0.15, 0.15, ry, C.woodD, false);
  }
  function container(ctx, rnd, x, z, ry) {
    const g = S.groundAt(x, z);
    const col = jitter(rnd, pick(rnd, [C.rust, C.blue, C.green, C.red]), 0.1);
    const f = ctx.frame(x, z, ry);
    f.box(0, g - 0.2, 0, 2.4, 2.6, 6, col, true);
    f.box(0, g + 2.4, 0, 2.45, 0.08, 6.05, jitter(rnd, col, 0.1), false);
    if (rnd() < 0.7) { f.box(0, g, 3.6, 0.9, 0.9, 0.9, jitter(rnd, C.wood, 0.1), true); f.loot('crate', 0, g + 0.95, 3.6); }
  }
  function rubble(ctx, rnd, x, z, col) {
    const g = S.groundAt(x, z);
    const n = 3 + Math.floor(rnd() * 4);
    for (let i = 0; i < n; i++) ctx.box(x + (rnd() - 0.5) * 4, g - 0.3, z + (rnd() - 0.5) * 4, 0.6 + rnd() * 1.4, 0.4 + rnd() * 0.8, 0.6 + rnd() * 1.4, rnd() * 6.28, jitter(rnd, col || C.concD, 0.12), false, (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.6);
  }
  function tower(ctx, rnd, x, z, w, d, h, col) {
    const g = S.groundAt(x, z) - 1;
    ctx.box(x, g, z, w, h, d, 0, col, true);
    const bands = Math.min(22, Math.floor(h / 4));
    for (let i = 1; i < bands; i++) {
      if (rnd() < 0.18) continue;
      ctx.box(x, g + i * 4 - 1.4, z, w + 0.12, 1.3, d + 0.12, 0, C.glass, false);
    }
    if (rnd() < 0.55) {
      const tw = w * (0.5 + rnd() * 0.35), td = d * (0.5 + rnd() * 0.35), th = 3 + rnd() * 10;
      ctx.box(x + (rnd() - 0.5) * (w - tw), g + h, z + (rnd() - 0.5) * (d - td), tw, th, td, 0, jitter(rnd, col, 0.06), true);
    } else if (rnd() < 0.5) {
      ctx.box(x, g + h, z, w * 0.3, 1.2, d * 0.3, 0, C.metalD, false);
    }
    return g + h;
  }

  Object.assign(S._wg = S._wg || {}, {  // ← ファイル間の共有（README「ファイルをまたぐ名前」参照）
    C, Ctx, I_CITY, I_DESERT, I_DROWNED, I_FAR, I_MARSH, I_PLAINS, NR, R,
    car, container, crateAt, deadTree, jitter, pick, pine, pole, rockAt, rubble,
    ruin, tower
  });
})(SKY);

/* ==== 13_worldgen_place.js ====
 * 世界の生成（配置）：地域ごとの小物・都市ブロック・チャンクの中身（物資・敵・ジャンプ台）・当たり判定の収集・ジャンプ台の高さ
 * build.py が番号順につないで 灰空の航路.html を作る。どこに何があるかは README.md を参照。
 */
(function (S) {
  const { C, Ctx, I_CITY, I_DESERT, I_DROWNED, I_FAR, I_MARSH, I_PLAINS } = S._wg;  // ← ファイル間の共有（README「ファイルをまたぐ名前」参照）
  const { NR, R, car, container, crateAt, deadTree, jitter, pick } = S._wg;  // ← ファイル間の共有（README「ファイルをまたぐ名前」参照）
  const { pine, pole, rockAt, rubble, ruin, tower } = S._wg;  // ← ファイル間の共有（README「ファイルをまたぐ名前」参照）
  // ---- 地域ごとの配置 ----
  const placers = {
    plains(ctx, rnd, x, z) {
      const r = rnd();
      if (r < 0.1) { ruin(ctx, rnd, x, z, 6 + rnd() * 4, 6 + rnd() * 4, 3 + rnd() * 1.5, Math.floor(rnd() * 4) * Math.PI / 2, jitter(rnd, C.wood, 0.1), rnd() < 0.5 ? ['cabinet', 'crate'] : ['locker', 'toolbox']); return 3; }
      if (r < 0.2) { car(ctx, rnd, x, z, rnd() * 6.28, 0); return 1; }
      if (r < 0.26) { container(ctx, rnd, x, z, rnd() * 6.28); return 1; }
      if (r < 0.34) { crateAt(ctx, rnd, x, z, rnd() < 0.5 ? 'barrel' : 'crate'); return 1; }
      if (r < 0.55) { deadTree(ctx, rnd, x, z); return 0; }
      if (r < 0.7) { rockAt(ctx, rnd, x, z, 0.6 + rnd() * 2.2); return 0; }
      if (r < 0.78) { pole(ctx, rnd, x, z, rnd() * 6.28); return 0; }
      return 0;
    },
    desert(ctx, rnd, x, z) {
      const r = rnd();
      if (r < 0.06) { ruin(ctx, rnd, x, z, 6 + rnd() * 3, 6 + rnd() * 3, 3, Math.floor(rnd() * 4) * Math.PI / 2, jitter(rnd, C.sand, 0.08), ['crate', 'cabinet'], 0.3); return 2; }
      if (r < 0.12) { car(ctx, rnd, x, z, rnd() * 6.28, 0.6); return 1; }
      if (r < 0.18) { crateAt(ctx, rnd, x, z, 'barrel'); return 1; }
      if (r < 0.4) { rockAt(ctx, rnd, x, z, 0.8 + rnd() * 3, C.sand); return 0; }
      if (r < 0.48) { const g = S.groundAt(x, z); const f = ctx.frame(x, z, rnd() * 6.28); f.box(-3, g - 0.5, 0, 0.3, 7, 0.3, C.metalD, true); f.box(3, g - 0.5, 0, 0.3, 7, 0.3, C.metalD, true); f.box(0, g + 4, 0, 8, 3, 0.2, jitter(rnd, pick(rnd, [C.red, C.blue, C.yellow, C.white]), 0.2), true); return 0; }
      if (r < 0.55) { const g = S.groundAt(x, z); ctx.cyl(x, g - 0.3, z, 0.25, 0.3, 2 + rnd() * 2, 6, C.green, true); return 0; }
      return 0;
    },
    drowned(ctx, rnd, x, z) {
      const g = S.groundAt(x, z);
      const r = rnd();
      if (r < 0.22 && g < 1) {
        const w = 10 + rnd() * 12, d = 10 + rnd() * 12, top = 3 + rnd() * 10;
        const col = jitter(rnd, pick(rnd, [C.conc, C.white, C.blue, C.rust]), 0.1);
        ctx.box(x, g - 2, z, w, top - g + 2, d, 0, col, true);
        ctx.box(x, top - 3, z, w + 0.1, 1.2, d + 0.1, 0, C.glass, false);
        ctx.box(x, top, z - d / 2 + 0.15, w, 0.9, 0.3, 0, jitter(rnd, col, 0.1), true);
        if (rnd() < 0.75) { const k = pick(rnd, ['crate', 'locker', 'toolbox', 'cabinet']); ctx.box(x + 1, top, z, 0.9, 0.9, 0.9, 0, jitter(rnd, C.wood, 0.1), true); ctx.addLoot(k, x + 1, top + 0.95, z); }
        if (rnd() < 0.35) { ctx.box(x - 2, top, z + 1, 0.9, 0.9, 0.9, 0.4, jitter(rnd, C.wood, 0.1), true); ctx.addLoot('crate', x - 2, top + 0.95, z + 1); }
        if (S.wgDetail) S.wgDetail.drowned(ctx, x, z, w, d, top, g, col);   // v7.18: 崩れた塊・鉄筋・傾いたスラブ・窓（飾りだけ。当たり判定と rnd() は増やさない。13b_worldgen_detail.js）
        return 2;
      }
      if (r < 0.3 && g < -0.5) { const f = ctx.frame(x, z, rnd() * 6.28); f.box(0, -0.9, 0, 2.2, 1.3, 6, jitter(rnd, C.white, 0.15), true, 0, 0.25, 0); if (rnd() < 0.6) f.loot('locker', 0, 0.6, 0); return 1; }
      if (r < 0.42 && g > 0.3) { ruin(ctx, rnd, x, z, 6 + rnd() * 3, 6 + rnd() * 3, 3, Math.floor(rnd() * 4) * Math.PI / 2, jitter(rnd, C.white, 0.1), ['locker', 'crate']); return 2; }
      if (r < 0.52 && g > 0.3) { deadTree(ctx, rnd, x, z); return 0; }
      if (r < 0.6) { pole(ctx, rnd, x, z, rnd() * 6.28); return 0; }
      return 0;
    },
    marsh(ctx, rnd, x, z) {
      ctx._toxic = true;
      const r = rnd();
      if (r < 0.09) {
        const g = S.groundAt(x, z), ry = Math.floor(rnd() * 4) * Math.PI / 2, f = ctx.frame(x, z, ry);
        const w = 5 + rnd() * 2, d = 5 + rnd() * 2, fy = Math.max(g, 0.2) + 1.0;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.box(sx * (w / 2 - 0.3), Math.min(g, 0) - 1, sz * (d / 2 - 0.3), 0.3, fy - Math.min(g, 0) + 1, 0.3, C.woodD, true);
        f.box(0, fy - 0.3, 0, w, 0.3, d, C.woodD, true);
        f.box(0, fy, -d / 2 + 0.2, w, 2.6, 0.3, C.wood, true);
        f.box(-w / 2 + 0.2, fy, 0, 0.3, 2.6, d, C.wood, true);
        f.box(w / 2 - 0.2, fy, -0.8, 0.3, 2.6, d - 1.6, C.wood, true);
        f.box(0, fy + 2.6, 0, w + 0.5, 0.25, d + 0.5, C.woodD, true, 0, 0.12, 0);
        f.box(1.2, fy - 0.8, d / 2 + 0.6, 1.2, 0.3, 1.2, C.woodD, true);
        f.box(0, fy, -d / 2 + 0.9, 0.9, 0.9, 0.9, C.wood, true); f.loot(rnd() < 0.5 ? 'toolbox' : 'crate', 0, fy + 0.95, -d / 2 + 0.9);
        f.box(-1.4, fy, -d / 2 + 0.9, 0.6, 1.9, 0.5, C.blue, true); f.loot('locker', -1.4, fy + 1.2, -d / 2 + 0.9);
        return 2;
      }
      if (r < 0.17) { crateAt(ctx, rnd, x, z, 'barrel'); return 1; }
      if (r < 0.22) { crateAt(ctx, rnd, x, z, rnd() < 0.5 ? 'crate' : 'locker'); return 1; }
      if (r < 0.3) { const g = S.groundAt(x, z); ctx.box(x, g - 0.5, z, 1.3, 1.3, 10 + rnd() * 14, rnd() * 6.28, jitter(rnd, C.rustD, 0.1), true); return 0; }
      if (r < 0.62) { deadTree(ctx, rnd, x, z, [0.24, 0.24, 0.2]); return 0; }
      if (r < 0.7) { rockAt(ctx, rnd, x, z, 0.5 + rnd() * 1.2, [0.3, 0.32, 0.22]); return 0; }
      return 0;
    },
    snow(ctx, rnd, x, z) {
      const r = rnd();
      const g = S.groundAt(x, z);
      if (r < 0.06 && S.slopeAt(x, z) < 0.35) { ruin(ctx, rnd, x, z, 5 + rnd() * 3, 6 + rnd() * 3, 3, Math.floor(rnd() * 4) * Math.PI / 2, jitter(rnd, C.woodD, 0.08), ['cabinet', 'locker'], 0.9); return 2; }
      if (r < 0.1) { crateAt(ctx, rnd, x, z, rnd() < 0.5 ? 'crate' : 'locker'); return 1; }
      if (r < 0.45 && g < 820) { pine(ctx, rnd, x, z, g > 480); return 0; }
      if (r < 0.65) { rockAt(ctx, rnd, x, z, 0.8 + rnd() * 3.5, g > 520 ? [0.7, 0.72, 0.76] : C.rock); return 0; }
      return 0;
    },
    ash(ctx, rnd, x, z) {
      const r = rnd();
      if (r < 0.04) { car(ctx, rnd, x, z, rnd() * 6.28, 0.9, 0.25); return 1; }
      if (r < 0.1) { rockAt(ctx, rnd, x, z, 1 + rnd() * 3, [0.38, 0.37, 0.36]); return 0; }
      if (r < 0.13) { const g = S.groundAt(x, z); ctx.box(x, g - 1, z, 0.6, 6 + rnd() * 8, 0.6, rnd() * 6.28, C.metalD, true, (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.6); return 0; }
      return 0;
    },
    far(ctx, rnd, x, z) {
      const r = rnd();
      const g = S.groundAt(x, z);
      if (r < 0.06) { ruin(ctx, rnd, x, z, 6 + rnd() * 3, 6 + rnd() * 3, 3.2, Math.floor(rnd() * 4) * Math.PI / 2, jitter(rnd, C.white, 0.06), ['toolbox', 'locker', 'crate'], 0.6); return 3; }
      if (r < 0.1) { ctx.box(x, g - 1, z, 1.6, 9 + rnd() * 9, 0.8, rnd() * 6.28, C.black, true); return 0; }
      if (r < 0.16) { crateAt(ctx, rnd, x, z, rnd() < 0.5 ? 'crate' : 'barrel'); return 1; }
      if (r < 0.2) { ctx.cyl(x, g - 0.5, z, 1.6, 1.6, 3, 8, C.white, true); ctx.dome(x, g + 2.5, z, 1.6, C.white, false); if (rnd() < 0.7) ctx.addLoot('toolbox', x + 1.7, g + 0.6, z); return 1; }
      if (r < 0.45) { rockAt(ctx, rnd, x, z, 1 + rnd() * 3, C.redrock); return 0; }
      return 0;
    }
  };

  function cityBlock(ctx, rnd, x0, z0) {
    // 64mセル: 0..14 は道路、14..64 が区画
    const lx = x0 + 14, lz = z0 + 14, L = 50;
    const kind = rnd();
    if (kind < 0.42) {
      const w = 18 + rnd() * 26, d = 18 + rnd() * 26, h = 18 + rnd() * 70;
      tower(ctx, rnd, lx + L / 2, lz + L / 2, w, d, h, jitter(rnd, pick(rnd, [C.conc, C.concD, [0.55, 0.5, 0.45], [0.5, 0.52, 0.55]]), 0.06));
      if (rnd() < 0.6) { const ex = lx + L / 2 + (w / 2 + 2) * (rnd() < 0.5 ? -1 : 1), ez = lz + L / 2; crateAt(ctx, rnd, ex, ez, pick(rnd, ['crate', 'locker'])); }
    } else if (kind < 0.72) {
      for (let i = 0; i < 2; i++) {
        const bx = lx + 12 + i * 25, bz = lz + 12 + rnd() * 25;
        ruin(ctx, rnd, bx, bz, 8 + rnd() * 6, 8 + rnd() * 6, 4 + rnd() * 3, Math.floor(rnd() * 4) * Math.PI / 2, jitter(rnd, pick(rnd, [C.conc, C.concD]), 0.08),
          pick(rnd, [['locker', 'crate'], ['cabinet', 'toolbox'], ['crate', 'crate', 'locker']]), 0.6);
      }
    } else if (kind < 0.86) {
      for (let i = 0; i < 3; i++) rubble(ctx, rnd, lx + rnd() * L, lz + rnd() * L);
      if (rnd() < 0.5) crateAt(ctx, rnd, lx + rnd() * L, lz + rnd() * L, 'crate');
    } else {
      const w = 30 + rnd() * 16, d = 30 + rnd() * 16, h = 8 + rnd() * 8;
      tower(ctx, rnd, lx + L / 2, lz + L / 2, w, d, h, jitter(rnd, C.concD, 0.08));
    }
    // 道路上の車
    if (rnd() < 0.55) car(ctx, rnd, x0 + 7, z0 + 10 + rnd() * 44, (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.5) * 0.5, 0);
    if (rnd() < 0.4) car(ctx, rnd, x0 + 10 + rnd() * 44, z0 + 7, Math.PI / 2 + (rnd() - 0.5) * 0.5, 0);
  }

  S.chunkKey = (cx, cz) => cx + ',' + cz;
  S.genChunk = function (cx, cz) {
    const CH = S.CHUNK, x0 = cx * CH, z0 = cz * CH;
    const key = 'c' + cx + '_' + cz;
    const mid = S.regionAt(x0 + CH / 2, z0 + CH / 2);
    const ctx = new Ctx(key, mid.tier);
    const rnd = S.rngFor(cx, cz, 77);
    if (!S.inWorld(x0 + CH / 2, z0 + CH / 2)) return ctx;
    const w = S.regionWeights(x0 + CH / 2, z0 + CH / 2, new Float32Array(NR));
    // 都市ブロック
    if (w[I_CITY] > 0.25) {
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
        const bx = x0 + i * 64, bz = z0 + j * 64;
        const wc = S.regionWeights(bx + 32, bz + 32)[I_CITY];
        if (wc > 0.45 && !S.nearPOI(bx + 32, bz + 32, 45)) cityBlock(ctx, rnd, bx, bz);
      }
    }
    // 高速道路の車と残骸
    if (w[I_DESERT] > 0.2 && x0 + CH > S.HW_X0 && x0 < S.HW_X1) {
      for (let k = 0; k < 4; k++) {
        const x = x0 + rnd() * CH, zc = S.hwZ(x);
        if (zc < z0 || zc > z0 + CH) continue;
        if (rnd() < 0.55 && !S.nearPOI(x, zc, 10)) {
          const lane = (rnd() < 0.5 ? -1 : 1) * (2 + rnd() * 4);
          const ang = Math.atan2(260 / 950 * Math.cos(x / 950), 1);
          car(ctx, rnd, x, zc + lane, Math.PI / 2 - ang + (rnd() - 0.5) * 0.4, S.roadInfo(x, zc) > 0.5 ? 0 : 0.7);
        }
      }
      // ガードレールの残骸
      if (rnd() < 0.5) {
        const x = x0 + rnd() * CH, zc = S.hwZ(x);
        if (zc > z0 && zc < z0 + CH && S.roadInfo(x, zc) > 0.5) {
          const ang = Math.atan2(260 / 950 * Math.cos(x / 950), 1);
          const g = S.groundAt(x, zc + 8);
          ctx.box(x, g + 0.4, zc + 8, 14, 0.35, 0.15, -ang, C.metal, false);
        }
      }
    }
    // 散発的な配置
    const attempts = Math.round(10 + mid.loot * 3);
    let lootBudget = Math.round(mid.loot * 0.7 + rnd() * 1.5); // 数を少し減らし、そのぶん1か所の量を増やす
    for (let a = 0; a < attempts; a++) {
      const x = x0 + 4 + rnd() * (CH - 8), z = z0 + 4 + rnd() * (CH - 8);
      const ri = S.regionIndexAt(x, z);
      const reg = R[ri];
      if (ri === I_CITY && w[I_CITY] > 0.25) { if (rnd() < 0.15) rubble(ctx, rnd, x, z); continue; }
      if (S.nearPOI(x, z, 12)) continue;
      if (S.roadInfo(x, z) > 0.3) continue;
      if (Math.abs(x) < 26 && Math.abs(z) < 26) continue; // 初期着陸地点は空けておく
      const g = S.groundAt(x, z);
      if (ri !== I_DROWNED && g < 0.25 && ri !== I_MARSH) continue;
      if (ri === I_MARSH && g < -0.6) continue;
      const fn = placers[reg.id] || placers.plains;
      const before = ctx.loot.length;
      if (lootBudget <= 0) {
        // 物資を置かない装飾だけ
        const saveN = ctx.n; const sl = ctx.loot.length;
        fn(ctx, rnd, x, z);
        ctx.loot.length = sl; ctx.n = saveN;
      } else {
        fn(ctx, rnd, x, z);
        lootBudget -= (ctx.loot.length - before);
      }
    }
    // 都市ブロックの物資も少し減らす（箱は残し、中身のある場所だけ間引く）
    if (w[I_CITY] > 0.25) ctx.loot = ctx.loot.filter(l => (S.hashStr(l.id) % 100) >= 25);
    // ジャンプ台（平原・砂漠・最果て）
    {
      const rr = S.rngFor(cx, cz, 4242);
      const okReg = w[I_PLAINS] > 0.5 || w[I_DESERT] > 0.5 || w[I_FAR] > 0.5;
      if (okReg && rr() < 0.16) {
        const x = x0 + 16 + rr() * (CH - 32), z = z0 + 16 + rr() * (CH - 32), ry = rr() * 6.28;
        if (!S.nearPOI(x, z, 30) && Math.hypot(x, z) > 60 && S.groundAt(x, z) > 0.6 && S.slopeAt(x, z) < 0.12 && S.roadInfo(x, z) < 0.3)
          ctx.ramp(x, z, ry, 3.6, 7 + rr() * 3, 1.8 + rr() * 1.2);
      }
      // 砂の高速道路の上にも
      if (w[I_DESERT] > 0.2 && x0 + CH > S.HW_X0 && x0 < S.HW_X1 && rr() < 0.3) {
        const x = x0 + 20 + rr() * (CH - 40), zc = S.hwZ(x);
        if (zc > z0 + 10 && zc < z0 + CH - 10 && !S.nearPOI(x, zc, 40) && S.roadInfo(x, zc) > 0.5) {
          const ang = Math.atan2(260 / 950 * Math.cos(x / 950), 1);
          const flip = rr() < 0.5 ? 0 : Math.PI;
          ctx.ramp(x, zc + (rr() - 0.5) * 6, Math.atan2(-Math.cos(ang), -Math.sin(ang)) + flip, 4, 9, 2.4);
        }
      }
    }
    // 敵の出現
    if (mid.eDensity > 0 && rnd() < mid.eDensity * (1 + 0.06 * S.farK(x0 + CH / 2, z0 + CH / 2)) && Math.hypot(x0 + CH / 2, z0 + CH / 2) > 250) {
      const type = mid.enemies[Math.floor(rnd() * mid.enemies.length)];
      const n = type === 'dog' ? 1 + Math.floor(rnd() * 2) : 1;
      const ex = x0 + 20 + rnd() * (CH - 40), ez = z0 + 20 + rnd() * (CH - 40);
      if (S.groundAt(ex, ez) > 0.3 || type === 'drone') {
        for (let i = 0; i < n; i++) ctx.enemies.push({ id: key + '_e' + i, type, x: ex + (rnd() - 0.5) * 8, z: ez + (rnd() - 0.5) * 8 });
      }
    }
    return ctx;
  };

  // チャンクデータのキャッシュ
  const cache = new Map();
  S.getChunkData = function (cx, cz) {
    const k = S.chunkKey(cx, cz);
    let d = cache.get(k);
    if (d) { cache.delete(k); cache.set(k, d); return d; }
    d = S.genChunk(cx, cz);
    cache.set(k, d);
    if (cache.size > 700) { const first = cache.keys().next().value; cache.delete(first); }
    return d;
  };
  S.chunkCacheSize = () => cache.size;

  // 周囲のコライダーを集める
  S.collidersNear = function (x, z, out) {
    out = out || [];
    out.length = 0;
    const CH = S.CHUNK, cx = Math.floor(x / CH), cz = Math.floor(z / CH);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const d = S.getChunkData(cx + i, cz + j);
      for (let k = 0; k < d.cols.length; k++) out.push(d.cols[k]);
    }
    for (const p of S.POIS) {
      const dx = x - p.x, dz = z - p.z;
      if (dx * dx + dz * dz < 400 * 400) { const pd = S.getPOIData(p); for (let k = 0; k < pd.cols.length; k++) out.push(pd.cols[k]); }
    }
    for (const c of S.devRampCols) if (Math.abs(c.x - x) < 200 && Math.abs(c.z - z) < 200) out.push(c);
    return out;
  };


  // ジャンプ台の表面の高さ（なければ -1e9）。maxY より高すぎる面は無視（裏側から登れないように）
  S.rampFloor = function (x, z, maxY) {
    let top = -1e9;
    const CH = S.CHUNK, cx = Math.floor(x / CH), cz = Math.floor(z / CH);
    const test = r => {
      const dx = x - r.x, dz = z - r.z;
      const lx = dx * r.cs - dz * r.sn, lz = dx * r.sn + dz * r.cs;
      if (Math.abs(lx) > r.hw || Math.abs(lz) > r.hl) return;
      const h = r.g + r.rise * (r.hl - lz) / (2 * r.hl) + 0.05;
      if (h <= maxY && h > top) top = h;
    };
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const d = S.getChunkData(cx + i, cz + j); for (const r of d.ramps) test(r); }
    for (const r of S.devRampData) test(r);
    for (const p of S.POIS) {
      if (Math.abs(p.x - x) > 200 || Math.abs(p.z - z) > 200) continue;
      const pd = S.getPOIData(p);
      for (const r of pd.ramps) test(r);
    }
    return top;
  };

})(SKY);

/* ==== 13b_worldgen_detail.js ====
 * 水没した街の建物に「崩れた感じ」の細部を足す（v7.18）。
 *   ① 屋上の半分だけ高くせり出した、崩れかけの塊（高さが左右でちがう）
 *   ② 曲がって飛び出した鉄筋（細い棒を数本、バラバラに傾ける）
 *   ③ 屋根にもたれかかった傾いた屋根スラブ
 *   ④ 窓: 壁に薄い小さな箱を格子状に貼る（点灯=暖色・割れた暗い窓・残ったガラス）。テクスチャは使わない
 * 本体・ガラス帯・縁・物資の箱は 13_worldgen_place.js のまま変えない。ここで足すのは「当たり判定のない飾り」だけ。
 *   → 当たり判定（ctx.cols）は 1 つも増やさない。着陸・衝突・物資の置き場所は v7.17 と同じ。
 * 乱数は建物の座標から作る専用の列を使う（チャンクの rnd() は 1 回も消費しない）。
 *   → 敵・物資・ほかの建物の配置と、セーブの物資 ID は v7.17 と同じ。
 * 調整値は S.wgDetail.cfg（0 にすれば元の見た目に戻る）。
 * 13_worldgen_place.js のあとに読み込む。呼び出しは 13_worldgen_place.js の drowned() の中。
 */
(function (S) {
  const { C, jitter } = S._wg;
  const CFG = {
    on: true,          // false で全部やめる（元の見た目）
    maxBoxes: 40,      // 1 棟に足す飾りの箱の上限（窓・鉄筋・スラブ・せり出しの合計）
    winGapX: 3.4,      // 窓の横の間隔(m)
    winGapY: 2.6,      // 窓の縦の間隔(m)
    maxCols: 6,        // 1 面あたりの窓の列の上限
    maxRows: 3,        // 1 面あたりの窓の段の上限
    lit: 0.10,         // 点灯した窓の割合
    broken: 0.40,      // 割れて暗い窓の割合（残りは残ったガラス）
    rebarMin: 2, rebarMax: 4,
    seed: 4177
  };
  const WIN = {
    lit: [0.86, 0.72, 0.45],
    broken: [0.06, 0.07, 0.09],
    glass: [0.14, 0.21, 0.29]
  };

  function rngAt(x, z) {
    const a = (Math.round(x * 7.13) * 73856093) ^ (Math.round(z * 3.77) * 19349663) ^ (CFG.seed * 83492791);
    return S.mulberry32(a >>> 0);
  }

  // 戻り値: 足した箱の数。x,z=建物の中心、w,d=幅と奥行き、top=屋上の高さ、g=地面の高さ、col=壁の色（元の建物と同じ値）
  function drowned(ctx, x, z, w, d, top, g, col) {
    if (!CFG.on) return 0;
    const rnd = rngAt(x, z);
    const water = S.WATER;
    const visBottom = Math.max(water, g) + 0.9;           // 窓は水面から 0.9m 上より上にだけ貼る（波に隠れない）
    const visH = top - visBottom - 0.6;
    let used = 0;
    const room = () => CFG.maxBoxes - used;
    const add = (n) => { used += n; };

    // ① 屋上のせり出し（屋根の奥側＝元の物資の箱から離れた側。屋上の物資は手前〜中央にある）
    if (room() >= 1 && w > 7 && d > 7) {
      const bw = w * (0.38 + rnd() * 0.2), bd = d * 0.3, bh = 2.2 + rnd() * 3.6;
      const bx = x + (rnd() < 0.5 ? -1 : 1) * (w * 0.5 - bw * 0.5 - 0.15), bz = z + d * 0.33;
      ctx.box(bx, top, bz, bw, bh, bd, 0, jitter(rnd, col, 0.1), false);
      // 欠けた角（上に載る小さな塊）
      if (room() >= 2) { ctx.box(bx + (rnd() - 0.5) * bw * 0.4, top + bh, bz, bw * 0.45, 0.8 + rnd() * 1.2, bd * 0.7, (rnd() - 0.5) * 0.4, jitter(rnd, C.concD, 0.1), false); add(1); }
      add(1);
    }
    // ③ 傾いた屋根スラブ（せり出しの反対側の屋根の縁にもたれる）
    if (room() >= 1 && w > 7) {
      const sw = w * 0.34, sd = d * 0.28, tilt = 0.28 + rnd() * 0.3, sx = x + (rnd() < 0.5 ? -1 : 1) * w * 0.18;
      ctx.box(sx, top + 0.05, z - d * 0.2, sw, 0.45, sd, (rnd() - 0.5) * 0.5, jitter(rnd, C.concD, 0.08), false, 0, tilt * (rnd() < 0.5 ? 1 : -1));
      add(1);
    }
    // ② 曲がった鉄筋
    const nRebar = Math.min(room(), CFG.rebarMin + Math.floor(rnd() * (CFG.rebarMax - CFG.rebarMin + 1)));
    for (let i = 0; i < nRebar; i++) {
      const rx = x + (rnd() - 0.5) * w * 0.8, rz = z + (rnd() - 0.5) * d * 0.5;
      ctx.box(rx, top + 0.1, rz, 0.16, 2.6 + rnd() * 3.4, 0.16, rnd() * 3, jitter(rnd, C.rustD, 0.1), false, (rnd() - 0.5) * 0.9, (rnd() - 0.5) * 0.9);
      add(1);
    }
    // ④ 窓（前=-z 側と +z 側の 2 面。見えやすい長い面を優先して配る）
    const cols = Math.min(CFG.maxCols, Math.max(1, Math.floor(w / CFG.winGapX)));
    const rows = Math.min(CFG.maxRows, Math.floor(visH / CFG.winGapY));
    if (rows >= 1) {
      const faces = [{ dz: -d / 2 - 0.05 }, { dz: d / 2 + 0.05 }];
      const stepX = w / (cols + 0.4);
      for (const f of faces) {
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            if (room() < 1) return used;
            // 壊れ方に偏りを持たせる（上の段ほど割れやすい）
            const q = rnd();
            const kind = q < CFG.lit ? 'lit' : (q < CFG.lit + CFG.broken + r * 0.05 ? 'broken' : 'glass');
            const wx = x - w / 2 + stepX * (c + 0.7);
            const wy = visBottom + r * CFG.winGapY;
            ctx.box(wx, wy, z + f.dz, 1.5, 1.35, 0.12, 0, jitter(rnd, WIN[kind], 0.04), false);
            add(1);
          }
        }
      }
    }
    return used;
  }

  S.wgDetail = { cfg: CFG, drowned, WIN, rngAt };
})(SKY);

/* ==== 14_worldgen_poi.js ====
 * 世界の生成（発見地点）：28か所の建造物・バイクの置き場所
 * v7: 各地点に「遠くから見分けがつくシルエット」と「近くで見るディテール」を足す（POI_DETAIL）。足すものはすべて当たり判定なし・
 *     灯りの追加なし（描画の呼び出しは増えない。地点ごとに1つのメッシュにまとめる方式のまま）。調べる場所の小道具（surveyProps）もここ。
 * build.py が番号順につないで 灰空の航路.html を作る。どこに何があるかは README.md を参照。
 */
(function (S) {
  const { C, Ctx, R, car, jitter, rockAt, rubble, ruin } = S._wg;  // ← ファイル間の共有（README「ファイルをまたぐ名前」参照）
  // ---- 発見地点の建造物 ----
  const poiCache = {};
  // detail=false なら、v6 までと同じ（足した飾りなし）。数の比較のため
  S.buildPOIData = function (p, detail) {
    const ctx = new Ctx('p_' + p.id, Math.min(5, S.REGION_BY_ID[p.region].tier + 1));
    const rnd = S.mulberry32(S.hashStr(p.id));
    const b = POI_BUILDERS[p.id];
    if (b) b(ctx, rnd, p, p.h);
    if (detail !== false) {
      const d = S.POI_DETAIL && S.POI_DETAIL[p.id];
      if (d) d(ctx, S.mulberry32(S.hashStr(p.id + ':detail')), p, p.h);
      if (S.addSurveyProps) S.addSurveyProps(ctx, p);
    }
    return ctx;
  };
  S.getPOIData = function (p) {
    if (poiCache[p.id]) return poiCache[p.id];
    return (poiCache[p.id] = S.buildPOIData(p, true));
  };

  const POI_BUILDERS = {
    water_tower(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0.3);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.cyl(sx * 3.2, g - 0.5, sz * 3.2, 0.35, 0.45, 19, 6, C.rustD, true, sz * 0.06, -sx * 0.06);
      f.cyl(0, g + 18, 0, 5.2, 5.2, 6.5, 12, C.rust, true);
      f.cyl(0, g + 24.5, 0, 0.3, 5.6, 2.5, 12, C.rustD, false);
      f.box(3.6, g, 0, 0.5, 11, 0.12, C.metalD, false);
      for (let i = 0; i < 3; i++) f.box(-6 + i * 1.2, g, 6, 0.9, 0.9, 0.9, C.wood, true);
      f.loot('crate', -6, g + 0.95, 6); f.loot('crate', -4.8, g + 0.95, 6); f.loot('toolbox', -3.6, g + 0.95, 6);
      f.box(6, g, -5, 0.6, 1.9, 0.5, C.blue, true); f.loot('locker', 6, g + 1.2, -5);
    },
    plane(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0.6);
      f.cyl(0, g + 2.3, -22, 2.7, 2.7, 18, 10, C.white, false, Math.PI / 2, 0);
      c.colBox(f.x(0, -13), g - 0.5, f.z(0, -13), 5.4, 5.6, 18, 0.6);
      f.cyl(0.8, g + 2.0, 3.5, 2.6, 2.4, 14, 10, [0.8, 0.8, 0.78], false, Math.PI / 2 - 0.05, 0);
      c.colBox(f.x(0.8, 10.5), g - 0.5, f.z(0.8, 10.5), 5.2, 5.4, 14, 0.6);
      f.cyl(0, g + 2.3, -22, 0.4, 2.7, 5, 10, C.white, false, -Math.PI / 2, 0);
      f.box(-11, g + 1.2, -9, 18, 0.6, 6, [0.75, 0.75, 0.74], true, 0, 0, 0.06);
      f.cyl(-8, g + 0.1, -10, 1.3, 1.3, 4, 8, C.metalD, false, Math.PI / 2, 0);
      f.box(5, g + 0.2, -8, 5, 0.5, 4, [0.7, 0.7, 0.68], false, 0.5, 0.3, 0.2);
      f.box(0.8, g + 3.5, 15.5, 0.5, 6, 4, C.red, false, 0, -0.1);
      for (let i = 0; i < 6; i++) f.box((rnd() - 0.5) * 20, g - 0.2, 2 + (rnd() - 0.5) * 6, 1 + rnd() * 2, 0.6, 1 + rnd() * 2, C.metal, false, rnd(), rnd() * 0.4);
      f.box(-1.2, g, -1.5, 0.6, 1.9, 0.5, C.blue, true); f.loot('locker', -1.2, g + 1.2, -1.5);
      f.box(1.2, g, -1, 0.6, 1.9, 0.5, C.blue, true); f.loot('locker', 1.2, g + 1.2, -1);
      f.box(0, g, 0.8, 1.1, 0.9, 0.9, C.woodD, true); f.loot('cache', 0, g + 0.95, 0.8);
      f.box(-4, g, 4, 0.9, 0.9, 0.9, C.wood, true); f.loot('crate', -4, g + 0.95, 4);
    },
    windmills(c, rnd, p, g) {
      for (let i = 0; i < 5; i++) {
        const a = i * 1.2 + 0.4, R = 28 + (i % 2) * 14;
        const x = p.x + Math.cos(a) * R, z = p.z + Math.sin(a) * R, gg = S.groundAt(x, z);
        c.cyl(x, gg - 0.5, z, 0.55, 0.9, 22, 6, C.white, true);
        c.box(x, gg + 21, z, 1.4, 1.4, 2.6, 0.3, C.metal, false);
        for (let k = 0; k < 3; k++) { const ang = k * 2.094 + i; c.prims.push({ t: 'box', x: x - Math.sin(0.3) * 1.4, y: gg + 21.7, z: z - Math.cos(0.3) * 1.4, w: 0.9, h: 11, d: 0.15, ry: 0.3, rx: 0, rz: ang, c: C.white }); }
      }
      ruin(c, rnd, p.x - 6, p.z + 4, 7, 6, 3.2, 0, C.wood, ['toolbox', 'crate', 'cabinet'], 0.7);
    },
    silo(c, rnd, p, g) {
      c.cyl(p.x - 6, g - 0.5, p.z, 4.2, 4.2, 20, 12, [0.62, 0.6, 0.55], true); c.dome(p.x - 6, g + 19.5, p.z, 4.2, C.metal, false);
      c.cyl(p.x + 4, g - 0.5, p.z - 2, 3.6, 3.6, 16, 12, [0.58, 0.55, 0.5], true); c.dome(p.x + 4, g + 15.5, p.z - 2, 3.6, C.rust, false);
      ruin(c, rnd, p.x + 2, p.z + 14, 12, 9, 5, Math.PI, [0.55, 0.2, 0.15], ['cabinet', 'toolbox', 'crate'], 0.5);
      car(c, rnd, p.x - 14, p.z + 10, 1.2, 0);
    },
    radio_tower(c, rnd, p, g) {
      const H = 160, segs = 10;
      for (let i = 0; i < segs; i++) {
        const y = g + i * H / segs, wB = 14 * (1 - i / segs) + 1.5, wT = 14 * (1 - (i + 1) / segs) + 1.5;
        const hw = (wB + wT) / 4;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) c.box(p.x + sx * hw, y, p.z + sz * hw, 0.6, H / segs + 0.2, 0.6, 0, C.red, false, sz * 0.04, -sx * 0.04);
        c.box(p.x, y + H / segs, p.z - wT / 2, wT, 0.35, 0.35, 0, C.white, false);
        c.box(p.x, y + H / segs, p.z + wT / 2, wT, 0.35, 0.35, 0, C.white, false);
        c.box(p.x - wT / 2, y + H / segs, p.z, 0.35, 0.35, wT, 0, C.white, false);
        c.box(p.x + wT / 2, y + H / segs, p.z, 0.35, 0.35, wT, 0, C.white, false);
        c.box(p.x, y, p.z - hw, hw * 2.6, 0.25, 0.25, 0, C.red, false, 0, 0.7);
      }
      c.cols.push({ t: 'cyl', x: p.x, z: p.z, r: 7.5, y0: g, y1: g + H * 0.45 });
      c.cols.push({ t: 'cyl', x: p.x, z: p.z, r: 4, y0: g, y1: g + H });
      c.cyl(p.x, g + H, p.z, 0.2, 0.2, 12, 4, C.metal, false);
      c.light(p.x, g + H + 12, p.z, [1, 0.15, 0.1], true);
      c.light(p.x, g + H * 0.55, p.z, [1, 0.15, 0.1], true);
      ruin(c, rnd, p.x + 16, p.z + 4, 6, 6, 3, -Math.PI / 2, C.concD, ['toolbox', 'locker', 'cache'], 1);
    },
    hotel(c, rnd, p, g) {
      c.box(p.x, g - 1, p.z, 30, 44, 26, 0, [0.62, 0.56, 0.5], true);
      for (let i = 1; i < 11; i++) c.box(p.x, g - 1 + i * 4 - 1.4, p.z, 30.12, 1.3, 26.12, 0, C.glass, false);
      c.box(p.x + 6, g + 40, p.z, 26, 26, 24, 0, [0.6, 0.54, 0.48], false, 0, -0.32);
      c.colBox(p.x + 10, g + 43, p.z, 24, 22, 24, 0);
      ruin(c, rnd, p.x, p.z + 22, 18, 10, 5, 0, C.conc, ['locker', 'cabinet', 'cache', 'crate'], 1);
      c.box(p.x - 9, g, p.z + 29, 0.3, 7, 0.3, 0, C.metalD, true); c.box(p.x - 9, g + 6, p.z + 29, 6, 1.6, 0.25, 0, C.yellow, false);
    },
    subway(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0.2);
      f.box(-3.2, g - 0.2, 0, 0.5, 3.2, 10, C.concD, true); f.box(3.2, g - 0.2, 0, 0.5, 3.2, 10, C.concD, true);
      f.box(0, g + 3, 0, 7, 0.4, 10, C.metalD, true); f.box(0, g - 2, 1, 6, 2, 8, C.black, false, 0, 0.25);
      f.box(0, g + 3.4, -5, 4, 1.2, 0.3, [0.2, 0.35, 0.6], false);
      rubble(c, rnd, p.x + 8, p.z + 6); rubble(c, rnd, p.x - 9, p.z - 6);
      f.box(-6, g, 6, 0.6, 1.9, 0.5, C.blue, true); f.loot('locker', -6, g + 1.2, 6);
      f.box(-6.8, g, 6, 0.6, 1.9, 0.5, C.blue, true); f.loot('locker', -6.8, g + 1.2, 6);
      f.box(6, g, -6, 1.1, 0.9, 0.9, C.woodD, true); f.loot('cache', 6, g + 0.95, -6);
      car(c, rnd, p.x + 12, p.z - 10, 0.9, 0);
    },
    library(c, rnd, p, g) {
      ruin(c, rnd, p.x, p.z, 34, 24, 9, 0, [0.66, 0.6, 0.52], [], 0);
      for (let i = 0; i < 6; i++) c.cyl(p.x - 14 + i * 5.6, g - 0.3, p.z + 14, 0.8, 0.9, 10, 8, [0.72, 0.68, 0.6], true);
      c.box(p.x, g + 9.6, p.z + 14, 32, 1.4, 3, 0, [0.68, 0.62, 0.55], false);
      for (let i = 0; i < 5; i++) { c.box(p.x - 12 + i * 6, g, p.z - 4, 4, 2.6, 0.8, 0, C.woodD, true); }
      c.box(p.x - 10, g, p.z + 4, 1.0, 1.2, 0.5, 0, C.wood, true); c.addLoot('cabinet', p.x - 10, g + 1.3, p.z + 4);
      c.box(p.x + 2, g, p.z + 4, 1.0, 1.2, 0.5, 0, C.wood, true); c.addLoot('cabinet', p.x + 2, g + 1.3, p.z + 4);
      c.box(p.x + 10, g, p.z - 8, 1.1, 0.9, 0.9, 0, C.woodD, true); c.addLoot('cache', p.x + 10, g + 0.95, p.z - 8);
      c.box(p.x - 4, g, p.z - 8, 0.9, 0.9, 0.9, 0, C.wood, true); c.addLoot('toolbox', p.x - 4, g + 0.95, p.z - 8);
    },
    mall(c, rnd, p, g) {
      c.box(p.x, g - 0.5, p.z - 22, 70, 13, 30, 0, [0.7, 0.66, 0.6], true);
      c.box(p.x, g + 9, p.z - 6.8, 40, 3, 0.6, 0, C.red, false);
      ruin(c, rnd, p.x - 22, p.z - 4, 12, 6, 4, 0, C.conc, ['locker', 'cabinet'], 1);
      ruin(c, rnd, p.x + 22, p.z - 4, 12, 6, 4, 0, C.conc, ['toolbox', 'cache'], 1);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) if (rnd() < 0.75) car(c, rnd, p.x - 24 + i * 16, p.z + 8 + j * 12, Math.PI / 2 + (rnd() - 0.5) * 0.3, 0, 0.6);
      c.cyl(p.x + 34, g, p.z + 30, 0.4, 0.4, 16, 6, C.metalD, true); c.box(p.x + 34, g + 14, p.z + 30, 8, 4, 0.5, 0, C.yellow, false);
    },
    tollgate(c, rnd, p, g) {
      const ang = Math.atan2(260 / 950 * Math.cos(p.x / 950), 1);
      const f = c.frame(p.x, p.z, Math.PI / 2 - ang);
      f.box(0, g + 6, 0, 10, 1, 46, [0.7, 0.68, 0.62], true);
      for (let i = -2; i <= 2; i++) { f.box(0, g, i * 9, 1.4, 6, 1.6, C.conc, true); f.box(2, g, i * 9, 2, 2.6, 1.4, [0.75, 0.72, 0.6], true); f.box(2.6, g + 1.1, i * 9 - 1.2, 3.4, 0.15, 0.15, C.yellow, false); }
      f.box(2, g, 9, 0.6, 1.9, 0.5, C.blue, true); f.loot('locker', 2.6, g + 1.2, 9.9);
      f.box(-1.6, g, -18, 1.1, 0.9, 0.9, C.woodD, true); f.loot('cache', -1.6, g + 0.95, -18);
      for (let i = 0; i < 5; i++) car(c, rnd, f.x(-8 - rnd() * 20, (rnd() - 0.5) * 30), f.z(-8 - rnd() * 20, (rnd() - 0.5) * 30), Math.PI / 2 - ang + Math.PI / 2 + (rnd() - 0.5) * 0.5, 0.2, 0.7);
    },
    gas_station(c, rnd, p, g) {
      c.box(p.x, g + 5, p.z, 22, 0.8, 12, 0, C.white, true);
      c.box(p.x, g + 5.8, p.z, 22.2, 0.7, 12.2, 0, C.red, false);
      for (const sx of [-8, 8]) for (const sz of [-3.5, 3.5]) c.box(p.x + sx, g, p.z + sz, 0.5, 5, 0.5, 0, C.white, true);
      for (let i = 0; i < 3; i++) { c.box(p.x - 5 + i * 5, g, p.z, 0.8, 1.7, 0.6, 0, [0.85, 0.3, 0.2], true); }
      ruin(c, rnd, p.x, p.z - 16, 12, 8, 3.5, 0, C.sand, ['cabinet', 'locker', 'cache'], 1);
      for (let i = 0; i < 4; i++) { const bx = p.x + 14 + (i % 2) * 1.2, bz = p.z - 4 + Math.floor(i / 2) * 1.2; c.cyl(bx, g, bz, 0.36, 0.36, 0.95, 8, C.rust, true); c.addLoot('barrel', bx, g + 1.0, bz); }
      car(c, rnd, p.x - 5, p.z + 2.2, Math.PI / 2, 0.3);
      // 古いバイク（中盤の目玉）。模型はバイク本体を使うので、ここでは場所だけ決める
      c.box(p.x + 6, g - 0.3, p.z + 10.5, 3.2, 0.35, 2.2, 0, C.concD, false);
      c.ramp(p.x + 25.5, p.z + 25.5, Math.PI * 1.25, 4, 9, 2.4); // 南東向き。着地の先は開けている
    },
    cargo_ship(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0.9);
      f.box(0, g - 4, 0, 22, 16, 100, C.rust, false, 0, 0, 0.1);
      f.box(0, g - 4, -52, 14, 15, 8, C.rustD, false, 0.0, 0, 0.1);
      c.colBox(p.x, g - 4, p.z, 22, 16.5, 100, 0.9);
      const deckY = g + 12.3;
      f.box(0, deckY, 40, 18, 12, 10, C.white, true); f.box(0, deckY + 12, 40, 20, 1, 12, C.white, false);
      f.box(0, deckY + 9, 34.8, 16, 1.6, 0.2, C.glass, false);
      const cols = [C.red, C.blue, C.green, C.rust, C.yellow];
      for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) if (rnd() < 0.8) { const lz = -32 + i * 13, lx = j === 0 ? -5 : 5; const h = 1 + Math.floor(rnd() * 2); for (let k = 0; k < h; k++) f.box(lx, deckY + k * 2.6, lz, 2.4, 2.6, 12, jitter(rnd, cols[(i + j + k) % 5], 0.1), true); }
      f.box(0, deckY, -10, 0.9, 0.9, 0.9, C.wood, true); f.loot('crate', 0, deckY + 0.95, -10);
      f.box(0, deckY, 8, 1.1, 0.9, 0.9, C.woodD, true); f.loot('cache', 0, deckY + 0.95, 8);
      f.box(1.5, deckY, 30, 0.6, 1.9, 0.5, C.blue, true); f.loot('locker', 1.5, deckY + 1.2, 30);
      f.box(14, g, 10, 0.9, 0.9, 0.9, C.wood, true); f.loot('crate', 14, g + 0.95, 10);
      f.box(-14, g, -20, 0.9, 0.9, 0.9, C.wood, true); f.loot('toolbox', -14, g + 0.95, -20);
    },
    airport(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0.25);
      f.box(0, g - 0.25, 0, 30, 0.35, 170, C.asph, false);
      for (let i = -7; i <= 7; i++) f.box(0, g - 0.06, i * 11, 0.8, 0.2, 5, C.white, false);
      f.cyl(40, g - 0.5, -40, 3, 3.5, 26, 8, C.conc, true); f.cyl(40, g + 25, -40, 5.5, 4.5, 4, 8, C.glass, true); f.cyl(40, g + 29, -40, 6, 6, 0.8, 8, C.white, false);
      f.box(45, g - 0.5, 20, 34, 13, 26, [0.6, 0.62, 0.62], false);
      f.box(45, g - 0.5, 8.5, 34, 13, 1, [0.55, 0.57, 0.57], true); f.box(61.5, g - 0.5, 20, 1, 13, 26, [0.55, 0.57, 0.57], true); f.box(28.5, g - 0.5, 20, 1, 13, 26, [0.55, 0.57, 0.57], true);
      f.box(45, g + 12.5, 20, 35, 1, 27, [0.5, 0.52, 0.52], true);
      f.box(40, g, 28, 1.1, 0.9, 0.9, C.woodD, true); f.loot('cache', 40, g + 0.95, 28);
      f.box(50, g, 28, 1.2, 0.8, 0.6, C.woodD, true); f.loot('toolbox', 50, g + 0.95, 28);
      for (let i = 0; i < 3; i++) { f.cyl(55 - i * 1.2, g, 14, 0.36, 0.36, 0.95, 8, C.rust, true); f.loot('barrel', 55 - i * 1.2, g + 1, 14); }
      f.cyl(-30, g + 0.6, 30, 1.3, 1.3, 11, 8, C.white, false, Math.PI / 2, 0.1); f.box(-30, g + 1, 31, 12, 0.3, 2.4, C.white, false, 0, 0, 0.12);
      c.colBox(f.x(-30, 30), g, f.z(-30, 30), 2.6, 2.6, 11, f.ry);
      f.box(-32, g, 38, 0.6, 1.9, 0.5, C.blue, true); f.loot('locker', -32, g + 1.2, 38);
    },
    church(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0.4);
      f.box(0, g - 1, 0, 14, 13 - g, 28, [0.75, 0.72, 0.66], true);
      f.box(-3.6, 12, 0, 8.4, 0.4, 28.6, C.rustD, false, 0, 0, 0.5); f.box(3.6, 12, 0, 8.4, 0.4, 28.6, C.rustD, false, 0, 0, -0.5);
      f.box(0, 12, 8, 9, 0.5, 9, C.concD, true);
      f.box(0, g - 1, -17, 7, 28 - g, 7, [0.78, 0.75, 0.7], true); f.cyl(0, 27, -17, 0, 4.4, 9, 4, C.rustD, false, 0, 0, Math.PI / 4);
      f.box(0, 21, -13.4, 3, 4, 0.3, C.black, false);
      f.box(1.5, 12.5, 8, 0.9, 0.9, 0.9, C.wood, true); f.loot('cache', 1.5, 13.45, 8);
      f.box(-2, 12.5, 9, 0.6, 1.9, 0.5, C.blue, true); f.loot('locker', -2, 13.7, 9);
    },
    crane(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, -0.3);
      f.box(0, g - 2, 0, 40, 4.5 - g, 16, C.concD, true);
      const top = 2.5;
      for (const sx of [-6, 6]) for (const sz of [-5, 5]) f.box(sx, top, sz, 1, 28, 1, C.yellow, true);
      f.box(0, top + 27, 0, 14, 2, 12, C.yellow, true); f.box(0, top + 28, 22, 3, 2, 44, C.yellow, false, 0, 0.28);
      f.box(0, top + 30, 3, 5, 4, 5, [0.6, 0.55, 0.3], false);
      f.box(0, top + 8, 34, 2.4, 2.6, 6, C.blue, false); f.box(0, top + 11, 34, 0.1, 22, 0.1, C.black, false);
      for (let i = 0; i < 4; i++) { const lx = -16 + i * 3; f.box(lx, top, -5, 2.4, 2.6, 6, jitter(rnd, [C.red, C.green, C.blue, C.rust][i], 0.08), true); }
      f.box(14, top, 4, 0.9, 0.9, 0.9, C.wood, true); f.loot('crate', 14, top + 0.95, 4);
      f.box(16, top, 4, 1.1, 0.9, 0.9, C.woodD, true); f.loot('cache', 16, top + 0.95, 4);
      f.box(-14, top, 4, 1.2, 0.8, 0.6, C.woodD, true); f.loot('toolbox', -14, top + 0.95, 4);
    },
    amusement(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 1.1);
      const R = 22, cy = Math.max(g, 0) + 12, segs = 20;
      for (let i = 0; i < segs; i++) {
        const a = i / segs * Math.PI * 2, a2 = (i + 0.5) / segs * Math.PI * 2;
        const y = cy + Math.sin(a2) * R, lz = Math.cos(a2) * R;
        f.box(0, y - 0.3, lz, 0.6, 0.6, 2 * Math.PI * R / segs + 0.3, C.white, false, 0, Math.PI / 2 - a2, 0);
        if (i % 2 === 0) { const ya = cy + Math.sin(a) * R, za = Math.cos(a) * R; f.box(0.8, ya - 2.4, za, 1.6, 1.8, 1.6, jitter(rnd, [C.red, C.yellow, C.blue][i % 3], 0.1), false); }
      }
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; f.box(0, cy, 0, 0.3, R, 0.3, C.white, false, 0, a, 0); }
      for (const sz of [-1, 1]) f.box(1, g - 1, sz * 5, 1, cy - g + 1, 1, C.white, false, sz * 0.38, 0, 0);
      c.cols.push({ t: 'cyl', x: p.x, z: p.z, r: 3, y0: g - 1, y1: cy + R });
      const ix = 26, gi = 0.6;
      f.box(ix, g - 1, 0, 20, gi + 1, 16, C.sand, true);
      f.cyl(ix, gi, 0, 6, 6, 0.5, 10, [0.6, 0.5, 0.4], true); f.cyl(ix, gi + 4, 0, 0, 7, 2.6, 10, C.red, false);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; f.cyl(ix + Math.cos(a) * 5, gi, Math.sin(a) * 5, 0.15, 0.15, 4, 4, C.yellow, false); }
      f.box(ix + 6, gi, 5, 0.6, 1.9, 0.5, C.blue, true); f.loot('locker', ix + 6, gi + 1.2, 5);
      f.box(ix - 6, gi, 5, 1.1, 0.9, 0.9, C.woodD, true); f.loot('cache', ix - 6, gi + 0.95, 5);
      f.box(ix, gi, -6, 1.0, 1.2, 0.5, C.wood, true); f.loot('cabinet', ix, gi + 1.3, -6);
    },
    water_plant(c, rnd, p, g) {
      for (let i = 0; i < 3; i++) { const x = p.x - 18 + i * 18, z = p.z + 14; c.cyl(x, g - 1, z, 8, 8, 4, 14, C.conc, true); c.cyl(x, g + 2.6, z, 7.4, 7.4, 0.3, 14, [0.35, 0.45, 0.25], false); }
      ruin(c, rnd, p.x, p.z - 12, 16, 10, 5, 0, C.conc, ['toolbox', 'locker', 'cache'], 0.8);
      for (let i = 0; i < 3; i++) c.box(p.x - 25 + i * 2, g + 0.5, p.z, 1.2, 1.2, 22, 0, C.rustD, true);
      for (let i = 0; i < 3; i++) { c.cyl(p.x + 22, g, p.z - 6 + i * 1.2, 0.36, 0.36, 0.95, 8, C.toxic, true); c.addLoot('barrel', p.x + 22, g + 1.0, p.z - 6 + i * 1.2); }
    },
    cooling_towers(c, rnd, p, g) {
      for (let i = 0; i < 3; i++) {
        const x = p.x - 40 + i * 40, z = p.z + (i === 1 ? -14 : 8);
        c.cyl(x, g - 1, z, 13, 19, 30, 14, [0.66, 0.64, 0.6], true);
        c.cyl(x, g + 29, z, 14.5, 13, 18, 14, [0.62, 0.6, 0.56], true);
        if (i === 1) c.lights.push({ x, y: g + 48, z, color: [0.9, 0.9, 0.85], steam: true });
      }
      ruin(c, rnd, p.x, p.z + 40, 20, 12, 7, Math.PI, C.concD, ['toolbox', 'toolbox', 'cache', 'locker'], 0.8);
      c.box(p.x + 30, g - 0.5, p.z + 36, 2, 14, 2, 0, C.metalD, true);
    },
    lab(c, rnd, p, g) {
      ruin(c, rnd, p.x - 10, p.z, 14, 12, 4.5, 0, C.white, ['toolbox', 'locker', 'cache'], 0.9);
      ruin(c, rnd, p.x + 10, p.z + 4, 10, 10, 4, -Math.PI / 2, C.white, ['toolbox', 'cabinet'], 0.9);
      c.cyl(p.x + 4, g - 0.5, p.z - 16, 3, 3, 8, 10, C.metal, true); c.cyl(p.x + 4, g + 1, p.z - 16, 3.05, 3.05, 4, 10, [0.45, 0.85, 0.2], false);
      c.lights.push({ x: p.x + 4, y: g + 3, z: p.z - 16, color: [0.5, 1, 0.2], glow: true });
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; c.box(p.x + Math.cos(a) * 30, g - 0.3, p.z + Math.sin(a) * 30, 0.2, 2.6, 0.2, 0, C.metalD, false); }
      c.box(p.x, g + 2.2, p.z + 30, 6, 1.4, 0.2, 0, C.yellow, false);
    },
    train(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0.7);
      for (let i = 0; i < 6; i++) {
        const lz = -40 + i * 16, sink = (i % 3) * 0.6;
        const col = i === 0 ? [0.25, 0.28, 0.32] : jitter(rnd, [0.52, 0.2, 0.15], 0.06);
        f.box(0, g - 0.6 - sink, lz, 3.2, 4, 14.5, col, true, 0, 0, (i % 2 ? 0.05 : -0.04));
        f.box(0, g + 3.4 - sink, lz, 3.3, 0.5, 14.6, C.snow, false);
        f.box(0, g + 1.6 - sink, lz, 3.25, 1, 12, C.glass, false);
        if (i > 0) { f.box(1.9, g - sink, lz + 2, 0.6, 1.9, 0.5, C.blue, true); f.loot(i % 2 ? 'locker' : 'cabinet', 1.9, g + 1.2 - sink, lz + 2); }
      }
      f.box(-3, g, 6, 1.1, 0.9, 0.9, C.woodD, true); f.loot('cache', -3, g + 0.95, 6);
      for (let i = -6; i <= 6; i++) f.box(0, g - 0.1, i * 10, 4, 0.15, 0.4, C.woodD, false, Math.PI / 2);
    },
    cabins(c, rnd, p, g) {
      for (let i = 0; i < 5; i++) {
        const a = i * 1.25, R = 12 + (i % 3) * 8;
        const x = p.x + Math.cos(a) * R, z = p.z + Math.sin(a) * R;
        const gg = ruin(c, rnd, x, z, 6, 7, 3, a, C.woodD, i === 2 ? ['cache', 'cabinet'] : ['cabinet', 'locker'], 1.0);
        c.cyl(x + 2, gg + 2, z, 0.35, 0.35, 3, 6, C.concD, false);
        c.box(x, gg + 3.2, z, 6.6, 0.4, 7.6, a, C.snow, false);
      }
      for (let i = 0; i < 4; i++) c.cyl(p.x + 3 + i * 0.5, g, p.z - 4, 0.25, 0.25, 2.4, 6, C.wood, false, Math.PI / 2, 0);
    },
    dam(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0.15);
      f.box(0, g - 20, 0, 190, 60, 14, [0.66, 0.65, 0.62], true);
      f.box(0, g + 40, 0, 190, 1.6, 15, [0.6, 0.59, 0.56], true);
      f.box(0, g - 20, 9, 20, 58, 4, [0.92, 0.95, 1.0], false, 0.12);
      f.box(-30, g + 41.6, 0, 6, 3.5, 5, C.concD, true); f.box(-30, g + 41.6, -2.6, 2, 2.2, 0.3, C.black, false);
      f.box(-28, g + 41.6, 1.5, 1.1, 0.9, 0.9, C.woodD, true); f.loot('cache', -28, g + 42.55, 1.5);
      f.box(-32, g + 41.6, 1.5, 0.6, 1.9, 0.5, C.blue, true); f.loot('locker', -32, g + 42.8, 1.5);
      f.box(40, g + 41.6, 0, 0.9, 0.9, 0.9, C.wood, true); f.loot('toolbox', 40, g + 42.55, 0);
      for (let i = -9; i <= 9; i++) f.box(i * 10, g + 41.6, 7.2, 0.2, 1.1, 0.2, C.metalD, false);
    },
    dome(c, rnd, p, g) {
      c.cyl(p.x, g - 1, p.z, 9, 9, 4, 14, C.white, true); c.dome(p.x, g + 3, p.z, 9, [0.92, 0.93, 0.95], true);
      c.cyl(p.x + 14, g - 0.5, p.z, 0.25, 0.3, 18, 4, C.metal, true); c.box(p.x + 14, g + 16, p.z, 3, 0.2, 0.2, 0, C.metal, false);
      c.light(p.x + 14, g + 18, p.z, [1, 0.3, 0.2], true);
      ruin(c, rnd, p.x - 4, p.z + 15, 7, 6, 3, Math.PI, C.white, ['cache', 'toolbox', 'locker'], 1);
    },
    lighthouse(c, rnd, p, g) {
      for (let i = 0; i < 6; i++) c.cyl(p.x, g - 1 + i * 4.2, p.z, 3.4 - (i + 1) * 0.18, 3.4 - i * 0.18, 4.2, 10, i % 2 ? C.red : C.white, true);
      c.cyl(p.x, g + 24, p.z, 2.4, 2.4, 3, 10, C.glass, false); c.cyl(p.x, g + 27, p.z, 0, 2.8, 2, 10, C.red, false);
      c.light(p.x, g + 25.5, p.z, [1, 0.85, 0.5], false);
      ruin(c, rnd, p.x + 12, p.z + 6, 8, 7, 3.2, -0.5, C.white, ['cabinet', 'locker', 'cache'], 1);
      for (let i = 0; i < 5; i++) { const bx = p.x - 10 + (i % 3) * 1.2, bz = p.z + 8 + Math.floor(i / 3) * 1.2; c.cyl(bx, g, bz, 0.36, 0.36, 0.95, 8, C.rust, true); c.addLoot('barrel', bx, g + 1, bz); }
      for (let i = 0; i < 8; i++) rockAt(c, rnd, p.x + (rnd() - 0.5) * 70, p.z + (rnd() - 0.5) * 70, 1 + rnd() * 2.5, [0.35, 0.34, 0.33]);
    },
    skeleton(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0.5);
      f.box(0, g + 4, 0, 3, 3, 120, C.bone, true, 0, 0.03, 0);
      for (let i = 0; i < 10; i++) {
        const lz = -50 + i * 11, R = 22 - Math.abs(i - 4) * 1.6;
        for (const sx of [-1, 1]) for (let k = 0; k < 5; k++) {
          const a0 = k / 5 * Math.PI * 0.62, a1 = (k + 1) / 5 * Math.PI * 0.62, am = (a0 + a1) / 2;
          const lx = sx * Math.sin(am) * R * 0.8, y = g + 4 + Math.cos(am) * R - R * 0.35;
          f.box(lx, y, lz, 1.4, R * 0.55, 1.4, C.bone, false, 0, 0, -sx * (am - Math.PI / 2 + Math.PI / 2));
        }
      }
    },
    launchpad(c, rnd, p, g) {
      c.box(p.x, g - 1, p.z, 40, 4, 40, 0, C.concD, true);
      c.cyl(p.x, g + 3, p.z, 4.2, 4.2, 48, 12, C.white, true); c.cyl(p.x, g + 51, p.z, 0, 4.2, 12, 12, C.white, false);
      for (let i = 0; i < 3; i++) { const a = i * 2.094; c.cyl(p.x + Math.cos(a) * 6, g + 3, p.z + Math.sin(a) * 6, 1.8, 1.8, 26, 8, [0.85, 0.85, 0.82], true); c.cyl(p.x + Math.cos(a) * 6, g + 29, p.z + Math.sin(a) * 6, 0, 1.8, 5, 8, C.red, false); }
      c.box(p.x - 12, g + 3, p.z, 5, 64, 5, 0, C.red, true);
      for (let i = 1; i < 8; i++) c.box(p.x - 9, g + 3 + i * 8, p.z, 5, 0.6, 1.2, 0, C.metalD, false);
      c.light(p.x - 12, g + 68, p.z, [1, 0.2, 0.15], true);
      ruin(c, rnd, p.x + 30, p.z + 24, 14, 10, 4, Math.PI, C.white, ['cache', 'toolbox', 'toolbox', 'locker'], 1);
      ruin(c, rnd, p.x - 28, p.z + 26, 10, 8, 4, Math.PI, C.white, ['cache', 'cabinet'], 1);
    },
    statue(c, rnd, p, g) {
      c.box(p.x, g - 1, p.z, 14, 6, 14, 0, [0.6, 0.58, 0.54], true);
      c.cyl(p.x, g + 5, p.z, 2.4, 3, 22, 8, [0.4, 0.5, 0.45], true, 0.25, 0.1);
      c.cyl(p.x + 0.6, g + 25.8, p.z + 5.6, 1.8, 2.4, 14, 8, [0.42, 0.52, 0.47], false, 0.45, 0.08);
      c.box(p.x + 1.6, g + 37.5, p.z + 11.5, 3.6, 4, 2, 0, [0.42, 0.52, 0.47], false, 0.6, 0);
      c.box(p.x + 1.6, g + 41, p.z + 13.8, 0.9, 5, 0.9, 0, [0.42, 0.52, 0.47], false, 0.7, 0);
      for (let i = 0; i < 6; i++) rockAt(c, rnd, p.x + (rnd() - 0.5) * 40, p.z + (rnd() - 0.5) * 40, 1 + rnd() * 2, [0.42, 0.5, 0.46]);
      ruin(c, rnd, p.x - 20, p.z - 10, 7, 6, 3, 0.6, C.white, ['cache', 'locker'], 0.7);
    },
    observatory(c, rnd, p, g) {
      c.cyl(p.x, g - 1, p.z, 10, 10, 8, 14, C.white, true); c.dome(p.x, g + 7, p.z, 10, [0.85, 0.86, 0.9], true);
      c.box(p.x, g + 12, p.z + 4, 2.2, 0.2, 10, 0, C.black, false, -0.5);
      c.cyl(p.x, g + 13, p.z + 3, 1.2, 1.4, 9, 8, C.metal, false, -0.9, 0);
      ruin(c, rnd, p.x + 18, p.z, 9, 8, 3.5, -Math.PI / 2, C.white, ['cache', 'cabinet', 'toolbox'], 1);
      c.light(p.x, g + 17.5, p.z, [0.9, 0.9, 1.0], false);
    },
    glass_garden(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0.2), baseY = Math.min(g - 1, -3);
      // 水面上に顔を出す円形の基礎と散策縁（y=0.6）
      f.cyl(0, baseY, 0, 18, 18.5, 0.6 - baseY, 12, C.concD, true);
      f.box(0, baseY, 15.5, 8, 0.6 - baseY, 5, C.conc, true);
      // 半分沈んだ植物園ドームの鉄骨アーチと残ったガラス板
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        const rx = Math.cos(a), rz = Math.sin(a);
        f.box(rx * 13.5, 4.5, rz * 13.5, 0.45, 9, 0.45, C.rustD, false, -a, 0, 0.36);
        if (i % 3 !== 1) f.box(rx * 12.2, 3.8, rz * 12.2, 0.14, 6.8, 7.2, C.glass, false, -a, 0, 0.34);
      }
      // 割れた天窓から伸びる枯れた大木と枝
      f.cyl(0, -1, 0, 1.2, 2.0, 15.5, 8, C.woodD, true, 0.06, -0.04);
      f.cyl(2.6, 11.5, 1.0, 0.3, 0.7, 7.5, 6, C.woodD, false, 0.4, -0.65);
      f.cyl(-2.8, 12.2, -1.2, 0.25, 0.6, 6.8, 6, C.woodD, false, -0.35, 0.7);
      f.cyl(0.6, 13.0, -2.5, 0.2, 0.5, 5.5, 6, C.woodD, false, -0.6, -0.2);
      // 縁の物資
      f.box(-2.4, 0.6, 15.2, 0.9, 0.9, 0.9, C.wood, true); f.loot('crate', -2.4, 1.55, 15.2);
      f.box(2.5, 0.6, 15.5, 1.1, 0.9, 0.9, C.woodD, true); f.loot('cache', 2.5, 1.55, 15.5);
    },
    drivein_screen(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, -0.3);
      // 錆びた支柱と巨大な白い映写壁
      for (const sx of [-13, -4.5, 4.5, 13]) {
        f.box(sx, g - 0.5, 0, 0.9, 25, 0.9, C.rustD, true);
        f.box(sx, g + 8, -3.2, 0.5, 18, 0.5, C.rust, false, 0.34, 0);
      }
      f.box(0, g + 15, 0.6, 34, 18, 0.7, C.white, true);
      f.box(0, g + 15, 0.2, 35, 19, 0.4, C.rustD, false);
      // 裏手の映写室
      f.box(0, g - 0.3, -6.5, 6.5, 3.6, 5.0, C.concD, true);
      f.box(1.8, g, -6.5, 0.9, 0.9, 0.9, C.wood, true); f.loot('toolbox', 1.8, g + 0.95, -6.5);
      f.box(-1.8, g, -6.5, 1.1, 0.9, 0.9, C.woodD, true); f.loot('cache', -1.8, g + 0.95, -6.5);
      // スクリーンを向いたまま砂に埋もれた車列
      for (let row = 0; row < 2; row++) {
        for (let col = -2; col <= 2; col++) {
          if ((row + col) % 3 === 0) continue;
          const cx = f.x(col * 6.5 + (row ? 2.2 : 0), 18 + row * 9);
          const cz = f.z(col * 6.5 + (row ? 2.2 : 0), 18 + row * 9);
          car(c, rnd, cx, g - 0.75, cz, -0.3 + (rnd() - 0.5) * 0.14);
        }
      }
    },
    sound_mirror(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0.5);
      // 尾根の基礎と椀状に湾曲したコンクリート集音壁（空へ向けて傾ける）
      f.box(0, g - 2, -2, 26, 3.2, 14, C.concD, true);
      for (let i = -3; i <= 3; i++) {
        const ang = i * 0.19;
        const lx = Math.sin(ang) * 10.5, lz = -Math.cos(ang) * 3.0 - 1.5;
        f.box(lx, g + 8.5, lz, 3.8, 16, 1.6, [0.80, 0.82, 0.85], true, ang, -0.26, 0);
        f.box(lx, g + 16.4, lz - 1.9, 3.9, 0.9, 1.8, C.snow, false, ang, -0.26, 0);
      }
      // 縁の氷柱
      for (let i = -5; i <= 5; i += 2) {
        f.box(i * 1.9, g + 14.5, -2.5, 0.25, 2.2 + (Math.abs(i) % 3) * 0.6, 0.25, [0.82, 0.92, 0.98], false);
      }
      // 焦点台の聴音ポストと物資
      f.box(0, g, 8.5, 2.6, 1.2, 2.6, C.conc, true);
      f.box(2.5, g, 7.5, 0.6, 1.9, 0.5, C.blue, true); f.loot('locker', 2.5, g + 1.2, 7.5);
      f.box(-2.4, g, 7.8, 0.9, 0.9, 0.9, C.wood, true); f.loot('crate', -2.4, g + 0.95, 7.8);
    }
  };

  // ================= v7: 地点ごとの飾り（当たり判定なし・灯りなし）=================
  // 棒や斜材は、根元を基準に立つ箱で作る（rz=-θ で +x 側へ、rx=θ で +z 側へ倒れる）。1地点ぶんは1つのメッシュにまとまる
  const ASH = [0.5, 0.49, 0.47], ASHD = [0.38, 0.37, 0.36], SOOT = [0.14, 0.13, 0.13], RUSTL = [0.62, 0.36, 0.2], MOSS = [0.24, 0.32, 0.2], WARM = [1.0, 0.78, 0.42], PALE = [0.9, 0.9, 0.86];
  const B = (f, x, y, z, w, h, d, col, ry, rx, rz) => f.box(x, y, z, w, h, d, col, false, ry || 0, rx || 0, rz || 0);
  // 平面 (x,y) 上の斜材（z は固定）。(x0,y0)→(x1,y1)
  const brX = (f, x0, y0, x1, y1, z, t, col) => { const dx = x1 - x0, dy = y1 - y0; B(f, x0, y0, z, t, Math.hypot(dx, dy), t, col, 0, 0, -Math.atan2(dx, dy)); };
  // 平面 (z,y) 上の斜材（x は固定）
  const brZ = (f, z0, y0, z1, y1, x, t, col) => { const dz = z1 - z0, dy = y1 - y0; B(f, x, y0, z0, t, Math.hypot(dz, dy), t, col, 0, Math.atan2(dz, dy), 0); };
  // 灰の吹きだまり（低い平たい箱を散らす）
  const drift = (f, rnd, cx, cz, rad, n, y) => { for (let i = 0; i < n; i++) { const a = rnd() * 6.28, r = rnd() * rad; B(f, cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, 1.4 + rnd() * 2.6, 0.18 + rnd() * 0.3, 1.2 + rnd() * 2.2, jitter(rnd, ASH, 0.06), rnd() * 3); } };
  // 錆の筋（壁の外側に張りつく細い縦の箱）
  const streaks = (f, rnd, cx, cz, hw, hd, y, hgt, n) => { for (let i = 0; i < n; i++) { const side = Math.floor(rnd() * 4), u = (rnd() - 0.5) * 2; const x = side < 2 ? cx + u * hw : cx + (side === 2 ? -hw : hw) * 1.01, z = side < 2 ? cz + (side === 0 ? -hd : hd) * 1.01 : cz + u * hd; B(f, x, y + rnd() * hgt * 0.4, z, side < 2 ? 0.25 : 0.06, hgt * (0.3 + rnd() * 0.5), side < 2 ? 0.06 : 0.25, jitter(rnd, RUSTL, 0.1)); } };
  // 任意の2点を結ぶ細い棒（支線・電線）
  const wire = (f, x0, y0, z0, x1, y1, z1, t, col) => { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, hl = Math.hypot(dx, dz); B(f, x0, y0, z0, t, Math.hypot(hl, dy), t, col, Math.atan2(dx, dz), Math.atan2(hl, dy), 0); };
  const icicle = (f, x, y, z, r, h, col) => f.cyl(x, y - h, z, r, 0, h, 4, col, false);
  const ring = (f, x, y, z, r, h, col, seg) => f.cyl(x, y, z, r, r, h, seg || 12, col, false);
  const cone = (f, x, y, z, r, h, col, seg) => f.cyl(x, y, z, 0, r, h, seg || 6, col, false);

  const D = S.POI_DETAIL = {
    water_tower(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0.3);
      for (let i = 0; i < 4; i++) B(f, -4.6 + i * 3, g + 17, 5.35, 0.3, 4.2 + rnd() * 2, 0.08, jitter(rnd, RUSTL, 0.1));   // タンクの錆の流れ
      ring(f, 0, g + 24.4, 0, 5.45, 0.35, C.metalD);   // 縁の輪
      for (let i = 0; i < 11; i++) B(f, 3.6, g + 0.8 + i * 0.85, 0, 0.9, 0.08, 0.1, C.metalD);   // 梯子の段。9mあたりで折れている
      B(f, 3.05, g + 9.2, 0, 0.08, 2.2, 0.08, C.metalD, 0, 0, 0.5); B(f, 4.2, g + 10.6, 0.4, 0.08, 1.8, 0.08, C.rustD, 0, 0.9, 0.2);   // 垂れ下がる梯子の残り
      B(f, 0, g + 19.2, 5.4, 4.2, 1.5, 0.1, PALE);   // 落書きの白い板
      for (let i = 0; i < 7; i++) B(f, -1.7 + i * 0.58, g + 19.5, 5.47, 0.1, 0.9 + (i % 3) * 0.12, 0.05, SOOT, 0, 0, (i % 2 ? 0.2 : -0.2));
      for (let i = 0; i < 6; i++) f.cyl(-2.2 + i * 0.9, g + 24.75, -5.2 + (i % 2) * 0.5, 0.14, 0.14, 0.3, 6, jitter(rnd, C.metal, 0.15), false);   // 縁の空き缶
      for (let i = 0; i < 4; i++) brX(f, -3.2 * (i % 2 ? 1 : -1), g + 4, 3.2 * (i % 2 ? 1 : -1), g + 12, i < 2 ? -3.2 : 3.2, 0.14, C.rustD);   // 脚の筋交い
      drift(f, rnd, 0, 0, 7, 5, g - 0.1);
    },
    plane(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0.6);
      for (let i = 0; i < 9; i++) for (const sx of [-2.7, 2.7]) B(f, sx * 0.97, g + 2.6, -10 - i * 1.7, 0.08, 0.5, 0.7, C.glass);   // 窓の列（機体の前半）
      for (let i = 0; i < 6; i++) for (const sx of [-2.7, 2.7]) B(f, 0.8 + sx * 0.97, g + 2.4, 5 + i * 1.8, 0.08, 0.5, 0.7, C.glass);
      B(f, 0, g + 4.3, -12, 3.8, 0.5, 11, SOOT, 0, 0, 0.05);   // 焦げ跡
      for (let i = 0; i < 10; i++) B(f, (rnd() - 0.5) * 22, g, -3 + rnd() * 10, 0.4 + rnd() * 0.7, 0.2 + rnd() * 0.45, 0.5 + rnd() * 0.5, jitter(rnd, [C.blue, C.red, C.yellow, C.green][i % 4], 0.12), rnd() * 3);   // 散らばった荷物
      B(f, 5, g + 0.05, -12, 2.2, 0.15, 7, [0.9, 0.5, 0.18], 0.2);   // 脱出スライド
      f.cyl(-1, g, -4.5, 0.55, 0.55, 0.45, 8, C.black, false, 0, Math.PI / 2); f.cyl(0.5, g + 0.3, -4.5, 0.12, 0.12, 2.6, 5, C.metal, false);   // 車輪と脚
      B(f, -17, g + 1.3, -6, 5, 0.4, 3, C.metal, 0.6, 0.15, 0.3);   // 折れた翼の切れ端
      f.cyl(-3, g + 0.4, 21, 0.9, 0.9, 3, 8, C.metalD, false, Math.PI / 2, 0);   // 尾部の破片
      B(f, 0.8, g + 8.4, 16.3, 0.35, 3.5, 3, C.red, 0, -0.1);   // 垂直尾翼の上のライン
      drift(f, rnd, 0, 0, 14, 6, g - 0.1);
    },
    windmills(c, rnd, p, g) {
      for (let i = 0; i < 5; i++) {
        const a = i * 1.2 + 0.4, R = 28 + (i % 2) * 14, x = p.x + Math.cos(a) * R, z = p.z + Math.sin(a) * R, gg = S.groundAt(x, z);
        c.cyl(x, gg + 6, z, 0.9, 0.95, 0.4, 6, C.rustD, false); c.cyl(x, gg + 13, z, 0.7, 0.75, 0.35, 6, C.rustD, false);   // 帯
        c.cyl(x, gg + 21.2, z, 0.5, 0.5, 1.3, 6, C.metalD, false, Math.PI / 2, 0, a);   // ハブ
        c.box(x + 0.9, gg - 0.3, z, 0.9, 2.0, 0.15, a, C.woodD, false);   // 扉
        drift(c.frame(p.x, p.z, 0), rnd, x - p.x, z - p.z, 3, 2, gg);
      }
      const f = c.frame(p.x, p.z, 0);
      B(f, 14, g + 0.1, 12, 9, 0.35, 0.4, C.rustD, 0.5, 0, 0.5); B(f, 18, g, 14, 0.3, 0.8, 4.2, C.wood, 0.3); // 折れた羽根が地面に落ちている
      for (let i = 0; i < 8; i++) B(f, -14 + i * 2.1, g, 16, 0.12, 1.1 - (i % 3) * 0.2, 0.12, C.wood, 0, 0, (i % 2 ? 0.1 : -0.1));   // 柵の杭
      f.cyl(-2, g, 2, 0.28, 0.28, 1.1, 6, C.metalD, false); B(f, -1.3, g + 0.9, 2, 0.9, 0.12, 0.12, C.metalD, 0, 0, 0.3);   // 井戸ポンプ
      drift(f, rnd, 0, 0, 16, 5, g - 0.1);
    },
    silo(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0);
      for (let k = 0; k < 4; k++) { ring(f, -6, g + 3 + k * 4.5, 0, 4.35, 0.25, C.metalD, 12); if (k < 3) ring(f, 4, g + 3 + k * 4.5, -2, 3.75, 0.25, C.rustD, 12); }   // 鉄の帯
      for (let i = 0; i < 16; i++) B(f, -6 + (rnd() - 0.5) * 5, g + 20.2 + rnd() * 0.4, (rnd() - 0.5) * 5, 0.5 + rnd() * 0.5, 0.35, 0.5, jitter(rnd, [0.3, 0.24, 0.17], 0.08), rnd() * 3);   // 屋根の鳥の巣
      cone(f, -6, g + 22.5, 0, 0.5, 2.4, C.metalD, 5);   // 避雷針
      for (let i = 0; i < 14; i++) B(f, -9.9, g + 1 + i * 1.3, 0.8, 0.1, 0.1, 1.0, C.metalD);   // 梯子の段
      B(f, -9.6, g, 0.2, 0.1, 19, 0.1, C.metalD); B(f, -9.6, g, 1.4, 0.1, 19, 0.1, C.metalD);
      f.cyl(-6, g + 0.1, 5.3, 1.1, 1.1, 1.6, 6, [0.62, 0.55, 0.3], false, 0, Math.PI / 2); f.cyl(-3.5, g + 0.1, 6, 1.1, 1.1, 1.6, 6, [0.6, 0.52, 0.28], false, 0, Math.PI / 2);   // 藁の塊
      B(f, -6, g + 12, 4.28, 1.8, 2.4, 0.12, C.black);   // 外壁の黒い穴
      drift(f, rnd, 0, 0, 14, 8, g - 0.1);
    },
    radio_tower(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0);
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.6; wire(f, Math.cos(a) * 3, g + 150, Math.sin(a) * 3, Math.cos(a) * 55, g, Math.sin(a) * 55, 0.12, C.metalD); }   // 支線（斜めに張ったワイヤー）
      for (let k = 0; k < 3; k++) { const y = g + 40 + k * 38; f.cyl(5.5 - k, y, 0, 2.2, 0.2, 0.7, 10, C.white, false, Math.PI / 2, 0); B(f, 6, y, 0, 0.3, 2.0, 0.3, C.metalD); }   // パラボラ
      for (let k = 0; k < 7; k++) { const y = g + 8 + k * 22, w = 12 - k * 1.5; brX(f, -w / 2, y, w / 2, y + 12, -w / 2 - 0.05, 0.25, C.white); brX(f, w / 2, y, -w / 2, y + 12, -w / 2 - 0.05, 0.25, C.white); }   // 筋交い
      for (let k = 0; k < 10; k++) { const y = g + k * 16, wd = 14 * (1 - k / 10) + 1.5; B(f, 0, y, 0, wd * 0.9, 0.5, wd * 0.9, k % 2 ? C.white : C.red); }   // 紅白の帯のように見える踊り場
      f.cyl(16, g, 4, 0.18, 0.18, 12, 5, C.metalD, false); B(f, 16, g + 11, 4, 2.4, 0.15, 0.15, C.metalD);
      for (let k = 0; k < 5; k++) B(f, 12 + k * 0.3, g, 7.6, 0.8, 1.0, 0.7, jitter(rnd, C.metal, 0.1));   // 小屋の配電盤
      drift(f, rnd, 0, 0, 14, 5, g - 0.1);
    },
    hotel(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0);
      for (const [x, t] of [[-9, 'H'], [-4, 'O'], [1, 'T'], [6, 'E'], [11, 'L']]) { B(f, x, g + 32, 13.3, 3, 3.2, 0.3, [0.78, 0.2, 0.15]); B(f, x, g + 33, 13.5, 1.6, 1.2, 0.1, SOOT); }   // 屋上の看板の文字（HOTEL の板）
      for (let i = 0; i < 12; i++) B(f, -14 + rnd() * 28, g + 3 + rnd() * 34, 13.1, 1.6 + rnd() * 2, 1.0, 0.1, SOOT);   // 割れた窓の穴
      B(f, -4, g + 26, 13.2, 1.4, 1.1, 0.1, WARM);   // ひとつだけ、明るい窓
      for (let i = 0; i < 9; i++) B(f, 5 + i * 2.6, g + 38.5 + (i % 3) * 0.6, -12 + rnd() * 24, 2.2, 0.35, 5 + rnd() * 4, C.conc, rnd(), rnd() * 0.3, 0.1);   // 崩れた境目から突き出す床板
      for (let i = 0; i < 6; i++) B(f, 4 + rnd() * 18, g + 36 + rnd() * 3, 12.5, 0.07, 4 + rnd() * 6, 0.07, SOOT);   // たれ下がるケーブル
      for (let i = 0; i < 12; i++) B(f, -16 + rnd() * 32, g - 0.2, 14 + rnd() * 4, 1 + rnd() * 2.4, 0.5 + rnd() * 1.4, 1 + rnd() * 2, jitter(rnd, C.concD, 0.1), rnd() * 3, (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.4);   // 瓦礫の山
      f.cyl(16, g + 66, 3, 0.15, 0.15, 12, 4, C.metalD, false); f.cyl(-4, g + 66, -6, 2.2, 2.2, 2.6, 8, C.rustD, false);   // 屋上のアンテナと水槽
      drift(f, rnd, 0, 4, 20, 8, g - 0.1);
    },
    subway(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0.2);
      f.cyl(-4.2, g, 7, 0.1, 0.1, 5, 5, C.metalD, false); B(f, -4.2, g + 4.5, 7, 2.4, 1.4, 0.2, [0.15, 0.3, 0.6]); B(f, -4.2, g + 4.9, 7.12, 1.0, 0.6, 0.06, PALE);   // Mの看板
      for (let i = 0; i < 6; i++) { B(f, -2.7, g + 0.1, -4 + i * 1.8, 0.08, 1.0, 0.08, C.metal); B(f, 2.7, g + 0.1, -4 + i * 1.8, 0.08, 1.0, 0.08, C.metal); }   // 手すりの支柱
      B(f, -2.7, g + 1.0, -3.2, 0.1, 0.1, 9, C.metal); B(f, 2.7, g + 1.0, -3.2, 0.1, 0.1, 9, C.metal);
      for (let i = 0; i < 3; i++) B(f, -1.4 + i * 1.5, g, 4.4, 0.8, 1.0, 0.25, C.metalD);   // 改札
      B(f, 0, g - 1.9, 1, 5.6, 0.1, 7.6, [0.07, 0.1, 0.12]);   // 水
      for (let i = 0; i < 8; i++) B(f, -2.9, g + 0.2 + i * 0.35, -4.2 + (i % 2) * 8, 0.06, 0.2, 0.5, PALE);   // タイルの白い筋
      for (let i = 0; i < 5; i++) B(f, -2 + i, g + 3.2, -3 + i, 0.05, 1.2 + rnd(), 0.05, SOOT);   // 垂れ下がる配線
      brX(f, -3.2, g + 3, -0.5, g + 0.4, -4.9, 0.3, C.concD);   // 崩れた階段板
      drift(f, rnd, 4, 0, 10, 6, g - 0.1);
    },
    library(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0);
      for (let i = 0; i < 6; i++) { B(f, -14 + i * 5.6, g + 9.6, 14.1, 1.7, 0.5, 1.7, [0.74, 0.7, 0.62]); B(f, -14 + i * 5.6, g - 0.2, 14.1, 1.7, 0.4, 1.7, [0.7, 0.66, 0.58]); }   // 柱頭と柱脚
      f.cyl(0, g + 11, 14, 0, 18, 3.0, 3, [0.72, 0.68, 0.6], false, Math.PI / 2, 0, Math.PI / 2);   // 三角の破風（三角柱）
      for (let i = 0; i < 4; i++) B(f, 0, g - 0.2 + i * 0.3, 17 - i * 0.7, 26 - i * 1.4, 0.3, 0.7, [0.7, 0.66, 0.58]);   // 正面の階段
      for (let i = 0; i < 7; i++) brX(f, -15 + i * 4.8, g + 8.4, -13 + i * 4.8, g + 11.6, -9, 0.3, SOOT);   // 焼け落ちた屋根の梁
      for (let i = 0; i < 5; i++) B(f, -9 + i * 4.2, g, 0 + (i % 2) * 3, 2.2, 0.8, 1.0, C.woodD);   // 閲覧机
      for (let i = 0; i < 22; i++) B(f, -14 + rnd() * 28, g + 0.02, -9 + rnd() * 18, 0.4, 0.04, 0.55, jitter(rnd, PALE, 0.1), rnd() * 3);   // 散らばった頁
      for (let i = 0; i < 8; i++) B(f, -15, g + 2 + i * 0.9, -2 + rnd() * 6, 0.1, 0.5, 0.1, SOOT);   // 壁の煤
      drift(f, rnd, 0, 0, 14, 6, g - 0.1);
    },
    mall(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0);
      for (let i = 0; i < 8; i++) B(f, -14 + i * 4, g + 10.2, -6.6, 2.6, 2.1, 0.2, i % 3 === 1 ? SOOT : [0.82, 0.3, 0.2]);   // 看板の文字ブロック
      for (let i = 0; i < 12; i++) B(f, -26 + i * 4.8, g + 1.4, -6.9, 3.8, 3.4, 0.1, C.glass);   // ガラスの正面
      for (let i = 0; i < 5; i++) B(f, -6 + i * 3, g + 4.5 + (i % 2) * 0.6, -6.7, 0.5, 4.5 - i * 0.4, 0.05, PALE, 0, 0, (i - 2) * 0.04);   // たれ下がる垂れ幕
      B(f, 0, g + 12.5, -34, 10, 4, 10, C.glass); B(f, 0, g + 16.4, -34, 11, 0.3, 11, C.metalD); f.cyl(0, g + 12.6, -34, 0, 6, 3.2, 4, C.glass, false, 0, 0, Math.PI / 4);   // 屋上の天窓
      for (let i = 0; i < 4; i++) { const x = -20 + i * 14; f.cyl(x, g, 24, 0.15, 0.15, 9, 5, C.metalD, false); B(f, x, g + 8.8, 24, 1.6, 0.2, 0.5, C.metalD); }   // 駐車場の街灯
      for (let i = 0; i < 7; i++) { const x = -18 + rnd() * 36, z = 16 + rnd() * 12; B(f, x, g + 0.3, z, 0.6, 0.5, 0.9, C.metal, rnd() * 3); B(f, x, g + 0.8, z + 0.4, 0.6, 0.45, 0.06, C.metalD, rnd() * 3); }   // ショッピングカート
      for (let i = 0; i < 10; i++) B(f, -34 + i * 7.5, g, 20, 0.12, 0.12, 20, PALE);   // 駐車場の白線
      drift(f, rnd, 0, 18, 28, 12, g - 0.1);
    },
    tollgate(c, rnd, p, g) {
      const ang = Math.atan2(260 / 950 * Math.cos(p.x / 950), 1);
      const f = c.frame(p.x, p.z, Math.PI / 2 - ang);
      B(f, 0, g + 7, 0, 7.5, 3.6, 0.3, [0.14, 0.34, 0.5]); B(f, 0, g + 8, 0.2, 4.5, 0.6, 0.06, PALE);   // 青い標識
      for (let i = -2; i <= 2; i++) { for (let k = 0; k < 6; k++) B(f, 2.7, g + 1.1, i * 9 - 1.1 + k * 0.6 * 0.5, 0.5, 0.15, 0.3, k % 2 ? C.red : PALE); B(f, 0, g + 5.2, i * 9, 0.5, 0.8, 0.5, C.yellow); B(f, 2.6, g + 1.8, i * 9 + 0.8, 0.06, 0.9, 0.5, C.glass); }   // 遮断機（紅白）・レーン表示・ブースの窓
      for (let i = 0; i < 9; i++) cone(f, -2 + rnd() * 5, g, -20 + rnd() * 40, 0.3, 0.7, i % 3 ? [0.85, 0.4, 0.15] : PALE, 6);   // カラーコーン
      for (let i = 0; i < 6; i++) B(f, -6 - i * 3, g, -24 + i * 8, 0.12, 0.05, 6, C.yellow);   // 路面の黄線
      for (let i = 0; i < 4; i++) B(f, 4, g + 6.4, -20 + i * 13, 0.2, 0.6, 0.2, WARM);   // 屋根の下の灯り（光る色の板）
      drift(f, rnd, 0, 0, 20, 14, g - 0.1);
    },
    gas_station(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0);
      f.cyl(-12, g, 8, 0.2, 0.2, 11, 6, C.metalD, false); B(f, -12, g + 9.2, 8, 3.4, 2.4, 0.3, C.yellow); B(f, -12, g + 10.2, 8.2, 2.2, 0.7, 0.06, C.red); B(f, -12, g + 9.4, 8.2, 2.0, 0.5, 0.06, SOOT);   // 高い価格看板
      for (let i = 0; i < 3; i++) { B(f, -5 + i * 5, g + 1.4, -0.4, 0.7, 0.35, 0.05, SOOT); f.cyl(-5.4 + i * 5, g + 0.4, 0.4, 0.05, 0.05, 1.6, 4, C.black, false); }   // ポンプの表示とホース
      for (let i = 0; i < 5; i++) B(f, -9 + rnd() * 16, g - 0.02, -3 + rnd() * 6, 1.2 + rnd() * 1.8, 0.04, 1 + rnd() * 1.5, SOOT, rnd() * 3);   // 油のしみ
      for (let i = 0; i < 4; i++) f.cyl(12 + (i % 2) * 1.0, g + Math.floor(i / 2) * 0.5, -10 + (i % 2) * 0.5, 0.45, 0.45, 0.5, 8, C.black, false);   // 古タイヤ
      for (let i = 0; i < 6; i++) B(f, -10 + i * 4, g + 5.05, 6.1, 3.6, 0.7, 0.05, i % 2 ? PALE : C.red);   // 屋根の縁の縞
      for (let i = 0; i < 4; i++) B(f, -8 + i * 5.3, g + 4.6, 0, 0.5, 0.15, 0.5, WARM);   // 屋根下の古い灯り
      drift(f, rnd, 8, 0, 18, 16, g - 0.1);
    },
    cargo_ship(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0.9), dY = g + 12.3;
      for (let i = 0; i < 9; i++) B(f, -11.15 + (i % 2) * 22.3, g + 1 + rnd() * 6, -44 + i * 10.5, 0.06, 9 + rnd() * 3, 0.5, jitter(rnd, RUSTL, 0.12));   // 船体の錆びた筋
      B(f, 0, g - 3.4, 0, 22.5, 1.6, 100.5, [0.34, 0.1, 0.08]);   // 喫水線の赤い帯
      f.cyl(0, dY + 12.8, 40.5, 2.6, 3.2, 6, 8, [0.5, 0.2, 0.15], false); B(f, 0, dY + 17.8, 40.5, 5.8, 0.5, 5.8, SOOT);   // 煙突
      f.cyl(0, dY + 13.4, 44, 0.2, 0.2, 14, 5, C.metalD, false); B(f, 0, dY + 24, 44, 5, 0.2, 0.2, C.metalD); B(f, 0, dY + 21, 44, 3.2, 0.2, 0.2, C.metalD);   // マスト
      for (let i = 0; i < 12; i++) { B(f, -9.8, dY, -48 + i * 8, 0.06, 1.0, 0.06, C.metal); B(f, 9.8, dY, -48 + i * 8, 0.06, 1.0, 0.06, C.metal); }   // 手すり
      B(f, -9.9, dY + 1.0, -48, 0.06, 0.06, 88, C.metal); B(f, 9.9, dY + 1.0, -48, 0.06, 0.06, 88, C.metal);
      B(f, 10.5, dY + 2, 24, 2, 1.3, 6, C.rust); B(f, 10.5, dY + 0.5, 22, 0.15, 2.6, 0.15, C.metalD); B(f, 10.5, dY + 0.5, 26, 0.15, 2.6, 0.15, C.metalD);   // 救命ボートとダビット
      for (let i = 0; i < 4; i++) B(f, 0, dY + 0.05, -36 + i * 8, 7.5, 0.3, 4, C.concD);   // ハッチの蓋
      for (let i = 0; i < 6; i++) B(f, -2, dY + 12.6, 34.8, 0.9, 0.7, 0.05, i % 2 ? WARM : C.glass);   // 艦橋の窓
      drift(f, rnd, 14, 0, 18, 14, g - 0.1);
    },
    airport(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0.25);
      for (let i = -7; i <= 7; i++) { B(f, -14.5, g - 0.04, i * 11, 0.3, 0.3, 0.3, i % 4 ? C.yellow : C.red); B(f, 14.5, g - 0.04, i * 11, 0.3, 0.3, 0.3, i % 4 ? C.yellow : C.red); }   // 滑走路の縁灯
      f.cyl(40, g + 29.8, -40, 0.15, 0.15, 3.6, 5, C.metalD, false); f.cyl(40, g + 33, -40, 2.4, 0.2, 0.5, 10, C.white, false, Math.PI / 2 - 0.5, 0);   // 管制塔のレーダー
      for (let i = 0; i < 8; i++) B(f, 40, g + 25.2, -40 - 3.2, 0.5, 2.2, 0.08, WARM);   // 管制塔の窓のあかり
      f.cyl(-18, g, 52, 0.08, 0.08, 7, 5, C.metalD, false); B(f, -18, g + 6.4, 52.3, 0.9, 0.6, 1.8, [0.9, 0.45, 0.16], 0, 0.3); for (let k = 0; k < 3; k++) B(f, -18, g + 6.6 + k * 0.01, 52.5 + k * 0.5, 0.88, 0.62, 0.25, k % 2 ? PALE : [0.9, 0.45, 0.16], 0, 0.3);   // 吹き流し
      for (let i = 0; i < 6; i++) B(f, 45 - 14 + i * 5.6, g + 12.9, 20, 0.35, 0.6, 26, C.metalD);   // 格納庫の屋根の梁
      B(f, 45, g + 6, 32.6, 14, 8, 0.2, C.black);   // 格納庫の大扉の暗がり
      for (let i = 0; i < 4; i++) B(f, 12 - i * 9, g - 0.02, 32 + i, 8, 0.05, 0.6, C.yellow, 0.1);   // 誘導路の黄線
      drift(f, rnd, 0, 0, 40, 30, g - 0.2);
    },
    church(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0.4);
      B(f, 0, 36.5, -17, 0.5, 5, 0.5, C.metalD); B(f, 0, 38.6, -17, 2.6, 0.5, 0.5, C.metalD, 0, 0, 0.12);   // 鐘楼の十字架
      f.cyl(0, 22, -17, 0.9, 0.9, 1.4, 6, [0.58, 0.45, 0.2], false);   // 鐘
      B(f, 0, 17, -13.45, 2.4, 2.6, 0.1, [0.3, 0.2, 0.45]); B(f, 0, 17.5, -13.5, 0.6, 1.6, 0.06, [0.8, 0.3, 0.2]); B(f, 0, 14, -13.5, 3.0, 0.8, 0.06, [0.2, 0.4, 0.5]);   // 薔薇窓（色ガラスの板）
      for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) brX(f, sx * 7, g + 6 + i * 0.1, sx * 9.4, g + 1, -8 + i * 8, 0.6, C.concD);   // 控え壁
      for (let i = 0; i < 6; i++) B(f, -3.6 + (i % 2) * 7.2, 12.6, -6 + i * 3.4, 0.5, 0.5, 2.6, C.woodD, 0, 0, i % 2 ? 0.6 : -0.6);   // 長椅子のなごり
      B(f, 0, 13.2, 11.5, 1.2, 0.9, 0.2, WARM);   // 蝋燭のあかり
      for (let i = 0; i < 9; i++) B(f, -7.1, g + 0.4 + (i % 4) * 0.7, -12 + i * 3, 0.06, 0.35 + (i % 3) * 0.2, 0.9, MOSS);   // 壁の水位の苔
      drift(f, rnd, 0, 0, 10, 4, 12.5);
    },
    crane(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, -0.3), top = 2.5;
      for (const sz of [-5, 5]) for (const sx of [-6, 6]) for (let k = 0; k < 4; k++) brX(f, sx - 0.5, top + k * 7, sx + 0.5, top + k * 7 + 7, sz, 0.12, C.yellow);   // 脚の斜材
      for (let i = 0; i < 12; i++) B(f, 0, top + 28.2, 4 + i * 3.4, 3.05, 0.05, 1.7, i % 2 ? C.yellow : SOOT, 0, 0.28);   // ブームの黄黒の縞
      B(f, 0, top + 30, -4.5, 6, 4.5, 5, C.concD); B(f, -2.2, top + 31.2, 3.1, 0.12, 2.2, 0.12, SOOT);   // カウンターウェイトと運転室の窓
      B(f, 0, top + 31.5, 4.6, 4.6, 1.3, 0.1, C.glass);
      for (let i = 0; i < 5; i++) B(f, -6 + i * 3, top + 20 + (i % 2) * 2, 5.6, 0.2, 5 + rnd() * 6, 0.1, jitter(rnd, RUSTL, 0.1));   // 錆の垂れ
      B(f, -1, top + 12, 34.3, 0.1, 18, 0.1, SOOT); B(f, 1, top + 12, 34.3, 0.1, 18, 0.1, SOOT);   // 吊りケーブル
      B(f, 0, top + 41, 3, 1.2, 0.8, 0.5, WARM);   // 先端の灯り
      for (let i = 0; i < 6; i++) B(f, -19 + i * 7.6, top + 0.05, -7.5, 0.5, 0.05, 0.5, i % 2 ? C.yellow : SOOT);
    },
    amusement(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 1.1), cy = Math.max(g, 0) + 12, R = 22;
      for (let i = 0; i < 20; i++) { const a = (i + 0.25) / 20 * Math.PI * 2; B(f, 0.5, cy + Math.sin(a) * R, Math.cos(a) * R, 0.4, 0.4, 0.4, i % 5 === 0 ? WARM : jitter(rnd, C.concD, 0.1)); }   // 縁の電球（ほとんど切れている）
      for (let i = 0; i < 6; i++) { const ix = 26, a = i / 6 * Math.PI * 2; B(f, ix + Math.cos(a) * 3.6, 1.1, Math.sin(a) * 3.6, 0.9, 1.1, 1.8, [0.8 + 0.1 * (i % 2), 0.78, 0.7], a); }   // 回転木馬の馬
      B(f, 26, 5.2, 0, 0.18, 3.2, 0.18, C.yellow); B(f, 26 + 3.2, 0.7, 6.4, 3, 1.5, 0.15, C.red); B(f, 26 + 3.2, 2.2, 6.4, 3.4, 0.2, 1.4, C.white, 0, 0, 0.12);   // 切符売り場の屋根
      B(f, 0.4, cy + R + 2, 0, 0.1, 3.2, 0.1, C.metalD); B(f, 0.4, cy + R + 4.8, 0.5, 0.06, 1.4, 1.8, [0.7, 0.15, 0.12]);   // 頂上の旗
      for (let i = 0; i < 5; i++) B(f, 0.2, g, -10 + i * 5, 0.7, 0.5 + (i % 2) * 0.4, 1.4, jitter(rnd, C.metal, 0.1), rnd() * 3);   // 波に打ち上げられた残骸
      for (let i = 0; i < 6; i++) B(f, 0, cy - R + 0.1 + i * 0.01, -2 + i * 0.8, 0.05, 6, 0.05, SOOT);   // 水面の下に伸びる影
    },
    water_plant(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0);
      for (let i = 0; i < 3; i++) { const x = -18 + i * 18; ring(f, x, g + 0.4, 14, 8.2, 0.7, [0.3, 0.42, 0.2]); ring(f, x, g + 1.8, 14, 7.6, 0.35, MOSS); for (let k = 0; k < 5; k++) B(f, x - 3 + k * 1.6, g + 0.2, 6, 0.15, 3.4, 0.05, [0.24, 0.3, 0.18]); }   // 藻の輪とタンクの汚れ
      for (let i = 0; i < 3; i++) f.cyl(-18 + i * 18, g + 5, 14, 0.12, 0.12, 5, 5, C.metalD, false);   // 手すり柱
      f.cyl(-26, g + 3, -3, 0.4, 0.4, 56, 8, C.rustD, false, Math.PI / 2, 0, 0);   // 頭上の導水管（横に長い円柱）
      f.cyl(-26, g + 2.4, 20, 0.2, 0.2, 40, 6, C.metalD, false, 0, Math.PI / 2, 0);
      for (let i = 0; i < 4; i++) { f.cyl(-14 + i * 10, g + 3.4, -3, 0.5, 0.5, 0.18, 8, C.red, false, Math.PI / 2, 0); B(f, -14 + i * 10, g + 3.0, -3, 0.1, 0.8, 0.1, C.metalD); }   // バルブのハンドル
      f.cyl(10, g, -22, 0.9, 1.2, 18, 8, C.concD, false); ring(f, 10, g + 17, -22, 1.3, 0.8, SOOT, 8);   // 煙突
      B(f, 8, g + 2.6, -17.1, 3, 2, 0.1, C.yellow); B(f, 8, g + 3.2, -17.2, 2.0, 0.5, 0.06, SOOT);   // 注意の標識
      drift(f, rnd, 0, 0, 22, 5, g - 0.1);
    },
    cooling_towers(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0);
      for (let i = 0; i < 3; i++) { const x = -40 + i * 40, z = i === 1 ? -14 : 8;
        ring(f, x, g + 46.8, z, 13.6, 0.9, [0.55, 0.53, 0.5], 14); ring(f, x, g + 47.4, z, 12.8, 0.3, SOOT, 14);   // 縁の輪と煤
        for (let k = 0; k < 7; k++) { const a = k / 7 * 6.28 + i; B(f, x + Math.cos(a) * 17.5, g + 1 + (k % 3) * 2, z + Math.sin(a) * 17.5, 0.5, 18 + (k % 3) * 4, 0.1, SOOT, a); }   // 縦のひび割れ
        B(f, x + 18.2, g, z, 0.2, 5, 3, C.black, 0); B(f, x, g + 12 + i, z - 16.6, 4, 0.15, 0.1, jitter(rnd, RUSTL, 0.1));
      }
      f.cyl(60, g, 24, 1.2, 1.6, 40, 8, C.concD, false); ring(f, 60, g + 34, 24, 1.5, 1.2, C.red, 8); ring(f, 60, g + 36.4, 24, 1.4, 0.8, PALE, 8);   // 赤白の煙突
      f.cyl(-20, g + 4, 0, 0.8, 0.8, 40, 8, C.metalD, false, 0, Math.PI / 2, 0); f.cyl(20, g + 3.4, 0, 0.8, 0.8, 40, 8, C.metalD, false, 0, Math.PI / 2, 0);   // 塔をつなぐ太い配管
      for (let i = 0; i < 6; i++) f.cyl(-30 + i * 12, g + 5, 22, 0.4, 0.5, 2.6, 6, [0.8, 0.8, 0.78], false);   // 蒸気のあがる小さな口
      B(f, 0, g + 3, 22, 40, 0.1, 0.1, C.yellow);
      drift(f, rnd, 0, 30, 30, 8, g - 0.1);
    },
    lab(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0);
      for (let i = 0; i < 7; i++) { B(f, -8 + i * 0.9, g + 2.0, 31, 0.5, 2.6, 0.06, i % 2 ? C.yellow : SOOT); }   // 黄黒の危険標識
      for (let i = 0; i < 6; i++) { f.cyl(14 + (i % 3) * 1.1, g, -8 + Math.floor(i / 3) * 1.2, 0.4, 0.4, 0.95, 8, C.toxic, false); ring(f, 14 + (i % 3) * 1.1, g + 0.5, -8 + Math.floor(i / 3) * 1.2, 0.42, 0.12, C.yellow, 8); }   // 緑の縞のドラム缶
      B(f, 4, g - 0.02, -16, 9, 0.05, 9, [0.3, 0.7, 0.14]); B(f, 4, g - 0.02, -16, 5, 0.06, 5, [0.5, 0.95, 0.25]);   // 地面ににじむ緑の染み（光る色の板）
      for (let i = 0; i < 5; i++) f.cyl(4 + (i - 2) * 1.0, g + 5, -16, 0.1, 0.1, 6, 5, C.metal, false);   // 槽から出る管
      for (let i = 0; i < 8; i++) B(f, -14 + rnd() * 28, g + 0.02, -6 + rnd() * 14, 0.3 + rnd() * 0.6, 0.04, 0.3 + rnd() * 0.6, [0.6, 0.62, 0.64], rnd() * 3);   // 割れたガラス片
      for (let i = 0; i < 14; i++) if (i % 3) B(f, Math.cos(i / 14 * 6.28) * 30, g + 2.6, Math.sin(i / 14 * 6.28) * 30, 1.8, 0.1, 0.1, C.metalD, i / 14 * 6.28 + 1.57);   // 柵の渡し板
      cone(f, -22, g, -10, 0.4, 0.9, C.yellow, 6);
      drift(f, rnd, 0, 0, 24, 6, g - 0.1);
    },
    train(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0.7);
      for (let i = 0; i < 6; i++) { const lz = -40 + i * 16, sink = (i % 3) * 0.6; for (let k = 0; k < 5; k++) B(f, 0, g + 1.95 - sink, lz - 4.5 + k * 2.2, 3.35, 0.9, 0.4, [0.78, 0.84, 0.88]); B(f, 0, g - 0.3 - sink, lz - 6, 2.6, 0.5, 2.2, C.metalD); B(f, 0, g - 0.3 - sink, lz + 6, 2.6, 0.5, 2.2, C.metalD); }   // 霜の窓・台車
      B(f, 0, g + 2.4, -47.4, 1.6, 0.7, 0.15, WARM); f.cyl(0, g + 3.4, -44, 0.4, 0.5, 2.2, 6, SOOT, false);   // 先頭の前照灯と煙突
      for (let i = 0; i < 12; i++) B(f, -3.4 + rnd() * 6.8, g - 0.2, -50 + rnd() * 110, 1.6 + rnd() * 2.6, 0.3 + rnd() * 0.9, 2 + rnd() * 4, jitter(rnd, C.snow, 0.03), rnd() * 3);   // 吹きだまった雪
      for (let k = 0; k < 4; k++) { f.cyl(-6 + 0, g, -56 + k * 38, 0.12, 0.12, 8, 5, C.woodD, false); B(f, -6, g + 7.4, -56 + k * 38, 0.15, 0.15, 3.2, C.woodD); }   // 電柱
      wire(f, -6, g + 7.6, -56, -6, g + 7.6, 58, 0.05, SOOT);   // 電線
      B(f, 6, g - 0.05, 0, 3.4, 0.4, 18, [0.15, 0.17, 0.2], 0, 0, 0.25);   // 脱線して傾いた台車の板
      for (let i = 0; i < 8; i++) B(f, 1.7, g + 3.45, -44 + i * 12, 0.1, 0.7, 0.1, PALE);   // 屋根のつらら
    },
    cabins(c, rnd, p, g) {
      for (let i = 0; i < 5; i++) {
        const a = i * 1.25, R = 12 + (i % 3) * 8, x = p.x + Math.cos(a) * R, z = p.z + Math.sin(a) * R, gg = S.groundAt(x, z);
        const f = c.frame(x, z, a);
        B(f, 2.2, gg + 4.9, 0, 0.9, 1.8, 0.9, C.concD); B(f, 2.2, gg + 6.6, 0, 1.2, 0.2, 1.2, C.snow);   // 煙突
        B(f, -3.35, gg + 1.1, 0.5, 0.08, 1.0, 1.2, i % 2 ? WARM : C.glass);   // 窓（ひとつだけ灯りがある）
        for (let k = 0; k < 5; k++) icicle(f, -2.6 + k * 1.3, gg + 2.6, 3.9, 0.07, 0.7 + rnd() * 0.6, PALE);   // 軒のつらら
        B(f, 3.8, gg - 0.1, 2.2, 1.4, 1.1, 0.7, C.woodD); B(f, 3.8, gg + 1.0, 2.2, 1.5, 0.15, 0.8, C.snow);   // 薪棚と雪
        drift(c.frame(p.x, p.z, 0), rnd, x - p.x, z - p.z, 5, 2, gg);
      }
      const f = c.frame(p.x, p.z, 0);
      for (let i = 0; i < 9; i++) { B(f, -12 + i * 3, g, 22, 0.15, 1.1, 0.15, C.woodD); } B(f, -12, g + 0.9, 22, 24, 0.12, 0.12, C.woodD);   // 柵
      B(f, 6, g + 0.1, -9, 1.0, 0.1, 2.4, C.woodD); B(f, 6, g + 0.35, -9, 0.1, 0.4, 2.4, C.woodD);   // そり
      for (let i = 0; i < 14; i++) B(f, -9 + rnd() * 18, g - 0.1, -12 + rnd() * 24, 1.6 + rnd() * 2.8, 0.25 + rnd() * 0.5, 1.4 + rnd() * 2.4, jitter(rnd, C.snow, 0.03), rnd() * 3);
    },
    dam(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0.15);
      for (let i = -3; i <= 3; i++) { B(f, i * 16, g + 10, 7.4, 6.5, 28, 0.5, [0.2, 0.22, 0.25]); B(f, i * 16, g + 36, 7.5, 6.5, 3.4, 0.3, C.concD); }   // 水門の扉
      for (let i = 0; i < 24; i++) B(f, -80 + i * 6.8 + rnd() * 2, g - 18 + rnd() * 10, 9.2, 0.3 + rnd() * 0.5, 14 + rnd() * 26, 0.1, jitter(rnd, [0.82, 0.9, 0.96], 0.04));   // 凍りついた滝の筋
      for (let i = 0; i < 18; i++) icicle(f, -85 + i * 10, g + 38.6, 7.8, 0.16, 1.2 + rnd() * 2.0, PALE);   // 下がるつらら
      for (let i = 0; i < 8; i++) B(f, -90 + i * 25, g + 42.8, 7.4, 0.3, 0.3, 0.3, WARM);   // 天端の街灯の灯り
      for (let i = 0; i < 7; i++) B(f, -90 + i * 28, g + 20, 7.1, 0.5, 18 + rnd() * 10, 0.05, jitter(rnd, RUSTL, 0.1));
      B(f, -30, g + 45, 0, 5, 2, 4, C.concD); B(f, -30, g + 47, -0.2, 6, 0.3, 4.6, C.snow);   // 管理棟の屋根と雪
      for (let i = 0; i < 9; i++) B(f, -50 + i * 11, g + 41.7, 7.2, 0.16, 1.1, 0.16, C.metalD); B(f, -50, g + 42.6, 7.2, 88, 0.1, 0.1, C.metalD);
    },
    dome(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0);
      for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; B(f, Math.cos(a) * 9.1, g + 2.0, Math.sin(a) * 9.1, 0.14, 2.0, 0.5, C.black, -a); }   // ドームの窓のスリット
      B(f, 0, g + 11.9, 0, 0.14, 0.1, 7, SOOT); B(f, 0.6, g + 11.5, -1, 0.1, 0.1, 9, SOOT, 0.4);   // ドーム頂部の割れ目
      f.cyl(14, g + 18, 0, 0.1, 0.1, 5, 5, C.metalD, false); for (let k = 0; k < 3; k++) { const a = k * 2.094; f.cyl(14 + Math.cos(a) * 1.3, g + 22.6, Math.sin(a) * 1.3, 0.4, 0.4, 0.3, 6, C.white, false); }   // 風速計
      for (let i = 0; i < 4; i++) f.cyl(-14, g + i * 2, 4 + i * 1.5, 0.08, 0.08, 6, 4, C.metalD, false, 0.3 + i * 0.1, 0.1);   // アンテナ列
      for (let i = 0; i < 6; i++) B(f, 9.3, g + 0.2 + i * 0.5, -1.2, 1.4 - i * 0.08, 0.1, 2.4, C.snow);   // 入口の階段と雪
      for (let i = 0; i < 12; i++) B(f, -9 + rnd() * 18, g - 0.1, -9 + rnd() * 18, 1.2 + rnd() * 2.4, 0.3 + rnd() * 0.5, 1 + rnd() * 2, jitter(rnd, C.snow, 0.03), rnd() * 3);   // 霧氷のこぶ
      B(f, -9.0, g + 2, 0, 0.1, 5.5, 0.1, [0.82, 0.9, 0.96]);
      B(f, 14, g + 16, 0, 2.6, 2.0, 1.4, [0.75, 0.2, 0.15]);
    },
    lighthouse(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0);
      ring(f, 0, g + 23.4, 0, 3.2, 0.5, C.metalD); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; B(f, Math.cos(a) * 3.05, g + 23.9, Math.sin(a) * 3.05, 0.08, 1.1, 0.08, C.metalD); }   // 回廊の手すり
      B(f, 0, g + 24.3, 0, 1.6, 1.6, 1.6, WARM);   // ランプ（光る色）
      for (let i = 0; i < 10; i++) { const a = i * 0.9; B(f, Math.cos(a) * 3.0, g + 1 + i * 2.1, Math.sin(a) * 3.0, 0.45, 0.8, 0.2, C.black, -a); }   // 螺旋階段の窓
      f.cyl(-4, g, 9, 0.12, 0.12, 14, 5, C.metalD, false); B(f, -4, g + 13, 9, 2.0, 0.15, 0.15, C.metalD);   // 無線マスト
      B(f, 12, g + 3.3, 6, 8.6, 0.3, 7.6, C.woodD, -0.5, 0, 0.08);   // 小屋の屋根の傾き
      for (let i = 0; i < 7; i++) { const rx = p.x + (rnd() - 0.5) * 36, rz = p.z - 8 + rnd() * 6; c.rock(rx, S.groundAt(rx, rz), rz, 0.8 + rnd() * 1.8, [0.3, 0.3, 0.3], false, 0.7); }
      for (let i = 0; i < 6; i++) B(f, -10 + rnd() * 20, g - 0.05, 3 + rnd() * 8, 0.8 + rnd() * 2, 0.15, 0.5 + rnd(), PALE, rnd() * 3);   // 打ち寄せた白い灰
      drift(f, rnd, 0, 0, 16, 10, g - 0.1);
    },
    skeleton(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0.5);
      for (let i = 0; i < 18; i++) B(f, 0, g + 5 + (i % 2) * 0.5, -56 + i * 6.6, 3.8 - Math.abs(i - 9) * 0.1, 1.4, 1.6, C.bone, 0, 0, 0);   // 背骨の節
      f.cyl(0, g + 3, 66, 5.6, 7.4, 8, 8, C.bone, false, Math.PI / 2 - 0.2, 0); for (let i = 0; i < 5; i++) B(f, -4 + i * 2, g + 1.2, 71 + i * 0.4, 0.9, 3, 0.9, C.bone, 0, 0.15);   // 巨大な頭骨と牙
      B(f, -2.8, g + 6.4, 66, 2.2, 2.0, 2.2, C.black); B(f, 2.8, g + 6.4, 66, 2.2, 2.0, 2.2, C.black);   // 眼窩
      for (let i = 0; i < 9; i++) B(f, 0, g + 5 - i * 0.4, -60 - i * 3, 2.6 - i * 0.25, 1.2, 1.4, C.bone, 0, 0.1 * i * 0.2);   // 細くなる尾
      for (let i = 0; i < 14; i++) B(f, -26 + rnd() * 52, g, -48 + rnd() * 100, 0.4 + rnd() * 0.5, 1.5 + rnd() * 4, 0.4 + rnd() * 0.5, jitter(rnd, C.bone, 0.06), rnd() * 3, rnd() * 0.7, rnd() * 0.7);   // 小さな骨のかけら
      for (let i = 0; i < 10; i++) { const lz = -50 + i * 11; B(f, 0, g - 0.2, lz, 3.6, 0.4, 1.4, C.bone); }
      for (let i = 0; i < 5; i++) B(f, 0, g + 0.5, -30 + i * 20, 0.06, 0.06, 9, SOOT, i, 0.0);   // 灰の下から伸びる金属の線
      drift(f, rnd, 0, 0, 40, 30, g - 0.2);
    },
    launchpad(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0);
      for (let i = 0; i < 8; i++) { const y = g + 3 + i * 8; brZ(f, -2.5, y, 2.5, y + 8, -12, 0.2, C.metalD); brZ(f, 2.5, y, -2.5, y + 8, -12, 0.2, C.metalD); B(f, -12, y, 0, 5.2, 0.4, 5.2, C.red); }   // 管制塔の格子
      for (let i = 0; i < 3; i++) B(f, -6, g + 40 + i * 6, 0, 12, 0.5, 0.6, C.metalD);   // 搭乗アーム
      for (let i = 0; i < 3; i++) { const a = i * 2.094; f.cyl(Math.cos(a) * 6, g + 2, Math.sin(a) * 6, 1.1, 1.5, 1.4, 8, C.black, false); }   // エンジンの噴射口
      for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.78; B(f, Math.cos(a) * 4.4, g + 4, Math.sin(a) * 4.4, 0.4, 8, 2.8, C.red, a, 0, 0); }   // 主機の尾翼
      for (let i = 0; i < 16; i++) B(f, -19 + (i % 8) * 5.4, g + 3.02, i < 8 ? -19.4 : 19.4, 2.6, 0.04, 0.8, i % 2 ? C.yellow : SOOT);   // 縁の黄黒
      B(f, 0, g - 1.1, -26, 16, 0.3, 14, C.black);   // 焼けた誘導路
      f.cyl(34, g, -20, 5, 5, 6, 10, [0.8, 0.8, 0.78], false); f.dome(34, g + 6, -20, 5, [0.82, 0.82, 0.8], false); f.cyl(-30, g, -14, 4.2, 4.2, 5, 10, [0.78, 0.78, 0.76], false); f.dome(-30, g + 5, -14, 4.2, [0.8, 0.8, 0.78], false);   // 燃料球
      f.cyl(0, g + 63, 0, 0.1, 0.1, 6, 4, C.metalD, false); cone(f, 0, g + 51, 0, 0.2, 0.01, C.metalD, 4);
      for (let i = 0; i < 4; i++) B(f, -12, g + 70 + i * 0.01, 0, 0.4, 0.4, 0.4, i % 2 ? WARM : C.red);
      drift(f, rnd, 0, 0, 36, 10, g - 0.2);
    },
    statue(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0);
      const SC = [0.42, 0.52, 0.47];
      for (let i = 0; i < 4; i++) B(f, 0.2 + i * 0.7, g + 41.6, 14.6 + i * 0.1, 0.5, 3.4 - (i === 2 ? 3.0 : i * 0.4), 0.5, SC, 0, 0.7);   // 折れた指（ひとつは根元から欠けている）
      B(f, 2.4, g + 38, 13, 0.7, 2.6, 0.7, SC, 0, -1.0);   // 親指
      for (let i = 0; i < 8; i++) { const rx = p.x + 1 + (rnd() - 0.5) * 12, rz = p.z + 16 + rnd() * 10; c.rock(rx, S.groundAt(rx, rz), rz, 0.5 + rnd() * 1.3, jitter(rnd, SC, 0.06), false, 0.7); }   // 落ちた指の破片
      for (let i = 0; i < 10; i++) B(f, 1.3, g + 6 + rnd() * 18, 2.5 + rnd() * 0.5, 0.18, 2 + rnd() * 6, 0.1, jitter(rnd, MOSS, 0.06), rnd() * 0.2);   // 蔦
      B(f, 0, g + 3, 7.05, 6, 1.6, 0.1, SOOT); for (let i = 0; i < 4; i++) B(f, -2 + i * 1.4, g + 3.3, 7.12, 0.8, 0.12, 0.05, PALE);   // 台座の刻文の板
      for (let i = 0; i < 6; i++) B(f, -0.6, g + 12 + i * 4, 3.05 + i * 0.3, 0.07, 3, 0.07, SOOT, 0, 0.3);   // 像の胴の割れ目
      B(f, 5, g + 0.2, 8, 0.3, 0.3, 0.3, [0.8, 0.7, 0.3]); B(f, 5.6, g + 0.2, 8.2, 0.3, 0.25, 0.3, [0.8, 0.7, 0.3]);   // 供えた麦
      drift(f, rnd, 0, 0, 18, 7, g - 0.1);
    },
    observatory(c, rnd, p, g) {
      const f = c.frame(p.x, p.z, 0);
      B(f, 0, g + 7.5, 5, 1.6, 8, 0.2, C.black, 0, -0.55);   // ドームのスリット
      ring(f, 0, g + 3.2, 0, 10.6, 0.3, C.metalD, 14);   // ドームの縁の歩廊
      for (let i = 0; i < 6; i++) B(f, 7 + i * 0.1, g + 0.3 + i * 0.5, -10.4 + i * 0.01, 0.8 - i * 0.05, 0.1, 3.4, C.concD);   // 外階段
      for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) B(f, 16 + k * 1.8, g + 1.2 + j * 0.0, -6 + j * 1.8, 1.6, 0.08, 1.6, [0.14, 0.2, 0.36], 0, 0.5);   // 太陽電池パネル
      for (let k = 0; k < 3; k++) B(f, 16 + k * 1.8, g, -6.8, 0.1, 1.4, 0.1, C.metalD);
      f.cyl(-14, g, 8, 0.1, 0.1, 6, 5, C.metalD, false); B(f, -14, g + 5.6, 8, 0.1, 0.1, 2.2, C.metalD); B(f, -14, g + 6.2, 8, 1.8, 0.4, 0.1, C.red);   // 風向計
      f.cyl(-16, g, -4, 1.7, 0.2, 0.5, 10, C.white, false, Math.PI / 2 - 0.9, 0); B(f, -16, g, -4, 0.15, 2, 0.15, C.metalD);   // パラボラ
      for (let i = 0; i < 3; i++) B(f, 6 + i * 0.7, g, 12 - i, 0.1, 1.8, 0.1, C.metalD, 0, 0.3 * (i - 1), 0.15);   // 三脚の観測機器
      B(f, 0, g + 17.3, 0, 0.6, 0.6, 0.6, WARM);
      drift(f, rnd, 0, 0, 16, 5, g - 0.1);
    }
  };

  // ---- 調べる場所の小道具（11e_poi_texts.js の prop。当たり判定なし） ----
  S.addSurveyProps = function (c, p) {
    const sv = S.SURVEY_BY_ID && S.SURVEY_BY_ID[p.id];
    if (!sv || !sv.prop) return;
    const list = [sv].concat(sv.steps || []);
    list.forEach((cfg, idx) => {
      const prop = cfg.prop || sv.prop, ry0 = cfg.ry !== undefined ? cfg.ry : (sv.ry || 0), cs = Math.cos(ry0), sn = Math.sin(ry0);
      const x = p.x + cfg.lx * cs + cfg.lz * sn, z = p.z - cfg.lx * sn + cfg.lz * cs;
      const ground = p.h !== undefined ? p.h : S.groundAt(p.x, p.z);
      const base = cfg.y != null ? cfg.y - (cfg.dy != null ? cfg.dy : 1.0) : ground;   // 小道具の足元の高さ（目印は dy 上）
      const f = c.frame(x, z, ry0 + Math.PI), W = [0.9, 0.78, 0.4];   // 立つ側（目印から見て建物の中心側）を向く
      const mk = (lx, yy, lz, w, h, d, col, rx, rz) => f.box(lx, base + yy, lz, w, h, d, col, false, 0, rx || 0, rz || 0);
      void idx;
      switch (prop) {
        case 'panel': mk(0, 0, 0, 1.1, 1.3, 0.45, C.metalD); mk(0, 0.8, -0.24, 0.8, 0.4, 0.05, C.glass); mk(-0.3, 0.3, -0.24, 0.12, 0.12, 0.05, [0.9, 0.3, 0.2]); mk(0.3, 0.3, -0.24, 0.12, 0.12, 0.05, W); break;
        case 'lockbox': mk(0, 0.2, 0, 0.7, 0.9, 0.3, C.metalD); mk(0, 0.9, -0.17, 0.5, 0.3, 0.04, C.red); mk(0.2, 0.5, -0.17, 0.08, 0.2, 0.04, W); break;
        case 'valve': mk(0, 0, 0, 0.35, 1.0, 0.35, C.rustD); f.cyl(0, base + 1.05, -0.2, 0.45, 0.45, 0.1, 10, C.red, false, Math.PI / 2, 0); mk(0, 0.5, -0.2, 0.7, 0.1, 0.1, C.red); break;
        case 'hatch': mk(0, -0.1, 0, 1.4, 0.2, 1.4, C.metalD); mk(0, 0.05, 0, 1.0, 0.1, 1.0, C.rustD); mk(0.3, 0.12, 0, 0.5, 0.1, 0.1, C.metal); break;
        case 'beacon': mk(0, 0, 0, 0.5, 0.3, 0.5, C.black); mk(0, 0.3, 0, 0.2, 0.3, 0.2, [1, 0.6, 0.2]); break;
        case 'ladder': mk(-0.4, 0, 0, 0.08, 2.4, 0.08, C.metalD); mk(0.4, 0, 0, 0.08, 2.4, 0.08, C.metalD); for (let i = 0; i < 6; i++) mk(0, 0.2 + i * 0.4, 0, 0.8, 0.06, 0.06, C.metal); break;
        case 'board': mk(0, 0.4, 0, 1.6, 1.0, 0.1, C.woodD); mk(0, 0.9, -0.07, 1.2, 0.5, 0.04, PALE); break;
        case 'shelf': mk(0, 0, 0, 1.6, 1.8, 0.5, C.woodD, 0, 0.05); for (let i = 0; i < 4; i++) mk(0, 0.3 + i * 0.4, -0.27, 1.5, 0.3, 0.05, jitter(S.mulberry32(i + 7), C.rustD, 0.3)); break;
        case 'crack': mk(0, 0, 0, 1.6, 2.2, 0.2, SOOT); mk(0.2, 0.2, -0.12, 0.3, 1.6, 0.05, C.rustD, 0, 0.2); break;
        case 'vent': mk(0, 0, 0, 1.6, 0.6, 1.6, C.concD); mk(0, 0.6, 0, 1.2, 0.2, 1.2, PALE); break;
        case 'door': mk(0, 0, 0, 1.2, 2.0, 0.2, [0.62, 0.7, 0.78]); mk(0.4, 0.9, -0.12, 0.12, 0.12, 0.05, C.metal); break;
        case 'lamp': mk(0, 0, 0, 0.9, 0.8, 0.9, C.metalD); mk(0, 0.8, 0, 0.5, 0.6, 0.5, W); break;
        case 'bonemark': mk(0, 0, 0, 0.8, 1.6, 0.5, C.bone); for (let i = 0; i < 5; i++) mk(-0.2 + (i % 3) * 0.2, 0.4 + i * 0.22, -0.28, 0.07, 0.07, 0.04, SOOT); break;
        case 'console': mk(0, 0, 0, 1.8, 0.9, 0.9, C.metalD, -0.0, 0); mk(0, 0.9, -0.1, 1.7, 0.1, 0.8, C.metal, 0.4); for (let i = 0; i < 5; i++) mk(-0.6 + i * 0.3, 1.0, -0.2, 0.12, 0.08, 0.12, i % 2 ? W : [0.9, 0.3, 0.2]); break;
        case 'stone': mk(0, 0, 0, 1.2, 0.5, 0.5, [0.45, 0.5, 0.46]); mk(0, 0.5, 0, 1.0, 0.1, 0.4, PALE); break;
        case 'ticket': mk(0, 0, 0, 0.8, 0.9, 0.6, C.woodD); mk(0, 0.9, 0, 0.9, 0.1, 0.7, C.red); mk(0.2, 0.55, -0.32, 0.3, 0.2, 0.04, PALE); break;
        default: mk(0, 0, 0, 0.8, 0.8, 0.8, C.metalD);
      }
    });
  };

  S.POI_BUILDERS = POI_BUILDERS;
  // バイクが眠っている場所（砂漠の給油所の脇）
  S.bikeSpot = function () { const p = S.POI_BY_ID.gas_station; return { x: p.x + 6, z: p.z + 10.5, yaw: -2.16 }; }; // ジャンプ台の方を向いている
})(SKY);

/* ==== 20_gfx.js ====
 * 描画：マテリアル・形の組み立て・地形メッシュ・空・天候の粒子・遠景・チャンク管理・発見地点・バイクの位置と向き・手元の道具・敵の模型・空と光
 * build.py が番号順につないで 灰空の航路.html を作る。どこに何があるかは README.md を参照。
 */
(function (S) {
  const buildShip = (...args) => S._gfx.buildShip(...args);  // ← ファイル間の共有（README「ファイルをまたぐ名前」参照）
  if (typeof THREE === 'undefined') return;
  const G = S.gfx = {};
  const T = THREE;

  // ---- 共通マテリアル ----
  G.mats = {};
  function holeMaterial(base, holeRef) {
    base.onBeforeCompile = function (sh) {
      sh.uniforms.uHole = holeRef.hole; sh.uniforms.uCen = holeRef.cen;
      sh.vertexShader = 'varying vec3 vHzW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvHzW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'uniform float uHole; uniform vec3 uCen; varying vec3 vHzW;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\nif (distance(vHzW.xz, uCen.xz) < uHole) discard;');
    };
    base.customProgramCacheKey = function () { return 'hole' + holeRef.id; };
    return base;
  }

  // ---- ジオメトリ構築ヘルパー ----
  const tmpM = new T.Matrix4(), tmpE = new T.Euler(0, 0, 0, 'YXZ'), tmpQ = new T.Quaternion(), tmpP = new T.Vector3(), tmpS = new T.Vector3(), tmpV = new T.Vector3();
  const TPL = {};
  function nonIndexedPositions(geo) { const g = geo.index ? geo.toNonIndexed() : geo; return Array.from(g.attributes.position.array); }
  TPL.box = nonIndexedPositions(new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0));
  TPL.rock = nonIndexedPositions(new T.IcosahedronGeometry(1, 0));
  TPL.dome = nonIndexedPositions(new T.SphereGeometry(1, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2));
  TPL.oct = new T.OctahedronGeometry(0.11, 0);

  function Builder() { this.pos = []; this.col = []; }
  Builder.prototype.emit = function (verts, m, c, shadeSeed) {
    const e = m.elements, pos = this.pos, col = this.col;
    let face = 0;
    for (let i = 0; i < verts.length; i += 9) {
      const f = 0.88 + 0.14 * (((face * 7919 + shadeSeed * 131) % 997) / 997);
      face++;
      for (let k = 0; k < 9; k += 3) {
        const x = verts[i + k], y = verts[i + k + 1], z = verts[i + k + 2];
        pos.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
        col.push(c[0] * f, c[1] * f, c[2] * f);
      }
    }
  };
  Builder.prototype.cylinder = function (m, rt, rb, h, seg, c, shadeSeed) {
    const v = [];
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const b0 = [rb * s0, 0, rb * c0], b1 = [rb * s1, 0, rb * c1], t0 = [rt * s0, h, rt * c0], t1 = [rt * s1, h, rt * c1];
      if (rb > 0) v.push(...b0, ...b1, ...t1); // 側面(下三角)
      if (rt > 0) v.push(...b0, ...t1, ...t0); // 側面(上三角)
      if (rb === 0) v.push(...b0, ...t1, ...t0);
      if (rt > 0) v.push(0, h, 0, ...t0, ...t1);
      if (rb > 0) v.push(0, 0, 0, ...b1, ...b0);
    }
    this.emit(v, m, c, shadeSeed);
  };
  Builder.prototype.prim = function (p) {
    tmpE.set(p.rx || 0, p.ry || 0, p.rz || 0, 'YXZ'); tmpQ.setFromEuler(tmpE);
    const seed = Math.abs(Math.round(p.x * 3 + p.z * 7)) % 1000;
    switch (p.t) {
      case 'box': tmpM.compose(tmpP.set(p.x, p.y, p.z), tmpQ, tmpS.set(p.w, p.h, p.d)); this.emit(TPL.box, tmpM, p.c, seed); break;
      case 'cyl': tmpM.compose(tmpP.set(p.x, p.y, p.z), tmpQ, tmpS.set(1, 1, 1)); this.cylinder(tmpM, p.rt, p.rb, p.h, p.seg, p.c, seed); break;
      case 'rock': tmpM.compose(tmpP.set(p.x, p.y, p.z), tmpQ, tmpS.set(p.s, p.s * p.sy, p.s * 0.9)); this.emit(TPL.rock, tmpM, p.c, seed); break;
      case 'dome': tmpM.compose(tmpP.set(p.x, p.y, p.z), tmpQ, tmpS.set(p.r, p.r, p.r)); this.emit(TPL.dome, tmpM, p.c, seed); break;
    }
  };
  Builder.prototype.geometry = function (ox, oz) {
    const n = this.pos.length;
    const pos = new Float32Array(n);
    for (let i = 0; i < n; i += 3) { pos[i] = this.pos[i] - ox; pos[i + 1] = this.pos[i + 1]; pos[i + 2] = this.pos[i + 2] - oz; }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('color', new T.BufferAttribute(new Float32Array(this.col), 3));
    g.computeBoundingSphere();
    return g;
  };
  G.Builder = Builder;

  // ---- 地形メッシュ ----
  const colTmp = [0, 0, 0];
  G.buildTerrainGeo = function (cx, cz, seg) {
    const CH = S.CHUNK, step = CH / seg, x0 = cx * CH, z0 = cz * CH, N = seg + 3;
    const hs = new Float32Array((seg + 1) * (seg + 1));
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) { const x = x0 + i * step, z = z0 + j * step; hs[j * (seg + 1) + i] = S.heightAt(x, z, S.gridWeights(x, z)); }
    const pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3);
    const H = (i, j) => hs[S.clamp(j, 0, seg) * (seg + 1) + S.clamp(i, 0, seg)];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const gi = S.clamp(i - 1, 0, seg), gj = S.clamp(j - 1, 0, seg);
      const skirt = (i === 0 || j === 0 || i === N - 1 || j === N - 1);
      const h = H(gi, gj);
      const k = (j * N + i) * 3;
      pos[k] = gi * step; pos[k + 1] = h - (skirt ? 12 : 0); pos[k + 2] = gj * step;
      const sx = (H(gi + 1, gj) - H(gi - 1, gj)) / (2 * step), sz = (H(gi, gj + 1) - H(gi, gj - 1)) / (2 * step);
      S.colorAt(x0 + gi * step, z0 + gj * step, h, Math.sqrt(sx * sx + sz * sz), colTmp, S.gridWeights(x0 + gi * step, z0 + gj * step));
      col[k] = colTmp[0]; col[k + 1] = colTmp[1]; col[k + 2] = colTmp[2];
    }
    const idx = new Uint16Array((N - 1) * (N - 1) * 6);
    let q = 0;
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
      const a = j * N + i, b = a + 1, c = a + N, d = c + 1;
      // 三角形 (00,01,10) と (01,11,10)  ※ 01 = +z, 10 = +x
      idx[q++] = a; idx[q++] = c; idx[q++] = b;
      idx[q++] = c; idx[q++] = d; idx[q++] = b;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    g.setIndex(new T.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    return g;
  };

  G.init = function (opts) {
    opts = opts || {};
    G.headless = !!opts.headless;
    const scene = G.scene = new T.Scene();
    G.camera = new T.PerspectiveCamera(75, opts.aspect || 16 / 9, 0.15, 9000);
    G.camera.rotation.order = 'YXZ';
    scene.add(G.camera);
    scene.fog = new T.Fog(0x9a8f80, 50, 800);
    if (!G.headless) {
      G.renderer = new T.WebGLRenderer({ canvas: opts.canvas, antialias: true, powerPreference: 'high-performance' });
      G.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    } else {
      G.renderer = { render() {}, setSize() {}, setPixelRatio() {}, domElement: null, info: { render: { calls: 0, triangles: 0 } } };
    }
    // 光源
    G.hemi = new T.HemisphereLight(0xd8d0c0, 0x4a4035, 0.6); scene.add(G.hemi);
    G.sun = new T.DirectionalLight(0xfff0dd, 0.9); scene.add(G.sun); scene.add(G.sun.target);
    G.flash = new T.SpotLight(0xfff3dd, 0, 30, 0.5, 0.5, 1.2); G.camera.add(G.flash); G.flash.position.set(0.2, -0.1, 0); G.flash.target.position.set(0, 0, -5); G.camera.add(G.flash.target);
    G.flareLight = new T.PointLight(0xff5a2a, 0, 40, 1.5); scene.add(G.flareLight);
    G.shipSpot = new T.SpotLight(0xfff0cc, 0, 120, 0.45, 0.5, 1.0);
    G.shipLamp = new T.PointLight(0xffb060, 0, 16, 1.5);

    const mats = G.mats;
    mats.terrain = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide });
    mats.props = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    G.holeFar = { id: 1, hole: { value: 0 }, cen: { value: new T.Vector3() } };
    G.holeCity = { id: 2, hole: { value: 0 }, cen: { value: new T.Vector3() } };
    // 遠景は近景と重なる帯があるため、深度を奥へずらしてちらつき（Zファイティング）を防ぐ
    const farOpts = { vertexColors: true, flatShading: true, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 6 };
    mats.far = holeMaterial(new T.MeshLambertMaterial(farOpts), G.holeFar);
    mats.cityFar = holeMaterial(new T.MeshLambertMaterial(farOpts), G.holeCity);
    mats.water = new T.MeshLambertMaterial({ color: 0x4a5a60, transparent: true, opacity: 0.82, depthWrite: false });
    mats.marker = new T.MeshBasicMaterial({ color: 0xff9a3a });
    mats.glowRed = new T.MeshBasicMaterial({ color: 0xff3020 });
    mats.glowWarm = new T.MeshBasicMaterial({ color: 0xffd090 });
    mats.glowGreen = new T.MeshBasicMaterial({ color: 0x8cff40 });
    mats.flare = new T.MeshBasicMaterial({ color: 0xff7040 });
    mats.lamb = c => new T.MeshLambertMaterial({ color: c, flatShading: true });

    buildSky();
    buildWater();
    buildClouds();
    buildParticles();
    G.chunks = new Map();
    G.poiMeshes = {};
    G.buildQueue = [];
    G.lightMarkers = [];
    G.enemyGroup = new T.Group(); scene.add(G.enemyGroup);
    G.fxGroup = new T.Group(); scene.add(G.fxGroup);
    buildViewmodels();
    G.ship = buildShip(); scene.add(G.ship.group);
    G.ship.group.add(G.shipSpot); G.shipSpot.position.set(0, -0.4, -7.5); G.shipSpot.target.position.set(0, -14, -40); G.ship.group.add(G.shipSpot.target);
    G.ship.group.add(G.shipLamp); G.shipLamp.position.set(0, 2.8, 0);
    G.buildBike();
    G.buildFarTerrain();
    G.cityFar = { mesh: null, list: [], pending: null };
    G.quality = 'mid';
    G.setQuality('mid');
  };

  G.setQuality = function (q) {
    G.quality = q;
    const Q = { low: { view: 4, props: 3, pr: 0.75 }, mid: { view: 6, props: 4, pr: 1.0 }, high: { view: 8, props: 5, pr: 1.5 } }[q] || { view: 6, props: 4, pr: 1 };
    G.viewR = Q.view; G.propR = Q.props;
    if (!G.headless) G.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q.pr));
  };
  G.resize = function (w, h) {
    G.camera.aspect = w / h; G.camera.updateProjectionMatrix();
    G.renderer.setSize(w, h, false);
  };

  // ---- 空 ----
  function buildSky() {
    const geo = new T.SphereGeometry(4000, 24, 14);
    G.skyU = {
      top: { value: new T.Color(0x5a7896) }, horizon: { value: new T.Color(0xc8b8a0) }, bottom: { value: new T.Color(0x6a6058) },
      sunDir: { value: new T.Vector3(0, 1, 0) }, sunCol: { value: new T.Color(0xffe0b0) }, moonDir: { value: new T.Vector3(0, -1, 0) }, haze: { value: 0 }
    };
    const mat = new T.ShaderMaterial({
      uniforms: G.skyU, side: T.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p; }',
      fragmentShader: [
        'uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 moonDir; uniform float haze;',
        'varying vec3 vDir;',
        'void main(){ vec3 d = normalize(vDir); float h = d.y;',
        ' vec3 col = h > 0.0 ? mix(horizon, top, pow(clamp(h * (1.0 - haze * 0.7), 0.0, 1.0), 0.55)) : mix(horizon, bottom, clamp(-h * 4.0, 0.0, 1.0));',
        ' float s = max(dot(d, sunDir), 0.0);',
        ' col += sunCol * (pow(s, 700.0) * 2.0 * (1.0 - haze) + pow(s, 10.0) * 0.22);',
        ' float m = max(dot(d, moonDir), 0.0); col += vec3(0.75, 0.8, 0.9) * pow(m, 1400.0) * 1.1 * (1.0 - haze);',
        ' gl_FragColor = vec4(col, 1.0); }'
      ].join('\n')
    });
    G.sky = new T.Mesh(geo, mat); G.sky.renderOrder = -10; G.sky.frustumCulled = false;
    G.scene.add(G.sky);
    // 星
    const n = 900, sp = new Float32Array(n * 3), rnd = S.mulberry32(99);
    for (let i = 0; i < n; i++) {
      const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      const y = Math.abs(u) * 0.95 + 0.05;
      sp[i * 3] = Math.cos(a) * r * 3800; sp[i * 3 + 1] = y * 3800; sp[i * 3 + 2] = Math.sin(a) * r * 3800;
    }
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(sp, 3));
    G.starMat = new T.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
    G.stars = new T.Points(sg, G.starMat); G.stars.renderOrder = -9; G.stars.frustumCulled = false;
    G.scene.add(G.stars);
  }
  function buildWater() {
    const g = new T.PlaneGeometry(9000, 9000, 1, 1); g.rotateX(-Math.PI / 2);
    G.water = new T.Mesh(g, G.mats.water); G.water.renderOrder = 2; G.water.position.y = S.WATER;
    G.scene.add(G.water);
  }
  function buildClouds() {
    G.clouds = new T.Group();
    const mat = new T.MeshLambertMaterial({ color: 0xe8e2d8, flatShading: true, transparent: true, opacity: 0.88 });
    G.cloudMat = mat;
    const geo = new T.IcosahedronGeometry(1, 0);
    const rnd = S.mulberry32(7);
    G.cloudList = [];
    for (let i = 0; i < 46; i++) {
      const cg = new T.Group();
      const parts = 3 + Math.floor(rnd() * 4);
      for (let k = 0; k < parts; k++) {
        const m = new T.Mesh(geo, mat);
        m.position.set((rnd() - 0.5) * 120, (rnd() - 0.5) * 18, (rnd() - 0.5) * 70);
        m.scale.set(30 + rnd() * 50, 12 + rnd() * 14, 25 + rnd() * 35);
        m.rotation.y = rnd() * 6;
        cg.add(m);
      }
      cg.userData = { ox: (rnd() - 0.5) * 7000, oz: (rnd() - 0.5) * 7000, y: 620 + rnd() * 500 };
      G.clouds.add(cg); G.cloudList.push(cg);
    }
    G.scene.add(G.clouds);
  }
  // ---- 天候パーティクル ----
  function buildParticles() {
    const n = 1800;
    G.pN = n;
    const pos = new Float32Array(n * 3), rnd = S.mulberry32(3);
    for (let i = 0; i < n * 3; i++) pos[i] = (rnd() - 0.5) * 60;
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3));
    G.pMat = new T.PointsMaterial({ color: 0xffffff, size: 0.12, transparent: true, opacity: 0.0, depthWrite: false });
    G.particles = new T.Points(g, G.pMat); G.particles.frustumCulled = false;
    G.scene.add(G.particles);
    // 雨の線
    const lp = new Float32Array(n * 6);
    const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.BufferAttribute(lp, 3));
    G.rainMat = new T.LineBasicMaterial({ color: 0xaab8c8, transparent: true, opacity: 0.0, depthWrite: false });
    G.rain = new T.LineSegments(lg, G.rainMat); G.rain.frustumCulled = false;
    G.scene.add(G.rain);
    G.pVel = new Float32Array(n);
    for (let i = 0; i < n; i++) G.pVel[i] = 0.6 + rnd() * 0.8;
  }
  const P_STYLE = {
    rain: { color: 0xaab8c8, size: 0.1, fall: 22, wind: 2, lines: true },
    sand: { color: 0xd2a66a, size: 0.16, fall: 1.5, wind: 16, lines: false },
    snow: { color: 0xffffff, size: 0.16, fall: 3, wind: 6, lines: false },
    spore: { color: 0xb8e070, size: 0.09, fall: 0.3, wind: 0.6, lines: false },
    ash: { color: 0x8c8884, size: 0.14, fall: 1.2, wind: 9, lines: false }
  };
  G.updateParticles = function (dt, cam, type, strength, windDir) {
    const st = P_STYLE[type];
    const pos = G.particles.geometry.attributes.position.array;
    const lp = G.rain.geometry.attributes.position.array;
    if (!st || strength < 0.02) { G.pMat.opacity = 0; G.rainMat.opacity = 0; G.particles.visible = false; G.rain.visible = false; return; }
    const B = 30, n = G.pN;
    const wx = Math.cos(windDir) * st.wind, wz = Math.sin(windDir) * st.wind;
    const cx = cam.x, cy = cam.y, cz = cam.z;
    const active = Math.floor(n * S.clamp(strength, 0, 1));
    for (let i = 0; i < n; i++) {
      const k = i * 3, v = G.pVel[i];
      let x = pos[k] + (wx * v + Math.sin(i + pos[k + 1] * 0.3) * 0.3 * (type === 'snow' || type === 'spore' ? 1 : 0)) * dt;
      let y = pos[k + 1] - st.fall * v * dt;
      let z = pos[k + 2] + wz * v * dt;
      // カメラ中心の箱でラップ
      x = ((x - cx + B) % (2 * B) + 2 * B) % (2 * B) - B + cx;
      y = ((y - cy + B * 0.6) % (B * 1.2) + B * 1.2) % (B * 1.2) - B * 0.6 + cy;
      z = ((z - cz + B) % (2 * B) + 2 * B) % (2 * B) - B + cz;
      if (i >= active) y = -99999;
      pos[k] = x; pos[k + 1] = y; pos[k + 2] = z;
      if (st.lines) {
        const q = i * 6;
        lp[q] = x; lp[q + 1] = y; lp[q + 2] = z;
        lp[q + 3] = x - wx * 0.04; lp[q + 4] = y + st.fall * 0.05; lp[q + 5] = z - wz * 0.04;
      }
    }
    G.particles.geometry.attributes.position.needsUpdate = true;
    if (st.lines) {
      G.rain.geometry.attributes.position.needsUpdate = true;
      G.rain.visible = true; G.particles.visible = false; G.rainMat.opacity = 0.45 * S.clamp(strength, 0, 1);
    } else {
      G.rain.visible = false; G.particles.visible = true;
      G.pMat.color.setHex(st.color); G.pMat.size = st.size; G.pMat.opacity = 0.85 * S.clamp(strength, 0, 1);
    }
  };

  // ---- 遠景の地形 ----
  G.buildFarTerrain = function () {
    const sp = 125, minX = S.WORLD.minX - 1500, maxX = S.WORLD.maxX + 1500, minZ = S.WORLD.minZ - 1500, maxZ = S.WORLD.maxZ + 1500;
    const nx = Math.ceil((maxX - minX) / sp) + 1, nz = Math.ceil((maxZ - minZ) / sp) + 1;
    const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3);
    const hs = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = minX + i * sp, z = minZ + j * sp;
      let h = S.heightAt(x, z);
      // 世界の外は嵐の壁として盛り上げる。
      // v7.14: 以前は +900m まで盛り上げていたが、出発点(平原中心)から世界の端（約6500m）を見ると
      // 高さ/距離 ≈ 900/6500 ≈ 8° もの、空を横切る平らな灰色の帯（壁）に見えてしまっていた。
      // 低くして、ほとんど気づかない程度の遠い高まりにする（境界を塞ぐ役目は変えない）
      const ox = Math.max(0, S.WORLD.minX - x, x - S.WORLD.maxX), oz = Math.max(0, S.WORLD.minZ - z, z - S.WORLD.maxZ);
      const out = Math.max(ox, oz);
      if (out > 0) h += Math.min(70, out * 0.18) + S.noise.nF(x / 300, z / 300) * 18;
      hs[j * nx + i] = h;
      const k = (j * nx + i) * 3;
      pos[k] = x; pos[k + 1] = h - 6; pos[k + 2] = z;
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = (j * nx + i) * 3, h = hs[j * nx + i];
      const hx = hs[j * nx + Math.min(nx - 1, i + 1)] - hs[j * nx + Math.max(0, i - 1)], hz = hs[Math.min(nz - 1, j + 1) * nx + i] - hs[Math.max(0, j - 1) * nx + i];
      S.colorAt(pos[k], pos[k + 2], h, Math.sqrt(hx * hx + hz * hz) / (2 * sp), colTmp);
      const out = !S.inWorld(pos[k], pos[k + 2]);
      col[k] = out ? 0.52 : colTmp[0]; col[k + 1] = out ? 0.50 : colTmp[1]; col[k + 2] = out ? 0.50 : colTmp[2];   // v7.14: 霞んだ色に近づけ、低いシルエットと馴染ませる
    }
    const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
    let q = 0;
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = c; idx[q++] = d; idx[q++] = b;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    g.setIndex(new T.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    G.far = new T.Mesh(g, G.mats.far); G.far.frustumCulled = false;
    G.scene.add(G.far);
  };

  // 遠景の高層ビル（都市のシルエット）: 都市チャンクを少しずつ調べて箱を集める
  G.cityFarStep = function (budgetMs) {
    const cf = G.cityFar;
    if (cf.done) return;
    if (!cf.pending) {
      cf.pending = [];
      const reg = S.REGION_BY_ID.city, R = reg.r * 1.25, CH = S.CHUNK;
      for (let cx = Math.floor((reg.cx - R) / CH); cx <= Math.floor((reg.cx + R) / CH); cx++)
        for (let cz = Math.floor((reg.cz - R) / CH); cz <= Math.floor((reg.cz + R) / CH); cz++) cf.pending.push([cx, cz]);
      cf.idx = 0; cf.b = new Builder();
    }
    const t0 = S.now();
    while (cf.idx < cf.pending.length && S.now() - t0 < budgetMs) {
      const [cx, cz] = cf.pending[cf.idx++];
      const d = S.genChunk(cx, cz);
      for (const p of d.prims) if (p.t === 'box' && p.h > 14 && p.w > 12) cf.b.prim(p);
    }
    if (cf.idx >= cf.pending.length) {
      for (const p of S.POIS) if (p.region === 'city' || p.id === 'radio_tower') { const pd = S.getPOIData(p); for (const pr of pd.prims) if (pr.h > 14 || pr.t === 'cyl') cf.b.prim(pr); }
      const g = cf.b.geometry(0, 0);
      cf.mesh = new T.Mesh(g, G.mats.cityFar); cf.mesh.frustumCulled = false;
      G.scene.add(cf.mesh);
      cf.done = true; cf.b = null; cf.pending = null;
    }
  };

  // ---- チャンク管理 ----
  function lodFor(d) { return d <= 1.5 ? 32 : d <= 3.5 ? 16 : 8; }
  G.updateChunks = function (fx, fz, sx, sz, budgetMs, flying) {
    const CH = S.CHUNK, R = G.viewR + (flying ? 1 : 0), PR = G.propR + (flying ? 1 : 0);
    const fcx = Math.floor(fx / CH), fcz = Math.floor(fz / CH);
    const want = new Map();
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) {
      const cx = fcx + i, cz = fcz + j;
      const ccx = (cx + 0.5) * CH, ccz = (cz + 0.5) * CH;
      const d = Math.hypot(ccx - fx, ccz - fz) / CH;
      if (d > R + 0.5) continue;
      const ds = Math.hypot(ccx - sx, ccz - sz) / CH;
      want.set(S.chunkKey(cx, cz), { cx, cz, d, lod: lodFor(Math.min(d, ds + 0.5)), props: d <= PR + 0.5 });
    }
    // 不要なチャンクを破棄
    for (const [k, c] of G.chunks) if (!want.has(k)) { disposeChunk(c); G.chunks.delete(k); }
    // 作業リスト
    const todo = [];
    let missingMin = 1e9;
    for (const [k, w] of want) {
      const c = G.chunks.get(k);
      if (!c) { todo.push(w); missingMin = Math.min(missingMin, w.d); continue; }
      if (c.lod !== w.lod || c.hasProps !== w.props) todo.push(w);
    }
    todo.sort((a, b) => a.d - b.d);
    const t0 = S.now();
    const deadline = t0 + budgetMs;
    let built = 0;
    for (const w of todo) {
      if (built > 0 && S.now() > deadline) break;
      // v6: 地形の高さを先に少しずつ計算しておき、そろったチャンクだけ組み立てる（1フレームが長くならないように）
      const c0 = G.chunks.get(S.chunkKey(w.cx, w.cz));
      if ((!c0 || c0.lod !== w.lod) && !S.warmChunk(w.cx, w.cz, w.lod, deadline)) break;
      buildChunk(w);
      built++;
      if (!G.chunks.has(S.chunkKey(w.cx, w.cz))) missingMin = Math.min(missingMin, w.d);
    }
    // 未構築チャンクの最短距離から穴の半径を決める
    let miss = 1e9;
    for (const [k, w] of want) if (!G.chunks.has(k)) miss = Math.min(miss, w.d);
    const holeR = Math.min((R - 0.35) * CH, (miss - 0.75) * CH);
    G.holeFar.hole.value = Math.max(0, holeR);
    G.holeFar.cen.value.set(fx, 0, fz);
    G.holeCity.hole.value = Math.max(0, Math.min(holeR, (PR - 0.3) * CH));
    G.holeCity.cen.value.set(fx, 0, fz);
    return todo.length - built;
  };
  function disposeChunk(c) {
    if (c.terrain) { G.scene.remove(c.terrain); c.terrain.geometry.dispose(); }
    if (c.props) { G.scene.remove(c.props); c.props.geometry.dispose(); }
    if (c.markers) { G.scene.remove(c.markers); c.markers.dispose && c.markers.dispose(); }
    if (c.lights) for (const l of c.lights) { G.scene.remove(l); }
  }
  function buildChunk(w) {
    const k = S.chunkKey(w.cx, w.cz);
    let c = G.chunks.get(k);
    const CH = S.CHUNK;
    if (!c) { c = { cx: w.cx, cz: w.cz, lod: 0, hasProps: false }; G.chunks.set(k, c); }
    if (c.lod !== w.lod) {
      if (c.terrain) { G.scene.remove(c.terrain); c.terrain.geometry.dispose(); }
      c.terrain = new T.Mesh(G.buildTerrainGeo(w.cx, w.cz, w.lod), G.mats.terrain);
      c.terrain.position.set(w.cx * CH, 0, w.cz * CH);
      G.scene.add(c.terrain);
      c.lod = w.lod;
    }
    if (c.hasProps !== w.props) {
      if (c.props) { G.scene.remove(c.props); c.props.geometry.dispose(); c.props = null; }
      if (c.markers) { G.scene.remove(c.markers); c.markers.dispose && c.markers.dispose(); c.markers = null; }
      if (w.props) {
        const data = S.getChunkData(w.cx, w.cz);
        c.data = data;
        if (data.prims.length) {
          const b = new Builder();
          for (const p of data.prims) b.prim(p);
          c.props = new T.Mesh(b.geometry(w.cx * CH, w.cz * CH), G.mats.props);
          c.props.position.set(w.cx * CH, 0, w.cz * CH);
          G.scene.add(c.props);
        }
        if (data.loot.length) { c.markers = makeMarkers(data.loot); G.scene.add(c.markers); }
      }
      c.hasProps = w.props;
    }
  }
  // ---- 物資の目印（S.LOOT_MARK が調整値。見た目だけで、物資の置き場所・中身・セーブは変えない） ----
  // チャンクと発見地点は、目印の「入れ物」（形のない Object3D。userData.loot に物資の一覧）を持つだけ。
  // 実際の形は G.lootMarks が、見えている全部の目印をまとめて描く（本体・外側の光・光の筋の3つ。光の筋は標準でオフ）。
  const LM = G.lootMarks = { sets: new Set(), list: [], dirty: true, cap: 0, core: null, halo: null, beam: null, shown: 0, rareShown: 0, drawCalls: 0, rareCache: new Map() };
  const lmC = new T.Color(), lmBase = new T.Color(), lmRare = new T.Color();
  function lmEnsure(n) {
    if (LM.core && LM.cap >= n) return;
    let cap = Math.max(256, LM.cap || 0); while (cap < n) cap *= 2;
    for (const k of ['core', 'halo', 'beam']) if (LM[k]) { G.scene.remove(LM[k]); LM[k].dispose(); LM[k] = null; }
    if (!LM.geo) {
      LM.geo = TPL.oct;                                            // 前と同じ八面体（半径 0.11）を大きくして使う
      LM.haloGeo = new T.IcosahedronGeometry(0.11, 1);             // 外側の光（丸め）
      LM.beamGeo = new T.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0);  // 光の筋（細い筒）
      LM.coreMat = new T.MeshBasicMaterial({ color: 0xffffff, fog: false });  // 光源にも霧にも左右されない
      LM.haloMat = new T.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true, blending: T.AdditiveBlending, depthWrite: false });
      LM.beamMat = new T.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
    }
    const mk = (geo, mat, order) => {
      const m = new T.InstancedMesh(geo, mat, cap);
      m.frustumCulled = false; m.count = 0; m.renderOrder = order;
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      m.setColorAt(0, lmC.setRGB(1, 1, 1));  // 1つずつ色と明るさを変えるために instanceColor を作る
      m.instanceColor.setUsage(T.DynamicDrawUsage);
      G.scene.add(m); return m;
    };
    LM.core = mk(LM.geo, LM.coreMat, 1);
    LM.halo = mk(LM.haloGeo, LM.haloMat, 2);
    LM.beam = mk(LM.beamGeo, LM.beamMat, 2);
    LM.cap = cap;
  }
  function lmRebuild() {
    const st = S.state, list = LM.list;
    list.length = 0;
    for (const o of LM.sets) for (const l of o.userData.loot) {
      const s0 = st ? st.looted[l.id] : undefined;
      if (s0 === 1) continue;  // 空になった物資は出さない（前と同じ）
      let rare;
      if (s0 === undefined) { rare = LM.rareCache.get(l.id); if (rare === undefined) { rare = S.isRareLoot(st, l); LM.rareCache.set(l.id, rare); } }
      else rare = S.isRareLoot(st, l);  // 取り残しがある物資は、残っている中身で決める
      list.push({ l, rare, ph: (S.hashStr(l.id) % 1000) / 1000 * Math.PI * 2 });
    }
    lmEnsure(list.length);
    LM.dirty = false;
  }
  function makeMarkers(loot) {
    const o = new T.Object3D();
    o.userData.loot = loot;
    o.dispose = function () { LM.sets.delete(o); LM.dirty = true; };
    LM.sets.add(o); LM.dirty = true;
    return o;
  }
  G.refreshMarkers = function () { LM.dirty = true; };
  G.refreshAllMarkers = function () { LM.dirty = true; };
  // 毎フレーム: (px,py,pz) は自分の位置（歩いているときは足元、ほかはカメラ）、t は時刻
  G.updateLootMarks = function (px, py, pz, t) {
    if (LM.dirty) lmRebuild();
    if (!LM.core) return;
    const C = S.LOOT_MARK, D = S.dev || {}, list = LM.list;
    const sizeMul = C.size * (D.markSize > 0 ? D.markSize : 1);
    const maxD = D.markDist > 0 ? D.markDist : C.maxDist, fadeD = maxD * C.fadeFrom;
    const beamOn = D.markBeam != null ? !!D.markBeam : C.beam, rareTest = !!D.markRareTest;
    lmBase.setHex(C.color); lmRare.setHex(C.rareColor);
    const core = LM.core, halo = LM.halo, beam = LM.beam;
    // 速さのため、行列と色は配列に直接書く（回転は縦軸まわりだけ）
    const cM = core.instanceMatrix.array, hM = halo.instanceMatrix.array, bM = beam.instanceMatrix.array;
    const cC = core.instanceColor.array, hC = halo.instanceColor.array, bC = beam.instanceColor.array;
    const nR = lmBase.r, nG = lmBase.g, nB = lmBase.b, rR = lmRare.r, rG = lmRare.g, rB = lmRare.b;
    const maxD2 = maxD * maxD, liftY = C.lift * (sizeMul / 2.5), bw = C.beamW * (sizeMul / 2.5), bh = C.beamH;
    const span = C.nearR - C.pickR, farSpan = Math.max(1, maxD - C.farShrinkFrom), fadeSpan = Math.max(1e-3, maxD - fadeD);
    let n = 0, nr = 0;
    for (let i = 0; i < list.length; i++) {
      const e = list[i], l = e.l;
      const dx = l.x - px, dz = l.z - pz, dy = l.y - py;
      const dh2 = dx * dx + dz * dz, d32 = dh2 + dy * dy;
      if (d32 > maxD2) continue;
      const dh = Math.sqrt(dh2), d3 = Math.sqrt(d32);
      const vy = dy < 5 && dy > -5;
      const pick = vy && dh < C.pickR;
      let nk = vy ? (C.nearR - dh) / span : 0; nk = nk < 0 ? 0 : nk > 1 ? 1 : nk;
      const pul = pick ? Math.sin(t * C.pulse + e.ph) : 0;
      let fade = 1; if (d3 > fadeD) { fade = 1 - (d3 - fadeD) / fadeSpan; if (fade < 0) fade = 0; }
      let far = 1; if (d3 > C.farShrinkFrom) { let k = (d3 - C.farShrinkFrom) / farSpan; if (k > 1) k = 1; far = 1 + (C.farShrink - 1) * k; }
      const sc = sizeMul * (1 + 0.18 * nk + 0.08 * pul) * far * (0.35 + 0.65 * fade);
      const glow = (pick ? C.glowPick * (0.78 + 0.22 * pul) : C.glowFar + (C.glowNear - C.glowFar) * nk) * fade;
      const bright = 1 + 0.3 * nk + (pick ? 0.2 + 0.1 * pul : 0);
      const isRare = e.rare || rareTest;
      if (isRare) nr++;
      const R = isRare ? rR : nR, Gc = isRare ? rG : nG, B = isRare ? rB : nB;
      const x = l.x, y = l.y + liftY + Math.sin(t * C.bobSpeed + e.ph) * C.bob, z = l.z;
      const ang = t * C.spin + e.ph, cs = Math.cos(ang), sn = Math.sin(ang);
      const o = n * 16, oc = n * 3;
      // 本体
      cM[o] = cs * sc; cM[o + 1] = 0; cM[o + 2] = -sn * sc; cM[o + 3] = 0;
      cM[o + 4] = 0; cM[o + 5] = sc; cM[o + 6] = 0; cM[o + 7] = 0;
      cM[o + 8] = sn * sc; cM[o + 9] = 0; cM[o + 10] = cs * sc; cM[o + 11] = 0;
      cM[o + 12] = x; cM[o + 13] = y; cM[o + 14] = z; cM[o + 15] = 1;
      cC[oc] = R * bright; cC[oc + 1] = Gc * bright; cC[oc + 2] = B * bright;
      // 外側の光
      const hs = sc * C.haloSize;
      hM[o] = cs * hs; hM[o + 1] = 0; hM[o + 2] = -sn * hs; hM[o + 3] = 0;
      hM[o + 4] = 0; hM[o + 5] = hs; hM[o + 6] = 0; hM[o + 7] = 0;
      hM[o + 8] = sn * hs; hM[o + 9] = 0; hM[o + 10] = cs * hs; hM[o + 11] = 0;
      hM[o + 12] = x; hM[o + 13] = y; hM[o + 14] = z; hM[o + 15] = 1;
      hC[oc] = R * glow; hC[oc + 1] = Gc * glow; hC[oc + 2] = B * glow;
      // 真上の光の筋（オンのときだけ）
      if (beamOn) {
        bM[o] = bw; bM[o + 1] = 0; bM[o + 2] = 0; bM[o + 3] = 0;
        bM[o + 4] = 0; bM[o + 5] = bh; bM[o + 6] = 0; bM[o + 7] = 0;
        bM[o + 8] = 0; bM[o + 9] = 0; bM[o + 10] = bw; bM[o + 11] = 0;
        bM[o + 12] = x; bM[o + 13] = y; bM[o + 14] = z; bM[o + 15] = 1;
        const bg = C.beamGlow * fade * (pick ? 1.4 : 1);
        bC[oc] = R * bg; bC[oc + 1] = Gc * bg; bC[oc + 2] = B * bg;
      }
      n++;
    }
    core.count = n; halo.count = n; beam.count = beamOn ? n : 0;
    core.visible = halo.visible = n > 0; beam.visible = beamOn && n > 0;
    for (const m of beamOn ? [core, halo, beam] : [core, halo]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    LM.shown = n; LM.rareShown = nr; LM.drawCalls = n > 0 ? (beamOn ? 3 : 2) : 0;
  };
  G.forceChunks = function (fx, fz, sx, sz) {
    let left = 1, guard = 0;
    while (left > 0 && guard++ < 50) left = G.updateChunks(fx, fz, sx, sz, 1e9, false);
  };

  // ---- 発見地点のメッシュ ----
  G.updatePOIs = function (fx, fz, dist) {
    for (const p of S.POIS) {
      const d = Math.hypot(p.x - fx, p.z - fz);
      const m = G.poiMeshes[p.id];
      if (d < dist && !m) {
        const data = S.getPOIData(p);
        const b = new Builder();
        for (const pr of data.prims) b.prim(pr);
        const mesh = new T.Mesh(b.geometry(p.x, p.z), G.mats.props);
        mesh.position.set(p.x, 0, p.z);
        G.scene.add(mesh);
        const rec = { mesh, markers: null, lights: [] };
        if (data.loot.length) { rec.markers = makeMarkers(data.loot); G.scene.add(rec.markers); }
        for (const l of data.lights) {
          const mat = l.blink ? G.mats.glowRed : l.glow ? G.mats.glowGreen : G.mats.glowWarm;
          const lm = new T.Mesh(new T.SphereGeometry(l.steam ? 9 : (l.blink ? 0.9 : 1.4), 8, 6), l.steam ? G.steamMat || (G.steamMat = new T.MeshLambertMaterial({ color: 0xdedad2, transparent: true, opacity: 0.35, depthWrite: false })) : mat);
          lm.position.set(l.x, l.y, l.z);
          lm.userData = l;
          if (l.steam) lm.scale.set(1, 1.6, 1);
          G.scene.add(lm); rec.lights.push(lm);
        }
        G.poiMeshes[p.id] = rec;
      } else if (d > dist + 300 && m) {
        G.scene.remove(m.mesh); m.mesh.geometry.dispose();
        if (m.markers) { G.scene.remove(m.markers); m.markers.dispose && m.markers.dispose(); }
        for (const l of m.lights) { G.scene.remove(l); l.geometry.dispose(); }
        delete G.poiMeshes[p.id];
      }
    }
  };
  G.animateLights = function (t) {
    const on = Math.sin(t * 3.2) > 0.2;
    for (const id in G.poiMeshes) for (const l of G.poiMeshes[id].lights) {
      if (l.userData.blink) l.visible = on;
      if (l.userData.steam) { l.position.y = l.userData.y + Math.sin(t * 0.4) * 2; l.rotation.y = t * 0.05; }
    }
  };


  // ---- バイクの位置と向き（毎フレーム。模型そのものは 22_bike_model.js） ----
  G.updateBikeModel = function (st, rt) {
    if (G.updateDevRamps) G.updateDevRamps();
    if (!G.bike) return;
    const b = st && st.bike;
    if (!b) { G.bike.visible = false; if (G.bikeDeck) G.bikeDeck.visible = false; return; }
    G.bikeDeck.visible = b.owned && !b.out;
    let x, y, z, yaw, pitch = 0, roll = 0;
    if (!b.owned) { const bs = S.bikeSpot(); x = bs.x; z = bs.z; y = S.groundAt(x, z) + 0.05; yaw = bs.yaw; roll = 0.0; }
    else if (b.out) {
      x = b.x; y = b.y; z = b.z; yaw = b.yaw;
      if (b.riding && rt) { const v = Math.max(4, Math.abs(rt.bv || 0)); pitch = rt.bOnGround ? 0 : S.clamp((rt.bvy || 0) / v, -0.5, 0.5); roll = (rt.bLean || 0); }
      else roll = S.BIKE_FEEL ? S.BIKE_FEEL.standTilt : 0.12; // 左のサイドスタンド側へ少し傾けて止める
      // 乗り降りの途中（rt.bikeAnim）は、スタンドの傾きと走るときの傾きのあいだをなめらかにつなぐ
      const an = rt && rt.bikeAnim, stand = S.BIKE_FEEL ? S.BIKE_FEEL.standTilt : 0.12;
      if (an && an.k === 'mount' && b.riding) roll = stand + (roll - stand) * an.e;
      else if (an && an.k === 'dismount' && !b.riding) roll = (an.lean0 || 0) + (stand - (an.lean0 || 0)) * an.e;
    } else { G.bike.visible = false; return; }
    const far = S.state && Math.hypot(x - G.camera.position.x, z - G.camera.position.z) > 900;
    G.bike.visible = !far;
    G.bike.position.set(x, y, z);
    G.bike.rotation.set(pitch, yaw, roll, 'YXZ');
    // 模型が G.bike.userData.steer を持っていれば、ハンドルと前輪を切る（+ で左）。止めてあるときは少し左に切っておく
    const steerG = G.bike.userData && G.bike.userData.steer;
    let steerA = (b.owned && b.out && b.riding && rt) ? (rt.bSteerVis || 0) : 0.25;
    const anS = rt && rt.bikeAnim;  // 乗るときは止めてある角度(0.25)からまっすぐへ、降りるときはその逆へ
    if (anS && anS.k === 'mount' && b.riding) steerA = 0.25 + (steerA - 0.25) * anS.e;
    else if (anS && anS.k === 'dismount' && !b.riding) steerA = (anS.steer0 || 0) + (0.25 - (anS.steer0 || 0)) * anS.e;
    if (steerG) steerG.rotation.y = steerA;
    // 模型が G.bike.userData.wheels = [前, 後] を持っていれば、乗っている間は速さに合わせてタイヤを回す
    const wheels = G.bike.userData && G.bike.userData.wheels;
    if (wheels && b.riding && rt) {
      const dt = S.clamp((rt.t || 0) - (G.bikeWheelT === undefined ? (rt.t || 0) : G.bikeWheelT), 0, 0.1);
      const da = (rt.bv || 0) * dt / 0.36; // タイヤ半径 0.36m。前進（-z）で上側が前へ回る
      for (const w of wheels) if (w) w.rotation.x -= da;
    }
    // 速度計（模型が G.bike.userData.meter を持っていれば）: 針は速さ、燃料が 20% を切ると警告ランプが点滅する
    const meter = G.bike.userData && G.bike.userData.meter;
    if (meter && meter.needle) {
      const ride = !!(b.owned && b.out && b.riding && rt);
      const full = (S.BIKE.max || 24) * 1.4;                         // 目盛りのいちばん上（赤いところはブーストの速さ）
      const target = ride ? S.clamp(Math.abs(rt.bv || 0) / full, 0, 1) : 0;
      const mdt = S.clamp((rt && rt.t || 0) - (G.bikeMeterT === undefined ? (rt && rt.t || 0) : G.bikeMeterT), 0, 0.1);
      G.bikeMeterT = rt ? rt.t : undefined;
      meter.f = (meter.f || 0) + (target - (meter.f || 0)) * Math.min(1, mdt * 7);  // 針は少し遅れてついてくる
      if (!isFinite(meter.f)) meter.f = 0;
      meter.needle.rotation.z = meter.sweep / 2 - meter.f * meter.sweep;
      if (meter.lamp && meter.lamp.material) {
        const low = ride && b.fuel < (S.BIKE.tank || 12) * 0.2;
        const lit = low && ((rt.t || 0) * 2.5) % 1 < 0.55;
        meter.lamp.material.color.setHex(lit ? meter.on : meter.off);
      }
    }
    G.bikeWheelT = rt ? rt.t : undefined;
  };


  // ---- 手元の道具 ----
  function buildViewmodels() {
    const vm = G.vm = new T.Group();
    G.camera.add(vm);
    const pipe = new T.Group();
    // v7.9: 景色のポールに見えないよう、彩度を落とした暗めの鉄色にし、斜めに大きく構えさせる
    const steel = (col, em) => new T.MeshLambertMaterial({ color: col, emissive: em === undefined ? 0x060708 : em, flatShading: true });
    const part = (r0, r1, h, y, mat, seg) => { const m = new T.Mesh(new T.CylinderGeometry(r0, r1, h, seg || 10), mat); m.position.y = y; pipe.add(m); return m; };
    part(0.034, 0.037, 1.0, 0.36, steel(0x565a5c));                            // 本体（暗い鉄色。白浮きしないよう明るさを抑える）
    part(0.0385, 0.0385, 0.1, 0.63, steel(0x3f3f3c, 0x090908), 8);             // 使い込んだ汚れ（茶色・オレンジ味を無くす）
    part(0.0382, 0.0382, 0.06, 0.18, steel(0x3a3a38, 0x080807), 8);
    part(0.046, 0.046, 0.055, 0.44, steel(0x404446));                         // つなぎ目の継手
    part(0.04, 0.04, 0.013, 0.405, steel(0x2e3133));
    part(0.04, 0.04, 0.013, 0.475, steel(0x2e3133));
    part(0.042, 0.042, 0.024, 0.85, steel(0x383c3e));                         // 先端の縁
    part(0.026, 0.026, 0.005, 0.853, steel(0x020202, 0x000000), 10);          // 先端の口（黒い穴）
    part(0.047, 0.047, 0.28, -0.04, steel(0x2a2420, 0x060504), 10);           // 持ち手（布、ごく暗い）
    for (let k = 0; k < 4; k++) part(0.0485, 0.0485, 0.032, -0.14 + k * 0.07, steel(0x45403a, 0x0a0908), 10);   // 巻いた布の帯（彩度低い）
    part(0.049, 0.049, 0.022, -0.19, steel(0x343738), 10);                    // 底の栓
    // 画面の縁から垂直に生えて見えないよう、腕で斜めに大きく構えた角度・位置にする（手前にはっきり見える）
    pipe.position.set(0.36, -0.44, -0.55); pipe.rotation.set(-0.65, 0.15, -0.5); pipe.scale.setScalar(1.05);
    vm.add(pipe);
    const gun = new T.Group();
    const body = new T.Mesh(new T.BoxGeometry(0.09, 0.12, 0.26), G.mats.lamb(0xc4561e)); gun.add(body);
    const barrel = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 0.22, 8), G.mats.lamb(0xa8481a)); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.02, -0.2); gun.add(barrel);
    const hand = new T.Mesh(new T.BoxGeometry(0.07, 0.16, 0.08), G.mats.lamb(0x2a2420)); hand.position.set(0, -0.11, 0.06); hand.rotation.x = 0.25; gun.add(hand);
    gun.position.set(0.26, -0.24, -0.5);
    vm.add(gun);
    G.vmPipe = pipe; G.vmGun = gun;
    // 信号弾の弾体
    G.flareMesh = new T.Mesh(new T.SphereGeometry(0.12, 6, 4), G.mats.flare); G.flareMesh.visible = false; G.scene.add(G.flareMesh);
  }

  // ---- 敵の模型 ----
  const EG = {};
  G.makeEnemyModel = function (type) {
    const g = new T.Group();
    if (!EG.box) EG.box = new T.BoxGeometry(1, 1, 1);
    const box = (x, y, z, w, h, d, mat, parent) => { const m = new T.Mesh(EG.box, mat); m.scale.set(w, h, d); m.position.set(x, y, z); (parent || g).add(m); return m; };
    if (!EG.dog) { EG.dog = G.mats.lamb(0x5a4a3c); EG.dogD = G.mats.lamb(0x3c3028); EG.eye = new T.MeshBasicMaterial({ color: 0xffc040 }); EG.drone = G.mats.lamb(0x4a5056); EG.droneD = G.mats.lamb(0x26292c); EG.red = new T.MeshBasicMaterial({ color: 0xff2a1a }); EG.shell = G.mats.lamb(0x3d4a2c); EG.shellD = G.mats.lamb(0x26301c); }
    const legs = [];
    if (type === 'dog') {
      box(0, 0.55, 0, 0.42, 0.42, 1.1, EG.dog);
      box(0, 0.78, -0.62, 0.34, 0.32, 0.42, EG.dog);
      box(0, 0.7, -0.88, 0.2, 0.16, 0.22, EG.dogD);
      box(-0.11, 0.86, -0.82, 0.06, 0.06, 0.06, EG.eye); box(0.11, 0.86, -0.82, 0.06, 0.06, 0.06, EG.eye);
      box(-0.12, 1.0, -0.55, 0.08, 0.16, 0.08, EG.dogD); box(0.12, 1.0, -0.55, 0.08, 0.16, 0.08, EG.dogD);
      box(0, 0.68, 0.62, 0.1, 0.1, 0.4, EG.dogD);
      for (const sx of [-0.16, 0.16]) for (const sz of [-0.4, 0.4]) { const pv = new T.Group(); pv.position.set(sx, 0.45, sz); box(0, -0.22, 0, 0.1, 0.45, 0.1, EG.dogD, pv); g.add(pv); legs.push(pv); }
    } else if (type === 'drone') {
      box(0, 0, 0, 0.7, 0.25, 0.7, EG.drone);
      box(0, -0.2, 0, 0.35, 0.2, 0.35, EG.droneD);
      const eye = box(0, -0.12, -0.38, 0.14, 0.1, 0.06, EG.red);
      g.userData.eye = eye;
      for (const sx of [-0.55, 0.55]) for (const sz of [-0.55, 0.55]) { box(sx * 0.6, 0.05, sz * 0.6, 0.1, 0.06, 0.1, EG.droneD); const r = box(sx, 0.12, sz, 0.5, 0.02, 0.08, EG.droneD); legs.push(r); }
    } else {
      const sh = new T.Mesh(new T.SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), EG.shell); sh.scale.set(0.9, 0.6, 1.3); sh.position.y = 0.35; g.add(sh);
      box(0, 0.4, -1.2, 0.6, 0.35, 0.5, EG.shellD);
      box(-0.2, 0.45, -1.48, 0.08, 0.08, 0.06, EG.red); box(0.2, 0.45, -1.48, 0.08, 0.08, 0.06, EG.red);
      for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) { const pv = new T.Group(); pv.position.set(sx * 0.75, 0.35, -0.6 + i * 0.6); box(sx * 0.3, -0.15, 0, 0.6, 0.08, 0.08, EG.shellD, pv); pv.rotation.z = -sx * 0.4; g.add(pv); legs.push(pv); }
    }
    g.userData.legs = legs;
    return g;
  };

  // ---- 空と光の更新 ----
  const KEYS = [
    { h: 0, top: [0.02, 0.03, 0.07], hor: [0.06, 0.07, 0.11], sun: 0, amb: 0.16 },
    { h: 4.8, top: [0.03, 0.04, 0.09], hor: [0.1, 0.1, 0.14], sun: 0, amb: 0.18 },
    { h: 6.0, top: [0.2, 0.25, 0.4], hor: [0.85, 0.52, 0.32], sun: 0.3, amb: 0.35 },
    { h: 7.5, top: [0.36, 0.48, 0.64], hor: [0.84, 0.72, 0.58], sun: 0.75, amb: 0.5 },
    { h: 12, top: [0.33, 0.5, 0.7], hor: [0.8, 0.76, 0.68], sun: 1.0, amb: 0.6 },
    { h: 16.5, top: [0.34, 0.47, 0.64], hor: [0.84, 0.72, 0.58], sun: 0.8, amb: 0.52 },
    { h: 18.2, top: [0.24, 0.24, 0.4], hor: [0.92, 0.46, 0.24], sun: 0.32, amb: 0.36 },
    { h: 19.4, top: [0.06, 0.07, 0.16], hor: [0.3, 0.18, 0.18], sun: 0, amb: 0.22 },
    { h: 21, top: [0.02, 0.03, 0.07], hor: [0.06, 0.07, 0.11], sun: 0, amb: 0.16 },
    { h: 24, top: [0.02, 0.03, 0.07], hor: [0.06, 0.07, 0.11], sun: 0, amb: 0.16 }
  ];
  function sampleKeys(h) {
    for (let i = 0; i < KEYS.length - 1; i++) {
      const a = KEYS[i], b = KEYS[i + 1];
      if (h >= a.h && h <= b.h) {
        const t = S.smoothstep(0, 1, (h - a.h) / (b.h - a.h));
        return { top: a.top.map((v, k) => S.lerp(v, b.top[k], t)), hor: a.hor.map((v, k) => S.lerp(v, b.hor[k], t)), sun: S.lerp(a.sun, b.sun, t), amb: S.lerp(a.amb, b.amb, t) };
      }
    }
    return KEYS[0];
  }
  // env: {hour, fogMul, dark, tint:[r,g,b]|null, tintK, regionFog:[r,g,b], waterCol, viewDist, alt, haze}
  G.updateEnvironment = function (env, camPos) {
    const k = sampleKeys(env.hour);
    const dayK = S.smoothstep(0.0, 0.6, k.sun);
    const top = k.top.slice(), hor = k.hor.slice();
    // 地域の空気の色
    for (let i = 0; i < 3; i++) hor[i] = S.lerp(hor[i], env.regionFog[i] * (0.25 + 0.75 * dayK), 0.35 * dayK + 0.1);
    if (env.tint) for (let i = 0; i < 3; i++) { const tv = env.tint[i] * (0.18 + 0.82 * dayK); hor[i] = S.lerp(hor[i], tv, env.tintK); top[i] = S.lerp(top[i], tv * 0.9, env.tintK * 0.8); }
    const dark = 1 - env.dark * 0.6;
    for (let i = 0; i < 3; i++) { top[i] *= dark; hor[i] *= (1 - env.dark * 0.4); }
    G.skyU.top.value.setRGB(top[0], top[1], top[2]);
    G.skyU.horizon.value.setRGB(hor[0], hor[1], hor[2]);
    G.skyU.bottom.value.setRGB(hor[0] * 0.7, hor[1] * 0.68, hor[2] * 0.66);
    G.skyU.haze.value = S.clamp(env.tintK * 0.9 + env.dark * 0.6, 0, 1);
    const ang = (env.hour - 6) / 12 * Math.PI;
    const sd = new T.Vector3(Math.cos(ang), Math.sin(ang), -0.28).normalize();
    G.skyU.sunDir.value.copy(sd);
    G.skyU.moonDir.value.set(-sd.x, -sd.y, 0.3).normalize();
    G.skyU.sunCol.value.setRGB(1.0, 0.75 + 0.2 * k.sun, 0.5 + 0.4 * k.sun);
    G.scene.fog.color.setRGB(hor[0], hor[1], hor[2]);
    const far = env.viewDist * env.fogMul;
    G.scene.fog.far = far; G.scene.fog.near = Math.min(far * 0.25, 60 + far * 0.1);
    G.sun.position.set(camPos.x + sd.x * 500, camPos.y + Math.max(sd.y, 0.05) * 500, camPos.z + sd.z * 500);
    G.sun.target.position.copy(camPos);
    const sunI = Math.max(0, k.sun) * (1 - env.dark * 0.7);
    G.sun.intensity = sunI * 0.95 + (k.sun <= 0 ? 0.12 : 0);
    if (k.sun <= 0) { G.sun.position.set(camPos.x - sd.x * 500, camPos.y + 300, camPos.z - sd.z * 500); G.sun.color.setRGB(0.55, 0.62, 0.8); }
    else G.sun.color.setRGB(1.0, 0.8 + 0.18 * k.sun, 0.62 + 0.32 * k.sun);
    G.hemi.intensity = k.amb * (1 - env.dark * 0.35) + 0.05;
    G.hemi.color.setRGB(S.lerp(0.75, hor[0] + 0.3, 0.4), S.lerp(0.75, hor[1] + 0.3, 0.4), S.lerp(0.8, hor[2] + 0.3, 0.4));
    G.starMat.opacity = S.clamp(1 - k.sun * 4 - env.dark * 1.5 - (k.amb - 0.16) * 6, 0, 1) * (1 - env.tintK);
    G.sky.position.copy(camPos); G.stars.position.copy(camPos);
    G.mats.water.color.setRGB(env.waterCol[0] * (0.3 + 0.7 * dayK) + 0.04, env.waterCol[1] * (0.3 + 0.7 * dayK) + 0.04, env.waterCol[2] * (0.3 + 0.7 * dayK) + 0.05);
    G.water.position.set(Math.round(camPos.x / 50) * 50, S.WATER, Math.round(camPos.z / 50) * 50);
    G.cloudMat.color.setRGB(S.lerp(0.25, 0.95, dayK) * (1 - env.dark * 0.4), S.lerp(0.26, 0.92, dayK) * (1 - env.dark * 0.4), S.lerp(0.32, 0.88, dayK) * (1 - env.dark * 0.35));
    G.cloudMat.opacity = 0.85;
    return { dayK, sun: k.sun };
  };
  G.updateClouds = function (camPos, t) {
    const span = 7000;
    for (const c of G.cloudList) {
      const u = c.userData;
      let x = u.ox + t * 3.0, z = u.oz + t * 1.2;
      x = ((x - camPos.x + span / 2) % span + span) % span - span / 2 + camPos.x;
      z = ((z - camPos.z + span / 2) % span + span) % span - span / 2 + camPos.z;
      c.position.set(x, u.y, z);
    }
  };
  G.render = function () { G.renderer.render(G.scene, G.camera); };
  Object.assign(S._gfx = S._gfx || {}, {  // ← ファイル間の共有（README「ファイルをまたぐ名前」参照）
    Builder, G, T, TPL
  });
})(SKY);

/* ==== 24_gfx_sky.js ====
 * 描画（景色）: 大気散乱ふうの空・太陽の光芒・2層の雲(空のシェーダー)＋3層の立体雲・雲の影・高度霧・地域ごとの霧の色・空気遠近・
 *   波のある水面（空の映り込み・太陽の反射・白波）・6種の天候の粒子と光と空の色・稲光・夜の光源（光のにじみ＋少数の実ライト）・
 *   船のランプの光芒・画質（低/中/高）で負荷が変わる設定・シェーダー失敗時の代替（G.atmo.degrade）
 * 20_gfx.js のあとに読み込む（order.json では 23_gfx_survey.js の直後）。G.updateEnvironment / updateParticles / updateClouds / setQuality / render / init を包んで差し替える。
 * 60_main.js・11_data.js は変えていない（同じ名前の関数を呼ばれるだけで効く）。
 */
(function (S) {
  if (typeof THREE === 'undefined' || !S.gfx || !S._gfx) return;
  const G = S.gfx, T = THREE;
  const A = G.atmo = {
    status: 'init', log: [], q: 'mid', t: 0, flash: 0, flashT: 8, dt: 0, nightK: 0, cover: 0.3, wid: 'clear', wk: 0,
    px: 0, py: 0, pz: 0, cvx: 0, cvy: 0, cvz: 0, havePos: false, onLightning: null, built: false
  };
  S.skyfx = A;
  const clamp = S.clamp, lerp = S.lerp, ss = S.smoothstep;

  // ---- 画質ごとの設定（実際に負荷が変わる項目） ----
  const QP = {
    low:  { pr: 0.75, pt: 0.35, cloudsN: 110, rings: 22, sect: 48, oct: 2, cirrus: 0, mw: 0, woct: 2, rip: 0, road: 0, halo: 16, pool: 0, shaft: 0 },
    mid:  { pr: 1.0,  pt: 0.7,  cloudsN: 220, rings: 36, sect: 72, oct: 3, cirrus: 1, mw: 1, woct: 3, rip: 0, road: 1, halo: 48, pool: 2, shaft: 1 },
    high: { pr: 1.5,  pt: 1.0,  cloudsN: 340, rings: 60, sect: 120, oct: 5, cirrus: 1, mw: 1, woct: 4, rip: 1, road: 1, halo: 128, pool: 4, shaft: 1 }
  };
  A.QP = QP;
  const qp = () => QP[A.q] || QP.mid;

  // ---- 地域の霧の色（空気の色）。灰の海=灰色の靄・毒の湿地=緑がかり・雪=白・最果て=静かな紫 ----
  const REGION_FOG = {
    plains: [0.74, 0.67, 0.58], city: [0.60, 0.61, 0.63], desert: [0.88, 0.74, 0.54], drowned: [0.57, 0.67, 0.70],
    marsh: [0.50, 0.63, 0.36], snow: [0.85, 0.89, 0.95], ash: [0.50, 0.49, 0.49], far: [0.62, 0.55, 0.74]
  };
  A.REGION_FOG = REGION_FOG;
  const wBuf = new Float32Array(S.REGIONS.length), fogBlend = [0, 0, 0];
  function regionFogAt(x, z) {
    S.regionWeights(x, z, wBuf);
    fogBlend[0] = fogBlend[1] = fogBlend[2] = 0;
    for (let i = 0; i < S.REGIONS.length; i++) {
      const f = REGION_FOG[S.REGIONS[i].id] || S.REGIONS[i].fog, w = wBuf[i];
      fogBlend[0] += w * f[0]; fogBlend[1] += w * f[1]; fogBlend[2] += w * f[2];
    }
    return fogBlend;
  }

  // ---- 天候ごとの空・光の性格 ----
  // cover=雲量 cd=雲の暗さ sun=日射 hemi=環境光 haze=空の霞 fogN=霧の始まりを手前へ寄せる割合 flash=稲光(1/平均秒) mix=空の色へ混ぜる色
  const WP = {
    clear:     { cover: 0.30, cd: 1.0,  sun: 1.0,  hemi: 1.0,  haze: 0.0,  fogN: 1.0,  flash: 0 },
    cloudy:    { cover: 0.70, cd: 0.78, sun: 0.55, hemi: 1.05, haze: 0.10, fogN: 0.8,  flash: 0 },
    fog:       { cover: 0.55, cd: 0.92, sun: 0.35, hemi: 1.10, haze: 0.35, fogN: 0.10, flash: 0 },
    rain:      { cover: 0.93, cd: 0.50, sun: 0.25, hemi: 0.90, haze: 0.20, fogN: 0.45, flash: 1 / 22 },
    sandstorm: { cover: 0.72, cd: 0.80, sun: 0.45, hemi: 1.00, haze: 0.70, fogN: 0.05, flash: 0, mix: [0.82, 0.58, 0.32] },
    snow:      { cover: 0.90, cd: 1.05, sun: 0.30, hemi: 1.20, haze: 0.50, fogN: 0.08, flash: 0 },
    toxicfog:  { cover: 0.62, cd: 0.80, sun: 0.30, hemi: 0.90, haze: 0.40, fogN: 0.10, flash: 0, mix: [0.50, 0.62, 0.28] },
    ashstorm:  { cover: 0.90, cd: 0.45, sun: 0.18, hemi: 0.80, haze: 0.60, fogN: 0.08, flash: 1 / 45, mix: [0.46, 0.34, 0.30] }
  };
  A.WP = WP;
  function weatherNow() {
    try {
      if (S.main && S.main.mode === 'play' && S.game && S.game.rt && S.game.rt.weather) {
        const wp = S.game.weatherParams();
        return { id: WP[wp.id] ? wp.id : 'clear', k: clamp(wp.pk, 0, 1), wind: wp.wind };
      }
    } catch (e) { /* タイトルなど */ }
    return { id: 'clear', k: 0, wind: 0.2 };
  }
  const wl = (key, w) => lerp(WP.clear[key], WP[w.id][key], w.k);

  // ---- 高度霧: three の霧の計算を差し替える（低い土地ほど霧が濃く、高く昇るとすっきり） ----
  const SC = T.ShaderChunk;
  const FOG_ORIG = { v: SC.fog_vertex };
  const FOG_HEIGHT = [
    '#ifdef USE_FOG',
    ' float hzWy = cameraPosition.y + dot(mvPosition.xyz, vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]));',
    ' vFogDepth = - mvPosition.z * (1.0 + 0.85 * exp(-max(hzWy, 0.0) / 120.0));',
    '#endif'
  ].join('\n');
  function setHeightFog(on) { SC.fog_vertex = on ? FOG_HEIGHT : FOG_ORIG.v; A.heightFog = !!on; }
  setHeightFog(true);

  // ---- 空のシェーダー ----
  // v7.13: 遠くの地形は霧の色（ベージュ）で塗りつぶされるので、空が青いと「壁のような帯」に見えた。
  // 空の地平線側を霧と同じ色まで高く（約8度）なじませて、遠景のシルエットを空に溶かす。k=強さ（0で元通り）、s=広がり（小さいほど高くまで）
  const HB = A.horizonBlend = { k: 0.92, s: 7.0 };
  const SKY_FRAG = [
    'uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 moonDir;',
    'uniform vec3 cloudLit; uniform vec3 cloudShade; uniform vec2 wind;',
    'uniform float haze; uniform float time; uniform float cover; uniform float nightK; uniform float flash;',
    'varying vec3 vDir;',
    'float hzH(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }',
    'float hzN(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);',
    ' return mix(mix(hzH(i), hzH(i + vec2(1.0, 0.0)), f.x), mix(hzH(i + vec2(0.0, 1.0)), hzH(i + vec2(1.0, 1.0)), f.x), f.y); }',
    'float hzF(vec2 p){ float a = 0.5; float s = 0.0; for (int i = 0; i < HZ_OCT; i++) { s += a * hzN(p); p = p * 2.03 + vec2(11.7, 3.1); a *= 0.5; } return s; }',
    'void main(){',
    ' vec3 d = normalize(vDir); float h = d.y; float hh = clamp(h, 0.0, 1.0);',
    ' float sv = smoothstep(-0.14, 0.08, sunDir.y);',
    ' float tw = 1.0 - smoothstep(0.0, 0.28, abs(sunDir.y + 0.02));',
    ' float k = pow(clamp(hh * (1.0 - haze * 0.7), 0.0, 1.0), 0.55);',
    ' vec3 col = h > 0.0 ? mix(horizon, top, k) : mix(horizon, bottom, clamp(-h * 4.0, 0.0, 1.0));',
    ' float sd = max(dot(d, sunDir), 0.0);',
    ' float hz = pow(1.0 - hh, 6.0);',
    // 前方散乱の光(Mie)と、夕方の反対側の紫の帯(地球の影)
    ' col += sunCol * (pow(sd, 5.0) * 0.12 + pow(sd, 36.0) * 0.20) * (0.3 + 0.7 * hz) * sv * (1.0 - haze * 0.6);',
    ' vec3 sh = normalize(vec3(sunDir.x, 0.0, sunDir.z) + vec3(0.0001, 0.0, 0.0));',
    ' col += vec3(0.20, 0.09, 0.16) * pow(max(dot(d, -sh), 0.0), 2.0) * hz * tw * (1.0 - haze);',
    ' col = mix(col, horizon, exp(-hh * ' + HB.s.toFixed(1) + ') * ' + HB.k.toFixed(2) + ');',
    // 太陽の光芒（放射状の筋）
    ' vec3 up = abs(sunDir.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);',
    ' vec3 t1 = normalize(cross(sunDir, up)); vec3 t2 = cross(sunDir, t1);',
    ' float ang = atan(dot(d, t2), dot(d, t1));',
    ' float rays = hzN(vec2(ang * 5.0 + time * 0.03, 1.7)) * 0.6 + hzN(vec2(ang * 15.0 - time * 0.02, 4.2)) * 0.4;',
    ' col += sunCol * pow(sd, 14.0) * (0.25 + rays) * 0.30 * sv * (1.0 - haze) * (1.0 - cover * 0.5);',
    // 雲 低層(積雲) と 高層(巻雲)
    ' float dens = 0.0; float dens2 = 0.0;',
    ' if (h > 0.0) {',
    '  vec2 p = d.xz / (h + 0.14) * 0.85 + wind * time * 0.02;',
    '  float n = hzF(p);',
    '  float th = mix(0.66, 0.30, cover);',
    '  dens = smoothstep(th, th + 0.20, n) * smoothstep(0.0, 0.10, h);',
    '  float n2 = hzF(p + sh.xz * 0.09);',
    '  float lit = clamp((n - n2) * 3.5 + 0.55, 0.0, 1.0);',
    '  vec3 cc = mix(cloudShade, cloudLit, lit);',
    '  cc += sunCol * pow(sd, 6.0) * (1.0 - dens) * 0.5 * sv;',
    '  cc += vec3(0.75, 0.8, 1.0) * flash * (0.35 + 0.9 * (1.0 - lit));',
    '  col = mix(col, cc, dens * 0.96);',
    '  #if HZ_CIRRUS',
    '  vec2 p2 = d.xz / (h + 0.28) * vec2(0.55, 2.2) + wind * time * 0.012;',
    '  float c2 = hzF(p2 * 1.6);',
    '  dens2 = smoothstep(0.52, 0.92, c2) * 0.42 * (1.0 - cover * 0.55) * smoothstep(0.03, 0.22, h) * (1.0 - dens);',
    '  col = mix(col, cloudLit * 0.95 + sunCol * pow(sd, 4.0) * 0.25 * sv, dens2);',
    '  #endif',
    ' }',
    ' float tr = (1.0 - dens) * (1.0 - dens2 * 0.6);',
    ' col += sunCol * (pow(sd, 900.0) * 2.6 * (1.0 - haze) + pow(sd, 10.0) * 0.12) * tr * sv;',
    ' float m = max(dot(d, moonDir), 0.0);',
    ' col += vec3(0.75, 0.80, 0.90) * (pow(m, 1400.0) * 1.2 + pow(m, 70.0) * 0.07) * (1.0 - haze) * tr;',
    '  #if HZ_MW',
    ' if (h > 0.0 && nightK > 0.2) {',
    '  float band = 1.0 - smoothstep(0.0, 0.32, abs(dot(d, normalize(vec3(0.45, 0.35, 0.82)))));',
    '  float mw = band * (0.5 + 0.8 * hzN(d.xy * 13.0 + d.z * 9.0));',
    '  col += vec3(0.10, 0.11, 0.17) * mw * nightK * tr * (1.0 - cover) * smoothstep(0.05, 0.3, h);',
    ' }',
    '  #endif',
    ' gl_FragColor = vec4(col, 1.0); }'
  ].join('\n');
  const SKY_VERT = 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  function skyDefines() { const Q = qp(); return { HZ_OCT: Q.oct, HZ_CIRRUS: Q.cirrus, HZ_MW: Q.mw }; }

  // ---- 水面のシェーダー ----
  const WAVE_GLSL = [
    'uniform float time; uniform float amp;',
    'vec3 hzWave(vec2 p){',
    ' vec2 d1 = vec2(0.8, 0.6); vec2 d2 = vec2(-0.5, 0.85); vec2 d3 = vec2(0.2, -0.98);',
    ' float f1 = 0.045; float f2 = 0.08; float f3 = 0.17;',
    ' float p1 = dot(d1, p) * f1 + time * 0.9; float p2 = dot(d2, p) * f2 + time * 1.3; float p3 = dot(d3, p) * f3 + time * 1.9;',
    ' float a1 = amp; float a2 = amp * 0.5; float a3 = amp * 0.22;',
    ' float h = a1 * sin(p1) + a2 * sin(p2) + a3 * sin(p3);',
    ' vec2 g = a1 * f1 * cos(p1) * d1 + a2 * f2 * cos(p2) * d2 + a3 * f3 * cos(p3) * d3;',
    ' return vec3(h, g); }'
  ].join('\n');
  const WATER_VERT = [
    WAVE_GLSL, 'varying vec3 vW;', '#include <fog_pars_vertex>',
    'void main(){',
    ' vec4 wp = modelMatrix * vec4(position, 1.0);',
    ' float dc = length(wp.xz - cameraPosition.xz);',
    ' vec3 w = hzWave(wp.xz);',
    ' wp.y += w.x / (1.0 + dc / 180.0);',
    ' vW = wp.xyz;',
    ' vec4 mvPosition = viewMatrix * wp;',
    ' gl_Position = projectionMatrix * mvPosition;',
    '#include <fog_vertex>',
    '}'
  ].join('\n');
  // v7.19: 水面のフラグメントシェーダーを、ユーザー提供デモ(code_artifact)の水面コードの式のまま移植した。
  //   移植元の式: hash/noise の fBm 波 waterHeight(回転行列 r1/r2 で重ねる非周期の波)・有限差分の法線(eps, hC/hX/hZ, tiltScale)・
  //   フレネル pow(1-dot(v,n), 3.6)・濁りの揺らぎ turb・太陽/月の鏡面 pow(ndh,320)*2.8 + pow(ndh,42)*0.28・半透明の合成。
  //   変数名だけ本編に合わせた: uTime→time, uSunDir→sunDir, uMoonDir→moonDir, uDayness→nightK/sunDir, 霧は fog_fragment に任せる。
  //   画質: HZ_WOCT=波のオクターブ数(低2/中3/高4)。HZ_ROAD=濁りの揺らぎ(中・高)。HZ_RIP=さざ波(高)。
  const WATER_FRAG = [
    WAVE_GLSL,
    'uniform float rip; uniform float moonRoad; uniform float alpha; uniform float haze; uniform float cover; uniform float nightK; uniform float flash; uniform float deepK;',
    'uniform vec3 waterCol; uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 moonDir;',
    'varying vec3 vW;', '#include <fog_pars_fragment>',
    'float hzWHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }',
    'float hzWNoise(vec2 p) {',
    ' vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);',
    ' return mix(mix(hzWHash(i + vec2(0.0, 0.0)), hzWHash(i + vec2(1.0, 0.0)), u.x), mix(hzWHash(i + vec2(0.0, 1.0)), hzWHash(i + vec2(1.0, 1.0)), u.x), u.y);',
    '}',
    'float hzWaterHeight(vec2 p) {',
    ' mat2 r1 = mat2(0.8, 0.6, -0.6, 0.8);',
    ' mat2 r2 = mat2(0.5, -0.866, 0.866, 0.5);',
    ' float h = 0.0;',
    ' h += hzWNoise(p * 0.12 + vec2(time * 0.28, -time * 0.16)) * 0.50;',
    ' p = r1 * p;',
    ' h += hzWNoise(p * 0.27 + vec2(-time * 0.35, time * 0.22)) * 0.28;',
    '#if HZ_WOCT >= 3',
    ' p = r2 * p;',
    ' h += hzWNoise(p * 0.62 + vec2(time * 0.48, time * 0.31)) * 0.14;',
    '#endif',
    '#if HZ_WOCT >= 4',
    ' h += hzWNoise(p * 1.35 - vec2(time * 0.65, -time * 0.42)) * 0.06;',
    '#endif',
    ' return h;',
    '}',
    'void main(){',
    ' vec2 p = vW.xz;',
    ' float dist = length(cameraPosition - vW);',
    ' float eps = 0.35 + dist * 0.002;',
    ' float hC = hzWaterHeight(p);',
    ' float hX = hzWaterHeight(p + vec2(eps, 0.0));',
    ' float hZ = hzWaterHeight(p + vec2(0.0, eps));',
    ' float tiltScale = mix(0.24, 0.08, smoothstep(40.0, 450.0, dist));',
    ' vec3 n = normalize(vec3((hC - hX) / eps * tiltScale * 2.2, 1.0, (hC - hZ) / eps * tiltScale * 2.2));',
    '#ifdef HZ_RIP',
    ' float q1 = dot(vec2(0.6, 0.8), p) * 0.9 + time * 2.1; float q2 = dot(vec2(-0.9, 0.4), p) * 1.4 - time * 2.7;',
    ' vec2 gr = rip * (vec2(0.6, 0.8) * cos(q1) * 0.04 + vec2(-0.9, 0.4) * cos(q2) * 0.04) * (1.0 - clamp(dist / 400.0, 0.0, 1.0));',
    ' n = normalize(n + vec3(-gr.x, 0.0, -gr.y));',
    '#endif',
    ' vec3 viewDir = normalize(cameraPosition - vW);',
    ' float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.6);',
    ' float turb = 0.5;',
    '#ifdef HZ_ROAD',
    ' turb = hzWNoise(p * 0.008 + vec2(time * 0.015, 0.0)) * 0.6 + hzWNoise(p * 0.019 - vec2(0.0, time * 0.012)) * 0.4;',
    '#endif',
    ' vec3 deepWater = waterCol * deepK;',
    ' deepWater = mix(deepWater, deepWater * 1.25, smoothstep(0.25, 0.75, turb) * 0.45);',
    ' vec3 r = reflect(-viewDir, n); r.y = abs(r.y);',
    ' vec3 skyRefl = mix(horizon, top, pow(clamp(r.y, 0.0, 1.0), 0.5));',
    ' skyRefl = mix(skyRefl, horizon * 0.95, cover * 0.45);',
    ' skyRefl += vec3(0.7, 0.75, 0.95) * flash * 0.6;',
    ' vec3 col = mix(deepWater, skyRefl, fresnel * 0.64);',
    ' float sv = smoothstep(-0.05, 0.12, sunDir.y);',
    ' vec3 halfS = normalize(sunDir + viewDir); float ndhS = max(dot(n, halfS), 0.0);',
    ' float specS = pow(ndhS, 320.0) * 2.8 + pow(ndhS, 42.0) * 0.28;',
    ' col += sunCol * specS * sv * (1.0 - cover * 0.8) * (1.0 - haze);',
    ' float mv = smoothstep(-0.05, 0.12, moonDir.y);',
    ' vec3 halfM = normalize(moonDir + viewDir); float ndhM = max(dot(n, halfM), 0.0);',
    ' float glitter = pow(ndhM, 320.0) * 2.8; float softPath = pow(ndhM, 42.0) * 0.28;',
    ' float specM = (glitter + softPath) * mix(0.75, 1.15, clamp(moonRoad, 0.0, 1.0));',
    ' col += vec3(0.84, 0.92, 1.0) * specM * nightK * mv * (1.0 - cover) * (1.0 - haze * 0.5);',
    ' vec3 w = hzWave(vW.xz);',
    ' float lum = dot(horizon, vec3(0.33));',
    ' float crest = smoothstep(amp * 1.05, amp * 1.7, w.x) * clamp((amp - 0.16) * 3.0, 0.0, 1.0) * (1.0 - clamp(dist / 600.0, 0.0, 1.0));',
    ' col = mix(col, vec3(0.80, 0.83, 0.84) * clamp(lum * 1.5, 0.12, 1.0), crest * 0.6);',
    ' float specAlpha = clamp((specS * sv + specM * nightK * mv) * 0.6, 0.0, 0.45);',
    ' float a = clamp(alpha + fresnel * 0.30 + specAlpha, alpha, 0.99);',
    ' a = mix(a, 1.0, clamp(dist / 2500.0, 0.0, 0.5));',
    ' gl_FragColor = vec4(col, a);',
    '#include <fog_fragment>',
    '}'
  ].join('\n');

  // v7.18: 水の描画の段階。HZ_RIP=さざ波(高) / HZ_ROAD=月光の道の鋭い光の粒(中・高)。低は柔らかい帯だけ
  function waterDefs(Q) { const d = { HZ_WOCT: Q.woct || 3 }; if (Q.rip) d.HZ_RIP = 1; if (Q.road) d.HZ_ROAD = 1; return d; }

  function polarGeo(N, Sx, R) {
    const pos = new Float32Array((N + 1) * Sx * 3), idx = [];
    for (let i = 0; i <= N; i++) {
      const r = R * Math.pow(i / N, 2.2);
      for (let j = 0; j < Sx; j++) { const a = j / Sx * Math.PI * 2, k = (i * Sx + j) * 3; pos[k] = Math.cos(a) * r; pos[k + 1] = 0; pos[k + 2] = Math.sin(a) * r; }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < Sx; j++) {
      const a = i * Sx + j, b = i * Sx + (j + 1) % Sx, c = (i + 1) * Sx + j, d = (i + 1) * Sx + (j + 1) % Sx;
      idx.push(a, c, b, b, c, d);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setIndex(idx);
    return g;
  }

  // ---- 部品づくり ----
  let softTex = null;
  function makeSoftTex() {
    try {
      const cv = document.createElement('canvas'); cv.width = cv.height = 32;
      const cx = cv.getContext('2d'); if (!cx) return null;
      const gr = cx.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      cx.fillStyle = gr; cx.fillRect(0, 0, 32, 32);
      return new T.CanvasTexture(cv);
    } catch (e) { return null; }
  }
  const MAXP = 3400;
  const PT = {
    rain:  { lines: true,  n: 2600, fall: 30, wind: 3,  tail: 0.035, color: 0xaab8c8, op: 0.5, glow: false, sway: 0, B: 30 },
    sand:  { lines: true,  n: 2400, fall: 0.8, wind: 26, tail: 0.05,  color: 0xd2a66a, op: 0.55, glow: false, sway: 0, B: 30 },
    snow:  { lines: false, n: 2600, fall: 3.2, wind: 9,  size: 0.22, color: 0xffffff, op: 0.9, glow: false, sway: 1.6, B: 30 },
    ash:   { lines: false, n: 2000, fall: 1.0, wind: 11, size: 0.17, color: 0x8c8884, op: 0.85, glow: false, sway: 1.1, B: 30 },
    spore: { lines: false, n: 1500, fall: -0.15, wind: 0.8, size: 0.2, color: 0xb8e070, op: 0.8, glow: true, sway: 0.9, B: 30 },
    mist:  { lines: false, n: 140,  fall: 0.0, wind: 1.6, size: 9.0, color: 0xdddddd, op: 0.10, glow: false, sway: 0.5, B: 70 }
  };
  const P_TYPE = { rain: 'rain', sand: 'sand', snow: 'snow', ash: 'ash', spore: 'spore' };

  function buildAll() {
    const ctx = A.ctx = {};
    softTex = makeSoftTex();
    // --- 空 ---
    try {
      A.skyFlat = G.sky.material; A.skyFlat.visible = true;
      G.skyU.time = { value: 0 }; G.skyU.cover = { value: 0.3 }; G.skyU.nightK = { value: 0 }; G.skyU.flash = { value: 0 };
      G.skyU.cloudLit = { value: new T.Color(1, 0.97, 0.92) }; G.skyU.cloudShade = { value: new T.Color(0.6, 0.62, 0.7) }; G.skyU.wind = { value: new T.Vector2(1, 0.4) };
      A.skyMat = new T.ShaderMaterial({ uniforms: G.skyU, side: T.BackSide, depthWrite: false, fog: false, defines: skyDefines(), vertexShader: SKY_VERT, fragmentShader: SKY_FRAG });
      G.sky.material = A.skyMat;
      // 代替の空（シェーダーなし。頂点の色を毎フレーム塗る）
      const fg = new T.SphereGeometry(4000, 16, 10), cols = new Float32Array(fg.attributes.position.count * 3);
      fg.setAttribute('color', new T.BufferAttribute(cols, 3));
      A.skyFallbackGeo = fg; A.skyFallbackMat = new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, depthWrite: false, fog: false });
      A.skyOrigGeo = G.sky.geometry;
    } catch (e) { A.log.push('sky:' + e); A.status = 'fallback'; }
    // --- 水 ---
    try {
      const wu = T.UniformsUtils.clone(T.UniformsLib.fog);
      Object.assign(wu, {
        time: { value: 0 }, amp: { value: 0.2 }, rip: { value: 0 }, moonRoad: { value: 0.45 }, deepK: { value: 0.4 }, alpha: { value: 0.82 }, waterCol: { value: new T.Color(0x4a5a60) },
        haze: G.skyU.haze, cover: G.skyU.cover, nightK: G.skyU.nightK, flash: G.skyU.flash,
        top: G.skyU.top, horizon: G.skyU.horizon, sunDir: G.skyU.sunDir, sunCol: G.skyU.sunCol, moonDir: G.skyU.moonDir
      });
      A.waterU = wu;
      A.waterMat = new T.ShaderMaterial({ uniforms: wu, vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, transparent: true, depthWrite: false, fog: true, side: T.DoubleSide, defines: waterDefs(qp()) });
      A.water = new T.Mesh(polarGeo(qp().rings, qp().sect, 6000), A.waterMat);
      A.water.renderOrder = 2; A.water.frustumCulled = false; A.water.position.y = S.WATER;
      G.scene.add(A.water); G.water.visible = false;
    } catch (e) { A.log.push('water:' + e); A.degrade('water build ' + e); }
    // --- 雲（3層・1回の描画にまとめる） ---
    try {
      G.scene.remove(G.clouds);
      const geo = new T.IcosahedronGeometry(1, 1);
      const rnd = S.mulberry32(7), parts = [], groups = [];
      const NG = 80;
      const LAYER = [{ y0: 520, y1: 700, big: 1.15, spd: 0.8 }, { y0: 820, y1: 1050, big: 1.0, spd: 1.0 }, { y0: 1250, y1: 1500, big: 0.8, spd: 1.5 }];
      for (let i = 0; i < NG; i++) {
        const L = LAYER[i % 3], np = 3 + Math.floor(rnd() * 4), g = { ox: (rnd() - 0.5) * 7000, oz: (rnd() - 0.5) * 7000, y: L.y0 + rnd() * (L.y1 - L.y0), spd: L.spd, first: parts.length, n: np };
        for (let k = 0; k < np; k++) parts.push({
          lx: (rnd() - 0.5) * 120 * L.big, ly: (rnd() - 0.5) * 16, lz: (rnd() - 0.5) * 70 * L.big,
          sx: (30 + rnd() * 50) * L.big, sy: (10 + rnd() * 12) * (L === LAYER[2] ? 0.6 : 1), sz: (25 + rnd() * 35) * L.big, ry: rnd() * 6
        });
        groups.push(g);
      }
      const im = new T.InstancedMesh(geo, G.cloudMat, parts.length);
      const m4 = new T.Matrix4(), qq = new T.Quaternion(), ax = new T.Vector3(0, 1, 0), ps = new T.Vector3(), sc = new T.Vector3();
      parts.forEach((p, i) => im.setMatrixAt(i, m4.compose(ps.set(p.lx, p.ly, p.lz), qq.setFromAxisAngle(ax, p.ry), sc.set(p.sx, p.sy, p.sz))));
      im.instanceMatrix.setUsage(T.DynamicDrawUsage); im.frustumCulled = false;
      G.scene.add(im);
      A.cloudIM = im; A.cloudParts = parts; A.cloudGroups = groups;
      G.clouds = im; G.cloudList = groups;
      // 画質ごとの個数（群れの境で切る）
      A.cloudCount = {}; for (const q in QP) { let c = 0; for (const g of groups) { if (c + g.n > QP[q].cloudsN) break; c += g.n; } A.cloudCount[q] = c; }
      im.count = A.cloudCount[A.q];
    } catch (e) { A.log.push('clouds:' + e); }
    // --- 天候の粒子（1つの Points と 1つの LineSegments を使い回す） ---
    try {
      G.scene.remove(G.particles); G.scene.remove(G.rain);
      const pos = new Float32Array(MAXP * 3), rnd = S.mulberry32(3);
      for (let i = 0; i < pos.length; i++) pos[i] = (rnd() - 0.5) * 60;
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setDrawRange(0, 0);
      A.ptMat = new T.PointsMaterial({ color: 0xffffff, size: 0.15, transparent: true, opacity: 0, depthWrite: false, map: softTex || null, alphaTest: softTex ? 0.01 : 0 });
      A.ptGlow = new T.PointsMaterial({ color: 0xb8e070, size: 0.2, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, map: softTex || null, alphaTest: softTex ? 0.01 : 0 });
      A.points = new T.Points(g, A.ptMat); A.points.frustumCulled = false; A.points.visible = false;
      const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.BufferAttribute(new Float32Array(MAXP * 6), 3)); lg.setDrawRange(0, 0);
      A.lineMat = new T.LineBasicMaterial({ color: 0xaab8c8, transparent: true, opacity: 0, depthWrite: false });
      A.lines = new T.LineSegments(lg, A.lineMat); A.lines.frustumCulled = false; A.lines.visible = false;
      G.scene.add(A.points); G.scene.add(A.lines);
      G.particles = A.points; G.rain = A.lines; G.pMat = A.ptMat; G.rainMat = A.lineMat; G.pN = MAXP;
      A.pv = new Float32Array(MAXP); A.pph = new Float32Array(MAXP);
      for (let i = 0; i < MAXP; i++) { A.pv[i] = 0.6 + rnd() * 0.8; A.pph[i] = rnd() * 6.283; }
      A.ptCount = 0; A.ptType = null;
    } catch (e) { A.log.push('particles:' + e); }
    // --- 夜の光のにじみ（1回の描画）と実ライト ---
    try {
      const HM = 160;
      A.halo = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: T.AdditiveBlending, depthWrite: false }), HM);
      A.halo.frustumCulled = false; A.halo.count = 0; A.halo.renderOrder = 3;
      A.halo.instanceMatrix.setUsage(T.DynamicDrawUsage); A.halo.setColorAt(0, new T.Color(0, 0, 0)); A.halo.instanceColor.setUsage(T.DynamicDrawUsage);
      G.scene.add(A.halo);
      A.pool = []; for (let i = 0; i < 4; i++) { const l = new T.PointLight(0xffb060, 0, 30, 1.6); l.userData.on = false; A.pool.push(l); }
      A.cand = [];
    } catch (e) { A.log.push('halo:' + e); }
    // --- 船のランプの光芒 ---
    try {
      const h = 60, r = 9, cg = new T.ConeGeometry(r, h, 18, 1, true); cg.translate(0, -h / 2, 0);
      const cp = cg.attributes.position, cc = new Float32Array(cp.count * 3);
      for (let i = 0; i < cp.count; i++) { const f = 1 - clamp(-cp.getY(i) / h, 0, 1); const v = f * f; cc[i * 3] = v; cc[i * 3 + 1] = v; cc[i * 3 + 2] = v; }
      cg.setAttribute('color', new T.BufferAttribute(cc, 3));
      A.beamMat = new T.MeshBasicMaterial({ color: 0xffe2a8, vertexColors: true, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
      A.beam = new T.Mesh(cg, A.beamMat); A.beam.frustumCulled = false; A.beam.visible = false; A.beam.renderOrder = 3;
      const dir = new T.Vector3(0, -13.6, -32.5).normalize();
      A.beam.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), dir);
      A.beam.position.copy(G.shipSpot.position);
      G.ship.group.add(A.beam);
    } catch (e) { A.log.push('beam:' + e); }
    A.built = true; if (A.status === 'init') A.status = 'ok';
    A.applyQuality(A.q);
  }

  // ---- 画質 ----
  A.applyQuality = function (q) {
    A.q = QP[q] ? q : 'mid';
    if (!A.built) return;
    const Q = qp();
    if (A.skyMat) { A.skyMat.defines = skyDefines(); A.skyMat.needsUpdate = true; }
    if (A.waterMat) {
      A.waterMat.defines = waterDefs(Q); A.waterMat.needsUpdate = true;
      if (A.waterQ !== A.q) { A.water.geometry.dispose(); A.water.geometry = polarGeo(Q.rings, Q.sect, 6000); A.waterQ = A.q; }
    }
    if (A.cloudIM) A.cloudIM.count = A.cloudCount[A.q];
    if (A.pool) for (let i = 0; i < A.pool.length; i++) {
      const l = A.pool[i], want = i < Q.pool, has = !!l.parent;
      if (want && !has) G.scene.add(l); else if (!want && has) { G.scene.remove(l); l.intensity = 0; }
    }
  };
  /** 画質ごとの負荷の目安（テスト・設定画面用） */
  A.budget = function () {
    const Q = qp();
    return {
      q: A.q, pixelRatio: Q.pr, viewChunks: G.viewR, propChunks: G.propR, maxParticles: Math.floor(PT.snow.n * Q.pt), waterTris: Q.rings * Q.sect * 2,
      clouds: A.cloudIM ? A.cloudIM.count : 0, skyOctaves: Q.oct, cirrus: Q.cirrus, haloMax: Q.halo, poolLights: Q.pool,
      lightsInScene: A.pool ? A.pool.filter(l => l.parent).length : 0
    };
  };

  // ---- 失敗したとき（シェーダーが動かない端末）の代替 ----
  A.degrade = function (why) {
    if (A.status === 'fallback') return false;
    A.status = 'fallback'; A.log.push('degrade:' + why);
    try {
      if (A.skyFallbackMat) { G.sky.material = A.skyFallbackMat; G.sky.geometry = A.skyFallbackGeo; }
      if (A.skyMat) A.skyMat.dispose();
      if (A.water) A.water.visible = false;
      if (A.waterMat) A.waterMat.dispose();
      G.water.visible = true;
      SC.fog_vertex = FOG_ORIG.v; A.heightFog = false;
      G.scene.traverse(o => { const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(x => { x.needsUpdate = true; }); });
    } catch (e) { A.log.push('degrade-err:' + e); }
    return true;
  };
  A.checkPrograms = function (progs) {
    if (!progs) return 0; let bad = 0;
    for (const pr of progs) { const d = pr.diagnostics; if (d && d.runnable === false) bad++; }
    if (bad && A.status !== 'fallback') A.degrade('program failed x' + bad);
    return bad;
  };
  function paintFallbackSky(top, hor, bot) {
    const g = A.skyFallbackGeo, p = g.attributes.position, c = g.attributes.color;
    for (let i = 0; i < p.count; i++) {
      const h = p.getY(i) / 4000; let r, gg, b;
      if (h > 0) { const k = Math.pow(clamp(h, 0, 1), 0.55); r = lerp(hor[0], top[0], k); gg = lerp(hor[1], top[1], k); b = lerp(hor[2], top[2], k); }
      else { const k = clamp(-h * 4, 0, 1); r = lerp(hor[0], bot[0], k); gg = lerp(hor[1], bot[1], k); b = lerp(hor[2], bot[2], k); }
      c.setXYZ(i, r, gg, b);
    }
    c.needsUpdate = true;
  }

  // ---- 初期化・画質・描画の差し込み ----
  const origInit = G.init, origQ = G.setQuality, origEnv = G.updateEnvironment, origRender = G.render;
  G.init = function (opts) { origInit.call(G, opts); buildAll(); };
  G.setQuality = function (q) { origQ.call(G, q); A.applyQuality(q); };
  let nRender = 0;
  G.render = function () {
    nRender++;
    if (A.beam) {
      const on = G.shipSpot && G.shipSpot.intensity > 0.05 && G.ship.group.visible !== false;
      A.beam.visible = !!on;
      if (on) A.beamMat.opacity = clamp(G.shipSpot.intensity * 0.10, 0, 0.16) * (1 + (A.wid === 'fog' || A.wid === 'snow' || A.wid === 'sandstorm' || A.wid === 'ashstorm' || A.wid === 'toxicfog' ? 1.4 * A.wk : 0));
    }
    origRender.call(G);
    if (!G.headless && nRender <= 6) A.checkPrograms(G.renderer.info && G.renderer.info.programs);
  };

  // v7.12: 昼の空を明るくする。skyLift=0 で今まで（v7.11）と同じ、0.5 でやや明るい、1.0 でかなり明るい。
  // 昼だけに効かせ（夜・夕焼けは変えない）、雨・灰嵐のような暗い天気ほど弱める（雰囲気を守る）
  A.skyLift = 0.5;
  A.liftColor = function (c, lift, dayK, cover, wk) {   // c: THREE.Color（その場で直す）。テストでも使う
    const f = lift * dayK * (1 - 0.55 * cover * (0.4 + 0.6 * wk));
    if (f <= 0) return c;
    // 色合いを変えない（白に寄せない）ため、掛け算だけで明るくする。いちばん明るい色が 0.97 を超えない範囲まで
    const mx = Math.max(c.r, c.g, c.b, 1e-4);
    const m = Math.max(1, Math.min(1 + 0.42 * f, 0.97 / mx));
    c.r *= m; c.g *= m; c.b *= m;
    return c;
  };
  const tmpC = new T.Color(), skyTop = [0, 0, 0], skyHor = [0, 0, 0], skyBot = [0, 0, 0];
  G.updateEnvironment = function (env, camPos) {
    if (!A.built) return origEnv.call(G, env, camPos);
    // 地域の霧の色（灰の海=灰・毒の湿地=緑・雪=白・最果て=紫）
    const rf = regionFogAt(camPos.x, camPos.z);
    const env2 = Object.assign({}, env, { regionFog: [rf[0], rf[1], rf[2]] });
    const res = origEnv.call(G, env2, camPos);
    const w = weatherNow(); A.wid = w.id; A.wk = w.k;
    const P = WP[w.id], dayK = res.dayK;
    const night = clamp(1 - res.sun * 4, 0, 1) * (1 - dayK);
    A.nightK = night;
    const cover = wl('cover', w), cd = wl('cd', w), sunM = wl('sun', w), hemiM = wl('hemi', w), hazeAdd = wl('haze', w), fogN = wl('fogN', w);
    A.cover = cover;
    const U = G.skyU, tw = 1 - ss(0, 0.28, Math.abs(U.sunDir.value.y + 0.02));
    // 空気遠近: 昼は霧と地平線の色をわずかに青へ（遠い山が青みがかる）
    const blue = dayK * (1 - cover * 0.5) * (1 - w.k * (P.mix ? 0.8 : 0.3)), hz = U.horizon.value;
    hz.r = clamp(hz.r - 0.02 * blue, 0, 1); hz.g = clamp(hz.g + 0.005 * blue, 0, 1); hz.b = clamp(hz.b + 0.05 * blue, 0, 1);
    // 天候の色を空へ
    if (P.mix) {
      const kk = w.k * (0.35 + 0.65 * dayK);
      tmpC.setRGB(P.mix[0], P.mix[1], P.mix[2]);
      U.top.value.lerp(tmpC.clone().multiplyScalar(0.7 * (0.25 + 0.75 * dayK)), 0.55 * kk);
      hz.lerp(tmpC.multiplyScalar(0.25 + 0.75 * dayK), 0.5 * kk);
    }
    A.liftColor(U.top.value, A.skyLift, dayK, cover, w.k); A.liftColor(hz, A.skyLift * 0.8, dayK, cover, w.k);   // v7.12 昼の空を明るく
    U.bottom.value.setRGB(hz.r * 0.7, hz.g * 0.68, hz.b * 0.66);
    U.haze.value = clamp(U.haze.value + hazeAdd, 0, 1);
    U.cover.value = cover; U.nightK.value = night; U.flash.value = A.flash; U.time.value = A.t;
    const sc = U.sunCol.value;
    U.cloudLit.value.setRGB(lerp(0.09, 1.0, dayK), lerp(0.10, 0.97, dayK), lerp(0.15, 0.93, dayK)).lerp(sc, tw * 0.45).multiplyScalar(cd);
    U.cloudShade.value.copy(U.cloudLit.value).multiplyScalar(0.55).lerp(U.top.value, 0.3);
    // 霧: 荒れた天気ほど手前から濃く
    const fog = G.scene.fog; fog.near = Math.max(1, fog.near * lerp(1, 0.25, clamp(1 - fogN, 0, 1) * w.k)); fog.color.copy(hz);
    // 光: 日射・環境光を天候で。雲の影（雲の下を通ると暗くなる）
    const cx = camPos.x * (1 / 650) + A.t * 0.004, cz = camPos.z * (1 / 650) - A.t * 0.0016;
    const shadow = 1 - 0.55 * cover * clamp(S.noise.nF(cx, cz) * 1.4 + 0.15, 0, 1) * dayK;
    G.sun.intensity *= sunM * shadow;
    G.hemi.intensity *= hemiM;
    // 船や物の下側にあたる照り返し（地面の色を拾う）
    G.hemi.groundColor.setRGB(0.22 + rf[0] * 0.28, 0.2 + rf[1] * 0.26, 0.17 + rf[2] * 0.24).multiplyScalar(0.5 + 0.6 * dayK);
    // 稲光
    if (A.flash > 0.01) { G.hemi.intensity += A.flash * 0.9; G.sun.intensity += A.flash * 0.6; }
    G.starMat.opacity *= (1 - clamp(cover * 1.1, 0, 0.95));
    // 雲の色
    G.cloudMat.color.multiplyScalar(cd).lerp(sc, tw * 0.3); G.cloudMat.opacity = lerp(0.86, 0.94, cover);
    // 水
    if (A.waterU) {
      const wu = A.waterU;
      wu.waterCol.value.copy(G.mats.water.color); wu.alpha.value = G.mats.water.opacity;
      wu.amp.value = 0.1 + 0.5 * clamp(w.wind || 0.2, 0, 1.2) * (A.wid === 'rain' ? 1.1 : 1);
      wu.rip.value = clamp(0.5 + 0.8 * (w.wind || 0.2) + (A.wid === 'rain' ? 0.6 * w.k : 0), 0, 1.6);
      wu.time.value = A.t;
      A.water.position.set(camPos.x, S.WATER, camPos.z);
    }
    if (A.status === 'fallback') paintFallbackSky([U.top.value.r, U.top.value.g, U.top.value.b], [hz.r, hz.g, hz.b], [U.bottom.value.r, U.bottom.value.g, U.bottom.value.b]);
    updateNight(camPos, night, w);
    return res;
  };

  // ---- 夜の光源 ----
  const hm = new T.Matrix4(), hq = new T.Quaternion(), hp = new T.Vector3(), hs = new T.Vector3(), hc = new T.Color();
  function updateNight(camPos, night, w) {
    if (!A.halo) return;
    const Q = qp(), dark = night + (WP[w.id].cover > 0.85 ? 0.25 * w.k : 0);
    const kk = clamp(dark, 0, 1);
    if (kk < 0.06) { A.halo.count = 0; for (const l of A.pool) l.intensity = 0; A.haloShown = 0; return; }
    const cand = A.cand; cand.length = 0;
    for (const id in G.poiMeshes) {
      const ls = G.poiMeshes[id].lights;
      for (let i = 0; i < ls.length; i++) {
        const l = ls[i], u = l.userData;
        if (u.steam || !l.visible) continue;
        const dx = l.position.x - camPos.x, dz = l.position.z - camPos.z, d2 = dx * dx + dz * dz;
        if (d2 > 450 * 450) continue;
        cand.push({ l, d2 });
      }
    }
    cand.sort((a, b) => a.d2 - b.d2);
    const n = Math.min(cand.length, Q.halo);
    for (let i = 0; i < n; i++) {
      const l = cand[i].l, u = l.userData, ph = i * 1.7 + (l.position.x + l.position.z) * 0.05;
      const fl = u.blink ? 1 : 0.88 + 0.12 * Math.sin(A.t * 11 + ph) * Math.sin(A.t * 7.3 + ph * 2.1);
      const dist = Math.sqrt(cand[i].d2), far = 1 - dist / 450;
      const sz = (u.blink ? 3.2 : 2.6 + 1.2 * far) * fl;
      A.halo.setMatrixAt(i, hm.compose(hp.copy(l.position), hq.identity(), hs.setScalar(sz)));
      if (u.blink) hc.setRGB(1, 0.18, 0.1); else if (u.glow) hc.setRGB(0.5, 1, 0.2); else hc.setRGB(1, 0.66, 0.34);
      A.halo.setColorAt(i, hc.multiplyScalar(0.34 * kk * far * fl));
    }
    A.halo.count = n; A.halo.instanceMatrix.needsUpdate = true; if (A.halo.instanceColor) A.halo.instanceColor.needsUpdate = true;
    A.haloShown = n;
    // 近い灯りには実際の光を（焚き火の揺らぎつき）
    let pi = 0;
    for (let i = 0; i < cand.length && pi < Q.pool; i++) {
      const l = cand[i].l, u = l.userData; if (u.blink || cand[i].d2 > 140 * 140) continue;
      const P = A.pool[pi++], ph = i * 2.3, fl = 0.85 + 0.15 * Math.sin(A.t * 13 + ph) * Math.sin(A.t * 5.1 + ph);
      P.position.set(l.position.x, l.position.y + 0.8, l.position.z);
      if (u.glow) P.color.setRGB(0.5, 1, 0.3); else P.color.setRGB(1, 0.68, 0.36);
      P.intensity = 1.7 * kk * fl; P.distance = 30;
    }
    for (; pi < A.pool.length; pi++) A.pool[pi].intensity = 0;
  }

  // ---- 雲 ----
  G.updateClouds = function (camPos, t) {
    A.t = t;
    if (!A.cloudIM) return;
    const span = 7000, arr = A.cloudIM.instanceMatrix.array, parts = A.cloudParts, N = A.cloudIM.count;
    let idx = 0;
    const wsp = 3.0 * (0.7 + 0.8 * (A.wid === 'clear' ? 0.2 : S.WEATHER[A.wid] ? S.WEATHER[A.wid].wind : 0.3));
    G.skyU.wind && G.skyU.wind.value.set(1.0, 0.4).multiplyScalar(wsp / 3);
    for (const g of A.cloudGroups) {
      if (idx >= N) break;
      let x = g.ox + t * wsp * g.spd, z = g.oz + t * 1.2 * g.spd;
      x = ((x - camPos.x + span / 2) % span + span) % span - span / 2 + camPos.x;
      z = ((z - camPos.z + span / 2) % span + span) % span - span / 2 + camPos.z;
      for (let k = 0; k < g.n; k++, idx++) { const p = parts[g.first + k], o = idx * 16; arr[o + 12] = x + p.lx; arr[o + 13] = g.y + p.ly; arr[o + 14] = z + p.lz; }
    }
    A.cloudIM.instanceMatrix.needsUpdate = true;
  };
  // 描画順と部品の対応が画質で変わるので、part 配列は群れの順に並べてある（count で先頭から切る）

  // ---- 天候の粒子 ----
  const FLASH = S.mulberry32(4242);
  function updateLightning(dt, w) {
    if (A.flash > 0) A.flash = Math.max(0, A.flash - dt * 7);
    const rate = wl('flash', w);
    if (rate <= 0 || w.k < 0.6) return;
    A.flashT -= dt;
    if (A.flashT <= 0) {
      A.flashT = (1 + FLASH() * 1.5) / rate * 0.5; A.flash = w.id === 'ashstorm' ? 0.35 : 1;
      if (A.onLightning) try { A.onLightning({ id: w.id, power: A.flash }); } catch (e) { /* 音側のエラーで描画を止めない */ }
      A.flashes = (A.flashes || 0) + 1;
    }
  }
  const tc = new T.Color();
  G.updateParticles = function (dt, cam, type, strength, windDir) {
    if (!A.built || !A.points) return;
    const w = weatherNow();
    if (dt > 0) {
      A.dt = dt;
      if (A.havePos) {
        const ivd = 1 / dt, ax = clamp((cam.x - A.px) * ivd, -150, 150), ay = clamp((cam.y - A.py) * ivd, -150, 150), az = clamp((cam.z - A.pz) * ivd, -150, 150);
        const kk = 1 - Math.exp(-dt * 10); A.cvx += (ax - A.cvx) * kk; A.cvy += (ay - A.cvy) * kk; A.cvz += (az - A.cvz) * kk;
      }
      A.px = cam.x; A.py = cam.y; A.pz = cam.z; A.havePos = true;
      updateLightning(dt, w);
    }
    let ty = P_TYPE[type] || null, str = clamp(strength || 0, 0, 1);
    if (!ty && w.id === 'fog') { ty = 'mist'; str = w.k; }
    if (w.id === 'toxicfog' && ty === 'spore') str = Math.max(str, w.k);
    const cfg = ty ? PT[ty] : null;
    if (!cfg || str < 0.02) { A.points.visible = false; A.lines.visible = false; A.ptMat.opacity = 0; A.ptGlow.opacity = 0; A.lineMat.opacity = 0; A.ptCount = 0; A.ptType = null; return; }
    const Q = qp(), n = Math.max(1, Math.floor(Math.min(MAXP, cfg.n * Q.pt * str)));
    A.ptCount = n; A.ptType = ty;
    const pos = A.points.geometry.attributes.position.array, lp = A.lines.geometry.attributes.position.array;
    const gust = 0.8 + 0.25 * Math.sin(A.t * 0.37) + 0.12 * Math.sin(A.t * 1.3 + 1.7);
    const spd = cfg.wind * (0.5 + 0.9 * clamp(w.wind || 0.3, 0, 1.2)) * gust;
    const wx = Math.cos(windDir) * spd, wz = Math.sin(windDir) * spd;
    const B = cfg.B, HB = B * 0.6, cx = cam.x, cy = cam.y, cz = cam.z, pv = A.pv, ph = A.pph;
    const sway = cfg.sway, T0 = A.t, rx = A.cvx, ry = A.cvy, rz = A.cvz;
    for (let i = 0; i < n; i++) {
      const k = i * 3, v = pv[i];
      let x = pos[k], y = pos[k + 1], z = pos[k + 2];
      if (dt > 0) {
        const s = sway ? Math.sin(T0 * (0.9 + v) + ph[i]) * sway : 0, s2 = sway ? Math.cos(T0 * (0.7 + v) + ph[i] * 1.3) * sway : 0;
        x += (wx * v + s) * dt; y -= cfg.fall * v * dt; z += (wz * v + s2) * dt;
      }
      x = ((x - cx + B) % (2 * B) + 2 * B) % (2 * B) - B + cx;
      y = ((y - cy + HB) % (2 * HB) + 2 * HB) % (2 * HB) - HB + cy;
      z = ((z - cz + B) % (2 * B) + 2 * B) % (2 * B) - B + cz;
      pos[k] = x; pos[k + 1] = y; pos[k + 2] = z;
      if (cfg.lines) {
        const q = i * 6, vx = wx * v - rx, vy = -cfg.fall * v - ry, vz = wz * v - rz;
        let tx = vx * cfg.tail, ty2 = vy * cfg.tail, tz = vz * cfg.tail;
        const L = Math.hypot(tx, ty2, tz); if (L > 3) { const f = 3 / L; tx *= f; ty2 *= f; tz *= f; }
        lp[q] = x; lp[q + 1] = y; lp[q + 2] = z; lp[q + 3] = x - tx; lp[q + 4] = y - ty2; lp[q + 5] = z - tz;
      }
    }
    const hor = G.skyU.horizon.value, d = A.dayMul = clamp(0.25 + 0.75 * (1 - A.nightK), 0, 1);
    if (cfg.lines) {
      A.points.visible = false; A.lines.visible = true;
      A.lines.geometry.setDrawRange(0, n * 2); A.lines.geometry.attributes.position.needsUpdate = true;
      if (ty === 'rain') A.lineMat.color.setRGB(hor.r * 1.1 + 0.12, hor.g * 1.1 + 0.12, hor.b * 1.1 + 0.14);
      else { tc.setHex(cfg.color); A.lineMat.color.copy(tc).multiplyScalar(d); }
      A.lineMat.opacity = cfg.op * clamp(str * 1.2, 0, 1); A.ptMat.opacity = 0; A.ptGlow.opacity = 0;
    } else {
      A.lines.visible = false; A.points.visible = true; A.lineMat.opacity = 0;
      A.points.geometry.setDrawRange(0, n); A.points.geometry.attributes.position.needsUpdate = true;
      const mat = cfg.glow ? A.ptGlow : A.ptMat; A.points.material = mat;
      (cfg.glow ? A.ptMat : A.ptGlow).opacity = 0;
      if (ty === 'mist') tc.setRGB(hor.r, hor.g, hor.b); else { tc.setHex(cfg.color); tc.multiplyScalar(cfg.glow ? 1 : d); }
      mat.color.copy(tc); mat.size = cfg.size * (cfg.glow ? 0.8 + 0.3 * Math.sin(A.t * 2) : 1); mat.opacity = cfg.op * clamp(str, 0, 1);
    }
  };

  // ---- 状況の数え上げ（テスト・devtools 用） ----
  A.stats = function () {
    let meshes = 0, lights = 0, objs = 0, instances = 0;
    (function walk(o, vis) {
      vis = vis && o.visible !== false; objs++;
      if (o.isLight) lights++;
      if (vis && (o.isMesh || o.isPoints || o.isLine)) { meshes++; if (o.isInstancedMesh) instances += o.count; }
      for (const c of o.children) walk(c, vis);
    })(G.scene, true);
    return { objects: objs, drawables: meshes, lights, instances, chunks: G.chunks ? G.chunks.size : 0 };
  };
})(SKY);

/* ==== 25_gfx_scenery.js ====
 * 景色の変化（ユーザー提供の ash_sky_scenery_pack_v710 を、本編の空・地域・天候・画質の仕組みに合わせて書き直したもの）:
 *   1. 雨上がりの虹（雨→晴れ/曇りで90秒）  2. 夜のオーロラ（雪・最果て・高度520m超の晴れた夜）
 *   3. 流星群（オーロラと同じ条件）        4. 灰の海の朝焼け（ash の夜明け）
 *   5. 毒の湿地のホタル（marsh の夜）       6. 雪の高地の地吹雪／朝のダイヤモンドダスト（snow）
 *   7. 雲海を抜ける演出（高度500〜640mの雲の層。中は霧が白く濃く、上へ抜けると霧が晴れ暖色が差す）  8. 水没した街の月光の道（水のシェーダーの moonRoad）
 * 灯台の回転ビームは見送り（ランプの位置を取る仕組みが未整備のため）。
 * 20_gfx.js・24_gfx_sky.js のあとに読み込む（order.json では 24_gfx_sky.js の直後）。
 * 既存の名前は変えず、G.updateEnvironment（24側で包んだもの）をさらに包んで景色を動かす。
 */
(function (S) {
  if (typeof THREE === 'undefined' || !S.gfx || !S._gfx) return;
  const G = S.gfx, T = THREE, A = G.atmo;
  const clamp = S.clamp, lerp = S.lerp, ss = S.smoothstep;
  const isHeadless = () => !!(S.main && S.main.headless);   // 読み込み時ではなく、呼ぶたびに判定する（boot() より前に読み込まれるため）

  const SC = G.scenery = {
    on: true,          // false にすると景色の変化を全部止める（元の見た目に戻す）
    rainbowT: 0, doubleBowT: 0, prevWeather: null, meteorT: 1.5, meteors: [], pending: [],
    fireflyN: 0, snowN: 0, built: false,
    // 開発者ツール用: 1 にすると、地域・時刻・天候の条件を無視してその景色を出す（保存はしない）
    force: { rainbow: 0, doublebow: 0, aurora: 0, ashdawn: 0, firefly: 0, snow: 0, dust: 0, cloud: 0, moonroad: 0, sunpillar: 0, greenery: 0, guidestar: 0 },
    // v7.18 雲海を抜ける演出の状態（lo〜hi が雲の層。24_gfx_sky.js の雲の高さ 520〜700 に合わせる）
    cb: { lo: 500, hi: 640, prevAlt: null, wasIn: 0, pulse: 0, inK: 0, aboveK: 0, mist: null, vortex: null }
  };

  function glowTex(inner, outer) {
    if (isHeadless() || typeof document === 'undefined') return null;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const ctx = c.getContext('2d'); if (!ctx) return null;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, inner); g.addColorStop(0.45, outer); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
    return new T.CanvasTexture(c);
  }

  // ---- 空のシェーダーへ、虹・オーロラ・朝焼けを追加（本編の変数名 d / sunDir / time に合わせる） ----
  const skyFrag0 = {};
  function patchSkyFrag() {
    if (!A.skyMat) return;
    const u = G.skyU;
    u.uRainbow = { value: 0 }; u.uDoubleBow = { value: 0 }; u.uAurora = { value: 0 }; u.uAshDawn = { value: 0 }; u.uSunPillar = { value: 0 };
    let fs = A.skyMat.fragmentShader;
    if (fs.indexOf('uRainbow') < 0) {
      fs = fs.replace('void main(){', [
        'uniform float uRainbow; uniform float uDoubleBow; uniform float uAurora; uniform float uAshDawn; uniform float uSunPillar;',
        'vec3 scSpectrum(float t){ vec3 c = vec3(0.0);',
        ' c.r = smoothstep(0.45, 0.85, t) + smoothstep(0.15, 0.0, t) * 0.25;',
        ' c.g = smoothstep(0.15, 0.5, t) * (1.0 - smoothstep(0.65, 0.95, t));',
        ' c.b = smoothstep(0.55, 0.1, t); return clamp(c, 0.0, 1.0); }',
        'void main(){'
      ].join('\n'));
      // main() の gl_FragColor 直前に演出ブロックを追加（本編の main() は ' gl_FragColor = vec4(col, 1.0); }' で終わる）
      const addon = [
        ' if (uAshDawn > 0.01) { float sd2 = max(dot(d, sunDir), 0.0); vec3 ember = vec3(0.92, 0.36, 0.14);',
        '  float hb = exp(-abs(d.y) * 5.5); col += ember * hb * (0.28 + 0.72 * pow(sd2, 2.5)) * uAshDawn * 0.55; }',
        ' if (uSunPillar > 0.01 && d.y > -0.02 && d.y < 0.55) {',
        '  vec3 sHor = normalize(vec3(sunDir.x, 0.0, sunDir.z) + vec3(0.0001, 0.0, 0.0));',
        '  vec3 dHor = normalize(vec3(d.x, 0.0, d.z) + vec3(0.0001, 0.0, 0.0));',
        '  float az = max(dot(dHor, sHor), 0.0);',
        '  float colW = pow(az, 220.0) + pow(az, 45.0) * 0.25;',
        '  float vFade = smoothstep(-0.02, 0.03, d.y) * (1.0 - smoothstep(0.18, 0.52, d.y));',
        '  float shP = 0.82 + 0.18 * sin(time * 0.8 + d.y * 18.0);',
        '  col += vec3(1.0, 0.42, 0.16) * colW * vFade * shP * uSunPillar * 0.85; }',
        ' if (uAurora > 0.01 && d.y > 0.03) { vec2 aUv = d.xz / (d.y + 0.28);',
        '  float wave = sin(aUv.x * 2.6 + time * 0.22 + hzF(aUv * 1.4 + time * 0.06) * 4.2);',
        '  float curtain = exp(-abs(wave) * 3.8);',
        '  float rays = 0.55 + 0.45 * hzH(vec2(aUv.x * 18.0 + time * 0.4, aUv.y * 3.0 - time * 0.25));',
        '  float altMask = smoothstep(0.04, 0.22, d.y) * (1.0 - smoothstep(0.45, 0.85, d.y));',
        '  vec3 auroraCol = mix(vec3(0.12, 0.95, 0.58), vec3(0.58, 0.25, 0.95), smoothstep(0.18, 0.55, d.y));',
        '  col += auroraCol * curtain * rays * altMask * uAurora * 0.9; }',
        ' if (uRainbow > 0.01 && d.y > -0.02) { vec3 antiSun = normalize(-sunDir);',
        '  float ang = acos(clamp(dot(d, antiSun), -1.0, 1.0));',
        '  float pDist = (ang - 0.722) / 0.036;',
        '  float pMask = exp(-pow((pDist - 0.5) * 2.3, 2.0)) * smoothstep(0.0, 0.15, pDist) * (1.0 - smoothstep(0.85, 1.0, pDist));',
        '  vec3 pCol = mix(scSpectrum(pDist), vec3(0.88, 0.91, 0.94), 0.38);',
        '  float innerMist = smoothstep(0.722, 0.62, ang) * 0.035;',
        '  float horizonFade = smoothstep(-0.01, 0.12, d.y);',
        '  float bowStrength = uRainbow * horizonFade * 0.7 * smoothstep(0.02, 0.14, sunDir.y);',   // 夜は出さない（太陽が地平線の下だと反対側が空に上がり、円になる）
        '  col += (pCol * pMask * 0.28 + vec3(0.85, 0.88, 0.92) * innerMist) * bowStrength; }',
        ' if (uDoubleBow > 0.01 && d.y > -0.02) { vec3 antiSun2 = normalize(-sunDir);',
        '  float ang2 = acos(clamp(dot(d, antiSun2), -1.0, 1.0));',
        '  float pDist2 = (ang2 - 0.895) / 0.044;',
        '  float pMask2 = exp(-pow((pDist2 - 0.5) * 2.3, 2.0)) * smoothstep(0.0, 0.15, pDist2) * (1.0 - smoothstep(0.85, 1.0, pDist2));',
        '  vec3 pCol2 = mix(scSpectrum(1.0 - pDist2), vec3(0.88, 0.91, 0.94), 0.45);',
        '  float horizonFade2 = smoothstep(-0.01, 0.12, d.y);',
        '  float bowStr2 = uDoubleBow * horizonFade2 * 0.45 * smoothstep(0.02, 0.14, sunDir.y);',
        '  col += pCol2 * pMask2 * 0.24 * bowStr2; }'
      ].join('\n');
      fs = fs.replace(' gl_FragColor = vec4(col, 1.0); }', addon + ' gl_FragColor = vec4(col, 1.0); }');
      A.skyMat.fragmentShader = fs; A.skyMat.needsUpdate = true;
    }
  }

  // ---- 粒の演出（ホタル・雪） ----
  function build() {
    if (SC.built) return; SC.built = true;
    const soft = glowTex('rgba(255,255,255,0.85)', 'rgba(220,235,255,0.25)');
    const green = glowTex('rgba(255,255,255,1)', 'rgba(180,255,150,0.45)');

    SC.fireflyN = isHeadless() ? 0 : (A.q === 'low' ? 60 : A.q === 'high' ? 220 : 140);
    const fp = new Float32Array(Math.max(1, SC.fireflyN) * 3), fc = new Float32Array(Math.max(1, SC.fireflyN) * 3);
    SC.fireflySeed = new Float32Array(Math.max(1, SC.fireflyN));
    const rnd = S.mulberry32(777);
    for (let i = 0; i < SC.fireflyN; i++) {
      fp[i * 3] = (rnd() - 0.5) * 70; fp[i * 3 + 1] = 1.5 + rnd() * 6; fp[i * 3 + 2] = (rnd() - 0.5) * 70;
      SC.fireflySeed[i] = rnd() * Math.PI * 2;
    }
    const fg = new T.BufferGeometry();
    fg.setAttribute('position', new T.BufferAttribute(fp, 3));
    fg.setAttribute('color', new T.BufferAttribute(fc, 3));
    SC.fireflyPts = new T.Points(fg, new T.PointsMaterial({ size: 1.6, map: green, vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
    SC.fireflyPts.frustumCulled = false; SC.fireflyPts.visible = false;
    G.scene.add(SC.fireflyPts);

    SC.snowN = isHeadless() ? 0 : (A.q === 'low' ? 200 : A.q === 'high' ? 900 : 500);
    const sp = new Float32Array(Math.max(1, SC.snowN) * 3);
    for (let i = 0; i < SC.snowN; i++) { sp[i * 3] = (rnd() - 0.5) * 60; sp[i * 3 + 1] = rnd() * 22; sp[i * 3 + 2] = (rnd() - 0.5) * 60; }
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(sp, 3));
    SC.snowMat = new T.PointsMaterial({ color: 0xeef6ff, size: 0.6, map: soft, transparent: true, opacity: 0, depthWrite: false, fog: false });
    SC.snowPts = new T.Points(sg, SC.snowMat); SC.snowPts.frustumCulled = false; SC.snowPts.visible = false;
    G.scene.add(SC.snowPts);
  }

  // ---- 流星群: 1回の出現で3〜6個が少しずつずれて連続して流れる。太さのある帯(カメラのほうを向く板)＋先頭の光の粒 ----
  const MET = SC.met = {
    SEG: 10,                 // 帯の分割数（頂点 SEG*2）
    maxLive: 16,             // 同時に存在できる上限
    swarmMin: 3, swarmMax: 6, gapMin: 0.15, gapMax: 0.5,   // 1群れの個数・個々のずれ（秒）
    intervalMin: 8, intervalMax: 16,                       // 群れと群れの間隔（秒）
    widthNormal: 4.5, widthBright: 7.5,                    // 先頭の帯の幅(m)。距離 600〜900m で見える大きさ
    lenNormal: 110, lenBright: 190, speedNormal: 520, speedBright: 700,
    headSize: 16, headSizeBright: 26,
    palettes: [   // [頭, 中ほど, 尾]  頭は白、尾に向かってオーロラの緑・青・紫と調和する色へ
      [[1, 1, 1], [0.45, 1.0, 0.8], [0.35, 0.25, 0.95]],
      [[1, 1, 1], [0.5, 0.85, 1.0], [0.55, 0.3, 0.95]],
      [[1, 0.98, 0.95], [0.95, 0.65, 1.0], [0.3, 0.35, 1.0]],
      [[1, 1, 0.95], [0.6, 1.0, 0.55], [0.25, 0.55, 0.95]]
    ]
  };
  function meteorTex() { if (SC.metTex === undefined) SC.metTex = glowTex('rgba(255,255,255,1)', 'rgba(190,220,255,0.5)'); return SC.metTex; }

  function makeMeteor(o) {
    const SEG = MET.SEG, n = SEG * 2;
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3), 3));
    const idx = [];
    for (let i = 0; i < SEG - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    const mat = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthTest: false, side: T.DoubleSide, fog: false });
    const mesh = new T.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 5;
    const hg = new T.BufferGeometry(); hg.setAttribute('position', new T.BufferAttribute(new Float32Array(3), 3));
    const hm = new T.PointsMaterial({ color: 0xffffff, size: o.bright ? MET.headSizeBright : MET.headSize, map: meteorTex(), transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthTest: false, fog: false });
    const head = new T.Points(hg, hm); head.frustumCulled = false; head.renderOrder = 6;
    G.scene.add(mesh); G.scene.add(head);
    return { mesh, head };
  }

  function spawnMeteor(o) {   // o: {x,y,z,dx,dy,dz,bright,pal}
    if (SC.meteors.length >= MET.maxLive) return false;
    const parts = makeMeteor(o);
    SC.meteors.push(Object.assign({ life: 0 }, o, parts, {
      speed: o.bright ? MET.speedBright : MET.speedNormal,
      len: o.bright ? MET.lenBright : MET.lenNormal,
      width: o.bright ? MET.widthBright : MET.widthNormal,
      maxLife: o.bright ? 1.5 : 1.1
    }));
    return true;
  }

  // 群れを予約する（放射点があるので、向きはほぼ揃い、始点は空の同じ辺りにばらける）
  function spawnSwarm(origin, n) {
    n = n || (MET.swarmMin + Math.floor(Math.random() * (MET.swarmMax - MET.swarmMin + 1)));
    const az = Math.random() * Math.PI * 2, h = Math.random() * Math.PI * 2;
    const fdx = Math.cos(h) * 0.8, fdz = Math.sin(h) * 0.8, fdy = -0.55;
    const pal = MET.palettes[Math.floor(Math.random() * MET.palettes.length)];
    let t = 0; const made = [];
    for (let i = 0; i < n; i++) {
      t += (i === 0 ? 0 : MET.gapMin + Math.random() * (MET.gapMax - MET.gapMin));
      const a = az + (Math.random() - 0.5) * 0.9, el = (28 + Math.random() * 34) * Math.PI / 180, dist = 600 + Math.random() * 300;
      let dx = fdx + (Math.random() - 0.5) * 0.18, dy = fdy + (Math.random() - 0.5) * 0.1, dz = fdz + (Math.random() - 0.5) * 0.18;
      const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
      const bright = Math.random() < 0.25;
      const j = (Math.random() - 0.5) * 0.12;   // 色味は群れの色を基本に、流星ごとに少しだけずらす
      const pp = pal.map(c => [S.clamp(c[0] + j, 0, 1), S.clamp(c[1] - j * 0.5, 0, 1), S.clamp(c[2] + j * 0.5, 0, 1)]);
      const e = { delay: t, x: origin.x + Math.cos(a) * Math.cos(el) * dist, y: origin.y + Math.sin(el) * dist, z: origin.z + Math.sin(a) * Math.cos(el) * dist, dx, dy, dz, bright, pal: pp };
      SC.pending.push(e); made.push(e);
    }
    return made;
  }

  function disposeMeteor(m) {
    for (const o of [m.mesh, m.head]) { if (!o) continue; if (o.parent) o.parent.remove(o); o.geometry.dispose(); o.material.dispose(); }
  }

  function stepMeteors(dt, cam) {
    for (let i = SC.pending.length - 1; i >= 0; i--) {   // 予約を進める
      const e = SC.pending[i]; e.delay -= dt;
      if (e.delay <= 0) { SC.pending.splice(i, 1); spawnMeteor(e); }
    }
    const SEG = MET.SEG;
    for (let i = SC.meteors.length - 1; i >= 0; i--) {
      const m = SC.meteors[i]; m.life += dt;
      const f = m.life / m.maxLife;
      if (f >= 1) { disposeMeteor(m); SC.meteors.splice(i, 1); continue; }
      m.x += m.dx * m.speed * dt; m.y += m.dy * m.speed * dt; m.z += m.dz * m.speed * dt;
      // カメラのほうを向く幅方向 = 進行方向 × (カメラ→頭)
      const vx = m.x - cam.x, vy = m.y - cam.y, vz = m.z - cam.z;
      let sx = m.dy * vz - m.dz * vy, sy = m.dz * vx - m.dx * vz, sz = m.dx * vy - m.dy * vx;
      const sl = Math.hypot(sx, sy, sz) || 1; sx /= sl; sy /= sl; sz /= sl;
      const env = ss(0, 0.07, f) * (1 - ss(0.5, 1, f));
      const pos = m.mesh.geometry.attributes.position.array, col = m.mesh.geometry.attributes.color.array;
      const pal = m.pal;
      for (let k = 0; k < SEG; k++) {
        const u = k / (SEG - 1);                         // 0=頭 1=尾
        const w = m.width * Math.pow(1 - u, 0.8) * 0.5 + 0.05;
        const px = m.x - m.dx * m.len * u, py = m.y - m.dy * m.len * u, pz = m.z - m.dz * m.len * u;
        pos[k * 6] = px + sx * w; pos[k * 6 + 1] = py + sy * w; pos[k * 6 + 2] = pz + sz * w;
        pos[k * 6 + 3] = px - sx * w; pos[k * 6 + 4] = py - sy * w; pos[k * 6 + 5] = pz - sz * w;
        let c0, c1, q;   // 色: 頭(白) → 中ほど → 尾。加算合成なので暗い=透明
        if (u < 0.35) { c0 = pal[0]; c1 = pal[1]; q = u / 0.35; } else { c0 = pal[1]; c1 = pal[2]; q = (u - 0.35) / 0.65; }
        const br = Math.pow(1 - u, 1.4) * env * (m.bright ? 1.0 : 0.85);
        const r = lerp(c0[0], c1[0], q) * br, g = lerp(c0[1], c1[1], q) * br, b = lerp(c0[2], c1[2], q) * br;
        col[k * 6] = r; col[k * 6 + 1] = g; col[k * 6 + 2] = b; col[k * 6 + 3] = r; col[k * 6 + 4] = g; col[k * 6 + 5] = b;
      }
      m.mesh.geometry.attributes.position.needsUpdate = true; m.mesh.geometry.attributes.color.needsUpdate = true;
      const hp = m.head.geometry.attributes.position.array; hp[0] = m.x; hp[1] = m.y; hp[2] = m.z;
      m.head.geometry.attributes.position.needsUpdate = true;
      m.head.material.opacity = env;
    }
  }


  // ==== v7.18 雲海を抜ける演出 ====
  // 雲の層（高度 cb.lo〜cb.hi）の中では霧が白く濃くなって視界が閉じ、上へ抜けた瞬間に霧が一気に晴れて、
  // 朝焼け・夕焼けの時間帯なら暖かい色が差す（約7秒で元に戻る）。層の上では視界がいつもより少し遠くまで開ける。
  // 値を戻すのは 24_gfx_sky.js が毎フレーム霧と空の色を作り直してくれるので、ここでは「そのフレームの値に軽く乗せる」だけ。
  const CBK = G.sceneryCloudCfg = {
    inFarK: 0.45,      // 雲の中: 霧の far をここまで縮める割合
    inNearK: 0.6,      // 雲の中: 霧の near をここまで縮める割合
    inWhite: 0.5,      // 雲の中: 霧の色を雲の白へ寄せる割合
    burstFar: 0.6,     // 抜けた直後: 霧の far を伸ばす割合（pulse=1 のとき）
    aboveFar: 0.2,     // 層の上: 霧の far を伸ばす割合
    warmHz: 0.4, warmFog: 0.3, warmTop: 0.15,   // 抜けた直後の暖色の強さ（朝夕ほど効く）
    flyMin: 50, flyFull: 150,   // 地上高(m)がこの範囲で、飛行中の演出が 0→1 に効いてくる
    pulseSec: 7,       // 暖色と晴れが引くまでの秒数
    mistN: { low: 120, mid: 260, high: 420 }
  };
  const warmHz = new T.Color(1.0, 0.62, 0.36), warmTop = new T.Color(0.46, 0.30, 0.46), tmpCol = new T.Color();
  function buildMist() {
    if (isHeadless() || typeof document === 'undefined') return;
    const n = CBK.mistN[A.q] || CBK.mistN.mid;
    const pos = new Float32Array(n * 3), rnd = S.mulberry32(9091);
    for (let i = 0; i < n; i++) { pos[i * 3] = (rnd() - 0.5) * 140; pos[i * 3 + 1] = rnd() * 70; pos[i * 3 + 2] = (rnd() - 0.5) * 140; }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    const mat = new T.PointsMaterial({ color: 0xe6edf5, size: 26, map: glowTex('rgba(255,255,255,0.65)', 'rgba(255,255,255,0.2)'), transparent: true, opacity: 0, depthWrite: false, fog: false });
    const pts = new T.Points(geo, mat); pts.frustumCulled = false; pts.visible = false; G.scene.add(pts);
    SC.cb.mist = { pts, mat, n };
  }
  function updateCloudBreak(dt, camPos, isDawn, F, groundY) {
    const cb = SC.cb, alt = camPos.y;
    // 飛行中の演出: 地面から離れているときだけ（雪の高地は地面そのものが 500〜640m にあり、歩いているだけで「雲の中」になってしまうため）
    const fly = ss(CBK.flyMin, CBK.flyFull, alt - groundY);
    cb.fly = fly;
    const inK = F.cloud ? 1 : ss(cb.lo - 20, cb.lo + 20, alt) * (1 - ss(cb.hi - 40, cb.hi + 20, alt)) * fly;
    const aboveK = ss(cb.hi, cb.hi + 90, alt) * fly;
    cb.inK = inK; cb.aboveK = aboveK;
    // 雲の中にいた記憶（約10秒で薄れる）。層の上端を上向きに越えた瞬間に「抜けた」とみなす
    cb.wasIn = Math.max(cb.wasIn - dt / 10, inK);
    const gate = cb.hi - 20;
    if (cb.prevAlt !== null && cb.prevAlt < gate && alt >= gate && cb.wasIn > 0.3 && fly > 0.5) cb.pulse = 1;
    cb.prevAlt = alt;
    if (cb.pulse > 0) cb.pulse = Math.max(0, cb.pulse - dt / CBK.pulseSec);
    const pulse = cb.pulse, fog = G.scene && G.scene.fog;
    if (fog) {
      let far = fog.far * (1 - CBK.inFarK * inK) * (1 + CBK.burstFar * pulse + CBK.aboveFar * aboveK);
      let near = fog.near * (1 - CBK.inNearK * inK);
      fog.far = Math.max(far, 60); fog.near = Math.min(Math.max(near, 1), fog.far * 0.9);
      if (inK > 0.001 && G.cloudMat) fog.color.lerp(tmpCol.copy(G.cloudMat.color), CBK.inWhite * inK);
      const warmK = (0.3 + 0.7 * isDawn) * pulse;
      if (warmK > 0.001) {
        fog.color.lerp(warmHz, CBK.warmFog * warmK);
        G.skyU.horizon.value.lerp(warmHz, CBK.warmHz * warmK);
        G.skyU.top.value.lerp(warmTop, CBK.warmTop * warmK);
      }
    }
    // 雲の中のもや（見た目だけ。ヘッドレスでは作らない）
    if (inK > 0.01 && !cb.mist && !isHeadless()) buildMist();
    const m = cb.mist;
    if (m) {
      m.pts.visible = inK > 0.01;
      if (m.pts.visible) {
        m.mat.opacity = inK * 0.45;
        m.pts.position.set(camPos.x, camPos.y - 35, camPos.z);
        const p = m.pts.geometry.attributes.position.array;
        for (let i = 0; i < m.n; i++) { p[i * 3 + 2] += dt * 32; if (p[i * 3 + 2] > 70) p[i * 3 + 2] = -70; }
        m.pts.geometry.attributes.position.needsUpdate = true;
      }
    }
    // 66. 雲海ダイブ＆雲切りエフェクト（雲層突入・突破時に船首/翼の周りを白い雲の渦が抜ける）
    const rt = S.game && S.game.rt;
    const spd = rt ? Math.max(Math.abs(rt.speed || 0), Math.abs(rt.dgSpeed || 0)) : 0;
    const vortexShow = !isHeadless() && (inK > 0.05 || pulse > 0.08) && spd > 8 && fly > 0.25;
    if (vortexShow && !cb.vortex) {
      const vn = 90, vp = new Float32Array(vn * 3), va = new Float32Array(vn);
      for (let i = 0; i < vn; i++) {
        va[i] = i * 2.39996;
        const r = 4.5 + (i % 7) * 1.1;
        vp[i * 3] = Math.cos(va[i]) * r; vp[i * 3 + 1] = Math.sin(va[i]) * r * 0.55; vp[i * 3 + 2] = (i / vn) * 48 - 32;
      }
      const vg = new T.BufferGeometry(); vg.setAttribute('position', new T.BufferAttribute(vp, 3));
      const vm = new T.PointsMaterial({ color: 0xf6f9fc, size: 6.5, map: glowTex('rgba(255,255,255,0.75)', 'rgba(255,255,255,0.12)'), transparent: true, opacity: 0, depthWrite: false, fog: false });
      const vpts = new T.Points(vg, vm); vpts.frustumCulled = false; vpts.visible = false; G.scene.add(vpts);
      cb.vortex = { pts: vpts, mat: vm, n: vn, ang: va };
    }
    const vx = cb.vortex;
    if (vx) {
      vx.pts.visible = vortexShow;
      if (vortexShow) {
        vx.mat.opacity = Math.min(0.65, (inK * 0.45 + pulse * 0.55) * Math.min(1, spd / 24));
        vx.pts.position.copy(camPos);
        if (G.camera) vx.pts.rotation.y = G.camera.rotation.y;
        const p = vx.pts.geometry.attributes.position.array;
        const streamSpd = Math.max(20, spd * 1.6);
        for (let i = 0; i < vx.n; i++) {
          vx.ang[i] += dt * (2.6 + (i % 3) * 0.6);
          const r = 4.5 + (i % 7) * 1.2 + Math.sin(vx.ang[i] * 0.5) * 0.8;
          p[i * 3] = Math.cos(vx.ang[i]) * r;
          p[i * 3 + 1] = Math.sin(vx.ang[i]) * r * 0.55;
          p[i * 3 + 2] += dt * streamSpd;
          if (p[i * 3 + 2] > 16) p[i * 3 + 2] = -32;
        }
        vx.pts.geometry.attributes.position.needsUpdate = true;
      }
    }
  }
  // 水没した街で月光の道を強く（ほかの地域では控えめ）。水のシェーダー側の moonRoad（24_gfx_sky.js）を滑らかに動かす
  function updateMoonRoad(dt, regionId, F) {
    const wu = A.waterU; if (!wu || !wu.moonRoad) return;
    const target = (F.moonroad || regionId === 'drowned') ? 1 : 0.45;
    wu.moonRoad.value += (target - wu.moonRoad.value) * Math.min(1, dt * 1.5 + (dt === 0 ? 0 : 0.0));
  }
  G.sceneryCloudBreakNow = function () { SC.cb.pulse = 1; };   // 開発者ツール: 抜けた瞬間をすぐ見る

  // dt, camPos, region(id), weather(id), sunY, groundY
  G.updateScenery = function (dt, camPos, regionId, weatherId, sunY, groundY) {
    if (!SC.on) return;
    if (!SC.built) build();
    if (!A.skyMat._scPatched) { patchSkyFrag(); A.skyMat._scPatched = true; }
    const t = A.t;
    const dayness = ss(-0.14, 0.08, sunY);
    const isNight = 1 - ss(-0.05, 0.18, sunY);
    const isDawn = Math.exp(-Math.pow((sunY - 0.03) * 7.5, 2));

    // 1. 虹・二重虹（雨→晴れ/曇りの後、90秒、または節目）
    if (SC.prevWeather === 'rain' && (weatherId === 'clear' || weatherId === 'cloudy')) SC.rainbowT = 90;
    SC.prevWeather = weatherId;
    if (SC.rainbowT > 0) SC.rainbowT = Math.max(0, SC.rainbowT - dt);
    if (SC.doubleBowT > 0) SC.doubleBowT = Math.max(0, SC.doubleBowT - dt);
    const F = SC.force;
    const rainbowVal = F.rainbow || F.doublebow ? 1 : (SC.rainbowT > 0 ? Math.min(1, SC.rainbowT / 15) * ss(0, 6, 90 - SC.rainbowT) : 0);
    const doubleBowVal = F.doublebow ? 1 : (SC.doubleBowT > 0 ? Math.min(1, SC.doubleBowT / 15) * ss(0, 6, 90 - SC.doubleBowT) : 0);

    // 2. オーロラ（雪・最果て・高度520m超の晴れた夜）
    const auroraRegion = (regionId === 'snow' || regionId === 'far' || camPos.y > 520) ? 1 : 0;
    const auroraVal = F.aurora ? 1 : auroraRegion * isNight * (weatherId === 'clear' || weatherId === 'cloudy' ? 1 : 0.25);

    // 3. 灰の海の朝焼け ・ 太陽柱（サンピラー）
    const ashDawnVal = F.ashdawn ? 1 : (regionId === 'ash' ? isDawn : 0);
    const sunPillarVal = F.sunpillar ? 1 : ((weatherId === 'clear' || weatherId === 'cloudy') ? isDawn : 0);

    const U = G.skyU;
    if (U.uRainbow) U.uRainbow.value = rainbowVal;
    if (U.uDoubleBow) U.uDoubleBow.value = doubleBowVal;
    if (U.uAurora) U.uAurora.value = auroraVal;
    if (U.uAshDawn) U.uAshDawn.value = ashDawnVal;
    if (U.uSunPillar) U.uSunPillar.value = sunPillarVal;

    // 4. 流星群
    if (!isHeadless()) {
      if (auroraVal > 0.35) {
        SC.meteorT -= dt;
        if (SC.meteorT <= 0) { spawnSwarm(camPos); SC.meteorT = MET.intervalMin + Math.random() * (MET.intervalMax - MET.intervalMin); }
      }
      stepMeteors(dt, camPos);
    }

    // 5. 毒の湿地のホタル
    const showFF = F.firefly || (regionId === 'marsh' && isNight > 0.1);
    if (SC.fireflyPts) {
      SC.fireflyPts.visible = showFF && SC.fireflyN > 0;
      if (SC.fireflyPts.visible) {
        SC.fireflyPts.position.set(camPos.x, Math.max(groundY, S.WATER), camPos.z);
        const p = SC.fireflyPts.geometry.attributes.position.array, c = SC.fireflyPts.geometry.attributes.color.array;
        for (let i = 0; i < SC.fireflyN; i++) {
          const seed = SC.fireflySeed[i];
          p[i * 3] += Math.sin(t * 0.7 + seed) * dt * 2.0;
          p[i * 3 + 1] += Math.cos(t * 0.9 + seed * 1.3) * dt * 1.0;
          p[i * 3 + 2] += Math.cos(t * 0.6 + seed) * dt * 2.0;
          if (p[i * 3] > 35) p[i * 3] = -35; if (p[i * 3] < -35) p[i * 3] = 35;
          if (p[i * 3 + 2] > 35) p[i * 3 + 2] = -35; if (p[i * 3 + 2] < -35) p[i * 3 + 2] = 35;
          if (p[i * 3 + 1] < 1) p[i * 3 + 1] = 7; if (p[i * 3 + 1] > 8) p[i * 3 + 1] = 1.5;
          const blink = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.8 + seed * 3.0), 3.0);
          const amp = (F.firefly ? 1 : isNight) * blink;
          c[i * 3] = 0.72 * amp; c[i * 3 + 1] = 1.0 * amp; c[i * 3 + 2] = 0.28 * amp;
        }
        SC.fireflyPts.geometry.attributes.position.needsUpdate = true;
        SC.fireflyPts.geometry.attributes.color.needsUpdate = true;
      }
    }

    // 6. 雪の高地の地吹雪／朝のダイヤモンドダスト
    const isBlizzard = F.snow || (regionId === 'snow' && weatherId === 'snow' && (camPos.y - groundY) < 90);
    const isDust = !isBlizzard && (F.dust || (regionId === 'snow' && weatherId === 'clear' && isDawn > 0.25));
    if (SC.snowPts) {
      SC.snowPts.visible = (isBlizzard || isDust) && SC.snowN > 0;
      if (SC.snowPts.visible) {
        SC.snowPts.position.set(camPos.x, Math.max(groundY, 0), camPos.z);
        const sp = SC.snowPts.geometry.attributes.position.array;
        if (isBlizzard) {
          SC.snowMat.color.setHex(0xeef6ff); SC.snowMat.size = 0.65; SC.snowMat.opacity = 0.75;
          for (let i = 0; i < SC.snowN; i++) {
            sp[i * 3] += dt * 22; sp[i * 3 + 1] -= dt * 5; sp[i * 3 + 2] += dt * 5;
            if (sp[i * 3] > 32) sp[i * 3] = -32; if (sp[i * 3 + 1] < 1) sp[i * 3 + 1] = 15 + Math.random() * 7; if (sp[i * 3 + 2] > 32) sp[i * 3 + 2] = -32;
          }
        } else {
          SC.snowMat.color.setHex(0xfff5d6); SC.snowMat.size = 0.75; SC.snowMat.opacity = (0.4 + 0.35 * Math.sin(t * 7.0)) * (F.dust ? 1 : isDawn);
          for (let i = 0; i < SC.snowN; i++) {
            sp[i * 3] += Math.sin(t + i) * dt * 0.9; sp[i * 3 + 1] -= dt * 1.6;
            if (sp[i * 3 + 1] < 1) sp[i * 3 + 1] = 22;
          }
        }
        SC.snowPts.geometry.attributes.position.needsUpdate = true;
      }
    }

    // 7. 雲海を抜ける演出（v7.18）・8. 月光の道（v7.18）
    updateCloudBreak(dt, camPos, isDawn, F, groundY);
    updateMoonRoad(dt, regionId, F);
    // 9. 緑が戻る世界（38: 調査進捗に応じて錆びた平原に草花と蝶） ・ 10. 星図コンパス導き星（104）
    if (!isHeadless()) {
      updateGreenery(dt, t, camPos, regionId, isNight, groundY, F);
      updateGuideStar(t, camPos, isNight, F);
    }
  };

  function updateGreenery(dt, t, camPos, regionId, isNight, groundY, F) {
    const st = S.state;
    const svN = st && st.surveyed ? Object.keys(st.surveyed).length : 0;
    const nearGround = Math.abs(camPos.y - groundY) < 70;
    const active = nearGround && (F.greenery || (regionId === 'plains' && isNight < 0.5 && svN >= 1));
    const ratio = F.greenery ? 1 : Math.min(1, svN / 6);
    if (active && !SC.greenGrp) {
      const rnd = S.mulberry32(3801);
      const FN = 90, fp = new Float32Array(FN * 3), fc = new Float32Array(FN * 3), fdx = new Float32Array(FN), fdz = new Float32Array(FN);
      const cols = [[0.45, 0.78, 0.34], [0.95, 0.85, 0.35], [0.92, 0.56, 0.70], [0.55, 0.84, 0.42]];
      for (let i = 0; i < FN; i++) {
        fdx[i] = (rnd() - 0.5) * 66; fdz[i] = (rnd() - 0.5) * 66;
        fp[i * 3] = fdx[i]; fp[i * 3 + 1] = groundY + 0.35; fp[i * 3 + 2] = fdz[i];
        const c = cols[i % cols.length]; fc[i * 3] = c[0]; fc[i * 3 + 1] = c[1]; fc[i * 3 + 2] = c[2];
      }
      const fg = new T.BufferGeometry(); fg.setAttribute('position', new T.BufferAttribute(fp, 3)); fg.setAttribute('color', new T.BufferAttribute(fc, 3));
      const fpts = new T.Points(fg, new T.PointsMaterial({ size: 0.9, map: glowTex('rgba(255,255,255,0.95)', 'rgba(180,235,140,0.4)'), vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false }));
      fpts.frustumCulled = false;

      const BN = 64, bp = new Float32Array(BN * 3), bc = new Float32Array(BN * 3), bseed = new Float32Array(BN);
      const bcols = [[1.0, 0.96, 0.65], [0.75, 0.92, 1.0], [1.0, 0.78, 0.88]];
      for (let i = 0; i < BN; i++) {
        bp[i * 3] = (rnd() - 0.5) * 56; bp[i * 3 + 1] = 1.2 + rnd() * 3.5; bp[i * 3 + 2] = (rnd() - 0.5) * 56;
        bseed[i] = rnd() * 6.28;
        const c = bcols[i % bcols.length]; bc[i * 3] = c[0]; bc[i * 3 + 1] = c[1]; bc[i * 3 + 2] = c[2];
      }
      const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.BufferAttribute(bp, 3)); bg.setAttribute('color', new T.BufferAttribute(bc, 3));
      const bpts = new T.Points(bg, new T.PointsMaterial({ size: 0.75, map: glowTex('rgba(255,255,255,1)', 'rgba(255,255,220,0.35)'), vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false }));
      bpts.frustumCulled = false;

      const grp = new T.Group(); grp.add(fpts, bpts); G.scene.add(grp);
      SC.greenGrp = { grp, fpts, fdx, fdz, fn: FN, bpts, bseed, bn: BN, cx: -1e9, cz: -1e9 };
    }
    const gg = SC.greenGrp;
    if (!gg) return;
    gg.grp.visible = !!(active && ratio > 0);
    if (!gg.grp.visible) return;
    const fCount = Math.max(8, Math.floor(gg.fn * ratio));
    const bCount = Math.max(4, Math.floor(gg.bn * ratio));
    gg.fpts.geometry.setDrawRange(0, fCount);
    gg.bpts.geometry.setDrawRange(0, bCount);
    if (Math.hypot(camPos.x - gg.cx, camPos.z - gg.cz) > 12) {
      gg.cx = camPos.x; gg.cz = camPos.z;
      const fp = gg.fpts.geometry.attributes.position.array;
      for (let i = 0; i < gg.fn; i++) {
        const wx = camPos.x + gg.fdx[i], wz = camPos.z + gg.fdz[i];
        const gy = S.groundAt ? S.groundAt(wx, wz) : groundY;
        fp[i * 3] = wx; fp[i * 3 + 1] = gy >= S.WATER ? gy + 0.32 : -999; fp[i * 3 + 2] = wz;
      }
      gg.fpts.geometry.attributes.position.needsUpdate = true;
    }
    gg.bpts.position.set(camPos.x, Math.max(groundY, S.WATER), camPos.z);
    const bp = gg.bpts.geometry.attributes.position.array;
    for (let i = 0; i < bCount; i++) {
      const s = gg.bseed[i];
      bp[i * 3] += Math.sin(t * 2.2 + s) * dt * 2.4;
      bp[i * 3 + 1] += Math.cos(t * 3.8 + s * 1.7) * dt * 1.2;
      bp[i * 3 + 2] += Math.cos(t * 2.0 + s) * dt * 2.4;
      if (bp[i * 3] > 28) bp[i * 3] = -28; if (bp[i * 3] < -28) bp[i * 3] = 28;
      if (bp[i * 3 + 2] > 28) bp[i * 3 + 2] = -28; if (bp[i * 3 + 2] < -28) bp[i * 3 + 2] = 28;
      if (bp[i * 3 + 1] < 0.8) bp[i * 3 + 1] = 4.5; if (bp[i * 3 + 1] > 5.2) bp[i * 3 + 1] = 1.0;
    }
    gg.bpts.geometry.attributes.position.needsUpdate = true;
  }

  function updateGuideStar(t, camPos, isNight, F) {
    const st = S.state;
    const tgt = S.starChartTarget ? S.starChartTarget(st) : null;
    const show = !!(F.guidestar || (tgt && isNight > 0.35));
    if (show && !SC.guideStar) {
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(3), 3));
      const mat = new T.PointsMaterial({ color: 0xaee8ff, size: 42, map: glowTex('rgba(255,255,255,1)', 'rgba(120,210,255,0.45)'), transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthTest: false, fog: false });
      const pts = new T.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 7;
      G.scene.add(pts); SC.guideStar = pts;
    }
    const gs = SC.guideStar;
    if (!gs) return;
    gs.visible = show;
    if (!show) return;
    const pos = tgt || { x: 0, z: 11500 };
    const dx = pos.x - camPos.x, dz = pos.z - camPos.z, dl = Math.hypot(dx, dz) || 1;
    const R = 820;
    const p = gs.geometry.attributes.position.array;
    p[0] = camPos.x + (dx / dl) * R; p[1] = camPos.y + R * 0.38; p[2] = camPos.z + (dz / dl) * R;
    gs.geometry.attributes.position.needsUpdate = true;
    gs.material.opacity = (F.guidestar ? 1 : isNight) * (0.78 + 0.22 * Math.sin(t * 2.8));
  }

  G.sceneryMilestoneFX = function (night) {
    if (night) { if (!isHeadless() && G.camera) spawnSwarm(G.camera.position, 12); }
    else { SC.rainbowT = 90; SC.doubleBowT = 90; }
  };
  G.sceneryMeteorNow = function () { if (isHeadless()) return 0; return spawnSwarm(G.camera.position).length; };   // 開発者ツール: 1群れをすぐ流す
  G.sceneryCleanup = function () {   // 後始末（テストでも使う）
    for (const m of SC.meteors) disposeMeteor(m);
    SC.meteors = []; SC.pending = [];
    const mi = SC.cb.mist;   // 雲の中のもや（また雲に入ったら作り直す）
    if (mi) { if (mi.pts.parent) mi.pts.parent.remove(mi.pts); mi.pts.geometry.dispose(); if (mi.mat.map) mi.mat.map.dispose(); mi.mat.dispose(); SC.cb.mist = null; }
    const vx = SC.cb.vortex;
    if (vx) { if (vx.pts.parent) vx.pts.parent.remove(vx.pts); vx.pts.geometry.dispose(); if (vx.mat.map) vx.mat.map.dispose(); vx.mat.dispose(); SC.cb.vortex = null; }
    if (SC.greenGrp) {
      for (const pts of [SC.greenGrp.fpts, SC.greenGrp.bpts]) { pts.geometry.dispose(); if (pts.material.map) pts.material.map.dispose(); pts.material.dispose(); }
      if (SC.greenGrp.grp.parent) SC.greenGrp.grp.parent.remove(SC.greenGrp.grp);
      SC.greenGrp = null;
    }
    if (SC.guideStar) {
      if (SC.guideStar.parent) SC.guideStar.parent.remove(SC.guideStar);
      SC.guideStar.geometry.dispose(); if (SC.guideStar.material.map) SC.guideStar.material.map.dispose(); SC.guideStar.material.dispose();
      SC.guideStar = null;
    }
  };
})(SKY);

/* ==== 27_gfx_old_capital.js ====
 * 灰の海の底に沈む「旧王都」（ゴシック大聖堂と68.5m尖塔・大時計台廃墟・列柱参道・城下町・外周城壁）
 * 1 unit = 1 m。灰の海中央 (0, 7400) に配置し、近接時のみメッシュを遅延生成・表示して軽快な動作を保つ。
 */
(function (S) {
  'use strict';

  const CX = 0;
  const CZ = 7400;
  const RADIUS = 235;

  const CATHEDRAL_SPECS = {
    centerX: 0,
    centerZ: -16,
    plateauBaseY: 4.8,
    westTowerLeftHeight: 37.5,
    westTowerRightHeight: 28.0,
    centralSpireHeight: 68.5
  };

  const CLOCKTOWER_SPECS = {
    x: 29,
    z: 66,
    height: 32.5,
    tiltX: 0.045,
    tiltZ: -0.068,
    yaw: -0.34,
    dialCenterY: 22.8,
    dialRadius: 3.1
  };

  const CAPITAL_WORLD_SPECS = {
    curtainWallRadius: 186,
    curtainWallHeight: 15.5,
    watchtowerRadius: 187.5,
    nobleRingInner: 44,
    nobleRingOuter: 86,
    lowerTownInner: 86,
    lowerTownOuter: 170
  };

  const MARKET_PLAZAS = [
    { x: -64, z: 62, radius: 13 },
    { x: 68, z: 74, radius: 12 }
  ];

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  function seededRandom(seed) {
    let s = seed | 0 || 1;
    return function () {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2D(x, z) {
    const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
    return h - Math.floor(h);
  }

  function valueNoise2D(x, z) {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = x - ix, fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx);
    const uz = fz * fz * (3 - 2 * fz);
    const a = hash2D(ix, iz), b = hash2D(ix + 1, iz);
    const c = hash2D(ix, iz + 1), d = hash2D(ix + 1, iz + 1);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  }

  function fbm2D(x, z) {
    let total = 0, amp = 0.5, freq = 1;
    for (let i = 0; i < 4; i++) {
      total += valueNoise2D(x * freq, z * freq) * amp;
      freq *= 2.02;
      amp *= 0.5;
    }
    return total;
  }

  // ---- 旧王都ローカル地形高度（origin = CX, CZ） ----
  function groundHeightAt(x, z) {
    const dCat = Math.hypot(x - CATHEDRAL_SPECS.centerX, z - CATHEDRAL_SPECS.centerZ);
    const plateauMask = Math.max(0, Math.min(1, 1 - (dCat - 27) / 19));
    const smoothPlateau = plateauMask * plateauMask * (3 - 2 * plateauMask);
    const nobleSlope = Math.max(0, 1 - Math.max(0, dCat - 36) / 60) * 1.15;

    const aveWidth = 14 + Math.max(0, z) * 0.04;
    const aveMask =
      z > 4 && z < 210
        ? Math.exp(-Math.pow(x / aveWidth, 2)) * (1 - Math.max(0, z - 195) / 25)
        : 0;

    const duneWave =
      Math.sin(x * 0.042 + z * 0.031) * 1.15 +
      Math.cos(z * 0.058 - x * 0.025) * 0.85 +
      (fbm2D(x * 0.024 + 14.2, z * 0.024 - 8.7) - 0.5) * 3.1;

    const microRipple = Math.sin(x * 0.42 + Math.sin(z * 0.16) * 2.4) * 0.12;
    const dWall = Math.abs(Math.hypot(x, z - 8) - CAPITAL_WORLD_SPECS.curtainWallRadius);
    const wallDrift = Math.exp(-Math.pow(dWall / 12, 2)) * 1.35;

    const baseAsh = duneWave * (1 - 0.72 * aveMask) + microRipple + wallDrift;
    return baseAsh * (1 - smoothPlateau) + CATHEDRAL_SPECS.plateauBaseY * smoothPlateau + nobleSlope;
  }

  function baseY() {
    const centerGround = typeof S.groundAt === 'function' ? S.groundAt(CX, CZ) : 7.7;
    return Math.max(12.6, centerGround + 4.0);
  }

  function localGroundY(lx, lz) {
    let h = groundHeightAt(lx, lz);
    // 大聖堂アクロポリスの基壇と正面大階段も歩行・着陸面として扱う
    const dz = lz - CATHEDRAL_SPECS.centerZ;
    const ax = Math.abs(lx);
    if (ax <= 14.5 && Math.abs(dz) <= 24.5) {
      h = Math.max(h, CATHEDRAL_SPECS.plateauBaseY + 3.4);
    } else if (ax <= 13.5 && dz > 23.5 && dz <= 39.5) {
      const t = clamp((39.5 - dz) / 16.0, 0, 1);
      h = Math.max(h, groundHeightAt(lx, lz) * (1 - t) + (CATHEDRAL_SPECS.plateauBaseY + 3.15) * t);
    }
    return h;
  }

  function surfaceYAt(wx, wz, maxY) {
    const lx = wx - CX, lz = wz - CZ;
    const r = Math.hypot(lx, lz);
    if (r > RADIUS) return null;
    const by = baseY();
    const localY = localGroundY(lx, lz);
    const gameFloor = typeof S.groundAt === 'function' ? S.groundAt(wx, wz) : by;
    // 外縁部 r=188..RADIUS は周囲の灰の海地形へ滑らかに繋ぐ
    let worldY;
    if (r <= 188) {
      worldY = Math.max(by + localY, gameFloor);
    } else {
      const t = clamp((r - 188) / (RADIUS - 188), 0, 1);
      const blend = t * t * (3 - 2 * t);
      worldY = (by + localY) * (1 - blend) + gameFloor * blend;
    }
    if (maxY !== undefined && maxY !== null && worldY > maxY) return null;
    return worldY;
  }

  function isInside(wx, wz) {
    return Math.hypot(wx - CX, wz - CZ) <= RADIUS;
  }

  function warpTarget() {
    return { x: CX, y: baseY() + 26, z: CZ + 148, yaw: 0 };
  }

  // ---- レイアウト定義 ----
  function getColonnadeLayout() {
    const specs = [];
    const pairs = 8;
    const startZ = 22;
    const zStep = 10.6;
    const brokenMatrix = {
      '0:-1': 11.4, '0:1': 11.4,
      '1:-1': 11.2, '1:1': 7.8,
      '2:-1': 8.2,  '2:1': 11.2,
      '3:-1': 11.0, '3:1': 4.4,
      '4:-1': 5.1,  '4:1': 11.0,
      '5:-1': 11.0, '5:1': 10.8,
      '6:-1': 3.2,  '6:1': 7.6,
      '7:-1': 9.4,  '7:1': 3.8
    };
    const tiltMatrix = {
      '1:1': [0.05, 0.08], '2:-1': [-0.04, 0.06], '3:1': [0.12, -0.09],
      '4:-1': [-0.08, -0.05], '6:-1': [0.14, 0.11], '7:1': [-0.1, 0.07]
    };

    for (let i = 0; i < pairs; i++) {
      for (const side of [-1, 1]) {
        const key = i + ':' + side;
        const x = side * 9.8;
        const z = startZ + i * zStep;
        const gy = groundHeightAt(x, z);
        const h = brokenMatrix[key] != null ? brokenMatrix[key] : 11.0;
        const isIntact = h >= 10.6;
        const tilts = tiltMatrix[key] || [0, 0];

        let hasNextLintel = false;
        if (isIntact && i < pairs - 1) {
          const nk = (i + 1) + ':' + side;
          const nextH = brokenMatrix[nk] != null ? brokenMatrix[nk] : 11.0;
          if (nextH >= 10.6 && !(i === 1 && side === 1)) hasNextLintel = true;
        }

        let fallenDrum;
        if (i === 3 && side === 1) {
          fallenDrum = { x: x - 2.6, z: z + 2.4, length: 4.1, radius: 0.92, yaw: 0.72, pitch: 0.18, burialDepth: 0.52 };
        } else if (i === 4 && side === -1) {
          fallenDrum = { x: x + 2.9, z: z - 1.5, length: 3.6, radius: 0.92, yaw: -0.58, pitch: 0.12, burialDepth: 0.45 };
        } else if (i === 6 && side === -1) {
          fallenDrum = { x: x + 2.2, z: z + 3.0, length: 4.5, radius: 0.92, yaw: 1.05, pitch: -0.14, burialDepth: 0.6 };
        }

        specs.push({
          side: side, pairIndex: i, x: x, z: z, groundY: gy, height: h,
          radius: 0.95, isIntact: isIntact, tiltX: tilts[0], tiltZ: tilts[1],
          hasNextLintel: hasNextLintel, fallenDrum: fallenDrum
        });
      }
    }
    return specs;
  }

  function isInExclusionZone(x, z, padRadius) {
    if (Math.hypot(x, z + 16) < 42 + padRadius) return true;
    if (z > 8 && z < 200 && Math.abs(x) < 17.5 + padRadius) return true;
    if (Math.hypot(x - CLOCKTOWER_SPECS.x, z - CLOCKTOWER_SPECS.z) < 20 + padRadius) return true;
    for (const pl of MARKET_PLAZAS) {
      if (Math.hypot(x - pl.x, z - pl.z) < pl.radius + padRadius) return true;
    }
    const distFromCore = Math.hypot(x, z - 8);
    if (distFromCore > 46 && distFromCore < 176) {
      if (Math.abs(z - 12) < 6.5 + padRadius * 0.5) return true;
      const angle = Math.atan2(z - 8, x);
      const axes = [-Math.PI * 0.72, -Math.PI * 0.28, Math.PI * 0.24, Math.PI * 0.76];
      for (const axis of axes) {
        let diff = Math.abs(angle - axis);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        if (diff * distFromCore < 6.0 + padRadius * 0.45) return true;
      }
    }
    if (distFromCore > CAPITAL_WORLD_SPECS.curtainWallRadius - 11 - padRadius) return true;
    return false;
  }

  let cachedLayout = null;
  function getRoyalCapitalLayout() {
    if (cachedLayout) return cachedLayout;
    const rand = seededRandom(773109);
    const buildings = [];
    const placedFootprints = [];

    function overlapsExisting(x, z, r) {
      for (const pf of placedFootprints) {
        if (Math.hypot(x - pf.x, z - pf.z) < r + pf.r + 1.2) return true;
      }
      return false;
    }

    function createHouseSpec(x, z, yaw, district, forceRuin) {
      const isNoble = district === 'noble';
      const width = isNoble ? 10.5 + rand() * 5.2 : 6.4 + rand() * 3.8;
      const depth = isNoble ? 9.2 + rand() * 4.4 : 6.8 + rand() * 3.8;
      const wallHeight = isNoble ? 10.5 + rand() * 5.5 : 6.8 + rand() * 4.4;
      const roofHeight = isNoble ? 5.6 + rand() * 2.8 : 4.4 + rand() * 2.6;
      const gy = groundHeightAt(x, z);

      let ruinState = 'intact';
      const rPick = rand();
      if (forceRuin === 'collapsed-roof' || rPick < 0.27) ruinState = 'collapsed-roof';
      else if (rPick < 0.52) ruinState = 'broken-gable';
      else if (rPick < 0.76) ruinState = 'half-buried';

      let tiltX = (rand() - 0.5) * 0.04;
      let tiltZ = (rand() - 0.5) * 0.04;
      let burialDepth = 0.6 + rand() * 0.8;
      if (ruinState === 'half-buried') {
        burialDepth = 2.0 + rand() * 2.1;
        tiltX = (rand() - 0.5) * 0.14;
        tiltZ = (rand() - 0.5) * 0.14;
      }

      const dormers = isNoble ? (rand() > 0.25 ? 2 : 1) : (rand() > 0.45 ? 1 : 0);
      return {
        x: x, z: z, groundY: gy, width: width, depth: depth,
        wallHeight: wallHeight, roofHeight: roofHeight, yaw: yaw,
        tiltX: tiltX, tiltZ: tiltZ, burialDepth: burialDepth,
        district: district, ruinState: ruinState,
        collapsedWallRatios: [0.42 + rand() * 0.48, 0.52 + rand() * 0.44, 0.36 + rand() * 0.52, 0.48 + rand() * 0.48],
        hasDormers: ruinState === 'collapsed-roof' ? 0 : dormers,
        hasChimney: rand() > (isNoble ? 0.28 : 0.45),
        chimneySide: rand() > 0.5 ? 1 : -1,
        hasTurret: isNoble && rand() > 0.38,
        hasQuoins: isNoble || rand() > 0.25,
        hasDoorway: ruinState !== 'half-buried' || rand() > 0.4,
        stoneTone: 0.78 + rand() * 0.28,
        roofTone: 0.76 + rand() * 0.26
      };
    }

    // 1. Tier 2 貴族街（大聖堂周囲のリング）
    const nobleRingRadii = [53, 71];
    for (const radius of nobleRingRadii) {
      const count = radius === 53 ? 14 : 20;
      for (let i = 0; i < count; i++) {
        const theta = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.12;
        const r = radius + (rand() - 0.5) * 5.0;
        const x = Math.cos(theta) * r;
        const z = Math.sin(theta) * r - 4;
        const pad = 9.0;
        if (isInExclusionZone(x, z, pad) || overlapsExisting(x, z, pad)) continue;
        const yaw = Math.atan2(-x, -z - 4) + (rand() - 0.5) * 0.32;
        buildings.push(createHouseSpec(x, z, yaw, 'noble'));
        placedFootprints.push({ x: x, z: z, r: pad });
      }
    }

    // 2. 参道沿いのタウンハウス
    for (const side of [-1, 1]) {
      for (let z = 32; z <= 162; z += 14.5) {
        const x = side * (22.8 + (rand() - 0.5) * 2.2);
        const pad = 6.2;
        if (isInExclusionZone(x, z, pad) || overlapsExisting(x, z, pad)) continue;
        const yaw = side === -1 ? Math.PI / 2 : -Math.PI / 2;
        buildings.push(createHouseSpec(x, z, yaw + (rand() - 0.5) * 0.14, z < 84 ? 'noble' : 'lower'));
        placedFootprints.push({ x: x, z: z, r: pad });
      }
    }

    // 3. Tier 3 同心リング状の下町
    const lowerRings = [88, 102, 117, 132, 148, 163];
    for (const baseR of lowerRings) {
      const circumference = Math.PI * 2 * baseR;
      const targetCount = Math.floor(circumference / 13.4);
      for (let i = 0; i < targetCount; i++) {
        const theta = (i / targetCount) * Math.PI * 2 + (rand() - 0.5) * 0.08;
        const r = baseR + (rand() - 0.5) * 5.8;
        const x = Math.cos(theta) * r;
        const z = Math.sin(theta) * r + 8;
        const pad = 5.4;
        if (isInExclusionZone(x, z, pad) || overlapsExisting(x, z, pad)) continue;
        const yaw = Math.atan2(-x, -(z - 8)) + (rand() > 0.35 ? 0 : Math.PI / 2) + (rand() - 0.5) * 0.25;
        buildings.push(createHouseSpec(x, z, yaw, 'lower'));
        placedFootprints.push({ x: x, z: z, r: pad });
      }
    }

    // 4. 密な路地補填
    for (let attempt = 0; attempt < 320; attempt++) {
      const angle = rand() * Math.PI * 2;
      const r = 84 + rand() * 86;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r + 8;
      const pad = 4.9;
      if (isInExclusionZone(x, z, pad) || overlapsExisting(x, z, pad)) continue;
      const yaw = Math.atan2(-x, -(z - 8)) + (rand() - 0.5) * 0.65;
      buildings.push(createHouseSpec(x, z, yaw, 'lower'));
      placedFootprints.push({ x: x, z: z, r: pad });
    }

    // 5. Tier 4 外周城壁＆見張り塔
    const wallSegments = [];
    const watchtowers = [];
    const wallSegCount = 24;
    const wallR = CAPITAL_WORLD_SPECS.curtainWallRadius;

    for (let i = 0; i < wallSegCount; i++) {
      const a0 = (i / wallSegCount) * Math.PI * 2;
      const a1 = ((i + 1) / wallSegCount) * Math.PI * 2;
      const midA = (a0 + a1) * 0.5;
      const mx = Math.cos(midA) * wallR;
      const mz = Math.sin(midA) * wallR;
      if (mz > 175 && Math.abs(mx) < 26) continue;

      const x0 = Math.cos(a0) * wallR, z0 = Math.sin(a0) * wallR;
      const x1 = Math.cos(a1) * wallR, z1 = Math.sin(a1) * wallR;
      const length = Math.hypot(x1 - x0, z1 - z0) + 1.8;
      const yaw = Math.atan2(x1 - x0, z1 - z0);
      const gy = groundHeightAt(mx, mz);
      const isGateApproach = mz > 135 && Math.abs(mx) < 88;
      const breacherRoll = rand();
      const breached = isGateApproach
        ? breacherRoll < 0.25
        : (breacherRoll < 0.16 || (mx < -110 && mz < -60 && breacherRoll < 0.4));
      const hScale = breached ? 0.42 + rand() * 0.26 : 0.9 + rand() * 0.14;

      wallSegments.push({
        x: mx, z: mz, groundY: gy, yaw: yaw, length: length,
        height: CAPITAL_WORLD_SPECS.curtainWallHeight * hScale,
        breached: breached, hasWalkway: !breached && rand() > 0.2
      });
    }

    const towerCount = 12;
    for (let i = 0; i < towerCount; i++) {
      const ang = (i / towerCount) * Math.PI * 2 + Math.PI / 12;
      const tx = Math.cos(ang) * CAPITAL_WORLD_SPECS.watchtowerRadius;
      const tz = Math.sin(ang) * CAPITAL_WORLD_SPECS.watchtowerRadius;
      if (tz > 172 && Math.abs(tx) < 24) continue;
      watchtowers.push({
        x: tx, z: tz, groundY: groundHeightAt(tx, tz), yaw: -ang,
        height: 21 + rand() * 4.5, ruinedTop: rand() < 0.45
      });
    }

    // 6. 街灯
    const streetLamps = [];
    for (const side of [-1, 1]) {
      for (let z = 36; z <= 172; z += 18) {
        const lx = side * 13.6;
        streetLamps.push({
          x: lx, z: z, groundY: groundHeightAt(lx, z),
          yaw: side === -1 ? Math.PI / 2 : -Math.PI / 2,
          tiltX: (rand() - 0.5) * 0.22, tiltZ: (rand() - 0.5) * 0.22,
          brokenTop: rand() < 0.3
        });
      }
    }
    const radialLamps = [-Math.PI * 0.72, -Math.PI * 0.28, Math.PI * 0.24, Math.PI * 0.76];
    for (const axis of radialLamps) {
      for (const r of [64, 96, 130, 162]) {
        const lx = Math.cos(axis) * r + 3.4;
        const lz = Math.sin(axis) * r + 8;
        streetLamps.push({
          x: lx, z: lz, groundY: groundHeightAt(lx, lz),
          yaw: axis + Math.PI / 2,
          tiltX: (rand() - 0.5) * 0.25, tiltZ: (rand() - 0.5) * 0.25,
          brokenTop: rand() < 0.38
        });
      }
    }

    cachedLayout = {
      buildings: buildings,
      wallSegments: wallSegments,
      watchtowers: watchtowers,
      streetLamps: streetLamps,
      marketPlazas: MARKET_PLAZAS.map((pl) => ({ x: pl.x, z: pl.z, groundY: groundHeightAt(pl.x, pl.z), radius: pl.radius }))
    };
    return cachedLayout;
  }

  // ---- プロシージャルテクスチャ（Three.js r149互換） ----
  function makeCanvasTex(size, drawFn, repeatX, repeatY, isColor) {
    if (typeof document === 'undefined') return null;
    const T = THREE;
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    drawFn(ctx, size);
    const tex = new T.CanvasTexture(canvas);
    if (repeatX) {
      tex.wrapS = T.RepeatWrapping;
      tex.wrapT = T.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY || repeatX);
    }
    if (isColor && 'sRGBEncoding' in T) tex.encoding = T.sRGBEncoding;
    return tex;
  }

  function buildMaterialLibrary() {
    const T = THREE;
    const stoneColorTex = makeCanvasTex(256, function (ctx, s) {
      const rand = seededRandom(14021);
      ctx.fillStyle = '#c4bdb0';
      ctx.fillRect(0, 0, s, s);
      const rows = 8, rowH = s / rows;
      for (let r = 0; r < rows; r++) {
        const cols = 4, colW = s / cols, offset = (r % 2) * (colW * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * colW + offset, y = r * rowH;
          const b = 176 + Math.floor(rand() * 36);
          ctx.fillStyle = 'rgb(' + b + ',' + (b - 4) + ',' + (b - 11) + ')';
          ctx.fillRect(x + 1.5, y + 1.5, colW - 3, rowH - 3);
        }
      }
      for (let i = 0; i < 240; i++) {
        const g = 110 + Math.floor(rand() * 80);
        ctx.fillStyle = 'rgba(' + g + ',' + (g - 3) + ',' + (g - 8) + ',0.22)';
        ctx.fillRect(rand() * s, rand() * s, 2 + rand() * 8, 1 + rand() * 4);
      }
    }, 3, 3, true);

    const stoneBumpTex = makeCanvasTex(256, function (ctx, s) {
      const rand = seededRandom(88912);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      const rows = 8, rowH = s / rows;
      for (let r = 0; r < rows; r++) {
        ctx.fillStyle = '#2e2e2e';
        ctx.fillRect(0, r * rowH - 1, s, 2.5);
        const cols = 4, colW = s / cols, offset = (r % 2) * (colW * 0.5);
        for (let c = -1; c <= cols; c++) {
          const v = 135 + Math.floor(rand() * 50);
          ctx.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
          ctx.fillRect(c * colW + offset + 2, r * rowH + 2, colW - 4, rowH - 4);
          ctx.fillStyle = '#323232';
          ctx.fillRect(c * colW + offset, r * rowH, 2.5, rowH);
        }
      }
    }, 3, 3, false);

    const clockDialTex = makeCanvasTex(256, function (ctx, s) {
      const cx = s / 2, cy = s / 2;
      ctx.fillStyle = '#bab2a3';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#3a3228';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(cx, cy, 112, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 78, 0, Math.PI * 2); ctx.stroke();
      const nums = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
      ctx.fillStyle = '#241f1a';
      ctx.font = 'bold 17px Georgia, serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
        ctx.save();
        ctx.translate(cx + Math.cos(a) * 94, cy + Math.sin(a) * 94);
        ctx.rotate(a + Math.PI / 2);
        ctx.fillText(nums[i], 0, 0);
        ctx.restore();
      }
      ctx.strokeStyle = 'rgba(20,18,16,0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx + 46, cy - 102); ctx.lineTo(cx + 18, cy - 28);
      ctx.lineTo(cx + 34, cy + 24); ctx.lineTo(cx - 12, cy + 88);
      ctx.stroke();
    }, 0, 0, true);

    const roseGlassTex = makeCanvasTex(256, function (ctx, s) {
      const cx = s / 2, cy = s / 2, rand = seededRandom(5512);
      ctx.fillStyle = '#1b181b';
      ctx.fillRect(0, 0, s, s);
      const petals = 16;
      for (let i = 0; i < petals; i++) {
        const a0 = (i / petals) * Math.PI * 2, a1 = ((i + 1) / petals) * Math.PI * 2;
        if (rand() > 0.34) {
          const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, 115);
          const crim = i % 2 === 0;
          g.addColorStop(0, crim ? '#d96932' : '#e6a84c');
          g.addColorStop(0.55, crim ? '#8f301e' : '#a8672b');
          g.addColorStop(1, '#3b2421');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.arc(cx, cy, 114, a0 + 0.04, a1 - 0.04);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.strokeStyle = '#141214'; ctx.lineWidth = 4;
      for (const r of [36, 74, 110]) {
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      }
    }, 0, 0, true);

    const contactShadowTex = makeCanvasTex(128, function (ctx, s) {
      const cx = s / 2, g = ctx.createRadialGradient(cx, cx, 8, cx, cx, cx);
      g.addColorStop(0, 'rgba(18,19,22,0.58)');
      g.addColorStop(0.65, 'rgba(22,23,26,0.22)');
      g.addColorStop(1, 'rgba(22,23,26,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    }, 0, 0, false);

    return {
      stoneMain: new T.MeshStandardMaterial({
        color: 0xd0c9bc, roughness: 0.90, metalness: 0.03,
        map: stoneColorTex, bumpMap: stoneBumpTex, bumpScale: 0.08
      }),
      stoneDark: new T.MeshStandardMaterial({
        color: 0xa6a097, roughness: 0.93, metalness: 0.03,
        map: stoneColorTex, bumpMap: stoneBumpTex, bumpScale: 0.11
      }),
      stoneTrim: new T.MeshStandardMaterial({
        color: 0xded8cc, roughness: 0.85, metalness: 0.04,
        map: stoneColorTex
      }),
      roofSlate: new T.MeshStandardMaterial({
        color: 0x616970, roughness: 0.86, metalness: 0.04,
        map: stoneColorTex
      }),
      ashTerrain: new T.MeshStandardMaterial({
        color: 0xc2c0bc, roughness: 0.96, metalness: 0.01,
        vertexColors: true
      }),
      tarnishedBronze: new T.MeshStandardMaterial({
        color: 0x736c55, roughness: 0.54, metalness: 0.25
      }),
      gildedRemnant: new T.MeshStandardMaterial({
        color: 0xa4884c, roughness: 0.44, metalness: 0.28,
        emissive: new T.Color(0x1e1505), emissiveIntensity: 0.22
      }),
      clockFace: new T.MeshStandardMaterial({
        map: clockDialTex, roughness: 0.72, metalness: 0.06, color: 0xdcd4c6
      }),
      roseGlass: new T.MeshStandardMaterial({
        map: roseGlassTex,
        emissiveMap: roseGlassTex,
        emissive: new T.Color(0xc96c2d),
        emissiveIntensity: 0.65,
        roughness: 0.38, metalness: 0.08, side: T.DoubleSide
      }),
      darkRecess: new T.MeshStandardMaterial({
        color: 0x222024, roughness: 0.95, metalness: 0.0
      }),
      lanternGlow: new T.MeshBasicMaterial({
        color: 0xd99b52, transparent: true, opacity: 0.72
      }),
      contactShadowTex: contactShadowTex
    };
  }

  // ---- カスタム形状ビルダー ----
  function createPointedArchRibGeometry(span, height, thickness, depth) {
    const T = THREE;
    const halfSpan = span / 2;
    const outerApexY = height;
    const innerHalfSpan = Math.max(0.4, halfSpan - thickness);
    const innerApexY = Math.max(1.0, height - thickness * 1.18);
    const shape = new T.Shape();

    const segs = 12;
    shape.moveTo(-halfSpan, 0);
    for (let i = 1; i <= segs; i++) {
      const t = i / segs;
      shape.lineTo(-halfSpan * (1 - t), Math.pow(Math.sin(t * Math.PI * 0.5), 0.78) * outerApexY);
    }
    for (let i = 1; i <= segs; i++) {
      const t = i / segs;
      shape.lineTo(halfSpan * t, Math.pow(Math.cos(t * Math.PI * 0.5), 0.78) * outerApexY);
    }
    shape.lineTo(innerHalfSpan, 0);
    for (let i = 1; i <= segs; i++) {
      const t = i / segs;
      shape.lineTo(innerHalfSpan * (1 - t), Math.pow(Math.sin(t * Math.PI * 0.5), 0.82) * innerApexY);
    }
    for (let i = 1; i <= segs; i++) {
      const t = i / segs;
      shape.lineTo(-innerHalfSpan * t, Math.pow(Math.cos(t * Math.PI * 0.5), 0.82) * innerApexY);
    }
    shape.closePath();

    const geo = new T.ExtrudeGeometry(shape, { depth: depth, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 1 });
    geo.translate(0, 0, -depth / 2);
    return geo;
  }

  function createFlyingButtressGeometry(spanX, riseY, thickness, depth) {
    const T = THREE;
    const shape = new T.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(spanX * 0.45, riseY * 0.92, spanX, riseY);
    shape.lineTo(spanX, riseY + thickness);
    shape.quadraticCurveTo(spanX * 0.42, riseY * 0.96 + thickness, 0, thickness * 1.15);
    shape.closePath();
    const geo = new T.ExtrudeGeometry(shape, { depth: depth, bevelEnabled: false });
    geo.translate(0, 0, -depth / 2);
    return geo;
  }

  function createClockGearGeometry(radius, teethCount, depth) {
    const T = THREE;
    const shape = new T.Shape();
    const innerR = radius * 0.84;
    const step = (Math.PI * 2) / teethCount;
    for (let i = 0; i < teethCount; i++) {
      const a0 = i * step, a1 = a0 + step * 0.28, a2 = a0 + step * 0.58, a3 = a0 + step * 0.86;
      if (i === 0) shape.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      else shape.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      shape.lineTo(Math.cos(a1) * radius, Math.sin(a1) * radius);
      shape.lineTo(Math.cos(a2) * radius, Math.sin(a2) * radius);
      shape.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
    }
    shape.closePath();
    const hole = new T.Path();
    hole.absarc(0, 0, radius * 0.34, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    const geo = new T.ExtrudeGeometry(shape, { depth: depth, bevelEnabled: false });
    geo.translate(0, 0, -depth / 2);
    return geo;
  }

  function createGreatBellGeometry() {
    const pts = [
      new THREE.Vector2(0.0, 4.4), new THREE.Vector2(1.1, 4.3), new THREE.Vector2(1.45, 3.6),
      new THREE.Vector2(1.65, 2.2), new THREE.Vector2(2.05, 0.9), new THREE.Vector2(2.75, 0.2),
      new THREE.Vector2(2.85, 0.0), new THREE.Vector2(2.55, 0.0), new THREE.Vector2(1.85, 0.85),
      new THREE.Vector2(1.38, 2.3), new THREE.Vector2(1.15, 3.8), new THREE.Vector2(0.0, 3.9)
    ];
    return new THREE.LatheGeometry(pts, 18);
  }

  // ---- セクションビルダー ----
  function buildAshSeaBasin(mats, worldBaseY) {
    const T = THREE;
    const grp = new T.Group();
    const size = 500, segs = 96;
    const geo = new T.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const hasGameGround = typeof S.groundAt === 'function';

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const r = Math.hypot(x, z);
      const hCity = groundHeightAt(x, z);
      let h = hCity;
      if (r > 188) {
        const t = clamp((r - 188) / 58, 0, 1);
        const sm = t * t * (3 - 2 * t);
        const hOuter = hasGameGround ? S.groundAt(CX + x, CZ + z) - worldBaseY - 0.35 : hCity - 4.0;
        h = hCity * (1 - sm) + hOuter * sm;
      } else if (hasGameGround) {
        // 下端のめり込み回避（ごく局所的な高い灰山より上に出す）
        const floorLocal = S.groundAt(CX + x, CZ + z) - worldBaseY + 0.06;
        if (h < floorLocal) h = floorLocal;
      }
      pos.setY(i, h);

      const n = fbm2D(x * 0.05 + 3.1, z * 0.05 - 7.4);
      const shade = 0.72 + n * 0.26;
      const dAve = Math.abs(x);
      const aveTint = dAve < 12 && z > 10 && z < 190 ? 0.06 : 0;
      colors[i * 3]     = Math.min(1, shade * 0.90 + aveTint);
      colors[i * 3 + 1] = Math.min(1, shade * 0.91 + aveTint);
      colors[i * 3 + 2] = Math.min(1, shade * 0.94 + aveTint);
    }
    geo.setAttribute('color', new T.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const terrain = new T.Mesh(geo, mats.ashTerrain);
    terrain.receiveShadow = true;
    grp.add(terrain);

    // 参道の敷石スラブ（Instanced）
    const slabGeo = new T.BoxGeometry(3.2, 0.32, 2.8);
    const slabCount = 68;
    const slabs = new T.InstancedMesh(slabGeo, mats.stoneMain, slabCount);
    slabs.receiveShadow = true;
    const rand = seededRandom(44201);
    const dummy = new T.Object3D(), tint = new T.Color();
    for (let i = 0; i < slabCount; i++) {
      const z = 20 + (i / slabCount) * 165 + (rand() - 0.5) * 1.4;
      const x = (rand() - 0.5) * 14.5;
      const gy = groundHeightAt(x, z);
      dummy.position.set(x, gy - 0.06, z);
      dummy.rotation.set((rand() - 0.5) * 0.08, (rand() - 0.5) * 0.25, (rand() - 0.5) * 0.08);
      dummy.scale.set(0.8 + rand() * 0.65, 1, 0.8 + rand() * 0.65);
      dummy.updateMatrix();
      slabs.setMatrixAt(i, dummy.matrix);
      const s = 0.78 + rand() * 0.28;
      tint.setRGB(s, s * 0.99, s * 0.97);
      slabs.setColorAt(i, tint);
    }
    slabs.instanceMatrix.needsUpdate = true;
    if (slabs.instanceColor) slabs.instanceColor.needsUpdate = true;
    grp.add(slabs);
    return grp;
  }

  function buildCathedralPalace(mats) {
    const T = THREE;
    const root = new T.Group();
    const baseX = CATHEDRAL_SPECS.centerX;
    const baseZ = CATHEDRAL_SPECS.centerZ;
    const plateauY = CATHEDRAL_SPECS.plateauBaseY;
    root.position.set(baseX, plateauY, baseZ);

    const lowerPlinth = new T.Mesh(new T.BoxGeometry(36, 10.5, 56), mats.stoneDark);
    lowerPlinth.position.set(0, -3.0, 0);
    root.add(lowerPlinth);

    const upperPlinth = new T.Mesh(new T.BoxGeometry(28, 2.4, 48), mats.stoneTrim);
    upperPlinth.position.set(0, 2.2, 0);
    upperPlinth.receiveShadow = true;
    root.add(upperPlinth);

    // 正面大階段
    for (let s = 0; s < 10; s++) {
      const step = new T.Mesh(new T.BoxGeometry(16 + s * 1.1, 0.75, 1.7), mats.stoneMain);
      step.position.set(0, 2.8 - s * 0.62, 24.5 + s * 1.48);
      step.receiveShadow = true;
      root.add(step);
    }

    const naveY = 3.2, wallH = 19.5, wallLen = 42;
    for (const side of [-1, 1]) {
      const wall = new T.Mesh(new T.BoxGeometry(2.8, wallH, wallLen), mats.stoneMain);
      wall.position.set(side * 9.6, naveY + wallH / 2, 0);
      root.add(wall);

      const aisle = new T.Mesh(new T.BoxGeometry(4.2, 10.5, wallLen - 2), mats.stoneDark);
      aisle.position.set(side * 12.6, naveY + 5.25, 0);
      root.add(aisle);

      const cornice = new T.Mesh(new T.BoxGeometry(3.5, 0.9, wallLen + 1.2), mats.stoneTrim);
      cornice.position.set(side * 9.6, naveY + wallH + 0.2, 0);
      root.add(cornice);

      for (let b = 0; b < 5; b++) {
        const bz = -15 + b * 7.4;
        const recess = new T.Mesh(new T.BoxGeometry(0.6, 10.2, 3.1), mats.darkRecess);
        recess.position.set(side * 10.85, naveY + 12.6, bz);
        root.add(recess);
        const mullion = new T.Mesh(new T.BoxGeometry(0.75, 10.2, 0.38), mats.stoneTrim);
        mullion.position.set(side * 10.95, naveY + 12.6, bz);
        root.add(mullion);
      }
    }

    // 崩壊したヴォールト肋骨アーチ
    const vaultRibGeo = createPointedArchRibGeometry(17.2, 11.4, 1.35, 1.35);
    const ribZs = [-18, -11, -4, 3, 10, 16.5];
    ribZs.forEach((rz, idx) => {
      const rib = new T.Mesh(vaultRibGeo, mats.stoneMain);
      rib.position.set(0, naveY + wallH - 1.2, rz);
      if (idx === 2) { rib.scale.set(1, 0.88, 1); rib.rotation.z = 0.08; }
      else if (idx === 4) { rib.scale.set(0.95, 0.78, 1); rib.rotation.z = -0.06; }
      root.add(rib);
    });

    for (const side of [-1, 1]) {
      const roofSlab = new T.Mesh(new T.BoxGeometry(11.6, 0.7, 18), mats.stoneDark);
      roofSlab.position.set(side * 4.9, naveY + wallH + 4.4, -11);
      roofSlab.rotation.z = -side * 0.56;
      root.add(roofSlab);
    }

    // フライング・バットレス
    const flyerUpperGeo = createFlyingButtressGeometry(6.8, 5.2, 1.05, 1.1);
    const flyerLowerGeo = createFlyingButtressGeometry(6.8, 3.8, 0.95, 1.0);
    const buttressPierGeo = new T.BoxGeometry(2.6, 17.5, 2.8);
    const pinnacleGeo = new T.ConeGeometry(1.15, 5.2, 4);

    for (let i = 0; i < 6; i++) {
      const bz = -17.5 + i * 7.0;
      for (const side of [-1, 1]) {
        const hScale = i === 3 && side === 1 ? 0.74 : 1.0;
        const pier = new T.Mesh(buttressPierGeo, mats.stoneMain);
        pier.scale.y = hScale;
        pier.position.set(side * 16.8, naveY + (17.5 * hScale) / 2, bz);
        root.add(pier);

        if (!(i === 3 && side === 1) && !(i === 5 && side === -1)) {
          const pin = new T.Mesh(pinnacleGeo, mats.stoneTrim);
          pin.rotation.y = Math.PI / 4;
          pin.position.set(side * 16.8, naveY + 17.5 + 2.6, bz);
          root.add(pin);
        }
        if (!(i === 3 && side === 1)) {
          const uf = new T.Mesh(flyerUpperGeo, mats.stoneMain);
          uf.position.set(side * 16.4, naveY + 13.6, bz);
          if (side === 1) uf.rotation.y = Math.PI;
          root.add(uf);
        }
        const lf = new T.Mesh(flyerLowerGeo, mats.stoneDark);
        lf.position.set(side * 16.4, naveY + 9.0, bz);
        if (side === 1) lf.rotation.y = Math.PI;
        root.add(lf);
      }
    }

    // 西ファサードとバラ窓
    const facadeZ = 21.5;
    const facadeCore = new T.Mesh(new T.BoxGeometry(21.4, 29.5, 3.6), mats.stoneMain);
    facadeCore.position.set(0, naveY + 14.75, facadeZ);
    root.add(facadeCore);

    const gableShape = new T.Shape();
    gableShape.moveTo(-10.8, 0); gableShape.lineTo(0, 12.2); gableShape.lineTo(10.8, 0); gableShape.closePath();
    const gableGeo = new T.ExtrudeGeometry(gableShape, { depth: 2.6, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 1 });
    gableGeo.translate(0, 0, -1.3);
    const gableUv = gableGeo.attributes.uv;
    for (let i = 0; i < gableUv.count; i++) gableUv.setXY(i, gableUv.getX(i) * 0.06, gableUv.getY(i) * 0.06);
    const gableMesh = new T.Mesh(gableGeo, mats.stoneMain);
    gableMesh.position.set(0, naveY + 29.2, facadeZ);
    root.add(gableMesh);

    const portalArch = new T.Mesh(createPointedArchRibGeometry(9.4, 12.2, 1.5, 2.4), mats.stoneTrim);
    portalArch.position.set(0, naveY, facadeZ + 1.4);
    root.add(portalArch);

    const portalVoid = new T.Mesh(new T.BoxGeometry(6.8, 9.6, 2.2), mats.darkRecess);
    portalVoid.position.set(0, naveY + 4.8, facadeZ + 0.9);
    root.add(portalVoid);

    const roseY = naveY + 19.8;
    const roseBezel = new T.Mesh(new T.TorusGeometry(4.45, 0.56, 10, 28), mats.stoneTrim);
    roseBezel.position.set(0, roseY, facadeZ + 1.85);
    root.add(roseBezel);

    const roseDisc = new T.Mesh(new T.CircleGeometry(4.3, 28), mats.roseGlass);
    roseDisc.position.set(0, roseY, facadeZ + 1.9);
    root.add(roseDisc);

    // 左右西鐘塔（非対称崩壊）
    [
      { side: -1, height: CATHEDRAL_SPECS.westTowerLeftHeight - naveY, intactCrown: true },
      { side: 1, height: CATHEDRAL_SPECS.westTowerRightHeight - naveY, intactCrown: false }
    ].forEach(({ side, height, intactCrown }) => {
      const tx = side * 12.2;
      const shaft = new T.Mesh(new T.BoxGeometry(7.2, height, 7.6), mats.stoneMain);
      shaft.position.set(tx, naveY + height / 2, facadeZ + 0.4);
      root.add(shaft);

      for (const cx of [-1, 1]) {
        for (const cz of [-1, 1]) {
          const strip = new T.Mesh(new T.BoxGeometry(1.4, height * 0.94, 1.4), mats.stoneDark);
          strip.position.set(tx + cx * 3.4, naveY + (height * 0.94) / 2, facadeZ + 0.4 + cz * 3.6);
          root.add(strip);
        }
      }
      const slit = new T.Mesh(new T.BoxGeometry(2.2, 9.5, 8.0), mats.darkRecess);
      slit.position.set(tx, naveY + height - 7.5, facadeZ + 0.4);
      root.add(slit);

      if (intactCrown) {
        for (const cx of [-1, 1]) {
          for (const cz of [-1, 1]) {
            const pin = new T.Mesh(new T.ConeGeometry(0.88, 5.0, 4), mats.stoneDark);
            pin.rotation.y = Math.PI / 4;
            pin.position.set(tx + cx * 3.1, naveY + height + 2.5, facadeZ + 0.4 + cz * 3.2);
            root.add(pin);
          }
        }
      } else {
        const jagged = new T.Mesh(new T.BoxGeometry(4.4, 4.2, 5.2), mats.stoneDark);
        jagged.position.set(tx + 1.2, naveY + height + 1.2, facadeZ - 0.6);
        jagged.rotation.set(0.18, 0.08, -0.26);
        root.add(jagged);
      }
    });

    // トランセプト・後陣・68.5m中央尖塔
    const transept = new T.Mesh(new T.BoxGeometry(40, 21, 13.5), mats.stoneMain);
    transept.position.set(0, naveY + 10.5, -2.5);
    root.add(transept);

    const apse = new T.Mesh(new T.CylinderGeometry(9.6, 10.2, 20, 8), mats.stoneDark);
    apse.position.set(0, naveY + 10, -23.5);
    root.add(apse);

    const crossingGroup = new T.Group();
    crossingGroup.position.set(0, 0, -2.5);
    root.add(crossingGroup);

    const crossingSquare = new T.Mesh(new T.BoxGeometry(15.2, 13.5, 15.2), mats.stoneMain);
    crossingSquare.position.set(0, 26.8, 0);
    crossingGroup.add(crossingSquare);

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const turret = new T.Mesh(new T.CylinderGeometry(1.75, 2.05, 19.5, 8), mats.stoneDark);
        turret.position.set(sx * 7.6, 29.8, sz * 7.6);
        crossingGroup.add(turret);
        const cap = new T.Mesh(new T.ConeGeometry(1.9, 6.8, 8), mats.stoneTrim);
        cap.position.set(sx * 7.6, 42.9, sz * 7.6);
        crossingGroup.add(cap);
      }
    }

    const lantern = new T.Mesh(new T.CylinderGeometry(6.8, 7.6, 10.5, 8), mats.stoneMain);
    lantern.position.set(0, 38.2, 0);
    crossingGroup.add(lantern);

    const crownLower = new T.Mesh(new T.TorusGeometry(6.95, 0.42, 8, 16), mats.tarnishedBronze);
    crownLower.rotation.x = Math.PI / 2;
    crownLower.position.set(0, 43.2, 0);
    crossingGroup.add(crownLower);

    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const wRecess = new T.Mesh(new T.BoxGeometry(2.0, 6.8, 0.9), mats.darkRecess);
      wRecess.position.set(Math.cos(ang) * 6.85, 38.2, Math.sin(ang) * 6.85);
      wRecess.rotation.y = -ang + Math.PI / 2;
      crossingGroup.add(wRecess);
    }

    const spireLower = new T.Mesh(new T.CylinderGeometry(3.4, 6.5, 13.2, 8), mats.stoneDark);
    spireLower.position.set(0, 49.8, 0);
    crossingGroup.add(spireLower);

    const spireUpper = new T.Mesh(new T.CylinderGeometry(0.75, 3.25, 10.6, 8, 1, false, 0, Math.PI * 1.55), mats.stoneMain);
    spireUpper.position.set(0, 60.8, 0);
    spireUpper.rotation.y = 0.6;
    crossingGroup.add(spireUpper);

    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const isSnapped = i === 1 || i === 2;
      const ribLen = isSnapped ? 15.2 : 22.8;
      const ribMesh = new T.Mesh(new T.BoxGeometry(0.58, ribLen, 0.72), mats.stoneTrim);
      const midR = isSnapped ? 4.95 : 3.75;
      ribMesh.position.set(Math.cos(ang) * midR, 43.2 + ribLen * 0.48, Math.sin(ang) * midR);
      ribMesh.rotation.y = -ang;
      ribMesh.rotation.z = 0.245;
      crossingGroup.add(ribMesh);
    }

    const crownUpper = new T.Mesh(new T.TorusGeometry(3.55, 0.3, 8, 16), mats.gildedRemnant);
    crownUpper.rotation.x = Math.PI / 2;
    crownUpper.position.set(0, 56.2, 0);
    crossingGroup.add(crownUpper);

    const finialGroup = new T.Group();
    finialGroup.position.set(0, 65.2, 0);
    finialGroup.rotation.set(0.11, 0.25, -0.14);
    crossingGroup.add(finialGroup);

    const mast = new T.Mesh(new T.CylinderGeometry(0.12, 0.28, 3.6, 8), mats.gildedRemnant);
    mast.position.y = 1.65;
    finialGroup.add(mast);
    const cross = new T.Mesh(new T.BoxGeometry(2.6, 0.24, 0.24), mats.gildedRemnant);
    cross.position.y = 2.4;
    finialGroup.add(cross);
    const halo = new T.Mesh(new T.TorusGeometry(1.15, 0.11, 8, 22), mats.gildedRemnant);
    halo.position.y = 2.4;
    finialGroup.add(halo);

    [
      { x: 18.5, z: 10.5, sx: 4.4, sy: 2.8, sz: 3.6, rx: 0.3, ry: 0.5, rz: 0.4 },
      { x: -19.2, z: 14.0, sx: 3.8, sy: 2.2, sz: 4.1, rx: -0.2, ry: 1.1, rz: 0.25 },
      { x: 16.0, z: -12.0, sx: 5.2, sy: 3.0, sz: 3.4, rx: 0.18, ry: -0.7, rz: -0.32 },
      { x: -17.5, z: -8.0, sx: 3.4, sy: 2.4, sz: 3.1, rx: 0.42, ry: 0.8, rz: -0.15 }
    ].forEach((d) => {
      const gy = groundHeightAt(baseX + d.x, baseZ + d.z) - plateauY;
      const blk = new T.Mesh(new T.BoxGeometry(d.sx, d.sy, d.sz), mats.stoneDark);
      blk.position.set(d.x, gy + d.sy * 0.22, d.z);
      blk.rotation.set(d.rx, d.ry, d.rz);
      root.add(blk);
    });
    return root;
  }

  function buildColonnadeAvenue(mats) {
    const T = THREE;
    const grp = new T.Group();
    const layout = getColonnadeLayout();
    const plinthGeo = new T.BoxGeometry(3.1, 1.4, 3.1);
    const baseTorusGeo = new T.TorusGeometry(1.06, 0.24, 6, 14);
    const capitalGeo = new T.CylinderGeometry(1.52, 0.98, 1.05, 8);
    const abacusGeo = new T.BoxGeometry(3.0, 0.55, 3.0);
    const fractureGeo = new T.CylinderGeometry(0.86, 0.96, 1.1, 10);

    for (const col of layout) {
      const colGrp = new T.Group();
      colGrp.position.set(col.x, col.groundY - 0.35, col.z);

      const plinth = new T.Mesh(plinthGeo, mats.stoneDark);
      plinth.position.y = 0.7;
      colGrp.add(plinth);

      const baseTorus = new T.Mesh(baseTorusGeo, mats.stoneTrim);
      baseTorus.rotation.x = Math.PI / 2;
      baseTorus.position.y = 1.5;
      colGrp.add(baseTorus);

      const shaft = new T.Mesh(new T.CylinderGeometry(0.88, 0.98, col.height, 12), mats.stoneMain);
      shaft.position.y = 1.5 + col.height / 2;
      shaft.rotation.set(col.tiltX, 0, col.tiltZ);
      colGrp.add(shaft);

      if (col.isIntact) {
        const cap = new T.Mesh(capitalGeo, mats.stoneTrim);
        cap.position.y = 1.5 + col.height + 0.5;
        colGrp.add(cap);
        const ab = new T.Mesh(abacusGeo, mats.stoneTrim);
        ab.position.y = 1.5 + col.height + 1.2;
        colGrp.add(ab);
      } else {
        const fCap = new T.Mesh(fractureGeo, mats.stoneDark);
        fCap.position.y = 1.5 + col.height + 0.25;
        fCap.rotation.set(0.32, col.pairIndex * 0.9, -0.24);
        colGrp.add(fCap);
      }

      if (mats.contactShadowTex) {
        const contact = new T.Mesh(
          new T.PlaneGeometry(5.6, 5.6),
          new T.MeshBasicMaterial({ map: mats.contactShadowTex, transparent: true, depthWrite: false, opacity: 0.42 })
        );
        contact.rotation.x = -Math.PI / 2;
        contact.position.y = 0.39;
        colGrp.add(contact);
      }
      grp.add(colGrp);

      if (col.hasNextLintel) {
        const nextCol = layout.find((c) => c.side === col.side && c.pairIndex === col.pairIndex + 1);
        if (nextCol) {
          const spanLen = Math.hypot(nextCol.x - col.x, nextCol.z - col.z) + 1.2;
          const beamY = Math.min(col.groundY + col.height, nextCol.groundY + nextCol.height) + 1.45;
          const beam = new T.Mesh(new T.BoxGeometry(2.15, 1.55, spanLen), mats.stoneMain);
          beam.position.set((col.x + nextCol.x) / 2, beamY, (col.z + nextCol.z) / 2);
          grp.add(beam);
          const cap = new T.Mesh(new T.BoxGeometry(2.55, 0.45, spanLen + 0.3), mats.stoneTrim);
          cap.position.set((col.x + nextCol.x) / 2, beamY + 0.95, (col.z + nextCol.z) / 2);
          grp.add(cap);
        }
      }

      if (col.fallenDrum) {
        const d = col.fallenDrum, dgY = groundHeightAt(d.x, d.z);
        const drum = new T.Mesh(new T.CylinderGeometry(d.radius * 0.94, d.radius, d.length, 10), mats.stoneMain);
        drum.position.set(d.x, dgY + d.radius - d.burialDepth, d.z);
        drum.rotation.set(Math.PI / 2 + d.pitch, d.yaw, 0);
        grp.add(drum);
      }
    }

    for (const bz of [30, 50, 70]) {
      for (const side of [-1, 1]) {
        const bx = side * 6.4, by = groundHeightAt(bx, bz);
        const br = new T.Group();
        br.position.set(bx, by - 0.15, bz);
        const ped = new T.Mesh(new T.CylinderGeometry(0.45, 0.68, 2.2, 8), mats.stoneDark);
        ped.position.y = 1.1;
        br.add(ped);
        const basin = new T.Mesh(new T.CylinderGeometry(0.92, 0.42, 0.65, 8), mats.tarnishedBronze);
        basin.position.y = 2.45;
        br.add(basin);
        grp.add(br);
      }
    }
    return grp;
  }

  function buildClocktowerRuins(mats) {
    const T = THREE;
    const root = new T.Group();
    const by = groundHeightAt(CLOCKTOWER_SPECS.x, CLOCKTOWER_SPECS.z);
    root.position.set(CLOCKTOWER_SPECS.x, by - 2.2, CLOCKTOWER_SPECS.z);

    const tower = new T.Group();
    tower.rotation.set(CLOCKTOWER_SPECS.tiltX, CLOCKTOWER_SPECS.yaw, CLOCKTOWER_SPECS.tiltZ);
    root.add(tower);

    const plinth = new T.Mesh(new T.BoxGeometry(11.4, 8.6, 11.4), mats.stoneDark);
    plinth.position.y = 4.3;
    tower.add(plinth);
    const shaft = new T.Mesh(new T.BoxGeometry(9.6, 18.2, 9.6), mats.stoneMain);
    shaft.position.y = 17.5;
    tower.add(shaft);

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const qH = sx === 1 && sz === 1 ? 26.5 : 31.8;
        const quoin = new T.Mesh(new T.BoxGeometry(1.75, qH, 1.75), mats.stoneDark);
        quoin.position.set(sx * 4.5, qH / 2, sz * 4.5);
        tower.add(quoin);
      }
    }

    const collar = new T.Mesh(new T.BoxGeometry(10.8, 1.05, 10.8), mats.stoneTrim);
    collar.position.y = 16.4;
    tower.add(collar);

    const backWall = new T.Mesh(new T.BoxGeometry(9.4, 7.6, 1.6), mats.stoneMain);
    backWall.position.set(0, 30.2, -4.0);
    tower.add(backWall);
    const leftWall = new T.Mesh(new T.BoxGeometry(1.6, 6.2, 8.8), mats.stoneMain);
    leftWall.position.set(-4.0, 29.5, 0);
    tower.add(leftWall);
    const shard = new T.Mesh(new T.BoxGeometry(4.6, 4.4, 2.2), mats.stoneDark);
    shard.position.set(-2.2, 33.8, -3.5);
    shard.rotation.z = -0.28;
    tower.add(shard);

    const dialR = CLOCKTOWER_SPECS.dialRadius, dialY = CLOCKTOWER_SPECS.dialCenterY;
    [
      { pos: [0, dialY, 4.92], rotY: 0 },
      { pos: [-4.92, dialY, 0], rotY: -Math.PI / 2 }
    ].forEach((f, faceIdx) => {
      const fg = new T.Group();
      fg.position.set(f.pos[0], f.pos[1], f.pos[2]);
      fg.rotation.y = f.rotY;
      tower.add(fg);

      fg.add(new T.Mesh(new T.TorusGeometry(dialR + 0.34, 0.42, 8, 28), mats.stoneTrim));
      const bezel = new T.Mesh(new T.TorusGeometry(dialR, 0.16, 8, 28), mats.gildedRemnant);
      bezel.position.z = 0.08;
      fg.add(bezel);
      const faceDisc = new T.Mesh(new T.CircleGeometry(dialR, 28), mats.clockFace);
      faceDisc.position.z = 0.04;
      fg.add(faceDisc);

      const hPivot = new T.Group(); hPivot.position.z = 0.18; hPivot.rotation.z = 1.95;
      const hHand = new T.Mesh(new T.BoxGeometry(0.24, dialR * 0.56, 0.08), mats.tarnishedBronze);
      hHand.position.y = dialR * 0.25; hPivot.add(hHand); fg.add(hPivot);

      const mPivot = new T.Group(); mPivot.position.z = 0.24; mPivot.rotation.z = faceIdx === 0 ? -0.82 : -1.15;
      const mHand = new T.Mesh(new T.BoxGeometry(0.16, dialR * 0.84, 0.08), mats.gildedRemnant);
      mHand.position.y = dialR * 0.38; mPivot.add(mHand); fg.add(mPivot);

      const hub = new T.Mesh(new T.SphereGeometry(0.26, 8, 8), mats.gildedRemnant);
      hub.position.z = 0.28; fg.add(hub);
    });

    const gearLargeGeo = createClockGearGeometry(2.55, 16, 0.52);
    const gearMedGeo = createClockGearGeometry(1.68, 12, 0.45);
    const gA = new T.Mesh(gearLargeGeo, mats.tarnishedBronze);
    gA.position.set(1.2, 28.4, 0.2); gA.rotation.set(0.22, 0.48, -0.35); tower.add(gA);
    const gB = new T.Mesh(gearMedGeo, mats.gildedRemnant);
    gB.position.set(-1.1, 29.8, 0.3); gB.rotation.set(0.1, -0.4, 0.18); tower.add(gB);

    const axle = new T.Mesh(new T.CylinderGeometry(0.26, 0.26, 7.2, 8), mats.tarnishedBronze);
    axle.position.set(0.5, 28.6, 0.8); axle.rotation.set(Math.PI / 2, 0.4, 0.1); tower.add(axle);

    const fg1 = new T.Mesh(gearLargeGeo, mats.tarnishedBronze);
    fg1.scale.setScalar(1.38); fg1.position.set(-8.6, 2.7, 6.2); fg1.rotation.set(1.18, 0.32, 0.45); root.add(fg1);
    const fg2 = new T.Mesh(gearMedGeo, mats.gildedRemnant);
    fg2.scale.setScalar(1.25); fg2.position.set(-5.2, 2.35, 9.4); fg2.rotation.set(1.42, -0.24, 0.8); root.add(fg2);

    const bell = new T.Mesh(createGreatBellGeometry(), mats.tarnishedBronze);
    bell.position.set(-10.5, 2.55, 1.2); bell.rotation.set(1.24, 0.65, -0.35); root.add(bell);

    const fallenCap = new T.Mesh(new T.ConeGeometry(4.1, 9.6, 4), mats.stoneDark);
    fallenCap.position.set(8.8, 2.2, 7.6); fallenCap.rotation.set(1.42, 0.45, -0.52); root.add(fallenCap);

    return root;
  }

  function buildSurroundingRuins(mats) {
    const T = THREE;
    const grp = new T.Group();
    const archSpanGeo = createPointedArchRibGeometry(11.5, 12.0, 1.6, 2.4);
    [
      { x: -46, z: 12, yaw: 0.22, count: 4 },
      { x: 56, z: -26, yaw: -0.42, count: 3 },
      { x: -56, z: -64, yaw: 0.72, count: 4 },
      { x: 74, z: 46, yaw: -0.24, count: 3 }
    ].forEach((seg) => {
      const sg = new T.Group();
      sg.position.set(seg.x, groundHeightAt(seg.x, seg.z) - 1.5, seg.z);
      sg.rotation.y = seg.yaw;
      for (let i = 0; i < seg.count; i++) {
        const lx = i * 11.2;
        const arch = new T.Mesh(archSpanGeo, mats.stoneDark);
        arch.position.set(lx, 0, 0); sg.add(arch);
        const pier = new T.Mesh(new T.BoxGeometry(2.6, 13.5, 3.0), mats.stoneDark);
        pier.position.set(lx - 5.6, 6.4, 0); sg.add(pier);
      }
      grp.add(sg);
    });

    const rand = seededRandom(99103);
    const rubbleCount = 150;
    const rubbleInst = new T.InstancedMesh(new T.DodecahedronGeometry(1.15, 0), mats.stoneDark, rubbleCount);
    const dummy = new T.Object3D(), tint = new T.Color();
    for (let i = 0; i < rubbleCount; i++) {
      const ang = rand() * Math.PI * 2, rad = 22 + rand() * 172;
      let rx = Math.cos(ang) * rad, rz = Math.sin(ang) * rad + 12;
      if (Math.abs(rx) < 9.5 && rz > 16 && rz < 120) rx += rx >= 0 ? 11 : -11;
      const gy = groundHeightAt(rx, rz);
      const sx = 0.65 + rand() * 2.1, sy = 0.45 + rand() * 1.4, sz = 0.65 + rand() * 2.1;
      dummy.position.set(rx, gy + sy * 0.28 - 0.15, rz);
      dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      rubbleInst.setMatrixAt(i, dummy.matrix);
      const s = 0.72 + rand() * 0.34;
      tint.setRGB(s, s * 0.99, s * 0.97);
      rubbleInst.setColorAt(i, tint);
    }
    rubbleInst.instanceMatrix.needsUpdate = true;
    if (rubbleInst.instanceColor) rubbleInst.instanceColor.needsUpdate = true;
    grp.add(rubbleInst);
    return grp;
  }

  // ---- インスタンス統合ビルダー ----
  function makeInstanced(geo, mat, items) {
    if (!items.length) return null;
    const T = THREE;
    const mesh = new T.InstancedMesh(geo, mat, items.length);
    const dummy = new T.Object3D();
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      dummy.position.set(it.px, it.py, it.pz);
      dummy.rotation.set(it.rx, it.ry, it.rz);
      dummy.scale.set(it.sx, it.sy, it.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (it.c) mesh.setColorAt(i, it.c);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return mesh;
  }

  function createRoofGeo() {
    const s = new THREE.Shape();
    s.moveTo(-0.5, 0); s.lineTo(0, 1); s.lineTo(0.5, 0); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
    g.translate(0, 0, -0.5);
    return g;
  }

  function createGableGeo() {
    const s = new THREE.Shape();
    s.moveTo(-0.5, 0); s.lineTo(0, 1); s.lineTo(0.5, 0); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: false });
    g.translate(0, 0, -0.07);
    return g;
  }

  function createWindowFrameGeo() {
    const s = new THREE.Shape();
    s.moveTo(-0.5, -0.5); s.lineTo(-0.5, 0.12);
    s.quadraticCurveTo(-0.5, 0.38, 0, 0.5);
    s.quadraticCurveTo(0.5, 0.38, 0.5, 0.12);
    s.lineTo(0.5, -0.5); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.18, bevelEnabled: false });
    g.translate(0, 0, -0.09);
    return g;
  }

  function createWindowPaneGeo() {
    const s = new THREE.Shape();
    s.moveTo(-0.34, -0.38); s.lineTo(-0.34, 0.12);
    s.quadraticCurveTo(-0.34, 0.31, 0, 0.40);
    s.quadraticCurveTo(0.34, 0.31, 0.34, 0.12);
    s.lineTo(0.34, -0.38); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: false });
    g.translate(0, 0, -0.10);
    return g;
  }

  function buildGothicCityDistricts(mats) {
    const T = THREE;
    const grp = new T.Group();
    const layout = getRoyalCapitalLayout();

    const wallItems = [], darkItems = [], trimItems = [], roofItems = [];
    const gableItems = [], winFrameItems = [], winPaneItems = [];
    const turretShaftItems = [], turretCapItems = [], contactItems = [];

    const houseRoot = new T.Object3D(), localChild = new T.Object3D();
    const wPos = new T.Vector3(), wQuat = new T.Quaternion(), wEuler = new T.Euler(), wScale = new T.Vector3();

    function pushLocal(target, lx, ly, lz, sx, sy, sz, rx, ry, rz, color) {
      localChild.position.set(lx, ly, lz);
      localChild.rotation.set(rx || 0, ry || 0, rz || 0);
      localChild.scale.set(sx, sy, sz);
      localChild.updateMatrix();
      localChild.matrix.premultiply(houseRoot.matrix);
      localChild.matrix.decompose(wPos, wQuat, wScale);
      wEuler.setFromQuaternion(wQuat);
      target.push({
        px: wPos.x, py: wPos.y, pz: wPos.z,
        rx: wEuler.x, ry: wEuler.y, rz: wEuler.z,
        sx: wScale.x, sy: wScale.y, sz: wScale.z, c: color
      });
    }

    for (const b of layout.buildings) {
      const stoneTint = new T.Color().setRGB(b.stoneTone, b.stoneTone * 0.99, b.stoneTone * 0.96);
      const roofTint = new T.Color().setRGB(b.roofTone, b.roofTone * 0.99, b.roofTone * 1.03);

      houseRoot.position.set(b.x, b.groundY - b.burialDepth, b.z);
      houseRoot.rotation.set(b.tiltX, b.yaw, b.tiltZ);
      houseRoot.scale.set(1, 1, 1);
      houseRoot.updateMatrix();

      pushLocal(contactItems, 0, b.burialDepth + 0.08, 0, b.width * 1.48, 1, b.depth * 1.48, -Math.PI / 2, 0, 0);

      if (b.ruinState === 'collapsed-roof') {
        const t = 0.62;
        const h0 = b.wallHeight * b.collapsedWallRatios[0], h1 = b.wallHeight * b.collapsedWallRatios[1];
        const h2 = b.wallHeight * b.collapsedWallRatios[2], h3 = b.wallHeight * b.collapsedWallRatios[3];
        pushLocal(wallItems, 0, h0 / 2, b.depth / 2 - t / 2, b.width, h0, t, 0, 0, 0, stoneTint);
        pushLocal(wallItems, 0, h1 / 2, -b.depth / 2 + t / 2, b.width, h1, t, 0, 0, 0, stoneTint);
        pushLocal(wallItems, -b.width / 2 + t / 2, h2 / 2, 0, t, h2, b.depth, 0, 0, 0, stoneTint);
        pushLocal(wallItems, b.width / 2 - t / 2, h3 / 2, 0, t, h3, b.depth, 0, 0, 0, stoneTint);
        pushLocal(darkItems, 0, b.burialDepth + 0.65, 0, b.width * 0.72, 1.35, b.depth * 0.72, 0, 0.25, 0);
      } else {
        pushLocal(wallItems, 0, b.wallHeight / 2, 0, b.width, b.wallHeight, b.depth, 0, 0, 0, stoneTint);
        pushLocal(roofItems, 0, b.wallHeight, 0, b.width + 0.65, b.roofHeight, b.depth + 0.55, 0, 0, 0, roofTint);
        if (b.ruinState === 'broken-gable') {
          pushLocal(gableItems, 0, b.wallHeight, b.depth * 0.5 + 0.04, b.width, b.roofHeight, 1.0, 0, 0, 0, stoneTint);
        } else {
          pushLocal(gableItems, 0, b.wallHeight, b.depth * 0.5 + 0.04, b.width, b.roofHeight, 1.0, 0, 0, 0, stoneTint);
          pushLocal(gableItems, 0, b.wallHeight, -b.depth * 0.5 - 0.04, b.width, b.roofHeight, 1.0, 0, 0, 0, stoneTint);
        }
      }

      if (b.hasQuoins) {
        const qH = b.ruinState === 'collapsed-roof' ? b.wallHeight * Math.min(...b.collapsedWallRatios) : b.wallHeight;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          pushLocal(trimItems, sx * (b.width * 0.5 - 0.14), qH * 0.5, sz * (b.depth * 0.5 - 0.14), 0.52, qH + 0.1, 0.52);
        }
        if (b.ruinState !== 'collapsed-roof') {
          pushLocal(trimItems, 0, b.wallHeight * 0.52, 0, b.width + 0.52, 0.4, b.depth + 0.52);
          pushLocal(trimItems, 0, b.wallHeight - 0.22, 0, b.width + 0.58, 0.42, b.depth + 0.58);
        }
      }

      if (b.hasChimney) {
        const chBase = b.ruinState === 'collapsed-roof' ? b.wallHeight * b.collapsedWallRatios[1] : b.wallHeight;
        const chH = b.roofHeight * 0.92 + 2.4;
        const cx = b.chimneySide * b.width * 0.3, cz = b.chimneySide * b.depth * 0.24;
        pushLocal(darkItems, cx, chBase + chH * 0.38, cz, 1.18, chH, 1.18);
        pushLocal(trimItems, cx, chBase + chH * 0.88, cz, 1.46, 0.34, 1.46);
      }

      if (b.hasTurret) {
        const tR = 1.95, tSH = b.wallHeight + b.roofHeight * 0.45, tCH = 5.4;
        const tx = b.width * 0.46, tz = b.depth * 0.44;
        pushLocal(turretShaftItems, tx, tSH * 0.5, tz, tR, tSH, tR);
        pushLocal(turretCapItems, tx, tSH + tCH * 0.5 - 0.1, tz, tR, tCH, tR, 0, 0, 0, roofTint);
      }

      const maxWinY = b.ruinState === 'collapsed-roof' ? b.wallHeight * Math.min(...b.collapsedWallRatios) - 1.5 : b.wallHeight * 0.72;
      const upperY = Math.max(b.burialDepth + 2.4, maxWinY);
      const winW = b.district === 'noble' ? 1.52 : 1.2;
      const winH = b.district === 'noble' ? 2.65 : 2.05;
      const addWin = (wx, wy, wz, rotY, sw, sh) => {
        sw = sw || winW; sh = sh || winH;
        pushLocal(winFrameItems, wx, wy, wz, sw, sh, 1, 0, rotY, 0);
        pushLocal(winPaneItems, wx, wy, wz, sw, sh, 1, 0, rotY, 0);
      };
      addWin(-b.width * 0.24, upperY, b.depth * 0.5 + 0.06, 0);
      addWin(b.width * 0.24, upperY, b.depth * 0.5 + 0.06, 0);
      addWin(-b.width * 0.24, upperY, -b.depth * 0.5 - 0.06, Math.PI);
      addWin(b.width * 0.24, upperY, -b.depth * 0.5 - 0.06, Math.PI);
      addWin(b.width * 0.5 + 0.06, upperY, 0, Math.PI / 2);
      addWin(-b.width * 0.5 - 0.06, upperY, 0, -Math.PI / 2);

      if (b.hasDoorway) {
        const doorY = b.burialDepth + 1.45;
        if (doorY + 1.6 < upperY - winH * 0.45) {
          const dw = b.district === 'noble' ? 2.2 : 1.7, dh = b.district === 'noble' ? 3.2 : 2.65;
          pushLocal(winFrameItems, 0, doorY, b.depth * 0.5 + 0.08, dw, dh, 1.35, 0, 0, 0);
          pushLocal(winPaneItems, 0, doorY, b.depth * 0.5 + 0.08, dw, dh, 1.3, 0, 0, 0);
        }
      }
    }

    const meshes = [
      makeInstanced(new T.BoxGeometry(1, 1, 1), mats.stoneMain, wallItems),
      makeInstanced(new T.BoxGeometry(1, 1, 1), mats.stoneDark, darkItems),
      makeInstanced(new T.BoxGeometry(1, 1, 1), mats.stoneTrim, trimItems),
      makeInstanced(createRoofGeo(), mats.roofSlate, roofItems),
      makeInstanced(createGableGeo(), mats.stoneMain, gableItems),
      makeInstanced(createWindowFrameGeo(), mats.stoneTrim, winFrameItems),
      makeInstanced(createWindowPaneGeo(), mats.darkRecess, winPaneItems),
      makeInstanced(new T.CylinderGeometry(0.95, 1.05, 1, 8), mats.stoneDark, turretShaftItems),
      makeInstanced(new T.ConeGeometry(1.18, 1, 8), mats.roofSlate, turretCapItems)
    ];
    for (const m of meshes) if (m) grp.add(m);

    if (mats.contactShadowTex && contactItems.length) {
      const cMesh = makeInstanced(
        new T.PlaneGeometry(1, 1),
        new T.MeshBasicMaterial({ map: mats.contactShadowTex, transparent: true, depthWrite: false, opacity: 0.44 }),
        contactItems
      );
      if (cMesh) grp.add(cMesh);
    }

    // アクロポリス円形擁壁・広場噴水・街灯
    const retainerR = 39.5;
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const rx = Math.cos(ang) * retainerR, rz = Math.sin(ang) * retainerR - 16;
      if (rz > 16 && Math.abs(rx) < 16) continue;
      const gy = groundHeightAt(rx, rz);
      const wallSeg = new T.Mesh(new T.BoxGeometry(11.4, 5.2, 2.2), mats.stoneDark);
      wallSeg.position.set(rx, gy - 0.6, rz);
      wallSeg.rotation.y = -ang + Math.PI / 2;
      grp.add(wallSeg);
      const pil = new T.Mesh(new T.BoxGeometry(1.5, 6.8, 2.5), mats.stoneTrim);
      pil.position.set(rx, gy + 0.2, rz);
      pil.rotation.y = -ang + Math.PI / 2;
      grp.add(pil);
    }

    for (const pl of layout.marketPlazas) {
      const fg = new T.Group();
      fg.position.set(pl.x, pl.groundY - 0.2, pl.z);
      const basin = new T.Mesh(new T.CylinderGeometry(4.4, 4.8, 1.2, 10), mats.stoneDark);
      basin.position.y = 0.6; fg.add(basin);
      const ped = new T.Mesh(new T.CylinderGeometry(0.65, 1.05, 3.2, 8), mats.stoneMain);
      ped.position.y = 1.8; ped.rotation.z = 0.09; fg.add(ped);
      grp.add(fg);
    }

    const lampPostGeo = new T.CylinderGeometry(0.11, 0.16, 4.6, 6);
    const lanternGeo = new T.BoxGeometry(0.54, 0.85, 0.54);
    for (const lamp of layout.streetLamps) {
      const lg = new T.Group();
      lg.position.set(lamp.x, lamp.groundY - 0.18, lamp.z);
      lg.rotation.set(lamp.tiltX, lamp.yaw, lamp.tiltZ);
      const post = new T.Mesh(lampPostGeo, mats.tarnishedBronze);
      post.position.y = 2.3; lg.add(post);
      if (!lamp.brokenTop) {
        const cage = new T.Mesh(lanternGeo, mats.lanternGlow);
        cage.position.set(0.4, 4.4, 0); lg.add(cage);
      }
      grp.add(lg);
    }
    return grp;
  }

  function buildOuterCurtainWall(mats) {
    const T = THREE;
    const grp = new T.Group();
    const layout = getRoyalCapitalLayout();

    for (const seg of layout.wallSegments) {
      const wg = new T.Group();
      wg.position.set(seg.x, seg.groundY - 1.2, seg.z);
      wg.rotation.y = seg.yaw;
      const wall = new T.Mesh(new T.BoxGeometry(4.4, seg.height, seg.length), mats.stoneDark);
      wall.position.y = seg.height / 2;
      wg.add(wall);
      if (!seg.breached) {
        const cap = new T.Mesh(new T.BoxGeometry(5.1, 0.9, seg.length + 0.3), mats.stoneTrim);
        cap.position.y = seg.height + 0.45; wg.add(cap);
        const merlonN = Math.max(2, Math.floor(seg.length / 4.2));
        for (let m = 0; m < merlonN; m++) {
          const mz = -seg.length * 0.44 + (m / Math.max(1, merlonN - 1)) * (seg.length * 0.88);
          const merlon = new T.Mesh(new T.BoxGeometry(1.1, 1.8, 1.9), mats.stoneMain);
          merlon.position.set(1.8, seg.height + 1.4, mz); wg.add(merlon);
        }
      }
      grp.add(wg);
    }

    for (const tw of layout.watchtowers) {
      const tg = new T.Group();
      tg.position.set(tw.x, tw.groundY - 1.2, tw.z);
      const shaft = new T.Mesh(new T.CylinderGeometry(4.2, 4.9, tw.height, 8), mats.stoneMain);
      shaft.position.y = tw.height / 2; tg.add(shaft);
      const collar = new T.Mesh(new T.CylinderGeometry(4.9, 4.5, 1.5, 8), mats.stoneTrim);
      collar.position.y = tw.height - 0.6; tg.add(collar);
      if (!tw.ruinedTop) {
        const cap = new T.Mesh(new T.ConeGeometry(4.6, 8.2, 8), mats.roofSlate);
        cap.position.y = tw.height + 4.1; tg.add(cap);
      } else {
        const shard = new T.Mesh(new T.BoxGeometry(3.4, 3.8, 3.0), mats.stoneDark);
        shard.position.set(-1.4, tw.height + 1.2, 0.8); shard.rotation.z = 0.24; tg.add(shard);
      }
      grp.add(tg);
    }

    // 崩壊した南城門（ツイン門塔）
    const gateZ = 186, gateGy = groundHeightAt(0, gateZ);
    const gateGrp = new T.Group();
    gateGrp.position.set(0, gateGy - 1.5, gateZ);
    for (const side of [-1, 1]) {
      const gH = side === -1 ? 23.5 : 19.2;
      const gTower = new T.Mesh(new T.CylinderGeometry(4.8, 5.5, gH, 8), mats.stoneMain);
      gTower.position.set(side * 13.0, gH / 2, 0); gateGrp.add(gTower);
      const cap = new T.Mesh(new T.ConeGeometry(4.9, 8.0, 8), mats.roofSlate);
      cap.position.set(side * 13.0, gH + 4.0, 0);
      if (side === 1) { cap.rotation.z = -0.22; cap.position.y -= 1.2; }
      gateGrp.add(cap);
    }
    const gateArch = new T.Mesh(createPointedArchRibGeometry(16.0, 15.5, 2.2, 4.6), mats.stoneTrim);
    gateArch.position.set(0, 0, 0);
    gateGrp.add(gateArch);
    grp.add(gateGrp);
    return grp;
  }

  // ---- 遅延構築＆可視管理 ----
  let root = null;
  let cachedBaseY = null;

  function ensureMesh() {
    if (root) return root;
    if (typeof THREE === 'undefined' || !S.gfx || !S.gfx.scene) return null;
    const T = THREE;
    const mats = buildMaterialLibrary();
    const by = baseY();
    cachedBaseY = by;

    root = new T.Group();
    root.name = 'OldRoyalCapital';
    root.position.set(CX, by, CZ);

    root.add(buildAshSeaBasin(mats, by));
    root.add(buildCathedralPalace(mats));
    root.add(buildColonnadeAvenue(mats));
    root.add(buildClocktowerRuins(mats));
    root.add(buildSurroundingRuins(mats));
    root.add(buildGothicCityDistricts(mats));
    root.add(buildOuterCurtainWall(mats));

    S.gfx.scene.add(root);
    return root;
  }

  function update(px, pz) {
    const dist = Math.hypot((px || 0) - CX, (pz || 0) - CZ);
    if (dist < 1850 && !root) ensureMesh();
    if (root) root.visible = dist < 2450;
  }

  S.oldCapital = {
    CX: CX,
    CZ: CZ,
    RADIUS: RADIUS,
    CATHEDRAL_SPECS: CATHEDRAL_SPECS,
    CLOCKTOWER_SPECS: CLOCKTOWER_SPECS,
    baseY: baseY,
    localGroundY: localGroundY,
    surfaceYAt: surfaceYAt,
    isInside: isInside,
    warpTarget: warpTarget,
    ensureMesh: ensureMesh,
    update: update
  };
})(SKY);

/* ==== ワールド単体動作・最小互換スタブ ==== */
(function (S) {
  if (!S.SHIP) S.SHIP = { gear: 1.4, deckTop: 0.4, envelope: { y: 4.5, z: -0.5, rx: 3.1, ry: 2.3, rz: 10.5 }, cols: [] };
  if (!S.state) {
    S.state = {
      v: 1, hour: 10.0, day: 1,
      player: { x: 0, y: 15, z: 0, yaw: 0, pitch: 0, mode: 'foot', light: false },
      ship: { x: 0, y: 15, z: 0, yaw: 0, landed: true, light: false },
      looted: {}, discovered: {}, regions: {}, relics: {}, surveyed: {}, sensed: {}, tips: {}
    };
  }
  if (!S.game) {
    S.game = {
      rt: { weather: { cur: 'clear', target: 'clear', k: 1 }, speed: 0, dgSpeed: 0 },
      weatherParams: function () {
        return { id: 'clear', pk: 0, wind: 0.2, dark: 0, fog: 1, tint: null, tintK: 0, particles: null, hull: 0, name: '晴れ' };
      },
      isNight: function () { return S.state.hour < 5.5 || S.state.hour > 19.0; }
    };
  }
  if (S._gfx && !S._gfx.buildShip) {
    S._gfx.buildShip = function () {
      return { group: new THREE.Group(), props: [], hull: null, env: null, inst: null };
    };
  }
  if (S.gfx && !S.gfx.buildBike) {
    S.gfx.buildBike = function () {};
  }
})(SKY);
