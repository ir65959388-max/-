import * as THREE from 'three';

export interface ProceduralTextureSet {
  courtyardStone: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  nightAsphalt: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  shibuyaCrosswalk: THREE.CanvasTexture;
  buildingFacade: THREE.CanvasTexture;
  buildingBump: THREE.CanvasTexture;
  schoolWall: THREE.CanvasTexture;
  concreteWall: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  woodPlank: THREE.CanvasTexture;
  roofTile: THREE.CanvasTexture;
  shojiGrid: THREE.CanvasTexture;
  neonSignA: THREE.CanvasTexture;
  neonSignB: THREE.CanvasTexture;
  neonSignC: THREE.CanvasTexture;
  vendingFront: THREE.CanvasTexture;
  verticalSignA: THREE.CanvasTexture;
  verticalSignB: THREE.CanvasTexture;
  lightPool: THREE.CanvasTexture;
  craterDecal: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  lavaFloor: THREE.CanvasTexture;
  flowerFloor: THREE.CanvasTexture;
  shadowSea: THREE.CanvasTexture;
  voidFloor: THREE.CanvasTexture;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextureSet {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // 1. Stone courtyard tiles (Hub) + linear bump map
  const [stoneC, stoneCtx] = makeCanvas(512, 512);
  const [stoneBC, stoneBCtx] = makeCanvas(512, 512);
  stoneCtx.fillStyle = '#262123';
  stoneCtx.fillRect(0, 0, 512, 512);
  stoneBCtx.fillStyle = '#181818';
  stoneBCtx.fillRect(0, 0, 512, 512);
  const tile = 64;
  for (let row = 0; row < 8; row++) {
    const offset = (row % 2) * 32;
    for (let col = -1; col < 9; col++) {
      const x = col * tile + offset;
      const y = row * tile;
      const hash = ((row * 37 + (col + 4) * 19) & 255) / 255;
      const base = Math.floor(54 + hash * 26);
      stoneCtx.fillStyle = `rgb(${base + 8}, ${base + 2}, ${base + 4})`;
      stoneCtx.fillRect(x + 3, y + 3, tile - 6, tile - 6);

      // Subtle bevel highlight & shadow inside stone
      stoneCtx.fillStyle = 'rgba(255,235,220,0.08)';
      stoneCtx.fillRect(x + 3, y + 3, tile - 6, 4);
      stoneCtx.fillStyle = 'rgba(12,8,10,0.22)';
      stoneCtx.fillRect(x + 3, y + tile - 7, tile - 6, 4);

      // Subtle weathering / moss flecks near mortar
      if (hash > 0.72) {
        stoneCtx.fillStyle = 'rgba(58, 76, 52, 0.28)';
        stoneCtx.fillRect(x + 4, y + tile - 10, 14, 5);
      }

      const bVal = Math.floor(175 + hash * 55);
      stoneBCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      stoneBCtx.fillRect(x + 3, y + 3, tile - 6, tile - 6);
    }
  }
  // Fine stone grain
  for (let i = 0; i < 4000; i++) {
    const gx = (i * 97) % 512;
    const gy = (i * 211) % 512;
    stoneCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    stoneCtx.fillRect(gx, gy, 2, 2);
    stoneBCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.1)';
    stoneBCtx.fillRect(gx, gy, 2, 2);
  }
  const courtyardStone = finalizeTexture(stoneC, maxAniso, 16, 16, true);
  const stoneBump = finalizeTexture(stoneBC, maxAniso, 16, 16, false);

  // 2. Dark urban night asphalt + bump map
  const [asphC, asphCtx] = makeCanvas(512, 512);
  const [asphBC, asphBCtx] = makeCanvas(512, 512);
  asphCtx.fillStyle = '#151820';
  asphCtx.fillRect(0, 0, 512, 512);
  asphBCtx.fillStyle = '#808080';
  asphBCtx.fillRect(0, 0, 512, 512);

