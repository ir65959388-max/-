import * as THREE from 'three';

export class TobariSystem {
  private dome: THREE.Mesh | null = null;
  private material: THREE.ShaderMaterial | null = null;
  private active = false;
  private progress = 0; // 0 -> 1 descending
  private baseFogDensity = 0.01;
  private targetFogDensity = 0.016;

  public start(scene: THREE.Scene, areaSize: number, baseFog: number, targetFog: number): void {
    this.clear(scene);
    this.active = true;
    this.progress = 0;
    this.baseFogDensity = baseFog;
    this.targetFogDensity = targetFog;

    const radius = Math.max(58, areaSize * 0.51);
    const geo = new THREE.SphereGeometry(radius, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.52);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uColorDark: { value: new THREE.Color('#040509') },
        uColorEdge: { value: new THREE.Color('#271c3a') },
      },
      vertexShader: `
        varying vec3 vLocalPos;
        varying vec2 vUv;
        void main() {
          vLocalPos = position;
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uProgress;
        uniform vec3 uColorDark;
        uniform vec3 uColorEdge;
        varying vec3 vLocalPos;
        varying vec2 vUv;

        void main() {
          // vUv.y = 1 at zenith, 0 at ground rim
          float rimLine = 1.0 - uProgress;
          float wave = sin(vUv.x * 48.0 + uTime * 2.2) * 0.015 + sin(vUv.x * 22.0 - uTime * 1.4) * 0.01;
          float cutoff = rimLine + wave;
          if (vUv.y < cutoff) discard;

          float distToEdge = vUv.y - cutoff;
          float edgeGlow = exp(-distToEdge * 22.0);
          float inkPattern = 0.5 + 0.5 * sin(vUv.x * 36.0 + vUv.y * 18.0 - uTime * 0.8);
          vec3 col = mix(uColorDark, uColorEdge, edgeGlow * 0.85 + inkPattern * 0.08);
          float alpha = mix(0.62, 0.92, edgeGlow);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
    });

    this.dome = new THREE.Mesh(geo, this.material);
    this.dome.position.set(0, -1, 0);
    this.dome.renderOrder = 2;
    scene.add(this.dome);
  }

  public update(dt: number, elapsed: number, scene: THREE.Scene, domainOverrideActive: boolean): number {
    if (!this.active || !this.material) return 0;
    if (this.progress < 1) {
      this.progress = Math.min(1, this.progress + dt * 0.48);
    }
    this.material.uniforms.uTime.value = elapsed;
    this.material.uniforms.uProgress.value = this.progress;

    if (this.dome) {
      this.dome.visible = !domainOverrideActive;
    }

    if (!domainOverrideActive && scene.fog instanceof THREE.FogExp2) {
      scene.fog.density = THREE.MathUtils.lerp(
        this.baseFogDensity,
        this.targetFogDensity,
        this.progress,
      );
    }
    return this.progress;
  }

  public clear(scene: THREE.Scene): void {
    this.active = false;
    this.progress = 0;
    if (this.dome) {
      scene.remove(this.dome);
      this.dome.geometry.dispose();
      this.dome = null;
    }
    if (this.material) {
      this.material.dispose();
      this.material = null;
    }
  }
}
