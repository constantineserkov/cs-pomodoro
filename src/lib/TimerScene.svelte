<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import * as THREE from "three";
  import type { Intensity, TimerPhase, TimerStatus } from "./types";

  export let progress = 0;
  export let phase: TimerPhase = "focus";
  export let status: TimerStatus = "idle";
  export let animationIntensity: Intensity = "medium";
  export let particleIntensity: Intensity = "medium";
  export let reduceMotion = false;
  export let burstKey = 0;

  let canvas: HTMLCanvasElement;
  let renderer: THREE.WebGLRenderer | WebGPURendererLike;
  let scene: THREE.Scene;
  let camera: THREE.PerspectiveCamera;
  let core: THREE.Group;
  let orb: THREE.Mesh;
  let progressRing: THREE.Mesh;
  let particles: THREE.Points;
  let particleGeometry: THREE.BufferGeometry;
  let animationFrame = 0;
  let lastFrame = 0;
  let lastBurstKey = burstKey;
  let mouseX = 0;
  let mouseY = 0;
  let hidden = document.hidden;

  $: if (renderer) {
    rebuildParticles();
    applyMaterials();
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
    particleGeometry?.dispose();
    renderer?.dispose();
  });

  async function initScene() {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(48, 1, 0.1, 100);
    camera.position.set(0, 0.3, 7);

    renderer = await createRenderer();
    renderer.setClearColor?.(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));

    const ambient = new THREE.AmbientLight(0x8d7cff, 1.4);
    const key = new THREE.PointLight(0x8f45ff, 30, 16);
    key.position.set(-2.5, 2.2, 4);
    const rim = new THREE.PointLight(0x53d7ff, 12, 12);
    rim.position.set(2.8, -1.8, 3);
    scene.add(ambient, key, rim);

    core = new THREE.Group();
    scene.add(core);

    orb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.1, 3),
      new THREE.MeshStandardMaterial({
        color: 0x24134d,
        emissive: 0x4b1bd8,
        emissiveIntensity: 0.7,
        metalness: 0.35,
        roughness: 0.18,
        transparent: true,
        opacity: 0.88
      })
    );

    const baseRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.72, 0.022, 12, 160),
      new THREE.MeshStandardMaterial({
        color: 0x5e69ff,
        emissive: 0x221d7e,
        emissiveIntensity: 0.4,
        metalness: 0.55,
        roughness: 0.24
      })
    );
    baseRing.rotation.x = Math.PI / 2;

    progressRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.86, 0.052, 16, 192),
      new THREE.MeshStandardMaterial({
        color: 0xa35cff,
        emissive: 0x7b2cff,
        emissiveIntensity: 1.5,
        metalness: 0.3,
        roughness: 0.2
      })
    );
    progressRing.rotation.x = Math.PI / 2;

    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.012, 8, 180),
      new THREE.MeshBasicMaterial({ color: 0x8edfff, transparent: true, opacity: 0.38 })
    );
    outerRing.rotation.set(Math.PI / 2.2, 0.2, -0.4);

    core.add(orb, baseRing, progressRing, outerRing);
    rebuildParticles();
    applyMaterials();
  }

  function rebuildParticles() {
    const count = particleCount();
    if (particles && particleGeometry.getAttribute("position").count === count) return;
    if (particles) {
      scene.remove(particles);
      particleGeometry.dispose();
    }

    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    for (let index = 0; index < count; index += 1) {
      const radius = 4 + Math.random() * 11;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[index * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[index * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta) * 0.58;
      positions[index * 3 + 2] = -Math.random() * 9 - 1;
      speeds[index] = 0.25 + Math.random() * 0.85;
    }
    particleGeometry = new THREE.BufferGeometry();
    particleGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    particleGeometry.setAttribute("speed", new THREE.BufferAttribute(speeds, 1));

    particles = new THREE.Points(
      particleGeometry,
      new THREE.PointsMaterial({
        color: 0xcfc9ff,
        size: particleIntensity === "high" ? 0.028 : 0.022,
        transparent: true,
        opacity: particleIntensity === "low" ? 0.45 : 0.64,
        sizeAttenuation: true,
        depthWrite: false
      })
    );
    scene.add(particles);
  }

  function applyMaterials() {
    const palette = phase === "focus" ? [0x7b2cff, 0x4b1bd8] : phase === "long_break" ? [0x6ddcff, 0x3f7fff] : [0x9ad8ff, 0x4a8cff];
    const orbMaterial = orb.material as THREE.MeshStandardMaterial;
    orbMaterial.emissive.setHex(palette[1]);
    orbMaterial.emissiveIntensity = phase === "focus" ? 0.95 : 0.52;

    const ringMaterial = progressRing.material as THREE.MeshStandardMaterial;
    ringMaterial.color.setHex(palette[0]);
    ringMaterial.emissive.setHex(palette[0]);
    ringMaterial.emissiveIntensity = status === "paused" ? 0.45 : 1.15;
  }

  function animate(now: number) {
    animationFrame = requestAnimationFrame(animate);
    const targetFps = hidden ? 4 : reduceMotion ? 18 : animationIntensity === "high" ? 60 : animationIntensity === "medium" ? 42 : 28;
    if (now - lastFrame < 1000 / targetFps) return;
    const delta = Math.min(0.06, (now - lastFrame) / 1000 || 0.016);
    lastFrame = now;

    const pausedFactor = status === "paused" ? 0.18 : 1;
    const phaseSpeed = phase === "focus" ? 1.25 : phase === "long_break" ? 0.45 : 0.7;
    const motion = reduceMotion ? 0.18 : intensityScale(animationIntensity);

    core.rotation.y += delta * 0.24 * phaseSpeed * pausedFactor * motion;
    core.rotation.z = Math.sin(now * 0.00032) * 0.045 * motion;
    orb.rotation.x += delta * 0.12 * phaseSpeed * pausedFactor * motion;
    orb.rotation.y -= delta * 0.18 * phaseSpeed * pausedFactor * motion;

    const fillScale = 0.18 + progress * 0.82;
    progressRing.scale.setScalar(fillScale);
    orb.scale.setScalar(0.92 + Math.sin(now * 0.003) * 0.015 * motion + progress * 0.08);

    updateParticles(delta, now, phaseSpeed * pausedFactor * motion);

    if (lastBurstKey !== burstKey) {
      lastBurstKey = burstKey;
      triggerBurst();
    }

    renderer.render(scene, camera);
  }

  function updateParticles(delta: number, now: number, speedFactor: number) {
    const positions = particleGeometry.getAttribute("position") as THREE.BufferAttribute;
    const speeds = particleGeometry.getAttribute("speed") as THREE.BufferAttribute;
    const array = positions.array as Float32Array;
    const attraction = phase === "focus" ? 0.12 : phase === "long_break" ? -0.025 : 0.018;
    const mousePull = hidden ? 0 : 0.014;

    for (let index = 0; index < positions.count; index += 1) {
      const offset = index * 3;
      const speed = speeds.getX(index) * speedFactor;
      const x = array[offset];
      const y = array[offset + 1];
      const z = array[offset + 2];
      array[offset] = x + (-x * attraction + mouseX * mousePull) * delta * speed + Math.sin(now * 0.0002 + index) * 0.002;
      array[offset + 1] = y + (-y * attraction + mouseY * mousePull) * delta * speed + Math.cos(now * 0.00025 + index) * 0.002;
      array[offset + 2] = z + delta * 0.22 * speed;

      if (array[offset + 2] > 2.5) {
        array[offset + 2] = -10 - Math.random() * 4;
        array[offset] = (Math.random() - 0.5) * 12;
        array[offset + 1] = (Math.random() - 0.5) * 7;
      }
    }
    positions.needsUpdate = true;
  }

  function triggerBurst() {
    if (reduceMotion) return;
    const positions = particleGeometry.getAttribute("position") as THREE.BufferAttribute;
    const array = positions.array as Float32Array;
    const count = Math.min(90, positions.count);
    for (let index = 0; index < count; index += 1) {
      const offset = index * 3;
      const angle = (index / count) * Math.PI * 2;
      const radius = 0.8 + Math.random() * 1.3;
      array[offset] = Math.cos(angle) * radius;
      array[offset + 1] = Math.sin(angle) * radius * 0.65;
      array[offset + 2] = -1.5 - Math.random() * 1.5;
    }
    positions.needsUpdate = true;
  }

  function resize() {
    if (!renderer || !camera) return;
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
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

  function particleCount() {
    if (particleIntensity === "high") return 1400;
    if (particleIntensity === "medium") return 850;
    return 420;
  }

  function intensityScale(intensity: Intensity) {
    if (intensity === "high") return 1.35;
    if (intensity === "medium") return 0.85;
    return 0.45;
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
        // WebGPU support is still uneven across desktop WebViews; WebGL stays the reliable path.
      }
    }

    return new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "low-power"
    });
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

<canvas bind:this={canvas} aria-hidden="true"></canvas>