  // Subtle dark tar patches & damp variation
  for (let i = 0; i < 18; i++) {
    const px = (i * 139) % 512;
    const py = (i * 227) % 512;
    const rad = 28 + (i % 45);
    const g = asphCtx.createRadialGradient(px, py, 4, px, py, rad);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(30,36,48,0.45)' : 'rgba(10,12,18,0.45)');
    g.addColorStop(1, 'rgba(20,24,32,0)');
    asphCtx.fillStyle = g;
    asphCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 10000; i++) {
    const x = (i * 73 + (i >> 4) * 19) % 512;
    const y = (i * 197 + (i >> 3) * 11) % 512;
    const v = 18 + (i % 28);
    asphCtx.fillStyle = `rgba(${v},${v + 3},${v + 9},0.48)`;
    asphCtx.fillRect(x, y, 2, 2);
    const bv = 100 + (i % 65);
    asphBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    asphBCtx.fillRect(x, y, 2, 2);
  }
  // Hairline asphalt cracks
  asphCtx.strokeStyle = 'rgba(8, 10, 14, 0.72)';
  asphCtx.lineWidth = 1.5;
  asphBCtx.strokeStyle = '#202020';
  asphBCtx.lineWidth = 2;
  for (let c = 0; c < 6; c++) {
    let cx = (c * 87 + 40) % 512;
    let cy = (c * 141 + 20) % 512;
    asphCtx.beginPath();
    asphBCtx.beginPath();
    asphCtx.moveTo(cx, cy);
    asphBCtx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += ((c * 13 + s * 31) % 50) - 25;
      cy += ((c * 29 + s * 17) % 50) - 10;
      asphCtx.lineTo(cx, cy);
      asphBCtx.lineTo(cx, cy);
    }
    asphCtx.stroke();
    asphBCtx.stroke();
  }
  const nightAsphalt = finalizeTexture(asphC, maxAniso, 26, 26, true);
  const asphaltBump = finalizeTexture(asphBC, maxAniso, 26, 26, false);

  // 3. Shibuya scramble crossing center decal
  const [crossC, crossCtx] = makeCanvas(1024, 1024);
  crossCtx.fillStyle = '#141720';
  crossCtx.fillRect(0, 0, 1024, 1024);
  // Granular asphalt base
  for (let i = 0; i < 9000; i++) {
    const x = (i * 151) % 1024;
    const y = (i * 313) % 1024;
    const v = 20 + (i % 18);
    crossCtx.fillStyle = `rgba(${v},${v + 2},${v + 8},0.35)`;
    crossCtx.fillRect(x, y, 3, 3);
  }
  // Yellow lane divider lines leading into junction
  crossCtx.fillStyle = 'rgba(234, 179, 8, 0.55)';
  crossCtx.fillRect(508, 0, 8, 90);
  crossCtx.fillRect(508, 934, 8, 90);
  crossCtx.fillRect(0, 508, 90, 8);
  crossCtx.fillRect(934, 508, 90, 8);

  // Stop lines
  crossCtx.fillStyle = 'rgba(226, 232, 240, 0.62)';
  crossCtx.fillRect(160, 16, 704, 12);
  crossCtx.fillRect(160, 996, 704, 12);
  crossCtx.fillRect(16, 160, 12, 704);
  crossCtx.fillRect(996, 160, 12, 704);

  // Perimeter zebra stripes
  crossCtx.fillStyle = 'rgba(226, 232, 240, 0.68)';
  for (let i = 180; i <= 820; i += 44) {
    crossCtx.fillRect(i, 48, 22, 108);
    crossCtx.fillRect(i, 868, 22, 108);
    crossCtx.fillRect(48, i, 108, 22);
    crossCtx.fillRect(868, i, 108, 22);
  }
  // Diagonal Scramble stripes
  crossCtx.save();
  crossCtx.translate(512, 512);
  crossCtx.rotate(Math.PI / 4);
  for (let i = -330; i <= 330; i += 46) {
    crossCtx.fillRect(i, -48, 22, 96);
  }
  crossCtx.rotate(Math.PI / 2);
  for (let i = -330; i <= 330; i += 46) {
    crossCtx.fillRect(i, -48, 22, 96);
  }
  crossCtx.restore();
  // Subtle manhole covers
  crossCtx.strokeStyle = 'rgba(90, 102, 120, 0.45)';
  crossCtx.lineWidth = 4;
  crossCtx.beginPath();
  crossCtx.arc(410, 410, 16, 0, Math.PI * 2);
  crossCtx.stroke();
  crossCtx.beginPath();
  crossCtx.arc(620, 610, 16, 0, Math.PI * 2);
  crossCtx.stroke();
  const shibuyaCrosswalk = finalizeTexture(crossC, maxAniso, 1, 1, true);

  // 4. Night city building curtain-wall facade + structural bump map
  const [facC, facCtx] = makeCanvas(512, 512);
  const [facBC, facBCtx] = makeCanvas(512, 512);
  facCtx.fillStyle = '#121620';
  facCtx.fillRect(0, 0, 512, 512);
  facBCtx.fillStyle = '#d8d8d8';
  facBCtx.fillRect(0, 0, 512, 512);

  // Floor spandrel beams & vertical aluminum mullions
  facCtx.fillStyle = '#202838';
  for (let y = 0; y < 512; y += 32) {
    facCtx.fillRect(0, y, 512, 8);
    facBCtx.fillStyle = '#ffffff';
    facBCtx.fillRect(0, y, 512, 8);
  }
  for (let x = 0; x < 512; x += 32) {
    facCtx.fillStyle = '#1d2534';
    facCtx.fillRect(x, 0, 5, 512);
    facBCtx.fillStyle = '#f0f0f0';
    facBCtx.fillRect(x, 0, 5, 512);
  }
  // Recessed windows with interior blinds & varied lighting
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 16; col++) {
      const h = (row * 37 + col * 19 + ((row ^ col) * 7)) % 23;
      const wx = col * 32 + 6;
      const wy = row * 32 + 9;
      let fill = '#0b1019';
      if (h === 0 || h === 7) fill = '#8ab4e8';
      else if (h === 2) fill = '#dbeafe';
      else if (h === 5 || h === 14) fill = '#d8b474';
      else if (h === 11) fill = '#475569';
      else if (h === 18) fill = '#67e8f9';

      facCtx.fillStyle = fill;
      facCtx.fillRect(wx, wy, 22, 20);

      // Interior ceiling gradient or dark blinds for realism
      facCtx.fillStyle = 'rgba(0,0,0,0.34)';
      facCtx.fillRect(wx, wy + 13, 22, 7);
      facCtx.fillStyle = 'rgba(255,255,255,0.12)';
      facCtx.fillRect(wx, wy, 22, 3);

      // Window recess in bump map
      facBCtx.fillStyle = '#383838';
      facBCtx.fillRect(wx, wy, 22, 20);
    }
  }
  const buildingFacade = finalizeTexture(facC, maxAniso, 2, 3, true);
  const buildingBump = finalizeTexture(facBC, maxAniso, 2, 3, false);

  // 5. Japanese concrete school wall (higher contrast tile + aluminum window frames)
  const [schC, schCtx] = makeCanvas(512, 512);
  schCtx.fillStyle = '#343a46';
  schCtx.fillRect(0, 0, 512, 512);
  // Subtle ceramic tile grid
  schCtx.strokeStyle = 'rgba(20, 24, 32, 0.35)';
  schCtx.lineWidth = 1;
  for (let i = 0; i < 512; i += 16) {
    schCtx.beginPath();
    schCtx.moveTo(i, 0);
    schCtx.lineTo(i, 512);
    schCtx.stroke();
    schCtx.beginPath();
    schCtx.moveTo(0, i);
    schCtx.lineTo(512, i);
    schCtx.stroke();
  }
  for (let row = 0; row < 4; row++) {
    const y = row * 128;
    // Floor concrete slab edge
    schCtx.fillStyle = '#232833';
    schCtx.fillRect(0, y, 512, 24);
    schCtx.fillStyle = '#475062';
    schCtx.fillRect(0, y + 24, 512, 4);
    for (let col = 0; col < 8; col++) {
      const lit = (row * 5 + col * 3) % 7 === 0 || (row === 1 && col === 4);
      const wx = col * 64 + 6;
      const wy = y + 34;
      schCtx.fillStyle = lit ? '#a8cbec' : '#101520';
      schCtx.fillRect(wx, wy, 52, 68);
      // Window interior shadow & cross sash
      if (lit) {
        schCtx.fillStyle = 'rgba(255,255,255,0.28)';
        schCtx.fillRect(wx + 4, wy + 6, 44, 12);
      }
      schCtx.strokeStyle = '#525c70';
      schCtx.lineWidth = 3;
      schCtx.strokeRect(wx, wy, 52, 68);
      schCtx.beginPath();
      schCtx.moveTo(wx + 26, wy);
      schCtx.lineTo(wx + 26, wy + 68);
      schCtx.moveTo(wx, wy + 22);
      schCtx.lineTo(wx + 52, wy + 22);
      schCtx.stroke();
    }
  }
  const schoolWall = finalizeTexture(schC, maxAniso, 2, 1, true);

  // 6. Brutalist poured concrete wall + bump map (Detention Center & Shinjuku ruins)
  const [conC, conCtx] = makeCanvas(512, 512);
  const [conBC, conBCtx] = makeCanvas(512, 512);
  conCtx.fillStyle = '#2a2e37';
  conCtx.fillRect(0, 0, 512, 512);
  conBCtx.fillStyle = '#909090';
  conBCtx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 4; col++) {
      const px = col * 128;
      const py = row * 64;
      const v = 38 + ((row * 17 + col * 29) % 14);
      conCtx.fillStyle = `rgb(${v},${v + 3},${v + 8})`;
      conCtx.fillRect(px + 2, py + 2, 124, 60);
      conCtx.strokeStyle = 'rgba(10,12,16,0.65)';
      conCtx.lineWidth = 2;
      conCtx.strokeRect(px + 1, py + 1, 126, 62);
      // Formwork tie holes
      conCtx.fillStyle = '#12151c';
      conBCtx.fillStyle = '#151515';
      for (const tx of [24, 104]) {
        for (const ty of [18, 46]) {
          conCtx.beginPath();
          conCtx.arc(px + tx, py + ty, 3, 0, Math.PI * 2);
          conCtx.fill();
          conBCtx.beginPath();
          conBCtx.arc(px + tx, py + ty, 3.5, 0, Math.PI * 2);
          conBCtx.fill();
        }
      }
      // Vertical rain grime streaks
      if ((row + col) % 3 === 0) {
        const g = conCtx.createLinearGradient(0, py, 0, py + 64);
        g.addColorStop(0, 'rgba(10,12,16,0.42)');
        g.addColorStop(1, 'rgba(10,12,16,0)');
        conCtx.fillStyle = g;
        conCtx.fillRect(px + 14, py, 26, 64);
      }
    }
  }
  const concreteWall = finalizeTexture(conC, maxAniso, 3, 2, true);
  const concreteBump = finalizeTexture(conBC, maxAniso, 3, 2, false);

  // 7. Dark traditional wood plank (Hub Jujutsu High)
  const [woodC, woodCtx] = makeCanvas(512, 512);
  woodCtx.fillStyle = '#33221c';
  woodCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    const shade = y % 64 === 0 ? 58 : 46;
    woodCtx.fillStyle = `rgb(${shade + 12}, ${shade - 4}, ${shade - 12})`;
    woodCtx.fillRect(0, y, 512, 30);
    // Subtle wood grain lines
    woodCtx.fillStyle = 'rgba(20,10,6,0.25)';
    woodCtx.fillRect(0, y + 10, 512, 2);
    woodCtx.fillRect(0, y + 21, 512, 1);
    woodCtx.fillStyle = 'rgba(12,6,4,0.65)';
    woodCtx.fillRect(0, y + 30, 512, 2);
  }
  // Vertical board joints
  woodCtx.fillStyle = 'rgba(14,8,6,0.55)';
  for (let row = 0; row < 16; row++) {
    const jx = ((row * 173) % 440) + 32;
    woodCtx.fillRect(jx, row * 32, 3, 32);
  }
  const woodPlank = finalizeTexture(woodC, maxAniso, 3, 2, true);

  // 8. Traditional Japanese Kawara Roof Tiles
  const [roofC, roofCtx] = makeCanvas(512, 512);
  roofCtx.fillStyle = '#1b1f27';
  roofCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    for (let x = 0; x < 512; x += 32) {
      const grad = roofCtx.createLinearGradient(x, y, x + 32, y);
      grad.addColorStop(0, '#14171e');
      grad.addColorStop(0.45, '#303746');
      grad.addColorStop(0.8, '#232834');
      grad.addColorStop(1, '#11141b');
      roofCtx.fillStyle = grad;
      roofCtx.fillRect(x, y, 32, 29);
      roofCtx.fillStyle = 'rgba(0,0,0,0.6)';
      roofCtx.fillRect(x, y + 29, 32, 3);
    }
  }
  const roofTile = finalizeTexture(roofC, maxAniso, 6, 4, true);

  // 9. Warm Shoji Lattice Window Grid (Hub)
  const [shojiC, shojiCtx] = makeCanvas(512, 256);
  const shojiGrad = shojiCtx.createLinearGradient(0, 0, 0, 256);
  shojiGrad.addColorStop(0, '#fde6b6');
  shojiGrad.addColorStop(0.55, '#eab373');
  shojiGrad.addColorStop(1, '#c2783e');
  shojiCtx.fillStyle = shojiGrad;
  shojiCtx.fillRect(0, 0, 512, 256);
  shojiCtx.strokeStyle = '#2d1c16';
  shojiCtx.lineWidth = 6;
  for (let x = 0; x <= 512; x += 32) {
    shojiCtx.beginPath();
    shojiCtx.moveTo(x, 0);
    shojiCtx.lineTo(x, 256);
    shojiCtx.stroke();
  }
  for (let y = 0; y <= 256; y += 32) {
    shojiCtx.beginPath();
    shojiCtx.moveTo(0, y);
    shojiCtx.lineTo(512, y);
    shojiCtx.stroke();
  }
  shojiCtx.lineWidth = 14;
  shojiCtx.strokeRect(0, 0, 512, 256);
  const shojiGrid = finalizeTexture(shojiC, maxAniso, 3, 1, true);

  // 10. Shibuya Neon Billboards (3 distinct stylized Japanese urban signage canvases)
  const makeBillboard = (
    bg: string,
    accent: string,
    accent2: string,
    title: string,
    sub: string,
    vertical = false,
  ): THREE.CanvasTexture => {
    const [bc, bctx] = makeCanvas(vertical ? 256 : 512, vertical ? 512 : 256);
    const w = bc.width;
    const h = bc.height;
    bctx.fillStyle = bg;
    bctx.fillRect(0, 0, w, h);

    // Subtle scanline & graphic diagonal slash
    bctx.fillStyle = accent;
    bctx.globalAlpha = 0.22;
    bctx.beginPath();
    bctx.moveTo(0, h * 0.72);
    bctx.lineTo(w, h * 0.32);
    bctx.lineTo(w, h);
    bctx.lineTo(0, h);
    bctx.closePath();
    bctx.fill();
    bctx.globalAlpha = 1;

    // Luminous border frame
    bctx.strokeStyle = accent;
    bctx.lineWidth = 8;
    bctx.strokeRect(10, 10, w - 20, h - 20);
    bctx.strokeStyle = accent2;
    bctx.lineWidth = 3;
    bctx.strokeRect(22, 22, w - 44, h - 44);

    bctx.textAlign = 'center';
    bctx.textBaseline = 'middle';
    if (vertical) {
      bctx.fillStyle = '#ffffff';
      bctx.font = '900 72px "Shippori Mincho", sans-serif';
      const chars = Array.from(title);
      chars.forEach((ch, idx) => {
        bctx.fillText(ch, w * 0.5, 96 + idx * 88);
      });
      bctx.fillStyle = accent2;
      bctx.font = '700 24px sans-serif';
      bctx.fillText(sub, w * 0.5, h - 48);
    } else {
      bctx.fillStyle = '#ffffff';
      bctx.font = '900 78px "Shippori Mincho", sans-serif';
      bctx.fillText(title, w * 0.5, h * 0.44);
      bctx.fillStyle = accent2;
      bctx.font = '700 28px sans-serif';
      bctx.fillText(sub, w * 0.5, h * 0.76);
    }
    return finalizeTexture(bc, maxAniso, 1, 1, true);
  };

  const neonSignA = makeBillboard('#091326', '#38bdf8', '#f5d061', 'SHIBUYA', 'スクランブル中央', false);
  const neonSignB = makeBillboard('#1f091c', '#f43f5e', '#fbbf24', '渋谷駅前', 'TOBARI 20:31', true);
  const neonSignC = makeBillboard('#0a191f', '#2dd4bf', '#e2e8f0', '新宿決戦', '立入禁止区域', false);

  // 11. Shinjuku Blast Crater / Scorched Fracture Decal
  const [cratC, cratCtx] = makeCanvas(512, 512);
  cratCtx.clearRect(0, 0, 512, 512);
  const cratGrad = cratCtx.createRadialGradient(256, 256, 18, 256, 256, 240);
  cratGrad.addColorStop(0, 'rgba(8, 4, 6, 0.92)');
  cratGrad.addColorStop(0.32, 'rgba(34, 12, 10, 0.78)');
  cratGrad.addColorStop(0.62, 'rgba(20, 14, 18, 0.42)');
  cratGrad.addColorStop(1, 'rgba(15, 12, 16, 0)');
  cratCtx.fillStyle = cratGrad;
  cratCtx.fillRect(0, 0, 512, 512);
  // Radial fracture cracks + glowing ember core lines
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2 + (i % 3) * 0.08;
    cratCtx.beginPath();
    cratCtx.moveTo(256, 256);
    let r = 20;
    for (let s = 1; s <= 6; s++) {
      r += 24 + ((i * 7 + s * 13) % 18);
      const jitter = (((i + s) % 5) - 2) * 0.06;
      cratCtx.lineTo(256 + Math.cos(ang + jitter) * r, 256 + Math.sin(ang + jitter) * r);
    }
    cratCtx.strokeStyle = i % 3 === 0 ? 'rgba(249, 115, 22, 0.65)' : 'rgba(6, 5, 8, 0.88)';
    cratCtx.lineWidth = i % 3 === 0 ? 3 : 4;
    cratCtx.stroke();
  }
  const craterDecal = finalizeTexture(cratC, maxAniso, 1, 1, true);

  // 12. Soft radial contact shadow
  const [shadC, shadCtx] = makeCanvas(256, 256);
  const grad = shadCtx.createRadialGradient(128, 128, 16, 128, 128, 122);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.32)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  shadCtx.fillStyle = grad;
  shadCtx.fillRect(0, 0, 256, 256);
  const contactShadow = finalizeTexture(shadC, maxAniso, 1, 1, true);

  // 13. Lava domain floor (Jogo)
  const [lavaC, lavaCtx] = makeCanvas(512, 512);
  lavaCtx.fillStyle = '#1b0b08';
  lavaCtx.fillRect(0, 0, 512, 512);
  lavaCtx.strokeStyle = '#ff5714';
  lavaCtx.lineWidth = 5;
  for (let i = 0; i < 24; i++) {
    lavaCtx.beginPath();
    let x = (i * 89) % 512;
    let y = (i * 53) % 512;
    lavaCtx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += ((i + s * 17) % 90) - 45;
      y += ((i * 3 + s * 29) % 90) - 45;
      lavaCtx.lineTo(x, y);
    }
    lavaCtx.stroke();
  }
  const lavaFloor = finalizeTexture(lavaC, maxAniso, 10, 10, true);

  // 14. Flower domain floor (Hanami)
  const [flwC, flwCtx] = makeCanvas(512, 512);
  flwCtx.fillStyle = '#1b3622';
  flwCtx.fillRect(0, 0, 512, 512);
  const petalColors = ['#f9a8d4', '#fde68a', '#f8fafc', '#fca5a5', '#c4b5fd'];
  for (let i = 0; i < 240; i++) {
    const x = (i * 137) % 512;
    const y = (i * 223) % 512;
    flwCtx.fillStyle = petalColors[i % petalColors.length];
    flwCtx.beginPath();
    flwCtx.arc(x, y, 4 + (i % 4), 0, Math.PI * 2);
    flwCtx.fill();
  }
  const flowerFloor = finalizeTexture(flwC, maxAniso, 12, 12, true);

  // 15. Shadow sea (Megumi)
  const [shdC, shdCtx] = makeCanvas(512, 512);
  shdCtx.fillStyle = '#06070c';
  shdCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 40; i++) {
    shdCtx.strokeStyle = 'rgba(59, 130, 246, 0.22)';
    shdCtx.lineWidth = 3;
    shdCtx.beginPath();
    shdCtx.arc((i * 97) % 512, (i * 151) % 512, 24 + (i % 55), 0, Math.PI * 2);
    shdCtx.stroke();
  }
  const shadowSea = finalizeTexture(shdC, maxAniso, 10, 10, true);

  // 16. Void floor (Gojo)
  const [voidC, voidCtx] = makeCanvas(512, 512);
  voidCtx.fillStyle = '#040611';
  voidCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 360; i++) {
    const x = (i * 179) % 512;
    const y = (i * 263) % 512;
    voidCtx.fillStyle = i % 5 === 0 ? 'rgba(125, 211, 252, 0.85)' : 'rgba(255,255,255,0.6)';
    voidCtx.fillRect(x, y, 2, 2);
  }
  const voidFloor = finalizeTexture(voidC, maxAniso, 10, 10, true);

  // 17. Japanese Vending Machine Front Display (softly lit 3-tier beverage showcase)
  const [vendC, vendCtx] = makeCanvas(256, 512);
  vendCtx.fillStyle = '#1b202a';
  vendCtx.fillRect(0, 0, 256, 512);
  // Subtle metallic bevel border
  vendCtx.strokeStyle = '#334155';
  vendCtx.lineWidth = 8;
  vendCtx.strokeRect(4, 4, 248, 504);
  // Illuminated upper beverage showcase window
  const showcaseGrad = vendCtx.createLinearGradient(0, 26, 0, 290);
  showcaseGrad.addColorStop(0, '#dbeafe');
  showcaseGrad.addColorStop(0.55, '#bfdbfe');
  showcaseGrad.addColorStop(1, '#93c5fd');
  vendCtx.fillStyle = showcaseGrad;
  vendCtx.fillRect(18, 26, 220, 256);
  // 3 display shelves with miniature drink cans/bottles & cold(blue)/hot(red) price strips
  const canPalette = ['#dc2626', '#2563eb', '#16a34a', '#d97706', '#0284c7', '#475569', '#ea580c'];
  for (let row = 0; row < 3; row++) {
    const sy = 42 + row * 82;
    // Soft white backlight strip behind cans
    vendCtx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    vendCtx.fillRect(22, sy, 212, 50);
    for (let col = 0; col < 7; col++) {
      const cx = 28 + col * 29;
      vendCtx.fillStyle = canPalette[(row * 5 + col) % canPalette.length];
      vendCtx.fillRect(cx, sy + 10, 18, 38);
      vendCtx.fillStyle = 'rgba(255,255,255,0.45)';
      vendCtx.fillRect(cx + 3, sy + 14, 4, 28);
    }
    // Shelf bar & cold/hot bar
    vendCtx.fillStyle = '#1e293b';
    vendCtx.fillRect(18, sy + 50, 220, 8);
    vendCtx.fillStyle = row === 2 ? '#ef4444' : '#38bdf8';
    vendCtx.fillRect(22, sy + 59, 212, 7);
    // Small push buttons
    for (let col = 0; col < 7; col++) {
      vendCtx.fillStyle = '#e2e8f0';
      vendCtx.fillRect(30 + col * 29, sy + 68, 14, 6);
    }
  }
  // Middle dark control strip (coin slot & digital indicator)
  vendCtx.fillStyle = '#11161f';
  vendCtx.fillRect(18, 294, 220, 56);
  vendCtx.fillStyle = '#38bdf8';
  vendCtx.fillRect(166, 308, 46, 16);
  vendCtx.fillStyle = '#475569';
  vendCtx.fillRect(34, 306, 84, 30);
  // Lower recessed dispense flap
  vendCtx.fillStyle = '#0c1017';
  vendCtx.fillRect(26, 372, 204, 96);
  vendCtx.strokeStyle = '#334155';
  vendCtx.lineWidth = 4;
  vendCtx.strokeRect(26, 372, 204, 96);
  const vendingFront = finalizeTexture(vendC, maxAniso, 1, 1, true);
  vendingFront.wrapS = THREE.ClampToEdgeWrapping;
  vendingFront.wrapT = THREE.ClampToEdgeWrapping;

  // 18. Restrained Japanese Vertical Projecting Shop Signs (袖看板)
  const makeVerticalShopSign = (
    bg: string,
    border: string,
    textCol: string,
    accentCol: string,
    chars: string[],
    footer: string,
  ): THREE.CanvasTexture => {
    const [sc, sctx] = makeCanvas(128, 384);
    sctx.fillStyle = bg;
    sctx.fillRect(0, 0, 128, 384);
    sctx.strokeStyle = border;
    sctx.lineWidth = 6;
    sctx.strokeRect(8, 8, 112, 368);
    // Subtle header accent bar
    sctx.fillStyle = accentCol;
    sctx.fillRect(16, 16, 96, 14);

    sctx.fillStyle = textCol;
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.font = '700 52px "Shippori Mincho", sans-serif';
    const spacing = 68;
    const startY = 82;
    chars.forEach((ch, idx) => {
      sctx.fillText(ch, 64, startY + idx * spacing);
    });

    sctx.fillStyle = accentCol;
    sctx.font = '600 18px sans-serif';
    sctx.fillText(footer, 64, 352);

    const tex = finalizeTexture(sc, maxAniso, 1, 1, true);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  };

  const verticalSignA = makeVerticalShopSign(
    '#0e1a2b',
    '#475569',
    '#e2e8f0',
    '#7dd3fc',
    ['純', '喫', '茶', '店'],
    '2F / OPEN',
  );
  const verticalSignB = makeVerticalShopSign(
    '#201218',
    '#644752',
    '#f5e6d3',
    '#f59e0b',
    ['書', '店', '文', '具'],
    'B1F - 3F',
  );

  // 19. Soft Radial Light Pool Texture (for streetlight & vending ground glow pools)
  const [lpC, lpCtx] = makeCanvas(256, 256);
  lpCtx.clearRect(0, 0, 256, 256);
  const lpGrad = lpCtx.createRadialGradient(128, 128, 4, 128, 128, 124);
  lpGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
  lpGrad.addColorStop(0.28, 'rgba(255, 255, 255, 0.45)');
  lpGrad.addColorStop(0.62, 'rgba(255, 255, 255, 0.14)');
  lpGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  lpCtx.fillStyle = lpGrad;
  lpCtx.fillRect(0, 0, 256, 256);
  const lightPool = finalizeTexture(lpC, maxAniso, 1, 1, true);
  lightPool.wrapS = THREE.ClampToEdgeWrapping;
  lightPool.wrapT = THREE.ClampToEdgeWrapping;

  return {
    courtyardStone,
    stoneBump,
    nightAsphalt,
    asphaltBump,
    shibuyaCrosswalk,
    buildingFacade,
    buildingBump,
    schoolWall,
    concreteWall,
    concreteBump,
    woodPlank,
    roofTile,
    shojiGrid,
    neonSignA,
    neonSignB,
    neonSignC,
    vendingFront,
    verticalSignA,
    verticalSignB,
    lightPool,
    craterDecal,
    contactShadow,
    lavaFloor,
    flowerFloor,
    shadowSea,
    voidFloor,
  };
}
