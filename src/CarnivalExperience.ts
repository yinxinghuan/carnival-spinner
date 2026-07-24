import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { CarnivalAudio } from "./audio";

interface ExperienceCallbacks {
  onSpinStart: () => void;
  onSpinEnd: (answer: number, countsTowardRound: boolean) => void;
  onUserIntent: () => void;
}

interface Point {
  x: number;
  y: number;
}

const assetUrl = (name: string): string =>
  new URL(`./assets/${name}`, document.baseURI).href;

const easeOutCubic = (time: number, begin: number, change: number, duration: number): number => {
  let value = time / duration;
  value -= 1;
  return change * (value * value * value + 1) + begin;
};

const easeInOutCubic = (
  time: number,
  begin: number,
  change: number,
  duration: number,
): number => {
  let value = time / (duration / 2);
  if (value < 1) return (change / 2) * value * value * value + begin;
  value -= 2;
  return (change / 2) * (value * value * value + 2) + begin;
};

const numberForNode = (node: THREE.Object3D): number => {
  const suffix = Number(node.name.replace(/\D/g, ""));
  return suffix === 99 ? 10 : suffix;
};

export class CarnivalExperience {
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly controls: OrbitControls;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly clock = new THREE.Clock(false);
  private readonly audio = new CarnivalAudio();
  private readonly callbacks: ExperienceCallbacks;
  private readonly baseline: boolean;
  private readonly canvas: HTMLCanvasElement;

  private wheel: THREE.Object3D | null = null;
  private lever: THREE.Object3D | null = null;
  private hitArea: THREE.Object3D | null = null;
  private pullSign: THREE.Object3D | null = null;
  private resultSign: THREE.Object3D | null = null;
  private numbers: THREE.Object3D[] = [];
  private mixer: THREE.AnimationMixer | null = null;
  private resultAction: THREE.AnimationAction | null = null;
  private resultClipDuration = 0.5;
  private panelDirection: "opening" | "closing" | null = null;
  private resultShowing = false;

  private active = false;
  private started = false;
  private disposed = false;
  private raf = 0;
  private velocity = 0;
  private spinning = false;
  private spinAudible = false;
  private previousSegment = -1;
  private cameraIteration = 0;
  private cameraSettled = false;
  private signSpeed = 1;
  private signImpulse = 12;

  private pulling = false;
  private pullPointerId: number | null = null;
  private pullStartY = 0;
  private pullY = 0;
  private pullDistance = 0;
  private demoMode = false;
  private inputEnabled = true;

  constructor(
    canvas: HTMLCanvasElement,
    baseline: boolean,
    callbacks: ExperienceCallbacks,
  ) {
    this.canvas = canvas;
    this.baseline = baseline;
    this.callbacks = callbacks;

    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    this.camera.position.set(10, -2.3, -15.4);
    this.scene.add(this.camera);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x030201, 1);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 7;
    this.controls.maxPolarAngle = Math.PI / 2;
    this.controls.maxAzimuthAngle = 0.785;
    this.controls.minAzimuthAngle = -1.5;

