<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import * as THREE from "three";
  import type { Intensity, TimerPhase, TimerStatus, VisualMode } from "./types";

  export let progress = 0;
  export let phase: TimerPhase = "focus";
  export let status: TimerStatus = "idle";
  export let visualMode: VisualMode = "animated";
  export let animationIntensity: Intensity = "medium";
  export let particleIntensity: Intensity = "medium";
  export let burstKey = 0;

  let canvas: HTMLCanvasElement;
  let renderer: THREE.WebGLRenderer | WebGPURendererLike;
  let scene: THREE.Scene;
  let camera: THREE.PerspectiveCamera;
  let core: THREE.Group;
  let planetMesh: THREE.InstancedMesh | null = null;
  let ringMeshes: THREE.InstancedMesh[] = [];
  let planetParticles: PlanetParticle[] = [];
  let ringParticles: RingParticle[][] = [];
  let animationFrame = 0;
  let lastFrame = 0;
  let lastBurstKey = burstKey;
  let lastParticleIntensity: Intensity | null = null;
  let lastEffectsDisabled: boolean | null = null;
  let mouseX = 0;
  let mouseY = 0;
  let hoverStrength = 0;
  let hidden = document.hidden;

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const color = new THREE.Color();
  const planetBase = new THREE.Color("#9aa7b7");
  const planetGlow = new THREE.Color("#d6eee8");
  const focusAccent = new THREE.Color("#b8d8d0");
  const breakAccent = new THREE.Color("#d9c7a6");
  const ringPalettes = [
    [new THREE.Color("#e6d8b8"), new THREE.Color("#b9d7d2"), new THREE.Color("#f1f4eb")],
    [new THREE.Color("#b7bfd0"), new THREE.Color("#d6c8a9"), new THREE.Color("#91b6b8")],
    [new THREE.Color("#f5ead1"), new THREE.Color("#a8b9c6"), new THREE.Color("#c7d0b8")]
  ];

  $: if (renderer && core && (lastParticleIntensity !== particleIntensity || lastEffectsDisabled !== effectsDisabled())) {
    rebuildParticleSystem();
  }

  onMount(() => {
    let disposed = false;
    initScene().then(() => {
      if (disposed) return;
      window.addEventListener("resize", resize);
      window.addEventListener("pointermove", handlePointerMove, { passive: true });
      document.addEventListener("visibilitychange", handleVisibility);
      resize();
      animate(0);
    });

    return () => {
      disposed = true;
    };
  });

  onDestroy(() => {
    cancelAnimationFrame(animationFrame);
    window.removeEventListener("resize", resize);
    window.removeEventListener("pointermove", handlePointerMove);
    document.removeEventListener("visibilitychange", handleVisibility);
    disposeParticleSystem();
    renderer?.dispose();
  });

  async function initScene() {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.set(0, 0.18, 7);

    renderer = await createRenderer();
    renderer.setClearColor?.(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.55));

    const ambient = new THREE.AmbientLight(0xd9e4ef, 1.5);
    const key = new THREE.PointLight(0xd8c59b, 18, 16);
    key.position.set(-3, 2.4, 4);
    const rim = new THREE.PointLight(0x87b8c7, 22, 14);
    rim.position.set(3.3, -1.4, 3.2);
    scene.add(ambient, key, rim);

    core = new THREE.Group();
    core.rotation.x = -0.08;
    scene.add(core);
    rebuildParticleSystem();
  }

  function rebuildParticleSystem() {
    disposeParticleSystem();
    lastParticleIntensity = particleIntensity;
    lastEffectsDisabled = effectsDisabled();
    if (effectsDisabled()) {
      renderer.render(scene, camera);
      return;
    }

    const quality = particleQuality();
    planetParticles = createPlanetParticles(quality.planet);

    const sphereGeometry = new THREE.SphereGeometry(1, quality.segments, quality.segments);
    const planetMaterial = new THREE.MeshStandardMaterial({
      metalness: 0.18,
      roughness: 0.32,
      vertexColors: true,
      emissive: new THREE.Color("#263335"),
      emissiveIntensity: 0.16
    });

    planetMesh = new THREE.InstancedMesh(sphereGeometry, planetMaterial, planetParticles.length);
    planetMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    planetMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(planetParticles.length * 3), 3);
    core.add(planetMesh);

    ringMeshes = [];
    ringParticles = [
      createRingParticles(quality.ringA, 1.88, 0.18, 0.24, 0),
      createRingParticles(quality.ringB, 2.24, -0.13, -0.18, 1),
      createRingParticles(Math.floor(quality.ringA * 0.62), 2.62, 0.08, 0.12, 2)
    ];

    ringParticles.forEach((particles, index) => {
      const material = new THREE.MeshStandardMaterial({
        metalness: 0.22,
        roughness: 0.28,
        vertexColors: true,
        emissive: ringPalettes[index][1],
        emissiveIntensity: 0.18
      });
      const mesh = new THREE.InstancedMesh(sphereGeometry, material, particles.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(particles.length * 3), 3);
      ringMeshes.push(mesh);
      core.add(mesh);
    });

    updateInstances(0, 0);
  }

  function disposeParticleSystem() {
    if (planetMesh) {
      core?.remove(planetMesh);
      planetMesh.geometry.dispose();
      (planetMesh.material as THREE.Material).dispose();
      planetMesh = null;
    }
    ringMeshes.forEach((mesh) => {
      core?.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    });
    ringMeshes = [];
  }

  function animate(now: number) {
    animationFrame = requestAnimationFrame(animate);
    const targetFps = hidden ? 4 : effectsDisabled() ? 2 : animationIntensity === "high" ? 60 : animationIntensity === "medium" ? 42 : 30;
    if (now - lastFrame < 1000 / targetFps) return;
    const delta = Math.min(0.08, (now - lastFrame) / 1000 || 0.016);
    lastFrame = now;

    if (effectsDisabled()) {
      hoverStrength = 0;
      renderer.render(scene, camera);
      return;
    }

    const motion = intensityScale(animationIntensity);
    const pausedFactor = status === "paused" ? 0.18 : 1;
    const phaseSpeed = phase === "focus" ? 1.15 : phase === "long_break" ? 0.48 : 0.72;

    if (motion > 0) {
      core.rotation.y += delta * 0.14 * phaseSpeed * pausedFactor * motion;
      core.rotation.z = Math.sin(now * 0.00022) * 0.035 * motion;
    }

    const hoverTarget = computeHover();
    hoverStrength += (hoverTarget - hoverStrength) * Math.min(1, delta * 7.5);
    updateInstances(now, motion * phaseSpeed * pausedFactor);

    if (lastBurstKey !== burstKey) {
      lastBurstKey = burstKey;
      hoverStrength = Math.max(hoverStrength, 0.55);
    }

    renderer.render(scene, camera);
  }

  function updateInstances(now: number, motion: number) {
    if (!planetMesh) return;
    const mouseWorldX = mouseX * 3.15;
    const mouseWorldY = mouseY * 2.05;
    const activeAccent = phase === "focus" ? focusAccent : breakAccent;
    const progressCutoff = Math.floor(planetParticles.length * progress);

    planetParticles.forEach((particle, index) => {
      position.copy(particle.base);
      const wave = Math.sin(now * 0.0014 + particle.seed) * 0.018 * motion;
      position.multiplyScalar(1 + progress * 0.045 + wave);
      distortPosition(position, mouseWorldX, mouseWorldY, 0.55, particle.seed);

      const scale = particle.scale * (index < progressCutoff ? 1.18 : 1);
      matrix.compose(position, particle.rotation, new THREE.Vector3(scale, scale, scale));
      planetMesh.setMatrixAt(index, matrix);

      color.copy(planetBase).lerp(planetGlow, particle.shade);
      if (index < progressCutoff) color.lerp(activeAccent, 0.18);
      planetMesh.setColorAt(index, color);
    });
    planetMesh.instanceMatrix.needsUpdate = true;
    if (planetMesh.instanceColor) planetMesh.instanceColor.needsUpdate = true;

    ringMeshes.forEach((mesh, ringIndex) => {
      const ringMotion = motion === 0 ? 0 : motion * (ringIndex === 1 ? -1 : 1);
      ringParticles[ringIndex].forEach((particle, index) => {
        const timeOffset = now * 0.00032 * particle.travelSpeed * ringMotion;
        const angle = particle.angle + timeOffset;
        const orbitalDrift = now * 0.00012 * ringMotion * particle.orbitSpeed;
        const radius = particle.radius + Math.sin(now * 0.001 + particle.seed) * 0.018 * motion;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius * particle.depthScale;
        const y = Math.sin(angle + particle.phaseOffset) * particle.height + particle.strand;
        position.set(x, y, z);
        position.applyAxisAngle(new THREE.Vector3(1, 0, 0), particle.tilt);
        position.applyAxisAngle(new THREE.Vector3(0, 1, 0), orbitalDrift);
        distortPosition(position, mouseWorldX, mouseWorldY, 0.42, particle.seed);

        matrix.compose(position, particle.rotation, new THREE.Vector3(particle.scale, particle.scale, particle.scale));
        mesh.setMatrixAt(index, matrix);
        const palette = ringPalettes[ringIndex];
        color.copy(palette[particle.colorIndex]).lerp(palette[(particle.colorIndex + 1) % palette.length], particle.shade);
        mesh.setColorAt(index, color);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  }

  function distortPosition(target: THREE.Vector3, mouseWorldX: number, mouseWorldY: number, radius: number, seed: number) {
    if (effectsDisabled()) return;
    if (hoverStrength <= 0.002) return;
    const dx = target.x - mouseWorldX;
    const dy = target.y - mouseWorldY;
    const distance = Math.sqrt(dx * dx + dy * dy);
    if (distance > radius + 0.7) return;
    const falloff = Math.max(0, 1 - distance / (radius + 0.7));
    const push = falloff * hoverStrength * 0.56;
    const angle = Math.atan2(dy, dx) + Math.sin(seed) * 0.42;
    target.x += Math.cos(angle) * push;
    target.y += Math.sin(angle) * push;
    target.z += Math.sin(seed * 2.1) * push * 0.45;
  }

  function createPlanetParticles(count: number) {
    const particles: PlanetParticle[] = [];
    for (let index = 0; index < count; index += 1) {
      const y = 1 - (index / (count - 1)) * 2;
      const radiusAtY = Math.sqrt(1 - y * y);
      const theta = index * Math.PI * (3 - Math.sqrt(5));
      const radius = 1.13 + randomBetween(-0.035, 0.04);
      const base = new THREE.Vector3(Math.cos(theta) * radiusAtY * radius, y * radius, Math.sin(theta) * radiusAtY * radius);
      particles.push({
        base,
        scale: randomBetween(0.032, 0.048),
        shade: clamp(0.2 + base.y * 0.18 + Math.random() * 0.48, 0, 1),
        seed: Math.random() * Math.PI * 2,
        rotation: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI))
      });
    }
    return particles;
  }

  function createRingParticles(count: number, radius: number, strand: number, travelSpeed: number, paletteIndex: number) {
    const particles: RingParticle[] = [];
    const tilt = paletteIndex === 0 ? 1.34 : paletteIndex === 1 ? 1.18 : 1.43;
    for (let index = 0; index < count; index += 1) {
      particles.push({
        angle: (index / count) * Math.PI * 2 + randomBetween(-0.018, 0.018),
        radius: radius + randomBetween(-0.045, 0.045),
        height: randomBetween(0.035, 0.085),
        strand: strand + randomBetween(-0.018, 0.018),
        depthScale: randomBetween(0.28, 0.38),
        tilt,
        travelSpeed: travelSpeed * randomBetween(0.72, 1.28),
        orbitSpeed: randomBetween(0.55, 1.25),
        phaseOffset: Math.random() * Math.PI * 2,
        scale: randomBetween(0.024, 0.04),
        shade: Math.random(),
        seed: Math.random() * Math.PI * 2,
        colorIndex: index % ringPalettes[paletteIndex].length,
        rotation: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI))
      });
    }
    return particles;
  }

  function computeHover() {
    const x = mouseX * 3.15;
    const y = mouseY * 2.05;
    const centerDistance = Math.sqrt(x * x + y * y);
    const ringDistance = Math.abs(centerDistance - 2.05);
    if (centerDistance < 1.35) return 1;
    if (ringDistance < 0.34 && Math.abs(y) < 0.95) return 0.9;
    return 0;
  }

  function resize() {
    if (!renderer || !camera) return;
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    camera.position.z = width < 640 ? 8.7 : 7;
    core.scale.setScalar(width < 640 ? 0.76 : 1);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function handlePointerMove(event: PointerEvent) {
    mouseX = (event.clientX / window.innerWidth - 0.5) * 2;
    mouseY = -(event.clientY / window.innerHeight - 0.5) * 2;
  }

  function handleVisibility() {
    hidden = document.hidden;
  }

  function effectsDisabled() {
    return visualMode === "optimized";
  }

  function particleQuality() {
    if (particleIntensity === "high") return { planet: 980, ringA: 520, ringB: 450, segments: 8 };
    if (particleIntensity === "medium") return { planet: 680, ringA: 380, ringB: 330, segments: 7 };
    return { planet: 420, ringA: 240, ringB: 210, segments: 6 };
  }

  function intensityScale(intensity: Intensity) {
    if (intensity === "high") return 1.22;
    if (intensity === "medium") return 0.82;
    return 0.48;
  }

  function randomBetween(min: number, max: number) {
    return min + Math.random() * (max - min);
  }

  function clamp(value: number, min: number, max: number) {
    return Math.min(max, Math.max(min, value));
  }

  async function createRenderer(): Promise<THREE.WebGLRenderer | WebGPURendererLike> {
    if ("gpu" in navigator) {
      try {
        const webgpu = (await import("three/webgpu")) as WebGPUModule;
        const candidate = new webgpu.WebGPURenderer({
          canvas,
          antialias: true,
          alpha: true,
          powerPreference: "low-power"
        });
        await candidate.init();
        return candidate;
      } catch {
        // WebGPU is opportunistic; WebGL remains the stable desktop WebView path.
      }
    }

    return new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "low-power"
    });
  }

  interface PlanetParticle {
    base: THREE.Vector3;
    scale: number;
    shade: number;
    seed: number;
    rotation: THREE.Quaternion;
  }

  interface RingParticle {
    angle: number;
    radius: number;
    height: number;
    strand: number;
    depthScale: number;
    tilt: number;
    travelSpeed: number;
    orbitSpeed: number;
    phaseOffset: number;
    scale: number;
    shade: number;
    seed: number;
    colorIndex: number;
    rotation: THREE.Quaternion;
  }

  interface WebGPURendererLike {
    init(): Promise<void>;
    setClearColor?(color: number, alpha: number): void;
    setPixelRatio(value: number): void;
    setSize(width: number, height: number, updateStyle?: boolean): void;
    render(scene: THREE.Scene, camera: THREE.Camera): void;
    dispose(): void;
  }

  interface WebGPUModule {
    WebGPURenderer: new (parameters: {
      canvas: HTMLCanvasElement;
      antialias: boolean;
      alpha: boolean;
      powerPreference: string;
    }) => WebGPURendererLike;
  }
</script>

<canvas bind:this={canvas} class:effect-disabled={effectsDisabled()} aria-hidden="true"></canvas>
