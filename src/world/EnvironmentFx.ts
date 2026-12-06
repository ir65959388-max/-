import * as THREE from 'three';
import { removeAndDispose } from '../core/ResourceDisposal';

export type FxQuality = 'low' | 'medium' | 'high';

interface WeatherPreset {
  baseCount: number;
  size: number;
  opacity: number;
  additive: boolean;
  palette: readonly string[];
  vxBase: number;
  vyBase: number;
  vzBase: number;
  swayAmp: number;
  swayFreq: number;
  shape: 'leaf' | 'mote' | 'fog' | 'rain' | 'ember';
}

const QUALITY_SCALE: Record<FxQuality, number> = {
  low: 0.35,
  medium: 0.7,
  high: 1.0,
};

function getWeatherPreset(areaId: string): WeatherPreset {
  switch (areaId) {
    case 'void_arena':
      return {
        baseCount: 0,
        size: 0.2,
        opacity: 0,
        additive: false,
        palette: ['#ffffff'],
        vxBase: 0,
        vyBase: 0,
        vzBase: 0,
        swayAmp: 0,
        swayFreq: 0,
        shape: 'mote',
      };
    case 'hub_jujutsu_high':
      return {
        baseCount: 160,
        size: 0.42,
        opacity: 0.76,
        additive: false,
        palette: ['#f59e0b', '#d97706', '#fbbf24', '#b45309'],
        vxBase: 0.45,
        vyBase: -1.35,
        vzBase: 0.2,
        swayAmp: 1.25,
        swayFreq: 1.4,
        shape: 'leaf',
      };
    case 'detention_center':
      return {
        baseCount: 180,
        size: 0.85,
        opacity: 0.36,
        additive: false,
        palette: ['#94a3b8', '#cbd5e1', '#64748b', '#7c8ea6'],
        vxBase: 0.65,
        vyBase: -0.12,
        vzBase: 0.28,
        swayAmp: 0.45,
        swayFreq: 0.65,
        shape: 'fog',
      };
    case 'shibuya_night':
      return {
        baseCount: 380,
        size: 0.68,
        opacity: 0.54,
        additive: false,
        palette: ['#64748b', '#94a3b8', '#475569', '#7dd3fc'],
        vxBase: -2.8,
        vyBase: -21.0,
        vzBase: -1.2,
        swayAmp: 0.25,
        swayFreq: 2.2,
        shape: 'rain',
      };
    case 'shinjuku_showdown':
      return {
        baseCount: 220,
        size: 0.32,
        opacity: 0.64,
        additive: true,
        palette: ['#ea580c', '#c2410c', '#f97316', '#9a3412'],
        vxBase: 0.22,
        vyBase: 1.25,
        vzBase: -0.18,
        swayAmp: 0.85,
        swayFreq: 1.7,
        shape: 'ember',
      };
    case 'sugisawa_high':
    default:
      return {
        baseCount: 190,
        size: 0.34,
        opacity: 0.55,
        additive: false,
        palette: ['#94a3b8', '#818cf8', '#cbd5e1', '#6366f1'],
        vxBase: 0.14,
        vyBase: 0.1,
        vzBase: 0.12,
        swayAmp: 0.55,
        swayFreq: 0.85,
        shape: 'mote',
      };
  }
}