    this.resize();
    this.bindEvents();
  }

  async load(): Promise<void> {
    const textureLoader = new THREE.TextureLoader();
    const gltfLoader = new GLTFLoader();

    const [bakedTexture, wheelTexture, shadowTexture, gltf] = await Promise.all([
      textureLoader.loadAsync(assetUrl("baked.jpg")),
      textureLoader.loadAsync(assetUrl("wheel.jpg")),
      textureLoader.loadAsync(assetUrl("shadow.png")),
      gltfLoader.loadAsync(assetUrl("carnival.glb")),
    ]);

    [bakedTexture, wheelTexture].forEach((texture) => {
      texture.flipY = false;
      texture.colorSpace = THREE.SRGBColorSpace;
    });
    shadowTexture.flipY = false;
    shadowTexture.colorSpace = THREE.SRGBColorSpace;

    const bakedMaterial = new THREE.MeshBasicMaterial({ map: bakedTexture });
    const wheelMaterial = new THREE.MeshBasicMaterial({ map: wheelTexture });
    const shadowMaterial = new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    const transparentMaterial = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    gltf.scene.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      if (child.name === "lever") {
        this.lever = child;
        child.rotation.x = 2;
        child.material = bakedMaterial;
      } else if (child.name === "hitarea") {
        this.hitArea = child;
        child.material = transparentMaterial;
      } else if (child.name === "wheel") {
        this.wheel = child;
        child.material = wheelMaterial;
      } else if (child.name === "shadow") {
        child.material = shadowMaterial;
      } else if (child.name === "sign_swing") {
        this.pullSign = child;
        child.material = bakedMaterial;
      } else if (child.name === "result_panel") {
        this.resultSign = child;
        child.material = bakedMaterial;
        this.initResultAnimation(child, gltf);
      } else if (child.name.startsWith("num")) {
        this.numbers.push(child);
        child.material = bakedMaterial;
        child.visible = false;
      } else {
        child.material = bakedMaterial;
      }
    });

    this.numbers.sort((left, right) => numberForNode(left) - numberForNode(right));
    this.scene.add(gltf.scene);
    this.renderer.render(this.scene, this.camera);
  }

  start(): void {
    if (this.started || this.disposed) return;
    this.started = true;
    this.clock.start();
    if (this.baseline) {
      this.spin(0.12, false);
    }
  }

  setActive(active: boolean): void {
    this.active = active && !this.disposed;
    if (this.active && this.started && !this.raf) {
      this.clock.start();
      this.raf = requestAnimationFrame(this.tick);
    } else if (!this.active && this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.clock.stop();
    }
  }

  enableAudio(): void {
    this.audio.enable();
  }

  setInputEnabled(enabled: boolean): void {
    this.inputEnabled = enabled;
    if (!enabled && this.pulling) this.cancelPull();
  }

  getLeverPoint(): Point {
    return this.projectObject(this.lever ?? this.hitArea);
  }

  getResultPoint(): Point {
    return this.projectObject(this.resultSign ?? this.wheel);
  }

  demoPull(progress: number): void {
    if (!this.inputEnabled || !this.lever || this.spinning || this.pulling) return;
    this.demoMode = true;
    const eased = easeInOutCubic(Math.min(1, progress), 0, 1, 1);
    this.lever.rotation.x = 1 + eased;
    this.pullDistance = eased * 100;
  }

  finishDemoPull(): void {
    if (!this.demoMode || !this.lever) return;
    this.demoMode = false;
    this.lever.rotation.x = 1;
    this.spin(0.24, false);
    this.pullDistance = 0;
  }

  triggerKeyboardPull(): void {
    if (!this.inputEnabled || this.spinning || !this.lever) return;
    this.callbacks.onUserIntent();
    this.audio.lever();
    this.lever.rotation.x = 2;
    window.setTimeout(() => {
      if (this.disposed || !this.lever) return;
      this.lever.rotation.x = 1;
      this.spin(0.24, true);
    }, 110);
  }

  dispose(): void {
    this.disposed = true;
    this.setActive(false);
    this.unbindEvents();
    this.controls.dispose();
    this.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => {
        if (material instanceof THREE.MeshBasicMaterial) material.map?.dispose();
        material.dispose();
      });
    });
    this.renderer.dispose();
  }

  private readonly tick = (): void => {
    this.raf = 0;
    if (!this.active || !this.started || this.disposed) return;

    const delta = Math.min(0.04, this.clock.getDelta() || 1 / 60);
    const frameScale = delta * 60;

    this.controls.update();
    this.updateCameraIntro();
    this.updatePullSign(frameScale);
    this.updateWheel(frameScale);
    this.mixer?.update(delta);
    this.renderer.render(this.scene, this.camera);

    this.raf = requestAnimationFrame(this.tick);
  };

  private updateCameraIntro(): void {
    if (this.cameraSettled || !this.lever) return;
    this.cameraIteration += 1;
    if (this.cameraIteration < 100) {
      const portrait = window.innerHeight > window.innerWidth * 1.25;
      const target = new THREE.Vector3(
        !this.baseline && portrait ? -0.2 : 0.11611507465368477,
        0,
        !this.baseline && portrait ? 5.9 : 5.8682635668005005,
      );
      this.camera.position.set(
        easeOutCubic(
          this.cameraIteration,
          this.camera.position.x,
          target.x - this.camera.position.x,
          900,
        ),
        easeOutCubic(
          this.cameraIteration,
          this.camera.position.y,
          target.y - this.camera.position.y,
          900,
        ),
        easeOutCubic(
          this.cameraIteration,
          this.camera.position.z,
          target.z - this.camera.position.z,
          900,
        ),
      );
      this.lever.rotation.x = easeInOutCubic(
        this.cameraIteration,
        this.lever.rotation.x,
        1 - this.lever.rotation.x,
        80,
      );
    } else {
      this.cameraSettled = true;
      this.lever.rotation.x = 1;
    }
  }

  private updatePullSign(frameScale: number): void {
    if (!this.pullSign || this.signImpulse <= 0) return;
    this.pullSign.rotation.z = Math.sin(this.signSpeed) / 3;
    this.signSpeed += (this.signImpulse / 100) * frameScale;
    this.signImpulse = Math.max(0, this.signImpulse - 0.068 * frameScale);
  }

  private updateWheel(frameScale: number): void {
    if (!this.wheel || !this.spinning) return;
    this.wheel.rotation.z += this.velocity * frameScale;
    this.velocity = Math.max(0, this.velocity - 0.001 * frameScale);

    const degrees = THREE.MathUtils.euclideanModulo(
      THREE.MathUtils.radToDeg(this.wheel.rotation.z),
      360,
    );
    const segment = Math.floor(degrees / 36);
    if (segment !== this.previousSegment) {
      this.previousSegment = segment;
      if (this.spinAudible) this.audio.tick(segment);
    }

    if (this.velocity <= 0.00001) {
      this.spinning = false;
      const answer = Math.floor(degrees / 36) + 1;
      this.showNumber(answer);
      this.openResult();
      if (this.spinAudible) this.audio.result();
      this.callbacks.onSpinEnd(answer, this.spinAudible);
    }
  }

  private spin(velocity: number, audible: boolean): void {
    if (!this.wheel || this.spinning) return;
    if (this.resultShowing) this.closeResult();
    this.velocity = THREE.MathUtils.clamp(velocity, 0.12, 0.4);
    this.spinAudible = audible;
    this.spinning = true;
    this.previousSegment = -1;
    if (audible) this.audio.launch();
    this.callbacks.onSpinStart();
  }

  private showNumber(answer: number): void {
    this.numbers.forEach((number) => {
      number.visible = numberForNode(number) === answer;
    });
  }

  private initResultAnimation(resultSign: THREE.Object3D, gltf: GLTF): void {
    const clip = THREE.AnimationClip.findByName(gltf.animations, "result_panelAction");
    if (!clip) return;
    this.resultClipDuration = clip.duration;
    this.mixer = new THREE.AnimationMixer(resultSign);
    this.resultAction = this.mixer.clipAction(clip);
    this.resultAction.clampWhenFinished = true;
    this.resultAction.setLoop(THREE.LoopOnce, 1);
    this.resultAction.paused = true;
    this.mixer.addEventListener("finished", this.onPanelFinished);
  }

  private openResult(): void {
    if (!this.resultAction) {
      this.resultShowing = true;
      return;
    }
    this.panelDirection = "opening";
    this.resultAction.reset();
    this.resultAction.enabled = true;
    this.resultAction.paused = false;
    this.resultAction.timeScale = 1;
    this.resultAction.setLoop(THREE.LoopOnce, 1);
    this.resultAction.play();
  }

  private closeResult(): void {
    if (!this.resultAction) {
      this.resultShowing = false;
      return;
    }
    this.panelDirection = "closing";
    this.resultAction.reset();
    this.resultAction.enabled = true;
    this.resultAction.paused = false;
    this.resultAction.time = this.resultClipDuration;
    this.resultAction.timeScale = -1;
    this.resultAction.setLoop(THREE.LoopOnce, 1);
    this.resultAction.play();
    this.resultShowing = false;
  }

  private readonly onPanelFinished = (): void => {
    if (this.panelDirection === "opening") this.resultShowing = true;
    if (this.panelDirection === "closing") this.resultShowing = false;
    this.panelDirection = null;
    if (this.resultAction) this.resultAction.paused = true;
  };

  private bindEvents(): void {
    this.canvas.addEventListener("pointerdown", this.onPointerDown, { capture: true });
    this.canvas.addEventListener("pointermove", this.onPointerMove, { capture: true });
    this.canvas.addEventListener("pointerup", this.onPointerUp, { capture: true });
    this.canvas.addEventListener("pointercancel", this.onPointerUp, { capture: true });
    window.addEventListener("resize", this.resize);
  }

  private unbindEvents(): void {
    this.canvas.removeEventListener("pointerdown", this.onPointerDown, { capture: true });
    this.canvas.removeEventListener("pointermove", this.onPointerMove, { capture: true });
    this.canvas.removeEventListener("pointerup", this.onPointerUp, { capture: true });
    this.canvas.removeEventListener("pointercancel", this.onPointerUp, { capture: true });
    window.removeEventListener("resize", this.resize);
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    this.callbacks.onUserIntent();
    if (!this.inputEnabled || !this.hitArea || this.spinning || this.demoMode) return;

    this.setPointer(event);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const intersects = this.raycaster.intersectObject(this.hitArea);
    if (!intersects.length) return;

    event.preventDefault();
    event.stopPropagation();
    this.canvas.setPointerCapture(event.pointerId);
    this.controls.enableRotate = false;
    this.controls.enablePan = false;
    this.pulling = true;
    this.pullPointerId = event.pointerId;
    this.pullStartY = event.clientY;
    this.pullY = event.clientY;
    this.pullDistance = 0;
    this.audio.lever();
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (!this.pulling || this.pullPointerId !== event.pointerId || !this.lever) return;
    event.preventDefault();
    event.stopPropagation();
    this.pullY = event.clientY;
    this.pullDistance = Math.max(0, this.pullY - this.pullStartY);
    this.lever.rotation.x = THREE.MathUtils.clamp(1 + this.pullDistance / 100, 1, 2);
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (!this.pulling || this.pullPointerId !== event.pointerId || !this.lever) return;
    event.preventDefault();
    event.stopPropagation();

    if (this.canvas.hasPointerCapture(event.pointerId)) {
      this.canvas.releasePointerCapture(event.pointerId);
    }
    this.pulling = false;
    this.pullPointerId = null;
    this.controls.enableRotate = true;
    this.controls.enablePan = true;
    this.lever.rotation.x = 1;

    if (this.pullDistance >= 24) {
      const velocity = 0.14 + Math.min(1, this.pullDistance / 140) * 0.26;
      this.spin(velocity, true);
    }
    this.pullDistance = 0;
  };

  private cancelPull(): void {
    if (this.pullPointerId !== null && this.canvas.hasPointerCapture(this.pullPointerId)) {
      this.canvas.releasePointerCapture(this.pullPointerId);
    }
    this.pulling = false;
    this.pullPointerId = null;
    this.controls.enableRotate = true;
    this.controls.enablePan = true;
    if (this.lever) this.lever.rotation.x = 1;
    this.pullDistance = 0;
  }

  private readonly resize = (): void => {
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    const compact = width <= 340 || height <= 600;
    const portrait = height > width * 1.25;
    this.camera.fov = !this.baseline && portrait ? (compact ? 53 : 57) : 35;
    this.controls.target.x = !this.baseline && portrait ? -0.2 : 0;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, compact ? 1.5 : 2));
  };

  private setPointer(event: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private projectObject(object: THREE.Object3D | null): Point {
    if (!object) return { x: window.innerWidth * 0.7, y: window.innerHeight * 0.54 };
    const world = new THREE.Vector3();
    const bounds = new THREE.Box3().setFromObject(object);
    if (bounds.isEmpty()) {
      object.getWorldPosition(world);
    } else {
      bounds.getCenter(world);
    }
    world.project(this.camera);
    return {
      x: (world.x * 0.5 + 0.5) * window.innerWidth,
      y: (-world.y * 0.5 + 0.5) * window.innerHeight,
    };
  }
}
