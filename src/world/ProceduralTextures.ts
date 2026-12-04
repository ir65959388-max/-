import * as THREE from 'three';

export interface ProceduralTextureSet {
  courtyardStone: THREE.CanvasTexture;
  nightAsphalt: THREE.CanvasTexture;
  shibuyaCrosswalk: THREE.CanvasTexture;
  buildingFacade: THREE.CanvasTexture;
  schoolWall: THREE.CanvasTexture;
  woodPlank: THREE.CanvasTexture;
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

  // 1. Stone courtyard tiles (Hub)
  const [stoneC, stoneCtx] = makeCanvas(512, 512);
  stoneCtx.fillStyle = '#3c3638';
  stoneCtx.fillRect(0, 0, 512, 512);
  const tile = 64;
  for (let y = 0; y < 512; y += tile) {
    for (let x = 0; x < 512; x += tile) {
      const shade = 52 + ((x * 7 + y * 13) % 18);
      stoneCtx.fillStyle = `rgb(${shade + 6}, ${shade + 1}, ${shade + 3})`;
      stoneCtx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      stoneCtx.strokeStyle = 'rgba(20,16,18,0.65)';
      stoneCtx.lineWidth = 2;
      stoneCtx.strokeRect(x + 1, y + 1, tile - 2, tile - 2);
    }
  }
  const courtyardStone = finalizeTexture(stoneC, maxAniso, 14, 14);

  // 2. Dark night asphalt
  const [asphC, asphCtx] = makeCanvas(512, 512);
  asphCtx.fillStyle = '#181b22';
  asphCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const x = (i * 73) % 512;
    const y = (i * 197) % 512;
    const v = 22 + (i % 24);
    asphCtx.fillStyle = `rgba(${v},${v + 2},${v + 8},0.45)`;
    asphCtx.fillRect(x, y, 2, 2);
  }
  // Subtle road lane dashes
  asphCtx.fillStyle = 'rgba(203, 213, 225, 0.22)';
  asphCtx.fillRect(252, 20, 8, 90);
  asphCtx.fillRect(252, 190, 8, 90);
  asphCtx.fillRect(252, 360, 8, 90);
  const nightAsphalt = finalizeTexture(asphC, maxAniso, 24, 24);

  // 3. Shibuya scramble crossing center decal
  const [crossC, crossCtx] = makeCanvas(512, 512);
  crossCtx.fillStyle = '#151820';
  crossCtx.fillRect(0, 0, 512, 512);
  crossCtx.fillStyle = 'rgba(226, 232, 240, 0.58)';
  // Four perimeter crosswalk stripes
  for (let i = 90; i <= 410; i += 28) {
    crossCtx.fillRect(i, 24, 14, 54);
    crossCtx.fillRect(i, 434, 14, 54);
    crossCtx.fillRect(24, i, 54, 14);
    crossCtx.fillRect(434, i, 54, 14);
  }
  // Diagonal scramble stripes
  crossCtx.save();
  crossCtx.translate(256, 256);
  crossCtx.rotate(Math.PI / 4);
  for (let i = -150; i <= 150; i += 28) {
    crossCtx.fillRect(i, -26, 14, 52);
  }
  crossCtx.rotate(Math.PI / 2);
  for (let i = -150; i <= 150; i += 28) {
    crossCtx.fillRect(i, -26, 14, 52);
  }
  crossCtx.restore();
  const shibuyaCrosswalk = finalizeTexture(crossC, maxAniso, 1, 1);

  // 4. Night city building facade with cool/amber lit windows
  const [facC, facCtx] = makeCanvas(512, 512);
  facCtx.fillStyle = '#141821';
  facCtx.fillRect(0, 0, 512, 512);
  // Vertical architectural mullions
  facCtx.fillStyle = '#1e2432';
  for (let x = 0; x < 512; x += 32) {
    facCtx.fillRect(x, 0, 4, 512);
  }
  for (let y = 0; y < 512; y += 32) {
    facCtx.fillRect(0, y, 512, 6);
  }
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 16; col++) {
      const h = (row * 31 + col * 17) % 19;
      let fill = '#0f141e';
      if (h === 0 || h === 5) fill = '#7da2c9';
      else if (h === 2) fill = '#cbd5e1';
      else if (h === 9) fill = '#c9a66b';
      else if (h === 12) fill = '#334155';
      facCtx.fillStyle = fill;
      facCtx.fillRect(col * 32 + 6, row * 32 + 8, 20, 18);
    }
  }
  const buildingFacade = finalizeTexture(facC, maxAniso, 2, 4);

  // 5. Japanese concrete school wall
  const [schC, schCtx] = makeCanvas(512, 512);
  schCtx.fillStyle = '#2b303a';
  schCtx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 4; row++) {
    const y = row * 128;
    schCtx.fillStyle = '#20242d';
    schCtx.fillRect(0, y, 512, 22);
    for (let col = 0; col < 8; col++) {
      const lit = (row + col * 3) % 7 === 0;
      schCtx.fillStyle = lit ? '#9cb7d4' : '#131720';
      schCtx.fillRect(col * 64 + 8, y + 32, 48, 66);
      schCtx.strokeStyle = '#3b4252';
      schCtx.lineWidth = 3;
      schCtx.strokeRect(col * 64 + 8, y + 32, 48, 66);
    }
  }
  const schoolWall = finalizeTexture(schC, maxAniso, 2, 1);

  // 6. Dark traditional wood plank (Hub Jujutsu High)
  const [woodC, woodCtx] = makeCanvas(512, 512);
  woodCtx.fillStyle = '#362620';
  woodCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    woodCtx.fillStyle = y % 64 === 0 ? '#3f2c24' : '#30211b';
    woodCtx.fillRect(0, y, 512, 30);
    woodCtx.fillStyle = 'rgba(15,10,8,0.45)';
    woodCtx.fillRect(0, y + 30, 512, 2);
  }
  const woodPlank = finalizeTexture(woodC, maxAniso, 3, 2);

  // 7. Soft radial contact shadow
  const [shadC, shadCtx] = makeCanvas(256, 256);
  const grad = shadCtx.createRadialGradient(128, 128, 16, 128, 128, 122);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.32)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  shadCtx.fillStyle = grad;
  shadCtx.fillRect(0, 0, 256, 256);
  const contactShadow = finalizeTexture(shadC, maxAniso, 1, 1);

  // 8. Lava domain floor (Jogo)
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
  const lavaFloor = finalizeTexture(lavaC, maxAniso, 10, 10);

  // 9. Flower domain floor (Hanami)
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
  const flowerFloor = finalizeTexture(flwC, maxAniso, 12, 12);

  // 10. Shadow sea (Megumi)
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
  const shadowSea = finalizeTexture(shdC, maxAniso, 10, 10);

  // 11. Void floor (Gojo)
  const [voidC, voidCtx] = makeCanvas(512, 512);
  voidCtx.fillStyle = '#040611';
  voidCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 360; i++) {
    const x = (i * 179) % 512;
    const y = (i * 263) % 512;
    voidCtx.fillStyle = i % 5 === 0 ? 'rgba(125, 211, 252, 0.85)' : 'rgba(255,255,255,0.6)';
    voidCtx.fillRect(x, y, 2, 2);
  }
  const voidFloor = finalizeTexture(voidC, maxAniso, 10, 10);

  return {
    courtyardStone,
    nightAsphalt,
    shibuyaCrosswalk,
    buildingFacade,
    schoolWall,
    woodPlank,
    contactShadow,
    lavaFloor,
    flowerFloor,
    shadowSea,
    voidFloor,
  };
}
