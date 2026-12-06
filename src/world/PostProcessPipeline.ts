import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import type { DomainTheme } from '../data';

export type ImpactFlashKind = 'black_flash' | 'parry' | 'dodge' | 'damage' | 'domain' | 'chaos';

export interface CombatPostFxState {
  lowHpRatio: number; // 0 (healthy) .. 1 (critical)
  inZone: boolean;
  chaosActive: boolean;
  burnoutActive: boolean;
  slowMoRatio: number; // 0 .. 1
  domainTheme: DomainTheme | null;
  zaneiActive: boolean;
}

interface VignetteGradeUniforms {
  tDiffuse: { value: THREE.Texture | null };
  uVignetteStrength: { value: number };
  uVignetteSoftness: { value: number };
  uContrast: { value: number };
  uShadowLift: { value: number };
  uTint: { value: THREE.Vector3 };
  uPulseFlash: { value: number };
  uFlashColor: { value: THREE.Vector3 };
  uChromatic: { value: number };
  uDesaturate: { value: number };
  uDomainTint: { value: THREE.Vector3 };
  uDomainBlend: { value: number };
}

const VignetteGradeShader = {
  name: 'TobariVignetteGradeShader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uVignetteStrength: { value: 0.24 },
    uVignetteSoftness: { value: 0.62 },
    uContrast: { value: 1.06 },
    uShadowLift: { value: -0.014 },
    uTint: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    uPulseFlash: { value: 0.0 },
    uFlashColor: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    uChromatic: { value: 0.0 },
    uDesaturate: { value: 0.0 },
    uDomainTint: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    uDomainBlend: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uVignetteStrength;
    uniform float uVignetteSoftness;
    uniform float uContrast;
    uniform float uShadowLift;
    uniform vec3 uTint;
    uniform float uPulseFlash;
    uniform vec3 uFlashColor;
    uniform float uChromatic;
    uniform float uDesaturate;
    uniform vec3 uDomainTint;
    uniform float uDomainBlend;
    varying vec2 vUv;

    void main() {
      vec2 toEdge = vUv - 0.5;
      float edgeDist = length(toEdge * vec2(1.12, 1.0));

      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;

      // Subtle radial chromatic fringe restricted to screen edges on heavy impacts
      if (uChromatic > 0.0001) {
        vec2 offset = toEdge * uChromatic * smoothstep(0.18, 0.72, edgeDist);
        float r = texture2D(tDiffuse, clamp(vUv + offset, 0.0, 1.0)).r;
        float b = texture2D(tDiffuse, clamp(vUv - offset, 0.0, 1.0)).b;
        col = vec3(r, col.g, b);
      }

      // Subtle shadow tightening to remove washed-out flat grey in dark regions
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float shadowMask = 1.0 - smoothstep(0.0, 0.36, luma);
      col = max(vec3(0.0), col + vec3(uShadowLift) * shadowMask);

      // Gentle mid-tone contrast and restrained atmospheric color tint
      col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);
      col *= mix(uTint, uDomainTint, uDomainBlend);

      // Restrained desaturation during burnout, slow-mo, or critical HP
      if (uDesaturate > 0.001) {
        float g = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(col, vec3(g), clamp(uDesaturate, 0.0, 0.45));
      }

      // Impact edge flash (damage / parry / black flash) without blowing out center readability
      float vig = smoothstep(0.45, 0.45 + uVignetteSoftness, edgeDist);
      if (uPulseFlash > 0.001) {
        float rimFlash = smoothstep(0.24, 0.78, edgeDist) * uPulseFlash;
        col = mix(col, uFlashColor, clamp(rimFlash * 0.65, 0.0, 0.68));
      }

      col *= (1.0 - vig * uVignetteStrength);

      gl_FragColor = vec4(col, texel.a);
    }
  `,
};

const DOMAIN_GRADE_TINTS: Record<DomainTheme, [number, number, number]> = {
  void: [0.92, 0.98, 1.07],
  shrine: [1.07, 0.92, 0.93],
  shadow: [0.91, 0.94, 1.04],
  volcano: [1.08, 0.94, 0.88],
  flowers: [0.95, 1.04, 0.96],
  hands: [0.93, 0.97, 1.05],
  innate_dark: [0.97, 0.92, 1.05],
};

/**
 * Restrained post-processing pipeline:
 * RenderPass -> Ultra-subtle UnrealBloomPass -> OutputPass (ACES + sRGB) -> Vignette & Combat Grade ShaderPass.
 * Automatically falls back to direct WebGLRenderer rendering on software WebGL or init failure.
 */
export class PostProcessPipeline {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private enabled = false;
  private userEnabled = true;

  private renderTarget: THREE.WebGLRenderTarget | null = null;
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private outputPass: OutputPass | null = null;
  private gradePass: ShaderPass | null = null;

  private baseBloomStrength = 0.2;
  private baseVignette = 0.24;
  private baseContrast = 1.06;
  private baseShadowLift = -0.014;
  private baseTint = new THREE.Vector3(1.0, 1.0, 1.0);

  private flashAlpha = 0;
  private flashDecayRate = 4.5;
  private flashColor = new THREE.Vector3(1.0, 1.0, 1.0);
  private chromaticPulse = 0;
  private bloomPulse = 0;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number,
    isSoftwareGl: boolean,
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;

    if (isSoftwareGl) {
      this.enabled = false;
      return;
    }

    const safeW = Math.max(1, width);
    const safeH = Math.max(1, height);

    try {
      const pixelRatio = renderer.getPixelRatio();
      const maxSamples = renderer.capabilities.isWebGL2
        ? Math.min(4, renderer.capabilities.maxSamples)
        : 0;

      this.renderTarget = new THREE.WebGLRenderTarget(
        Math.max(1, Math.floor(safeW * pixelRatio)),
        Math.max(1, Math.floor(safeH * pixelRatio)),
        {
          type: THREE.HalfFloatType,
          samples: maxSamples,
        },
      );
      this.renderTarget.texture.name = 'TobariPostProcess.rt';

      this.composer = new EffectComposer(renderer, this.renderTarget);
      this.composer.setPixelRatio(pixelRatio);
      this.composer.setSize(safeW, safeH);

      this.renderPass = new RenderPass(scene, camera);
      this.composer.addPass(this.renderPass);

      // Restrained bloom: only streetlights, signs, vending displays, and cursed energy cores glow softly
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(safeW, safeH),
        0.2,
        0.35,
        0.88,
      );
      this.composer.addPass(this.bloomPass);

      // Tone mapping (ACESFilmic) + sRGB output transfer before subtle vignette & shadow grading
      this.outputPass = new OutputPass();
      this.composer.addPass(this.outputPass);

      this.gradePass = new ShaderPass(VignetteGradeShader);
      this.composer.addPass(this.gradePass);

      this.enabled = true;
    } catch {
      this.dispose();
      this.enabled = false;
    }
  }

  public setUserEnabled(enabled: boolean): void {
    this.userEnabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled && this.userEnabled;
  }

  /**
   * Adjusts subtle bloom and vignette mood between twilight Hub and dark night mission areas.
   */
  public setAreaMood(isHub: boolean, isShinjuku = false): void {
    if (isHub) {
      this.baseBloomStrength = 0.16;
      this.baseVignette = 0.2;
      this.baseContrast = 1.05;
      this.baseShadowLift = -0.01;
      this.baseTint.set(1.012, 0.996, 0.985);
      if (this.bloomPass) {
        this.bloomPass.threshold = 0.9;
        this.bloomPass.radius = 0.34;
      }
    } else if (isShinjuku) {
      this.baseBloomStrength = 0.24;
      this.baseVignette = 0.28;
      this.baseContrast = 1.08;
      this.baseShadowLift = -0.018;
      this.baseTint.set(1.01, 0.986, 0.992);
      if (this.bloomPass) {
        this.bloomPass.threshold = 0.88;
        this.bloomPass.radius = 0.37;
      }
    } else {
      this.baseBloomStrength = 0.21;
      this.baseVignette = 0.25;
      this.baseContrast = 1.07;
      this.baseShadowLift = -0.015;
      this.baseTint.set(0.985, 0.996, 1.016);
      if (this.bloomPass) {
        this.bloomPass.threshold = 0.88;
        this.bloomPass.radius = 0.35;
      }
    }

    if (!this.enabled || !this.bloomPass || !this.gradePass) return;
    const uniforms = this.gradePass.uniforms as unknown as VignetteGradeUniforms;
    this.bloomPass.strength = this.baseBloomStrength;
    uniforms.uVignetteStrength.value = this.baseVignette;
    uniforms.uContrast.value = this.baseContrast;
    uniforms.uShadowLift.value = this.baseShadowLift;
    uniforms.uTint.value.copy(this.baseTint);
  }

  public triggerImpactFlash(kind: ImpactFlashKind): void {
    if (!this.enabled) return;
    switch (kind) {
      case 'black_flash':
        this.flashColor.set(0.95, 0.16, 0.22);
        this.flashAlpha = 0.62;
        this.flashDecayRate = 4.2;
        this.chromaticPulse = 0.0042;
        this.bloomPulse = 0.11;
        break;
      case 'parry':
        this.flashColor.set(0.98, 0.84, 0.38);
        this.flashAlpha = 0.5;
        this.flashDecayRate = 4.8;
        this.chromaticPulse = 0.003;
        this.bloomPulse = 0.09;
        break;
      case 'dodge':
        this.flashColor.set(0.42, 0.82, 1.0);
        this.flashAlpha = 0.38;
        this.flashDecayRate = 5.4;
        this.chromaticPulse = 0.0022;
        this.bloomPulse = 0.05;
        break;
      case 'damage':
        this.flashColor.set(0.88, 0.12, 0.16);
        this.flashAlpha = 0.56;
        this.flashDecayRate = 4.0;
        this.chromaticPulse = 0.0028;
        this.bloomPulse = 0.02;
        break;
      case 'domain':
        this.flashColor.set(0.45, 0.72, 1.0);
        this.flashAlpha = 0.42;
        this.flashDecayRate = 3.2;
        this.chromaticPulse = 0.0036;
        this.bloomPulse = 0.08;
        break;
      case 'chaos':
        this.flashColor.set(0.98, 0.82, 0.34);
        this.flashAlpha = 0.52;
        this.flashDecayRate = 3.0;
        this.chromaticPulse = 0.0038;
        this.bloomPulse = 0.1;
        break;
    }
  }

  public updateCombatFx(dt: number, state: CombatPostFxState): void {
    if (!this.enabled || !this.bloomPass || !this.gradePass) return;

    this.flashAlpha = Math.max(0, this.flashAlpha - dt * this.flashDecayRate);
    this.chromaticPulse = THREE.MathUtils.damp(this.chromaticPulse, 0, 10, dt);
    this.bloomPulse = THREE.MathUtils.damp(this.bloomPulse, 0, 9, dt);

    const uniforms = this.gradePass.uniforms as unknown as VignetteGradeUniforms;

    // Restrained dynamic modulation capped strictly so scenes stay crisp without over-blooming
    const stateBloom =
      (state.inZone ? 0.045 : 0) +
      (state.chaosActive ? 0.04 : 0) +
      this.bloomPulse;
    this.bloomPass.strength = Math.min(0.36, this.baseBloomStrength + stateBloom);

    const targetVig =
      this.baseVignette +
      state.lowHpRatio * 0.18 +
      state.slowMoRatio * 0.08 +
      (state.zaneiActive ? 0.08 : 0);
    uniforms.uVignetteStrength.value = THREE.MathUtils.damp(
      uniforms.uVignetteStrength.value,
      Math.min(0.5, targetVig),
      10,
      dt,
    );

    const targetContrast =
      this.baseContrast +
      (state.inZone ? 0.04 : 0) +
      (state.chaosActive ? 0.03 : 0);
    uniforms.uContrast.value = THREE.MathUtils.damp(uniforms.uContrast.value, targetContrast, 8, dt);

    const targetDesat =
      (state.burnoutActive ? 0.22 : 0) +
      state.lowHpRatio * 0.12 +
      state.slowMoRatio * 0.16;
    uniforms.uDesaturate.value = THREE.MathUtils.damp(
      uniforms.uDesaturate.value,
      Math.min(0.35, targetDesat),
      10,
      dt,
    );

    const targetChrom =
      this.chromaticPulse + (state.inZone ? 0.0008 : 0) + state.slowMoRatio * 0.0012;
    uniforms.uChromatic.value = Math.min(0.005, targetChrom);

    if (state.domainTheme) {
      const rgb = DOMAIN_GRADE_TINTS[state.domainTheme];
      uniforms.uDomainTint.value.set(rgb[0], rgb[1], rgb[2]);
      uniforms.uDomainBlend.value = THREE.MathUtils.damp(uniforms.uDomainBlend.value, 0.45, 6, dt);
    } else if (state.zaneiActive) {
      uniforms.uDomainTint.value.set(0.95, 0.9, 1.07);
      uniforms.uDomainBlend.value = THREE.MathUtils.damp(uniforms.uDomainBlend.value, 0.38, 8, dt);
    } else {
      uniforms.uDomainBlend.value = THREE.MathUtils.damp(uniforms.uDomainBlend.value, 0.0, 6, dt);
    }

    uniforms.uPulseFlash.value = this.flashAlpha;
    uniforms.uFlashColor.value.copy(this.flashColor);
  }

  public setSize(width: number, height: number): void {
    if (!this.enabled || !this.composer) return;
    const safeW = Math.max(1, width);
    const safeH = Math.max(1, height);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(safeW, safeH);
    if (this.bloomPass) {
      this.bloomPass.resolution.set(safeW, safeH);
    }
  }

  public render(): void {
    if (this.isEnabled() && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public dispose(): void {
    this.enabled = false;
    this.renderPass?.dispose();
    this.renderPass = null;
    this.bloomPass?.dispose();
    this.bloomPass = null;
    this.outputPass?.dispose();
    this.outputPass = null;
    this.gradePass?.dispose();
    this.gradePass = null;
    this.composer?.dispose();
    this.composer = null;
    this.renderTarget?.dispose();
    this.renderTarget = null;
  }
}