function createParticleTexture(shape: WeatherPreset['shape']): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 64, 64);
    if (shape === 'rain') {
      const grad = ctx.createLinearGradient(32, 4, 32, 60);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.25, 'rgba(226,232,240,0.65)');
      grad.addColorStop(0.75, 'rgba(226,232,240,0.85)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(35, 6);
      ctx.lineTo(29, 58);
      ctx.stroke();
    } else if (shape === 'leaf') {
      ctx.save();
      ctx.translate(32, 32);
      ctx.rotate(-0.45);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath();
      ctx.moveTo(0, -20);
      ctx.quadraticCurveTo(14, -4, 0, 20);
      ctx.quadraticCurveTo(-14, -4, 0, -20);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (shape === 'fog') {
      const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
      grad.addColorStop(0, 'rgba(255,255,255,0.55)');
      grad.addColorStop(0.55, 'rgba(255,255,255,0.2)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
    } else {
      const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 28);
      grad.addColorStop(0, 'rgba(255,255,255,0.95)');
      grad.addColorStop(0.4, 'rgba(255,255,255,0.45)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function wrapCoord(val: number, center: number, span: number): number {
  const half = span * 0.5;
  const delta = val - center;
  if (delta <= half && delta >= -half) return val;
  const wrapped = ((((delta + half) % span) + span) % span) - half;
  return center + wrapped;
}

export class EnvironmentFx {
  private points: THREE.Points | null = null;
  private positions: Float32Array | null = null;
  private phases: Float32Array | null = null;
  private speeds: Float32Array | null = null;
  private particleCount = 0;
  private volumeXZ = 36;
  private volumeY = 18;
  private areaId = '';
  private areaSize = 100;
  private quality: FxQuality = 'high';
  private active = false;
  private preset: WeatherPreset | null = null;

  public setup(
    scene: THREE.Scene,
    areaId: string,
    areaSize: number,
    quality: FxQuality,
  ): void {
    this.clear(scene);
    this.areaId = areaId;
    this.areaSize = areaSize;
    this.quality = quality;
    this.active = true;

    const preset = getWeatherPreset(areaId);
    this.preset = preset;

    const scale = QUALITY_SCALE[quality];
    const count = Math.max(16, Math.round(preset.baseCount * scale));
    this.particleCount = count;
    this.volumeXZ = Math.min(46, Math.max(24, areaSize * 0.42));
    this.volumeY = preset.shape === 'rain' ? 22 : 17;

    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);
    const colorScratch = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      positions[i3] = (Math.random() - 0.5) * this.volumeXZ;
      positions[i3 + 1] = Math.random() * this.volumeY;
      positions[i3 + 2] = (Math.random() - 0.5) * this.volumeXZ;

      const hex = preset.palette[i % preset.palette.length];
      colorScratch.set(hex);
      colors[i3] = colorScratch.r;
      colors[i3 + 1] = colorScratch.g;
      colors[i3 + 2] = colorScratch.b;

      phases[i] = Math.random() * Math.PI * 2;
      speeds[i] = 0.78 + Math.random() * 0.44;
    }

    this.positions = positions;
    this.phases = phases;
    this.speeds = speeds;

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const texture = createParticleTexture(preset.shape);
    const material = new THREE.PointsMaterial({
      size: preset.size,
      map: texture,
      vertexColors: true,
      transparent: true,
      opacity: preset.opacity,
      depthWrite: false,
      blending: preset.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      sizeAttenuation: true,
    });

    const points = new THREE.Points(geometry, material);
    points.name = `env_fx_${areaId}`;
    points.frustumCulled = false;
    scene.add(points);
    this.points = points;
  }

  public setQuality(scene: THREE.Scene, quality: FxQuality): void {
    this.quality = quality;
    if (!this.active || !this.areaId) return;
    this.setup(scene, this.areaId, this.areaSize, quality);
  }

  public update(dt: number, elapsed: number, focusPos: THREE.Vector3): void {
    if (!this.points || !this.positions || !this.phases || !this.speeds || !this.preset) {
      return;
    }

    const posAttr = this.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = this.positions;
    const phases = this.phases;
    const speeds = this.speeds;
    const preset = this.preset;
    const step = Math.min(dt, 0.05);
    const minY = focusPos.y - 1.5;
    const yCenter = minY + this.volumeY * 0.5;

    for (let i = 0; i < this.particleCount; i++) {
      const i3 = i * 3;
      const spd = speeds[i];
      const phase = phases[i];

      const swayX = Math.sin(elapsed * preset.swayFreq + phase) * preset.swayAmp;
      const swayZ = Math.cos(elapsed * preset.swayFreq * 0.83 + phase * 1.3) * preset.swayAmp * 0.75;

      let x = arr[i3] + (preset.vxBase * spd + swayX) * step;
      let y = arr[i3 + 1] + preset.vyBase * spd * step;
      let z = arr[i3 + 2] + (preset.vzBase * spd + swayZ) * step;

      if (preset.shape === 'mote' || preset.shape === 'fog') {
        y += Math.sin(elapsed * 0.9 + phase) * 0.16 * step;
      }

      x = wrapCoord(x, focusPos.x, this.volumeXZ);
      y = wrapCoord(y, yCenter, this.volumeY);
      z = wrapCoord(z, focusPos.z, this.volumeXZ);

      arr[i3] = x;
      arr[i3 + 1] = y;
      arr[i3 + 2] = z;
    }

    posAttr.needsUpdate = true;
  }

  public clear(scene: THREE.Scene): void {
    if (this.points) {
      removeAndDispose(scene, this.points, { disposeTextures: true });
      this.points = null;
    }
    this.positions = null;
    this.phases = null;
    this.speeds = null;
    this.particleCount = 0;
    this.preset = null;
    this.active = false;
  }
}
