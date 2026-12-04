import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

interface VignetteGradeUniforms {
  tDiffuse: { value: THREE.Texture | null };
  uVignetteStrength: { value: number };
  uVignetteSoftness: { value: number };
  uContrast: { value: number };
  uShadowLift: { value: number };
  uTint: { value: THREE.Vector3 };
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
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;

      // Subtle shadow tightening to remove washed-out flat grey in dark regions
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float shadowMask = 1.0 - smoothstep(0.0, 0.36, luma);
      col = max(vec3(0.0), col + vec3(uShadowLift) * shadowMask);

      // Gentle mid-tone contrast and restrained atmospheric color tint
      col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);
      col *= uTint;

      // Restrained corner vignette to frame the viewport cleanly
      vec2 centered = (vUv - 0.5) * vec2(1.12, 1.0);
      float dist = length(centered);
      float vig = smoothstep(0.46, 0.46 + uVignetteSoftness, dist);
      col *= (1.0 - vig * uVignetteStrength);

      gl_FragColor = vec4(col, texel.a);
    }
  `,
};

/**
 * Restrained post-processing pipeline:
 * RenderPass -> Ultra-subtle UnrealBloomPass -> OutputPass (ACES + sRGB) -> Vignette & Shadow Grade ShaderPass.
 * Automatically falls back to direct WebGLRenderer rendering on software WebGL or init failure.
 */
export class PostProcessPipeline {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private enabled = false;

  private renderTarget: THREE.WebGLRenderTarget | null = null;
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private outputPass: OutputPass | null = null;
  private gradePass: ShaderPass | null = null;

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

  public isEnabled(): boolean {
    return this.enabled;
  }

  /**
   * Adjusts subtle bloom and vignette mood between twilight Hub and dark night mission areas.
   */
  public setAreaMood(isHub: boolean, isShinjuku = false): void {
    if (!this.enabled || !this.bloomPass || !this.gradePass) return;
    const uniforms = this.gradePass.uniforms as unknown as VignetteGradeUniforms;

    if (isHub) {
      this.bloomPass.threshold = 0.9;
      this.bloomPass.strength = 0.16;
      this.bloomPass.radius = 0.34;
      uniforms.uVignetteStrength.value = 0.2;
      uniforms.uContrast.value = 1.05;
      uniforms.uShadowLift.value = -0.01;
      uniforms.uTint.value.set(1.012, 0.996, 0.985);
    } else if (isShinjuku) {
      this.bloomPass.threshold = 0.88;
      this.bloomPass.strength = 0.24;
      this.bloomPass.radius = 0.37;
      uniforms.uVignetteStrength.value = 0.28;
      uniforms.uContrast.value = 1.08;
      uniforms.uShadowLift.value = -0.018;
      uniforms.uTint.value.set(1.01, 0.986, 0.992);
    } else {
      this.bloomPass.threshold = 0.88;
      this.bloomPass.strength = 0.21;
      this.bloomPass.radius = 0.35;
      uniforms.uVignetteStrength.value = 0.25;
      uniforms.uContrast.value = 1.07;
      uniforms.uShadowLift.value = -0.015;
      uniforms.uTint.value.set(0.985, 0.996, 1.016);
    }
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
    if (this.enabled && this.composer) {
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
