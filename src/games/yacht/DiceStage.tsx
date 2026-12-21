import {
  forwardRef, useEffect, useImperativeHandle, useRef, useState,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { VStack } from '@astryxdesign/core/VStack';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  DIE_BOX_FACE_ORDER, faceUpQuaternion, topFaceFromQuaternion,
  type Dice, type Die, type Held,
} from './engine';

const DIE_SIZE = 0.72;
const HALF = DIE_SIZE / 2;
const FLOOR_Y = HALF;
const WALL_X = 3.37;
const WALL_Z = 2.47;
const WALL_THICKNESS = 0.26;
const RAIL_Z = -1.95;
const RAIL_DEPTH = 0.62;
// Inner physics walls match the visible walnut walls and the keep-rail front edge.
const INNER_WALL_X = WALL_X - WALL_THICKNESS / 2;
const RAIL_FRONT_Z = RAIL_Z + RAIL_DEPTH / 2;
const FRONT_WALL_Z = WALL_Z - WALL_THICKNESS / 2;
const CEILING_Y = 5.2;

const TRAY_SPOTS: readonly (readonly [number, number])[] = [
  [-1.7, 0.82], [0, 1.02], [1.7, 0.82], [-0.9, -0.32], [0.9, -0.32],
];
const SLOT_X: readonly number[] = [-1.62, -0.81, 0, 0.81, 1.62];
const SLOT_Z = -1.95;
const SLOT_Y = 0.56;
const YAW: readonly number[] = [0.22, -0.35, 0.5, -0.62, 0.85];

// Dice cup geometry and poses (generous interior so 5 full-scale 0.72 dice tumble freely).
const CUP_HEIGHT = 2.02;
const CUP_BOTTOM_THICK = 0.12;
const CUP_INNER_FLOOR = -CUP_HEIGHT / 2 + CUP_BOTTOM_THICK;
const CUP_TOP_RADIUS = 1.56;
const CUP_BOTTOM_RADIUS = 1.24;
const CUP_INNER_TOP = CUP_TOP_RADIUS - 0.06;
const CUP_INNER_BOTTOM = CUP_BOTTOM_RADIUS - 0.06;
const CUP_LID_CLEARANCE = 0.34;
const TABLE_Y = -0.26;
const CUP_READY: readonly [number, number, number] = [0.0, CUP_HEIGHT / 2, 0.35];
const CUP_REST: readonly [number, number, number] = [4.98, TABLE_Y + CUP_HEIGHT / 2, 0.4];
const CUP_HIDDEN_Y = -2.35;
const CUP_VISIBLE_Y = -1.4;
const SHAKE_Y = 2.2;
const SHAKE_X_LIMIT = 1.85;
const SHAKE_Z_MIN = -0.58;
const SHAKE_Z_MAX = 1.38;
const MAX_DRAG_SPEED = 6.5;
const MAX_LAUNCH_HORIZ = 6.8;
const MAX_BODY_SPEED = 11.5;
const MAX_CUP_ACCEL = 48;
const CUP_SPAWN_SLOTS: readonly (readonly [number, number, number])[] = [
  [0.58, -0.46, 0.04], [-0.32, -0.46, 0.52], [-0.32, -0.46, -0.5], [-0.46, 0.3, 0.06], [0.46, 0.3, -0.06],
];

const POUR_SECONDS = 0.28;
const POUR_HOLD_SECONDS = 0.28;
const CUP_AWAY_SECONDS = 0.62;
const GATHER_SECONDS = 0.14;
const QUICK_TAP_SECONDS = 0.34;
const QUICK_TAP_LIMIT = 0.32;
const QUICK_MOVE_LIMIT = 0.2;
const HOLD_STILL_SECONDS = 0.11;
const CPU_SHAKE_SECONDS = 0.52;
const POUR_ANGLE = THREE.MathUtils.degToRad(122);
const SETTLE_SECONDS = 0.16;
const SETTLE_TIMEOUT = 3.8;
const STABLE_LINEAR = 0.09;
const STABLE_ANGULAR = 0.18;
const STABLE_HEIGHT = HALF + 0.14;
const FACE_ALIGNMENT = 0.96;
const SKIP_ITERATIONS = 360;
const SPAWN_MARGIN = HALF * Math.sqrt(3) + 0.08;

const PIP_LAYOUT: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  1: [[0.5, 0.5]],
  2: [[0.3, 0.3], [0.7, 0.7]],
  3: [[0.3, 0.3], [0.5, 0.5], [0.7, 0.7]],
  4: [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]],
  5: [[0.3, 0.3], [0.7, 0.3], [0.5, 0.5], [0.3, 0.7], [0.7, 0.7]],
  6: [[0.3, 0.26], [0.3, 0.5], [0.3, 0.74], [0.7, 0.26], [0.7, 0.5], [0.7, 0.74]],
};

export type RollsLeft = 0 | 1 | 2 | 3;

export interface DiceStageHandle {
  startShake(): void;
  releaseShake(): void;
  triggerCpuRoll(): void;
  skipRoll(): void;
}

export interface DiceStageProps {
  dice: Dice;
  held: Held;
  rollsLeft: RollsLeft;
  canHold: boolean;
  canRoll: boolean;
  rolling: boolean;
  resetSeq: number;
  onShakeStart(): void;
  onRollComplete(resolvedDice: Dice): void;
  onToggleHold(index: number): void;
  onBounce(intensity: number): void;
  onCupShake(intensity: number): void;
  onCupPour(): void;
  onContextLost?(): void;
  onContextRestored?(): void;
}

type Phase = 'idle' | 'shaking' | 'pouring' | 'tumbling';

interface DieVisual {
  mesh: THREE.Mesh;
  hit: THREE.Mesh;
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  target: THREE.Vector3;
  targetQuat: THREE.Quaternion;
  move: { fromPos: THREE.Vector3; fromQuat: THREE.Quaternion; toPos: THREE.Vector3; toQuat: THREE.Quaternion; start: number; duration: number; arc: number } | null;
  gather: { fromPos: THREE.Vector3; fromQuat: THREE.Quaternion; start: number } | null;
  resting: { pos: THREE.Vector3; quat: THREE.Quaternion } | null;
  insideCup: boolean;
  lift: number;
  body: CANNON.Body;
  cupBody: CANNON.Body;
}

interface StageState {
  dice: Dice; held: Held; rollsLeft: number; canHold: boolean; canRoll: boolean; rolling: boolean;
}

const IDENTITY_QUAT = new THREE.Quaternion();

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function easeOutCubic(value: number): number {
  return 1 - (1 - value) ** 3;
}

function easeInOutCubic(value: number): number {
  return value < 0.5 ? 4 * value * value * value : 1 - ((-2 * value + 2) ** 3) / 2;
}

function quaternionFor(value: Die, yaw: number): THREE.Quaternion {
  const q = faceUpQuaternion(value, yaw);
  return new THREE.Quaternion(q.x, q.y, q.z, q.w);
}

function randomDie(): Die {
  return (Math.floor(Math.random() * 6) + 1) as Die;
}

function makeWoodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  if (context) {
    const base = context.createLinearGradient(0, 0, 0, 256);
    base.addColorStop(0, '#79522f');
    base.addColorStop(0.5, '#6b4729');
    base.addColorStop(1, '#5a3b22');
    context.fillStyle = base;
    context.fillRect(0, 0, 256, 256);
    for (let line = 0; line < 64; line++) {
      const y = (line / 64) * 256 + Math.random() * 4;
      const wobble = 4 + Math.random() * 10;
      context.beginPath();
      context.moveTo(0, y);
      context.bezierCurveTo(70, y - wobble, 180, y + wobble, 256, y + Math.random() * 3);
      context.strokeStyle = line % 3 === 0 ? 'rgba(32,19,9,0.20)' : 'rgba(190,148,100,0.10)';
      context.lineWidth = line % 5 === 0 ? 2.2 : 1;
      context.stroke();
    }
    for (let knot = 0; knot < 4; knot++) {
      const x = Math.random() * 256, y = Math.random() * 256;
      context.beginPath();
      context.ellipse(x, y, 6 + Math.random() * 8, 2 + Math.random() * 3, Math.random(), 0, Math.PI * 2);
      context.strokeStyle = 'rgba(38,23,11,0.22)';
      context.lineWidth = 1.4;
      context.stroke();
    }
    const shade = context.createLinearGradient(0, 0, 256, 0);
    shade.addColorStop(0, 'rgba(0,0,0,0.14)');
    shade.addColorStop(0.5, 'rgba(255,255,255,0.04)');
    shade.addColorStop(1, 'rgba(0,0,0,0.14)');
    context.fillStyle = shade;
    context.fillRect(0, 0, 256, 256);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

function makeFeltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = '#1F4E3D';
    context.fillRect(0, 0, 128, 128);
    for (let dot = 0; dot < 3600; dot++) {
      const light = Math.random() > 0.55;
      context.fillStyle = light ? 'rgba(180,220,200,0.038)' : 'rgba(0,0,0,0.048)';
      context.fillRect(Math.random() * 128, Math.random() * 128, 1.5, 1.5);
    }
    context.strokeStyle = 'rgba(255,255,255,0.025)';
    context.lineWidth = 0.6;
    for (let line = 0; line < 12; line++) {
      context.beginPath();
      context.moveTo(0, line * 11);
      context.lineTo(128, line * 11 + 2);
      context.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(5, 4);
  texture.anisotropy = 4;
  return texture;
}

function makeLeatherTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = '#3B2A20';
    context.fillRect(0, 0, 128, 128);
    // Fine pebbled grain for matte saddle leather.
    for (let grain = 0; grain < 2600; grain++) {
      const x = Math.random() * 128, y = Math.random() * 128;
      const radius = 0.5 + Math.random() * 1.1;
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fillStyle = Math.random() > 0.5 ? 'rgba(96,70,52,0.16)' : 'rgba(18,11,7,0.18)';
      context.fill();
    }
    for (let crease = 0; crease < 18; crease++) {
      context.beginPath();
      const y = Math.random() * 128;
      context.moveTo(0, y);
      context.bezierCurveTo(40, y + Math.random() * 8 - 4, 90, y + Math.random() * 8 - 4, 128, y);
      context.strokeStyle = 'rgba(20,12,8,0.10)';
      context.lineWidth = 1;
      context.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 3);
  texture.anisotropy = 4;
  return texture;
}

function makeFaceTexture(value: Die): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = '#FAF6EE';
    context.fillRect(0, 0, 256, 256);
    context.strokeStyle = 'rgba(148,132,108,0.30)';
    context.lineWidth = 9;
    context.strokeRect(11, 11, 234, 234);
    context.strokeStyle = 'rgba(255,255,255,0.65)';
    context.lineWidth = 2;
    context.strokeRect(18, 18, 220, 220);
    context.strokeStyle = 'rgba(112,96,74,0.12)';
    context.lineWidth = 1.5;
    context.strokeRect(5, 5, 246, 246);
    const red = value === 1;
    const radius = red ? 34 : 23;
    for (const [px, py] of PIP_LAYOUT[value] ?? []) {
      const cx = px * 256, cy = py * 256;
      context.beginPath();
      context.arc(cx, cy + 2, radius + 2, 0, Math.PI * 2);
      context.fillStyle = 'rgba(70,55,35,0.16)';
      context.fill();
      const gradient = context.createRadialGradient(cx - radius * 0.3, cy - radius * 0.35, radius * 0.12, cx, cy, radius);
      if (red) {
        gradient.addColorStop(0, '#DE574A');
        gradient.addColorStop(0.62, '#C6372E');
        gradient.addColorStop(1, '#98231D');
      } else {
        gradient.addColorStop(0, '#3B3934');
        gradient.addColorStop(0.65, '#1D1C1A');
        gradient.addColorStop(1, '#0C0B0A');
      }
      context.beginPath();
      context.arc(cx, cy, radius, 0, Math.PI * 2);
      context.fillStyle = gradient;
      context.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

class DiceStageEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly host: HTMLElement;
  private readonly props: () => DiceStageProps;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(34, 1, 0.5, 60);
  private readonly bodies: DieVisual[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly observer: ResizeObserver;
  private readonly shakePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -SHAKE_Y);
  private readonly activeBodies: { body: CANNON.Body; index: number }[] = [];
  private readonly cupActiveIndices = new Set<number>();
  private readonly cup = new THREE.Group();
  private readonly dragVelocity = new THREE.Vector3();
  private readonly pointerTarget = new THREE.Vector3();
  private readonly shakeAnchor = new THREE.Vector3();
  private readonly cupPos = new THREE.Vector3();
  private readonly cupQuat = new THREE.Quaternion();
  private readonly cupVel = new THREE.Vector3();
  private readonly prevCupVel = new THREE.Vector3();
  private readonly cupIdleTarget = new THREE.Vector3();
  private readonly pourDir = new THREE.Vector3(0, 0, 1);
  private readonly pourFromPos = new THREE.Vector3();
  private readonly pourFromQuat = new THREE.Quaternion();
  private readonly pourToQuat = new THREE.Quaternion();
  private readonly awayFromPos = new THREE.Vector3();
  private readonly awayFromQuat = new THREE.Quaternion();
  private readonly awayTo = new THREE.Vector3();
  private readonly tempVec = new THREE.Vector3();
  private readonly tempVec2 = new THREE.Vector3();
  private readonly tempQuat = new THREE.Quaternion();
  private readonly tempEuler = new THREE.Euler();
  private readonly camPos = new THREE.Vector3();
  private readonly camLook = new THREE.Vector3();
  private readonly camTargetPos = new THREE.Vector3();
  private readonly camTargetLook = new THREE.Vector3();
  private camAspect = 1;
  private world!: CANNON.World;
  private cupWorld!: CANNON.World;
  private cupLidBody!: CANNON.Body;
  private cupLidActive = false;
  private cupSilent = false;
  private dieMaterial!: CANNON.Material;
  private cupDieMaterial!: CANNON.Material;
  private cupWallMaterial!: CANNON.Material;
  private feltMaterial!: CANNON.Material;
  private woodMaterial!: CANNON.Material;
  private cupHit!: THREE.Mesh;
  private frame = 0;
  private running = false;
  private lastFrame = 0;
  private lastFrameDt = 1 / 60;
  private lastReset: number;
  private phase: Phase = 'idle';
  private finished = true;
  private lost = false;
  private spawned = false;
  private skipping = false;
  private shakeStart = 0;
  private phaseStart = 0;
  private pendingPourAt: number | null = null;
  private pointerId: number | null = null;
  private pointerHeld = false;
  private buttonHeld = false;
  private cpuShake = false;
  private movedDistance = 0;
  private lastPointerTime = 0;
  private lastPointerMoveAt = 0;
  private lastCupInteraction = -10;
  private autoBlend = 0;
  private autoShakeSign = 1;
  private lastCupShakeAt = 0;
  private cupIdleVisible = false;
  private cupHover = false;
  private cupTiltX = 0;
  private cupTiltZ = 0;
  private tumbleStart = 0;
  private stableTime = 0;
  private slowTime = 0;
  private awayStart = 0;
  private pendingRollsLeft: number | null = null;
  private hovered: number | null = null;
  private current: StageState;
  private readonly onLost: (event: Event) => void;
  private readonly onRestored: () => void;
  private readonly onPointerDown: (event: PointerEvent) => void;
  private readonly onPointerMove: (event: PointerEvent) => void;
  private readonly onPointerUp: (event: PointerEvent) => void;
  private readonly onPointerLeave: () => void;
  private readonly onClick: (event: MouseEvent) => void;
  private readonly onPointerAbort: (event: Event) => void;

  constructor(canvas: HTMLCanvasElement, host: HTMLElement, props: () => DiceStageProps) {
    this.canvas = canvas;
    this.host = host;
    this.props = props;
    const initial = props();
    this.current = {
      dice: initial.dice, held: initial.held, rollsLeft: initial.rollsLeft,
      canHold: initial.canHold, canRoll: initial.canRoll, rolling: initial.rolling,
    };
    this.lastReset = initial.resetSeq;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0xffffff, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.buildLights();
    this.buildTray();
    this.buildDice();
    this.buildCup();
    this.buildPhysics();
    this.resize();
    this.snapIdle();

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);

    this.onLost = event => {
      event.preventDefault();
      this.lost = true;
      this.finished = true;
      this.phase = 'idle';
      this.clearActiveBodies();
      this.clearCupBodies();
      this.setCupLid(true);
      this.pointerId = null;
      this.pointerHeld = false;
      this.buttonHeld = false;
      this.cpuShake = false;
      this.pendingPourAt = null;
      this.cup.visible = false;
      this.stop();
      this.props().onContextLost?.();
    };
    this.onRestored = () => {
      this.lost = false;
      this.phase = 'idle';
      this.clearActiveBodies();
      this.clearCupBodies();
      this.setCupLid(true);
      for (const die of this.bodies) die.resting = null;
      this.refreshIdleTargets(false);
      this.start();
      const current = this.props();
      current.onContextRestored?.();
      // A roll interrupted by the loss is completed with fallback values so the game never stalls.
      if (current.rolling) current.onRollComplete(this.fallbackDice());
    };
    this.onPointerDown = event => this.handlePointerDown(event);
    this.onPointerMove = event => this.handlePointerMove(event);
    this.onPointerUp = event => this.handlePointerUp(event);
    this.onPointerLeave = () => { this.hovered = null; this.cupHover = false; this.updateCursor(); };
    this.onClick = event => this.handleClick(event);
    this.onPointerAbort = event => {
      if (event.type === 'visibilitychange' && !document.hidden) return;
      if (event.type === 'lostpointercapture' && this.pointerId !== null
        && (event as PointerEvent).pointerId !== this.pointerId) return;
      if (!this.pointerHeld && this.phase !== 'shaking') return;
      if (this.pointerId !== null) {
        const id = this.pointerId;
        this.pointerId = null;
        try { this.canvas.releasePointerCapture(id); } catch { /* Pointer may already be released. */ }
      }
      this.pointerHeld = false;
      this.lastCupInteraction = performance.now() / 1000;
      this.maybeRelease(this.lastCupInteraction);
      this.updateCursor();
    };
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onRestored);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
    canvas.addEventListener('lostpointercapture', this.onPointerAbort);
    canvas.addEventListener('click', this.onClick);
    window.addEventListener('blur', this.onPointerAbort);
    document.addEventListener('visibilitychange', this.onPointerAbort);
    this.start();
  }

  private buildLights(): void {
    this.scene.add(new THREE.HemisphereLight(0xfffbf2, 0x584734, 1.2));
    const key = new THREE.DirectionalLight(0xfff3dd, 2.35);
    key.position.set(4.2, 9, 5.2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -5.5;
    key.shadow.camera.right = 7.5;
    key.shadow.camera.top = 5.5;
    key.shadow.camera.bottom = -4.5;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 26;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xdde9ff, 0.55);
    fill.position.set(-5, 6, -4);
    this.scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffe6c4, 0.35);
    rim.position.set(0, 3, -7);
    this.scene.add(rim);
  }

  private buildTray(): void {
    const wood = makeWoodTexture();
    this.textures.push(wood);
    const woodMaterial = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.68, metalness: 0.02 });
    const darkWood = new THREE.MeshStandardMaterial({ map: wood, color: 0xb08a63, roughness: 0.74, metalness: 0.02 });
    const feltTexture = makeFeltTexture();
    this.textures.push(feltTexture);
    const felt = new THREE.MeshStandardMaterial({ map: feltTexture, roughness: 0.97, metalness: 0 });

    // Non-overlapping tray layers so wood base, green felt, walls and pads never z-fight.
    const base = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.22, 5.2), woodMaterial);
    base.position.y = -0.15;
    base.receiveShadow = true;
    base.castShadow = true;
    this.scene.add(base);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(6.48, 0.04, 4.68), felt);
    floor.position.y = -0.02;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const walls: readonly [number, number, number, number, number, number][] = [
      [0.26, 0.53, 5.2, -3.37, 0.225, 0],
      [0.26, 0.53, 5.2, 3.37, 0.225, 0],
      [6.48, 0.53, 0.26, 0, 0.225, -2.47],
      [6.48, 0.53, 0.26, 0, 0.225, 2.47],
    ];
    for (const [width, height, depth, x, y, z] of walls) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), woodMaterial);
      wall.position.set(x, y, z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.scene.add(wall);
    }

    const railBase = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.175, 0.62), woodMaterial);
    railBase.position.set(0, 0.0925, SLOT_Z);
    railBase.castShadow = true;
    railBase.receiveShadow = true;
    this.scene.add(railBase);
    const dividerGeometry = new THREE.BoxGeometry(0.08, 0.29, 0.61);
    for (const x of [-2.025, -1.215, -0.405, 0.405, 1.215, 2.025]) {
      const divider = new THREE.Mesh(dividerGeometry, darkWood);
      divider.position.set(x, 0.155, SLOT_Z);
      divider.castShadow = true;
      divider.receiveShadow = true;
      this.scene.add(divider);
    }
    const padGeometry = new THREE.BoxGeometry(0.7, 0.016, 0.5);
    const padMaterial = new THREE.MeshStandardMaterial({ color: 0x173b2e, roughness: 0.98, metalness: 0 });
    for (const x of SLOT_X) {
      const pad = new THREE.Mesh(padGeometry, padMaterial);
      pad.position.set(x, 0.192, SLOT_Z);
      pad.receiveShadow = true;
      this.scene.add(pad);
    }
  }

  private buildDice(): void {
    const geometry = new RoundedBoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE, 4, 0.105);
    const hitGeometry = new THREE.SphereGeometry(0.38, 10, 8);
    const hitMaterial = new THREE.MeshBasicMaterial({ visible: false });
    const materials = DIE_BOX_FACE_ORDER.map(value => {
      const texture = makeFaceTexture(value);
      this.textures.push(texture);
      return new THREE.MeshStandardMaterial({ map: texture, roughness: 0.44, metalness: 0.02 });
    });
    for (let index = 0; index < 5; index++) {
      const mesh = new THREE.Mesh(geometry, materials);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const hit = new THREE.Mesh(hitGeometry, hitMaterial);
      this.scene.add(mesh, hit);
      const body = new CANNON.Body({
        mass: 1,
        shape: new CANNON.Box(new CANNON.Vec3(HALF, HALF, HALF)),
        linearDamping: 0.16,
        angularDamping: 0.2,
      });
      body.allowSleep = false;
      body.addEventListener('collide', (event: { contact: { getImpactVelocityAlongNormal(): number } }) => {
        if (this.skipping) return;
        const impact = Math.abs(event.contact.getImpactVelocityAlongNormal());
        if (impact > 0.85) this.props().onBounce(Math.min(1, (impact - 0.85) / 11));
      });
      const cupBody = new CANNON.Body({
        mass: 1,
        shape: new CANNON.Box(new CANNON.Vec3(HALF, HALF, HALF)),
        linearDamping: 0.07,
        angularDamping: 0.09,
      });
      cupBody.allowSleep = false;
      cupBody.addEventListener('collide', (event: { contact: { getImpactVelocityAlongNormal(): number } }) => {
        if (this.cupSilent || this.phase !== 'shaking') return;
        const impact = Math.abs(event.contact.getImpactVelocityAlongNormal());
        const now = performance.now() / 1000;
        if (impact > 2.2 && now - this.lastCupShakeAt > 0.085) {
          this.lastCupShakeAt = now;
          this.props().onCupShake(clamp((impact - 2.0) / 8.5, 0.22, 0.95));
        }
      });
      this.bodies.push({
        mesh, hit, body, cupBody,
        pos: new THREE.Vector3(),
        quat: new THREE.Quaternion(),
        target: new THREE.Vector3(),
        targetQuat: new THREE.Quaternion(),
        move: null,
        gather: null,
        resting: null,
        insideCup: false,
        lift: 0,
      });
    }
  }

  private buildCup(): void {
    const leatherTexture = makeLeatherTexture();
    this.textures.push(leatherTexture);
    const leather = new THREE.MeshStandardMaterial({
      map: leatherTexture, color: 0xffffff, roughness: 0.86, metalness: 0.02, side: THREE.DoubleSide,
    });
    const innerFelt = new THREE.MeshStandardMaterial({
      color: 0x2f251f, roughness: 0.96, metalness: 0, side: THREE.DoubleSide,
    });
    const woodTexture = makeWoodTexture();
    this.textures.push(woodTexture);
    const walnut = new THREE.MeshStandardMaterial({
      map: woodTexture, color: 0x8a5c34, roughness: 0.55, metalness: 0.04,
    });

    const segments = 12;
    const outerProfile: THREE.Vector2[] = [];
    const innerProfile: THREE.Vector2[] = [];
    for (let step = 0; step <= segments; step++) {
      const t = step / segments;
      const y = -CUP_HEIGHT / 2 + CUP_HEIGHT * t;
      const radius = CUP_BOTTOM_RADIUS + (CUP_TOP_RADIUS - CUP_BOTTOM_RADIUS) * t;
      outerProfile.push(new THREE.Vector2(radius, y));
      const innerY = CUP_INNER_FLOOR + (CUP_HEIGHT - CUP_BOTTOM_THICK - 0.01) * t;
      const innerRadius = radius - 0.06;
      innerProfile.push(new THREE.Vector2(Math.max(0.2, innerRadius), innerY));
    }
    const outer = new THREE.Mesh(new THREE.LatheGeometry(outerProfile, 44), leather);
    outer.castShadow = true;
    outer.receiveShadow = true;
    this.cup.add(outer);

    const liner = new THREE.Mesh(new THREE.LatheGeometry(innerProfile, 44), innerFelt);
    liner.receiveShadow = true;
    this.cup.add(liner);

    const outerBottom = new THREE.Mesh(new THREE.CircleGeometry(CUP_BOTTOM_RADIUS, 44), leather);
    outerBottom.rotation.x = Math.PI / 2;
    outerBottom.position.y = -CUP_HEIGHT / 2;
    outerBottom.castShadow = true;
    this.cup.add(outerBottom);

    const innerBottom = new THREE.Mesh(new THREE.CircleGeometry(CUP_BOTTOM_RADIUS - 0.055, 44), innerFelt);
    innerBottom.rotation.x = -Math.PI / 2;
    innerBottom.position.y = -CUP_HEIGHT / 2 + 0.12;
    innerBottom.receiveShadow = true;
    this.cup.add(innerBottom);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(CUP_TOP_RADIUS - 0.025, 0.045, 10, 56), walnut);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = CUP_HEIGHT / 2;
    rim.castShadow = true;
    rim.receiveShadow = true;
    this.cup.add(rim);

    const foot = new THREE.Mesh(new THREE.TorusGeometry(CUP_BOTTOM_RADIUS + 0.005, 0.028, 8, 44), walnut);
    foot.rotation.x = Math.PI / 2;
    foot.position.y = -CUP_HEIGHT / 2 + 0.035;
    foot.castShadow = true;
    this.cup.add(foot);

    this.cupHit = new THREE.Mesh(
      new THREE.CylinderGeometry(CUP_TOP_RADIUS + 0.16, CUP_BOTTOM_RADIUS + 0.16, CUP_HEIGHT + 0.45, 14),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.cup.add(this.cupHit);
    this.cup.visible = false;
    this.scene.add(this.cup);
  }

  private buildPhysics(): void {
    this.world = new CANNON.World();
    this.world.gravity.set(0, -30, 0);
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    (this.world.solver as CANNON.GSSolver).iterations = 12;

    this.dieMaterial = new CANNON.Material('die');
    this.feltMaterial = new CANNON.Material('felt');
    this.woodMaterial = new CANNON.Material('wood');
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.dieMaterial, this.feltMaterial, { friction: 0.48, restitution: 0.34 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.dieMaterial, this.woodMaterial, { friction: 0.28, restitution: 0.52 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.dieMaterial, this.dieMaterial, { friction: 0.3, restitution: 0.45 }));
    this.world.defaultContactMaterial.friction = 0.4;
    this.world.defaultContactMaterial.restitution = 0.3;

    for (const die of this.bodies) die.body.material = this.dieMaterial;

    const floor = new CANNON.Body({ mass: 0, material: this.feltMaterial, shape: new CANNON.Plane() });
    floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    floor.position.set(0, 0, 0);
    this.world.addBody(floor);

    const thickness = 4.0;
    const wallHeight = CEILING_Y + 4.0;
    const halfHeight = wallHeight / 2;
    const centerY = halfHeight - 1.0;
    const midZ = (FRONT_WALL_Z + RAIL_FRONT_Z) / 2;
    const halfDepth = (FRONT_WALL_Z - RAIL_FRONT_Z) / 2 + thickness;
    const addWall = (x: number, z: number, halfX: number, halfZ: number) => {
      const body = new CANNON.Body({
        mass: 0, material: this.woodMaterial,
        shape: new CANNON.Box(new CANNON.Vec3(halfX, halfHeight, halfZ)),
      });
      body.position.set(x, centerY, z);
      this.world.addBody(body);
    };
    addWall(-INNER_WALL_X - thickness / 2, midZ, thickness / 2, halfDepth);
    addWall(INNER_WALL_X + thickness / 2, midZ, thickness / 2, halfDepth);
    addWall(0, FRONT_WALL_Z + thickness / 2, INNER_WALL_X + thickness, thickness / 2);
    addWall(0, RAIL_FRONT_Z - thickness / 2, INNER_WALL_X + thickness, thickness / 2);
    // Thick invisible ceiling keeps energetic throws strictly inside the tray.
    const ceiling = new CANNON.Body({
      mass: 0, material: this.woodMaterial,
      shape: new CANNON.Box(new CANNON.Vec3(INNER_WALL_X + thickness, thickness / 2, halfDepth)),
    });
    ceiling.position.set(0, CEILING_Y + thickness / 2, midZ);
    this.world.addBody(ceiling);
    // Run containment after every internal physics substep so dice never tunnel at any framerate.
    this.world.addEventListener('postStep', () => this.constrainBodies());

    // Dedicated local-space physics world for dice tumbling realistically inside the cup.
    this.cupWorld = new CANNON.World();
    this.cupWorld.gravity.set(0, -22, 0);
    this.cupWorld.broadphase = new CANNON.SAPBroadphase(this.cupWorld);
    (this.cupWorld.solver as CANNON.GSSolver).iterations = 10;

    this.cupDieMaterial = new CANNON.Material('cupDie');
    this.cupWallMaterial = new CANNON.Material('cupWall');
    this.cupWorld.addContactMaterial(new CANNON.ContactMaterial(this.cupDieMaterial, this.cupWallMaterial, { friction: 0.24, restitution: 0.48 }));
    this.cupWorld.addContactMaterial(new CANNON.ContactMaterial(this.cupDieMaterial, this.cupDieMaterial, { friction: 0.22, restitution: 0.46 }));
    for (const die of this.bodies) die.cupBody.material = this.cupDieMaterial;

    const cupFloor = new CANNON.Body({
      mass: 0, material: this.cupWallMaterial,
      shape: new CANNON.Box(new CANNON.Vec3(2.2, 0.5, 2.2)),
    });
    cupFloor.position.set(0, CUP_INNER_FLOOR - 0.5, 0);
    this.cupWorld.addBody(cupFloor);

    // 12-sided tapered cylindrical inner wall collider slightly inset so tilted die corners never poke through the outer shell.
    const sides = 12;
    const innerH = CUP_HEIGHT - CUP_BOTTOM_THICK;
    const wallBottom = CUP_INNER_BOTTOM - 0.06;
    const wallTop = CUP_INNER_TOP - 0.06;
    const slope = Math.atan2(wallTop - wallBottom, innerH);
    const yMid = (CUP_INNER_FLOOR + CUP_HEIGHT / 2 + CUP_LID_CLEARANCE) / 2;
    const rMid = wallBottom + (wallTop - wallBottom) * ((yMid - CUP_INNER_FLOOR) / innerH);
    const panelThick = 0.9;
    const panelHalfWidth = Math.tan(Math.PI / sides) * (wallTop + 0.15) + 0.3;
    const panelHalfHeight = ((innerH + CUP_LID_CLEARANCE) / Math.cos(slope)) / 2 + 0.4;
    const qY = new CANNON.Quaternion();
    const qZ = new CANNON.Quaternion();
    qZ.setFromAxisAngle(new CANNON.Vec3(0, 0, 1), -slope);
    for (let side = 0; side < sides; side++) {
      const theta = (side / sides) * Math.PI * 2;
      qY.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), theta);
      const cx = rMid + (panelThick / 2) * Math.cos(slope);
      const cy = yMid - (panelThick / 2) * Math.sin(slope);
      const wall = new CANNON.Body({
        mass: 0, material: this.cupWallMaterial,
        shape: new CANNON.Box(new CANNON.Vec3(panelThick / 2, panelHalfHeight, panelHalfWidth)),
      });
      wall.position.set(cx * Math.cos(theta), cy, -cx * Math.sin(theta));
      qY.mult(qZ, wall.quaternion);
      this.cupWorld.addBody(wall);
    }

    // Removable mouth lid with headroom above the rim so dice can hop and tumble energetically.
    this.cupLidBody = new CANNON.Body({
      mass: 0, material: this.cupWallMaterial,
      shape: new CANNON.Box(new CANNON.Vec3(2.2, 0.5, 2.2)),
    });
    this.cupLidBody.position.set(0, CUP_HEIGHT / 2 + CUP_LID_CLEARANCE + 0.5, 0);
    this.setCupLid(true);
    this.cupWorld.addEventListener('postStep', () => this.constrainCupBodies());
  }

  private setCupLid(enabled: boolean): void {
    if (enabled === this.cupLidActive) return;
    this.cupLidActive = enabled;
    if (enabled) this.cupWorld.addBody(this.cupLidBody);
    else this.cupWorld.removeBody(this.cupLidBody);
  }

  private constrainCupBodies(): void {
    const minY = CUP_INNER_FLOOR + HALF - 0.01;
    const maxY = CUP_HEIGHT / 2 + CUP_LID_CLEARANCE - HALF;
    const innerH = CUP_HEIGHT - CUP_BOTTOM_THICK;
    for (const index of this.cupActiveIndices) {
      const body = this.bodies[index]!.cupBody;
      if (body.position.y < minY) {
        body.position.y = minY;
        if (body.velocity.y < 0) body.velocity.y *= -0.45;
      }
      if (this.cupLidActive && body.position.y > maxY) {
        body.position.y = maxY;
        if (body.velocity.y > 0) body.velocity.y *= -0.45;
      }
      const heightT = clamp((body.position.y - CUP_INNER_FLOOR) / innerH, 0, 1.15);
      const maxR = Math.max(0.24, CUP_INNER_BOTTOM + (CUP_INNER_TOP - CUP_INNER_BOTTOM) * heightT - HALF * 1.16);
      const radial = Math.hypot(body.position.x, body.position.z);
      if (radial > maxR && (this.cupLidActive || body.position.y < CUP_HEIGHT / 2 + 0.1)) {
        const scale = maxR / radial;
        const nx = body.position.x / radial;
        const nz = body.position.z / radial;
        body.position.x *= scale;
        body.position.z *= scale;
        const outward = body.velocity.x * nx + body.velocity.z * nz;
        if (outward > 0) {
          body.velocity.x -= outward * 1.45 * nx;
          body.velocity.z -= outward * 1.45 * nz;
        }
      }
      const speed = body.velocity.length();
      if (speed > 11) body.velocity.scale(11 / speed, body.velocity);
    }
  }

  private clearCupBodies(): void {
    for (const index of this.cupActiveIndices) this.cupWorld.removeBody(this.bodies[index]!.cupBody);
    this.cupActiveIndices.clear();
  }

  private addDieToCup(index: number, slot: number, fromWorldPose = false): void {
    const die = this.bodies[index]!;
    const cb = die.cupBody;
    if (this.cupActiveIndices.has(index)) return;
    if (fromWorldPose) {
      // Enter through the cup mouth preserving current orientation.
      const invCup = this.tempQuat.copy(this.cupQuat).invert();
      const localPos = this.tempVec.copy(die.pos).sub(this.cupPos).applyQuaternion(invCup);
      const fallback = CUP_SPAWN_SLOTS[slot % CUP_SPAWN_SLOTS.length]!;
      const lx = clamp(localPos.x * 0.65, -0.45, 0.45);
      const lz = clamp(localPos.z * 0.65, -0.45, 0.45);
      const ly = clamp(Math.max(localPos.y, fallback[1]), CUP_INNER_FLOOR + HALF + 0.02, CUP_HEIGHT / 2 - HALF);
      cb.position.set(lx, ly, lz);
      const localQuat = invCup.clone().multiply(die.quat).normalize();
      cb.quaternion.set(localQuat.x, localQuat.y, localQuat.z, localQuat.w);
      cb.velocity.set((Math.random() - 0.5) * 0.8, -1.8, (Math.random() - 0.5) * 0.8);
      cb.angularVelocity.set((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5);
    } else {
      const pos = CUP_SPAWN_SLOTS[slot % CUP_SPAWN_SLOTS.length]!;
      cb.position.set(pos[0] + (Math.random() - 0.5) * 0.04, pos[1], pos[2] + (Math.random() - 0.5) * 0.04);
      const q = faceUpQuaternion(this.current.dice[index] as Die, YAW[index] ?? 0);
      cb.quaternion.set(q.x, q.y, q.z, q.w);
      cb.velocity.set(0, 0, 0);
      cb.angularVelocity.set(0, 0, 0);
    }
    cb.force.set(0, 0, 0);
    cb.torque.set(0, 0, 0);
    this.cupWorld.addBody(cb);
    this.cupActiveIndices.add(index);
    die.insideCup = true;
    die.gather = null;
    die.move = null;
    die.mesh.scale.setScalar(1);
  }

  private preSettleCup(): void {
    if (this.cupActiveIndices.size === 0) return;
    this.setCupLid(true);
    this.cupWorld.gravity.set(0, -30, 0);
    this.cupSilent = true;
    try {
      for (let step = 0; step < 36; step++) this.cupWorld.step(1 / 60);
      for (const index of this.cupActiveIndices) {
        const cb = this.bodies[index]!.cupBody;
        cb.velocity.set(0, 0, 0);
        cb.angularVelocity.set(0, 0, 0);
      }
    } finally {
      this.cupSilent = false;
    }
  }

  private syncCupDiceMeshes(): void {
    for (const index of this.cupActiveIndices) {
      const die = this.bodies[index]!;
      const cb = die.cupBody;
      this.tempVec.set(cb.position.x, cb.position.y, cb.position.z).applyQuaternion(this.cupQuat).add(this.cupPos);
      this.tempQuat.set(cb.quaternion.x, cb.quaternion.y, cb.quaternion.z, cb.quaternion.w).normalize();
      die.pos.copy(this.tempVec);
      die.quat.copy(this.cupQuat).multiply(this.tempQuat).normalize();
      die.mesh.scale.setScalar(1);
      die.mesh.position.copy(die.pos);
      die.mesh.quaternion.copy(die.quat);
      die.hit.position.copy(die.pos);
      die.mesh.visible = this.cup.visible;
      die.hit.visible = false;
    }
  }

  private stepCupPhysics(dt: number, accelX = 0, accelY = 0, accelZ = 0, shakeDrive = 0): void {
    if (this.cupActiveIndices.size === 0) return;
    const ax = clamp(accelX, -MAX_CUP_ACCEL, MAX_CUP_ACCEL);
    const ay = clamp(accelY, -MAX_CUP_ACCEL, MAX_CUP_ACCEL);
    const az = clamp(accelZ, -MAX_CUP_ACCEL, MAX_CUP_ACCEL);
    // Transform (world gravity - cup acceleration) into cup local frame for authentic inertial motion.
    const invCup = this.tempQuat.copy(this.cupQuat).invert();
    const localG = this.tempVec.set(-ax * 1.35, -22 - ay * 1.15, -az * 1.35).applyQuaternion(invCup);
    this.cupWorld.gravity.set(localG.x, localG.y, localG.z);
    // Add lively tumbling agitation when shaking so dice hop off the floor and spin freely.
    const drive = clamp(shakeDrive, 0, 1);
    if (drive > 0.15 && this.cupLidActive) {
      const floorThresh = CUP_INNER_FLOOR + HALF + 0.18;
      for (const index of this.cupActiveIndices) {
        const cb = this.bodies[index]!.cupBody;
        if (cb.position.y < floorThresh && cb.velocity.y < 1.2) {
          cb.velocity.y += (3.8 + Math.random() * 2.6) * drive * dt * 8;
        }
        cb.angularVelocity.x += (Math.random() - 0.5) * 18 * drive * dt * 5;
        cb.angularVelocity.y += (Math.random() - 0.5) * 14 * drive * dt * 5;
        cb.angularVelocity.z += (Math.random() - 0.5) * 18 * drive * dt * 5;
      }
    }
    this.cupWorld.step(1 / 60, clamp(dt, 0.001, 0.05), 3);
    this.syncCupDiceMeshes();
  }

  /** Seamlessly transfers a die from cup local physics into the main tray world preserving exact pose and momentum. */
  private releaseDieFromCup(index: number, extraLaunch = 0): void {
    const die = this.bodies[index]!;
    const cb = die.cupBody;
    const wasInCup = this.cupActiveIndices.has(index);
    if (wasInCup) {
      this.cupWorld.removeBody(cb);
      this.cupActiveIndices.delete(index);
    }
    const worldPos = this.tempVec.set(cb.position.x, cb.position.y, cb.position.z)
      .applyQuaternion(this.cupQuat).add(this.cupPos);
    const px = clamp(worldPos.x, -INNER_WALL_X + SPAWN_MARGIN, INNER_WALL_X - SPAWN_MARGIN);
    const pz = clamp(worldPos.z, RAIL_FRONT_Z + SPAWN_MARGIN, FRONT_WALL_Z - SPAWN_MARGIN);
    const py = clamp(worldPos.y, HALF + 0.15, CEILING_Y - SPAWN_MARGIN);

    const localQuat = this.tempQuat.set(cb.quaternion.x, cb.quaternion.y, cb.quaternion.z, cb.quaternion.w).normalize();
    const worldQuat = this.cupQuat.clone().multiply(localQuat).normalize();

    const localVel = this.tempVec2.set(cb.velocity.x, cb.velocity.y, cb.velocity.z).applyQuaternion(this.cupQuat);
    const dragMag = Math.hypot(this.dragVelocity.x, this.dragVelocity.z);
    const dragScale = dragMag > MAX_DRAG_SPEED ? MAX_DRAG_SPEED / dragMag : 1;
    const launch = 2.1 + extraLaunch + Math.random() * 0.85;
    let vx = localVel.x * 0.55 + this.pourDir.x * launch + this.dragVelocity.x * dragScale * 0.42 + (Math.random() - 0.5) * 0.65;
    let vz = localVel.z * 0.55 + this.pourDir.z * launch + this.dragVelocity.z * dragScale * 0.42 + (Math.random() - 0.5) * 0.65;
    const horiz = Math.hypot(vx, vz);
    if (horiz > MAX_LAUNCH_HORIZ) {
      const ratio = MAX_LAUNCH_HORIZ / horiz;
      vx *= ratio;
      vz *= ratio;
    }
    const vy = clamp(localVel.y * 0.45 - 0.8 + Math.random() * 0.5, -3.5, 0.8);

    const localAng = this.tempVec.set(cb.angularVelocity.x, cb.angularVelocity.y, cb.angularVelocity.z)
      .applyQuaternion(this.cupQuat);
    const body = die.body;
    body.position.set(px, py, pz);
    body.quaternion.set(worldQuat.x, worldQuat.y, worldQuat.z, worldQuat.w);
    body.velocity.set(vx, vy, vz);
    body.angularVelocity.set(
      clamp(localAng.x + (Math.random() - 0.5) * 14, -18, 18),
      clamp(localAng.y + (Math.random() - 0.5) * 14, -18, 18),
      clamp(localAng.z + (Math.random() - 0.5) * 14, -18, 18),
    );
    body.force.set(0, 0, 0);
    body.torque.set(0, 0, 0);
    this.world.addBody(body);
    this.activeBodies.push({ body, index });
    die.insideCup = false;
    die.gather = null;
    die.move = null;
    die.resting = null;
    die.mesh.scale.setScalar(1);
    die.mesh.visible = true;
    die.hit.visible = true;
    die.pos.set(px, py, pz);
    die.quat.copy(worldQuat);
    die.mesh.position.copy(die.pos);
    die.mesh.quaternion.copy(die.quat);
    die.hit.position.copy(die.pos);
  }

  /** Hard safety containment after every physics step to guarantee zero tunneling outside the board. */
  private constrainBodies(): void {
    const maxX = INNER_WALL_X - HALF - 0.02;
    const minZ = RAIL_FRONT_Z + HALF + 0.02;
    const maxZ = FRONT_WALL_Z - HALF - 0.02;
    const maxY = CEILING_Y - HALF - 0.1;
    for (const { body } of this.activeBodies) {
      if (body.position.x < -maxX) {
        body.position.x = -maxX;
        if (body.velocity.x < 0) body.velocity.x *= -0.45;
      } else if (body.position.x > maxX) {
        body.position.x = maxX;
        if (body.velocity.x > 0) body.velocity.x *= -0.45;
      }
      if (body.position.z < minZ) {
        body.position.z = minZ;
        if (body.velocity.z < 0) body.velocity.z *= -0.45;
      } else if (body.position.z > maxZ) {
        body.position.z = maxZ;
        if (body.velocity.z > 0) body.velocity.z *= -0.45;
      }
      if (body.position.y < HALF) {
        body.position.y = HALF;
        if (body.velocity.y < 0) body.velocity.y *= -0.35;
      } else if (body.position.y > maxY) {
        body.position.y = maxY;
        if (body.velocity.y > 0) body.velocity.y *= -0.35;
      }
      const speed = body.velocity.length();
      if (speed > MAX_BODY_SPEED) {
        const scale = MAX_BODY_SPEED / speed;
        body.velocity.scale(scale, body.velocity);
      }
    }
  }

  private fallbackDice(): Dice {
    const { dice, held } = this.current;
    return dice.map((die, index) => (held[index] ? die : randomDie())) as unknown as Dice;
  }

  private effectiveRollsLeft(): number {
    return this.pendingRollsLeft ?? this.current.rollsLeft;
  }

  private clearActiveBodies(): void {
    for (const { body } of this.activeBodies) this.world.removeBody(body);
    this.activeBodies.length = 0;
  }

  private computeCameraTarget(outPos: THREE.Vector3, outLook: THREE.Vector3): void {
    const aspect = Math.max(0.45, this.camAspect);
    const verticalFov = THREE.MathUtils.degToRad(this.camera.fov);
    const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * aspect);
    const rolls = this.effectiveRollsLeft();
    const isShaking = this.phase === 'shaking';
    const isFirstReady = this.phase === 'idle' && rolls === 3 && this.current.canRoll;
    const isRestWithCup = this.phase === 'idle' && (rolls === 1 || rolls === 2) && this.current.canRoll;

    let halfWidth = 3.7;
    let halfHeight = 3.05;
    let elevationDeg = 58;
    let lookX = 0;
    let lookY = 0.4;
    let lookZ = 0.05;
    let minDistance = 9.4;

    if (isShaking) {
      // Dynamic closer framing focused on the lifted cup so tumbling dice inside are front and center.
      halfWidth = 3.15;
      halfHeight = 2.65;
      elevationDeg = 51;
      lookX = 0;
      lookY = 1.65;
      lookZ = 0.35;
      minDistance = 7.4;
    } else if (isFirstReady) {
      // Cozy closer framing on the ready cup standing in the tray with 5 dice clearly visible inside.
      halfWidth = 3.25;
      halfHeight = 2.7;
      elevationDeg = 54;
      lookX = 0;
      lookY = 0.88;
      lookZ = 0.3;
      minDistance = 7.9;
    } else if (isRestWithCup) {
      // Wide framing showing the full tray, top keep rail, AND the waiting cup beside the right rim.
      halfWidth = 5.15;
      halfHeight = 3.1;
      elevationDeg = 59;
      lookX = 1.35;
      lookY = 0.38;
      lookZ = 0.08;
      minDistance = 10.6;
    } else if (this.phase === 'pouring' || this.phase === 'tumbling') {
      // Slightly wider overhead shot to capture the pour arc and full tray bounces cleanly.
      halfWidth = 3.95;
      halfHeight = 3.2;
      elevationDeg = 57;
      lookX = 0;
      lookY = 0.45;
      lookZ = 0.1;
      minDistance = 9.9;
    }

    const widthDistance = (halfWidth / Math.tan(horizontalFov / 2)) * 1.12;
    const heightDistance = (halfHeight / Math.tan(verticalFov / 2)) * 1.06;
    const distance = Math.max(minDistance, widthDistance, heightDistance);
    const elevation = THREE.MathUtils.degToRad(elevationDeg);
    outLook.set(lookX, lookY, lookZ);
    outPos.set(
      lookX,
      lookY + Math.sin(elevation) * distance,
      lookZ + Math.cos(elevation) * distance,
    );
  }

  private applyCamera(snap: boolean, dt = 1 / 60): void {
    this.computeCameraTarget(this.camTargetPos, this.camTargetLook);
    if (snap) {
      this.camPos.copy(this.camTargetPos);
      this.camLook.copy(this.camTargetLook);
    } else {
      const alpha = 1 - Math.exp(-dt * 5.2);
      this.camPos.lerp(this.camTargetPos, alpha);
      this.camLook.lerp(this.camTargetLook, alpha);
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  private resize(): void {
    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camAspect = width / height;
    this.camera.aspect = this.camAspect;
    this.camera.updateProjectionMatrix();
    this.applyCamera(this.camPos.lengthSq() < 1e-4);
  }

  private applyCupTransform(): void {
    this.cup.position.copy(this.cupPos);
    this.cup.quaternion.copy(this.cupQuat);
  }

  private openSpot(index: number): readonly [number, number] {
    const occupied: { x: number; z: number }[] = [];
    this.bodies.forEach((other, position) => {
      if (position === index || this.current.held[position]) return;
      occupied.push({ x: other.target.x, z: other.target.z });
    });
    const margin = (spot: readonly [number, number]): number => {
      let minimum = Infinity;
      for (const other of occupied) minimum = Math.min(minimum, Math.hypot(spot[0] - other.x, spot[1] - other.z));
      return minimum;
    };
    const nominal = TRAY_SPOTS[index] ?? [0, 0];
    if (margin(nominal) > 0.95) return nominal;
    let best = nominal;
    let bestMargin = margin(nominal);
    for (const spot of TRAY_SPOTS) {
      const score = margin(spot);
      if (score > bestMargin) { bestMargin = score; best = spot; }
    }
    return best;
  }

  private refreshIdleTargets(animate: boolean): void {
    const rolls = this.effectiveRollsLeft();
    const cupReady = rolls === 3 && this.current.canRoll;
    const cupRest = (rolls === 1 || rolls === 2) && this.current.canRoll;
    this.cupIdleVisible = cupReady || cupRest;
    if (cupReady) {
      this.cupIdleTarget.set(CUP_READY[0], CUP_READY[1], CUP_READY[2]);
    } else if (cupRest) {
      this.cupIdleTarget.set(CUP_REST[0], CUP_REST[1], CUP_REST[2]);
    } else {
      this.cupIdleTarget.y = CUP_HIDDEN_Y;
      if (this.cupIdleTarget.x === 0 && this.cupIdleTarget.z === 0) this.cupIdleTarget.set(CUP_READY[0], CUP_HIDDEN_Y, CUP_READY[2]);
    }

    let addedToCup = false;
    let cupSlot = 0;
    this.bodies.forEach((die, index) => {
      const held = this.current.held[index] ?? false;
      const value = this.current.dice[index] as Die;
      if (cupReady && !held) {
        die.resting = null;
        if (!this.cupActiveIndices.has(index)) {
          this.addDieToCup(index, cupSlot, false);
          addedToCup = true;
        }
        cupSlot += 1;
        return;
      }
      if (this.cupActiveIndices.has(index)) {
        this.cupWorld.removeBody(die.cupBody);
        this.cupActiveIndices.delete(index);
      }
      die.insideCup = false;
      die.gather = null;
      die.mesh.scale.setScalar(1);
      die.mesh.visible = true;
      die.hit.visible = true;
      let target: THREE.Vector3;
      let targetQuat: THREE.Quaternion;
      if (held) {
        die.resting = null;
        target = new THREE.Vector3(SLOT_X[index] ?? 0, SLOT_Y, SLOT_Z);
        targetQuat = quaternionFor(value, 0);
      } else if (die.resting) {
        target = die.resting.pos;
        targetQuat = die.resting.quat;
      } else {
        const spot = this.openSpot(index);
        target = new THREE.Vector3(spot[0], FLOOR_Y, spot[1]);
        targetQuat = quaternionFor(value, YAW[index] ?? 0);
      }
      const changed = die.target.distanceToSquared(target) > 1e-6 || die.targetQuat.angleTo(targetQuat) > 1e-4;
      die.target.copy(target);
      die.targetQuat.copy(targetQuat);
      if (changed) {
        if (animate) {
          die.move = {
            fromPos: die.pos.clone(), fromQuat: die.quat.clone(),
            toPos: target.clone(), toQuat: targetQuat.clone(),
            start: performance.now(), duration: 210, arc: held ? 0.24 : 0.08,
          };
        } else {
          die.pos.copy(target);
          die.quat.copy(targetQuat);
          die.move = null;
        }
      } else if (!die.move) {
        die.pos.copy(target);
        die.quat.copy(targetQuat);
      }
    });
    if (addedToCup) this.preSettleCup();
    if (this.cupActiveIndices.size > 0) this.syncCupDiceMeshes();
  }

  private snapIdle(): void {
    this.clearCupBodies();
    this.refreshIdleTargets(false);
    this.cupPos.copy(this.cupIdleTarget);
    this.cupQuat.identity();
    this.cup.visible = this.cupIdleVisible;
    this.applyCupTransform();
    this.syncCupDiceMeshes();
    this.bodies.forEach(die => {
      if (die.insideCup) return;
      die.mesh.scale.setScalar(1);
      die.pos.copy(die.target);
      die.quat.copy(die.targetQuat);
      die.mesh.position.copy(die.pos);
      die.mesh.quaternion.copy(die.quat);
      die.hit.position.copy(die.pos);
    });
  }

  update(dice: Dice, held: Held, rollsLeft: number, canHold: boolean, canRoll: boolean, rolling: boolean): void {
    const previous = this.current;
    const rollsChanged = rollsLeft !== previous.rollsLeft;
    const diceChanged = dice.some((die, index) => die !== previous.dice[index]);
    const heldChanged = held.some((value, index) => value !== previous.held[index]);
    this.current = { dice, held, rollsLeft, canHold, canRoll, rolling };
    if (rollsChanged) this.pendingRollsLeft = null;
    if (diceChanged) {
      for (const die of this.bodies) die.resting = null;
    }
    if (this.phase === 'idle') this.refreshIdleTargets(diceChanged || heldChanged);
    if (!canHold && this.hovered !== null) { this.hovered = null; this.updateCursor(); }
    if (!canRoll) this.cupHover = false;
  }

  /** Snaps every die back to its idle target without firing onRollComplete. */
  reset(seq: number): void {
    if (seq === this.lastReset) return;
    this.lastReset = seq;
    this.finished = true;
    this.phase = 'idle';
    this.clearActiveBodies();
    this.clearCupBodies();
    this.setCupLid(true);
    this.pendingPourAt = null;
    this.pendingRollsLeft = null;
    this.cpuShake = false;
    this.pointerHeld = false;
    this.buttonHeld = false;
    this.dragVelocity.set(0, 0, 0);
    this.cupVel.set(0, 0, 0);
    this.prevCupVel.set(0, 0, 0);
    if (this.pointerId !== null) {
      try { this.canvas.releasePointerCapture(this.pointerId); } catch { /* Pointer may already be released. */ }
      this.pointerId = null;
    }
    this.hovered = null;
    this.cupHover = false;
    const latest = this.props();
    this.current = {
      dice: latest.dice, held: latest.held, rollsLeft: latest.rollsLeft,
      canHold: latest.canHold, canRoll: latest.canRoll, rolling: latest.rolling,
    };
    for (const die of this.bodies) {
      die.resting = null;
      die.move = null;
      die.gather = null;
      die.insideCup = false;
      die.lift = 0;
      die.mesh.scale.setScalar(1);
      die.mesh.visible = true;
      die.hit.visible = true;
    }
    this.cupIdleTarget.set(0, CUP_HIDDEN_Y, 0);
    this.snapIdle();
    this.updateCursor();
  }

  startShake(): void {
    if (this.lost || this.phase !== 'idle' || !this.current.canRoll) return;
    const now = performance.now() / 1000;
    this.buttonHeld = true;
    this.pointerHeld = false;
    this.startShakeInternal(false, now);
  }

  releaseShake(): void {
    if (this.phase !== 'shaking' || this.cpuShake) return;
    this.buttonHeld = false;
    this.maybeRelease(performance.now() / 1000);
  }

  triggerCpuRoll(): void {
    if (this.lost || this.phase !== 'idle') return;
    const now = performance.now() / 1000;
    this.pointerHeld = false;
    this.buttonHeld = false;
    const anchor = this.effectiveRollsLeft() === 3 ? CUP_READY : CUP_REST;
    this.cupPos.set(anchor[0], anchor[1], anchor[2]);
    this.cupQuat.identity();
    this.cup.visible = true;
    this.startShakeInternal(true, now);
  }

  skipRoll(): void {
    if (this.lost) return;
    if (this.phase === 'pouring') {
      const now = performance.now() / 1000;
      this.spawnDice();
      this.phase = 'tumbling';
      this.tumbleStart = now;
      this.awayStart = now;
      this.awayFromPos.copy(this.cupPos);
      this.awayFromQuat.copy(this.cupQuat);
      this.awayTo.set(this.cupPos.x + 1.2, CUP_HIDDEN_Y, this.cupPos.z);
    }
    if (this.phase !== 'tumbling') return;
    const cocked = (): { body: CANNON.Body; index: number }[] => this.activeBodies.filter(({ body }) => {
      const q = body.quaternion;
      return topFaceFromQuaternion([q.x, q.y, q.z, q.w]).alignment < FACE_ALIGNMENT;
    });
    let iterations = 0;
    let clean = false;
    this.skipping = true;
    try {
      while (iterations < SKIP_ITERATIONS) {
        this.world.step(1 / 60);
        this.constrainBodies();
        iterations += 1;
        if (iterations > 24 && this.activeBodies.every(({ body }) => this.isStable(body))) {
          const stuck = cocked();
          if (stuck.length === 0) { clean = true; break; }
          this.nudgeBodies(stuck);
        }
      }
    } finally {
      this.skipping = false;
    }
    this.syncActiveMeshes();
    if (!clean) this.forceSettle();
    this.syncActiveMeshes();
    this.cup.visible = false;
    this.cupPos.y = CUP_HIDDEN_Y;
    this.applyCupTransform();
    this.finalize();
  }

  private startShakeInternal(cpu: boolean, now: number): void {
    this.phase = 'shaking';
    this.shakeStart = now;
    this.phaseStart = now;
    this.pendingPourAt = null;
    this.finished = false;
    this.spawned = false;
    this.cpuShake = cpu;
    this.autoBlend = cpu ? 1 : 0;
    this.autoShakeSign = 1;
    this.lastCupShakeAt = 0;
    this.stableTime = 0;
    this.slowTime = 0;
    this.cupHover = false;
    this.dragVelocity.set(0, 0, 0);
    this.cupVel.set(0, 0, 0);
    this.prevCupVel.set(0, 0, 0);
    this.setCupLid(true);
    // Always lift into the center of the tray for shaking so the camera can zoom in cleanly.
    this.shakeAnchor.set(0, SHAKE_Y, 0.32);
    if (cpu) {
      const start = this.effectiveRollsLeft() === 3 ? CUP_READY : CUP_REST;
      this.cupPos.set(start[0], start[1], start[2]);
      this.cupQuat.identity();
    }
    for (let index = 0; index < 5; index++) {
      if (this.current.held[index]) continue;
      const die = this.bodies[index]!;
      if (die.insideCup && this.cupActiveIndices.has(index)) {
        // Give dice already resting in the cup an initial tumble kick as the cup lifts.
        die.cupBody.velocity.set((Math.random() - 0.5) * 2.4, 1.8 + Math.random(), (Math.random() - 0.5) * 2.4);
        die.cupBody.angularVelocity.set((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10);
        continue;
      }
      die.gather = { fromPos: die.pos.clone(), fromQuat: die.quat.clone(), start: now };
      die.move = null;
    }
    this.applyCupTransform();
    this.cup.visible = true;
    this.updateCursor();
    this.props().onCupShake(0.55);
  }

  private maybeRelease(now: number): void {
    if (this.phase !== 'shaking' || this.pointerHeld || this.buttonHeld || this.cpuShake) return;
    const elapsed = now - this.shakeStart;
    const quick = elapsed < QUICK_TAP_LIMIT && this.movedDistance < QUICK_MOVE_LIMIT;
    if (quick) this.pendingPourAt = this.shakeStart + QUICK_TAP_SECONDS;
    else this.beginPour(now);
  }

  private beginPour(now: number): void {
    this.phase = 'pouring';
    this.phaseStart = now;
    this.pendingPourAt = null;
    this.pointerHeld = false;
    this.buttonHeld = false;
    this.cpuShake = false;
    // Finish gathering any die still in flight into the cup before opening the lid.
    let slot = this.cupActiveIndices.size;
    for (let index = 0; index < 5; index++) {
      if (this.current.held[index]) continue;
      if (!this.cupActiveIndices.has(index)) {
        this.addDieToCup(index, slot++, true);
      }
    }
    this.setCupLid(false);
    this.pourFromPos.copy(this.cupPos);
    this.pourFromQuat.copy(this.cupQuat);
    this.pourDir.set(-this.cupPos.x, 0, 0.35 - this.cupPos.z);
    if (this.pourDir.lengthSq() < 0.04) this.pourDir.set(0, 0, 1);
    this.pourDir.normalize();
    this.pourDir.x += this.dragVelocity.x * 0.14;
    this.pourDir.z += this.dragVelocity.z * 0.14;
    this.pourDir.normalize();
    const axis = this.tempVec.set(this.pourDir.z, 0, -this.pourDir.x);
    if (axis.lengthSq() < 1e-4) axis.set(1, 0, 0);
    axis.normalize();
    this.pourToQuat.setFromAxisAngle(axis, POUR_ANGLE);
    this.updateCursor();
    this.props().onCupPour();
  }

  private updateShaking(now: number, dt: number): void {
    const elapsed = now - this.shakeStart;
    const stillSince = Math.max(this.shakeStart, this.lastPointerMoveAt);
    const holdingStill = !this.cpuShake && (this.buttonHeld || (this.pointerHeld && now - stillSince > HOLD_STILL_SECONDS));
    const wantAuto = this.cpuShake || holdingStill || this.pendingPourAt !== null;
    this.autoBlend += ((wantAuto ? 1 : 0) - this.autoBlend) * Math.min(1, dt * 10);

    const phaseAngle = elapsed * 17;
    const autoX = Math.sin(phaseAngle) * 0.56 * this.autoBlend;
    const autoZ = Math.sin(phaseAngle * 2) * 0.26 * this.autoBlend;
    const dragSpeed = Math.hypot(this.dragVelocity.x, this.dragVelocity.z);
    const dragBounceY = Math.sin(elapsed * 22) * clamp(dragSpeed / 5, 0, 1) * 0.18 * (1 - this.autoBlend);
    const autoY = Math.sin(phaseAngle * 2) * 0.24 * this.autoBlend;
    const useAnchor = this.cpuShake || this.buttonHeld || !this.pointerHeld;
    const baseX = useAnchor ? this.shakeAnchor.x : this.pointerTarget.x;
    const baseZ = useAnchor ? this.shakeAnchor.z : this.pointerTarget.z;
    const targetX = clamp(baseX + autoX, -SHAKE_X_LIMIT, SHAKE_X_LIMIT);
    const targetZ = clamp(baseZ + autoZ, SHAKE_Z_MIN, SHAKE_Z_MAX);
    const targetY = SHAKE_Y + autoY + dragBounceY;

    this.prevCupVel.copy(this.cupVel);
    const stiffness = 120;
    const damping = 14;
    this.cupVel.x += ((targetX - this.cupPos.x) * stiffness - this.cupVel.x * damping) * dt;
    this.cupVel.z += ((targetZ - this.cupPos.z) * stiffness - this.cupVel.z * damping) * dt;
    this.cupVel.y += ((targetY - this.cupPos.y) * stiffness - this.cupVel.y * damping) * dt;
    this.cupPos.addScaledVector(this.cupVel, dt);
    if (this.cupPos.x < -SHAKE_X_LIMIT) { this.cupPos.x = -SHAKE_X_LIMIT; this.cupVel.x = Math.max(0, this.cupVel.x); }
    if (this.cupPos.x > SHAKE_X_LIMIT) { this.cupPos.x = SHAKE_X_LIMIT; this.cupVel.x = Math.min(0, this.cupVel.x); }
    if (this.cupPos.z < SHAKE_Z_MIN) { this.cupPos.z = SHAKE_Z_MIN; this.cupVel.z = Math.max(0, this.cupVel.z); }
    if (this.cupPos.z > SHAKE_Z_MAX) { this.cupPos.z = SHAKE_Z_MAX; this.cupVel.z = Math.min(0, this.cupVel.z); }

    const safeDt = Math.max(0.008, dt);
    const accX = (this.cupVel.x - this.prevCupVel.x) / safeDt;
    const accY = (this.cupVel.y - this.prevCupVel.y) / safeDt;
    const accZ = (this.cupVel.z - this.prevCupVel.z) / safeDt;
    const accelMag = Math.hypot(accX, accY, accZ);
    const shakeDrive = clamp(Math.max(accelMag / 24, this.autoBlend * 0.9, dragSpeed / 4.5), 0, 1);

    this.dragVelocity.multiplyScalar(Math.exp(-dt * 2.4));
    const tiltZ = clamp(-this.cupVel.x * 0.085, -0.45, 0.45);
    // Keep cup pitched slightly toward the camera so dice tumbling inside stay clearly visible.
    const tiltX = clamp(0.28 + this.cupVel.z * 0.085, -0.18, 0.58);
    this.cupTiltX += (tiltX - this.cupTiltX) * Math.min(1, dt * 12);
    this.cupTiltZ += (tiltZ - this.cupTiltZ) * Math.min(1, dt * 12);
    this.tempEuler.set(this.cupTiltX, 0, this.cupTiltZ, 'XYZ');
    this.cupQuat.setFromEuler(this.tempEuler);
    this.applyCupTransform();

    const sign = Math.sin(phaseAngle) >= 0 ? 1 : -1;
    if (sign !== this.autoShakeSign) {
      this.autoShakeSign = sign;
      if (this.autoBlend > 0.4 && now - this.lastCupShakeAt > 0.1) {
        this.lastCupShakeAt = now;
        this.props().onCupShake(0.45 + 0.25 * this.autoBlend);
      }
    }

    // Gather unheld dice from the tray into the cup's open mouth, then hand them to cupWorld.
    let slot = this.cupActiveIndices.size;
    for (let index = 0; index < 5; index++) {
      if (this.current.held[index]) continue;
      const die = this.bodies[index]!;
      if (this.cupActiveIndices.has(index)) continue;
      const entry = CUP_SPAWN_SLOTS[slot % CUP_SPAWN_SLOTS.length]!;
      this.tempVec.set(entry[0] * 0.7, CUP_HEIGHT / 2 - 0.12, entry[2] * 0.7).applyQuaternion(this.cupQuat).add(this.cupPos);
      if (!die.gather) {
        die.gather = { fromPos: die.pos.clone(), fromQuat: die.quat.clone(), start: now };
      }
      const progress = clamp((now - die.gather.start) / GATHER_SECONDS, 0, 1);
      const eased = easeInOutCubic(progress);
      die.pos.lerpVectors(die.gather.fromPos, this.tempVec, eased);
      die.pos.y += Math.sin(Math.PI * eased) * 0.35;
      die.quat.slerpQuaternions(die.gather.fromQuat, this.cupQuat, eased);
      die.mesh.scale.setScalar(1);
      die.mesh.position.copy(die.pos);
      die.mesh.quaternion.copy(die.quat);
      die.hit.position.copy(die.pos);
      die.mesh.visible = true;
      die.hit.visible = false;
      if (progress >= 1) {
        this.addDieToCup(index, slot++, true);
      }
    }

    this.stepCupPhysics(dt, accX, accY, accZ, shakeDrive);

    if (this.pendingPourAt !== null) {
      if (now >= this.pendingPourAt) this.beginPour(now);
    } else if (this.cpuShake && elapsed >= CPU_SHAKE_SECONDS) {
      this.beginPour(now);
    }
  }

  private updatePouring(now: number, dt: number): void {
    const progress = clamp((now - this.phaseStart) / POUR_SECONDS, 0, 1);
    const eased = easeInOutCubic(progress);
    this.tempVec.copy(this.pourFromPos).addScaledVector(this.pourDir, 0.28);
    this.tempVec.y = Math.max(1.55, this.pourFromPos.y - 0.12);
    this.cupPos.lerpVectors(this.pourFromPos, this.tempVec, eased);
    this.cupQuat.slerpQuaternions(this.pourFromQuat, this.pourToQuat, eased);
    this.applyCupTransform();

    // Advance cup physics with open lid so dice slide naturally toward the mouth under gravity.
    this.stepCupPhysics(dt, -this.pourDir.x * 10, 0, -this.pourDir.z * 10);

    // Hand off any die that crosses the cup mouth straight into the tray physics world.
    for (const index of [...this.cupActiveIndices]) {
      const cb = this.bodies[index]!.cupBody;
      if (cb.position.y > CUP_HEIGHT / 2 - 0.08) {
        this.releaseDieFromCup(index, 0.35);
      }
    }

    // Any dice already released from the mouth immediately fall and bounce in the tray.
    if (this.activeBodies.length > 0) {
      this.world.step(1 / 60, clamp(dt, 0.001, 0.05), 4);
      this.syncActiveMeshes();
    }

    if (progress >= 1) {
      this.spawnDice();
      this.phase = 'tumbling';
      this.tumbleStart = now;
      // Hold the tilted follow-through pose briefly before lifting the cup smoothly aside.
      this.awayStart = now + POUR_HOLD_SECONDS;
      this.stableTime = 0;
      this.slowTime = 0;
      this.awayFromPos.copy(this.cupPos);
      this.awayFromQuat.copy(this.cupQuat);
      const keepRestingCup = this.effectiveRollsLeft() > 1 && this.current.canRoll;
      if (keepRestingCup) {
        this.awayTo.set(CUP_REST[0], CUP_REST[1], CUP_REST[2]);
      } else {
        this.awayTo.set(7.6, 1.75, 0.45);
      }
    }
  }

  /** Releases any remaining dice still inside the cup seamlessly into the tray world. */
  private spawnDice(): void {
    if (this.spawned) return;
    this.spawned = true;
    const remaining: number[] = [];
    for (let index = 0; index < 5; index++) {
      if (this.current.held[index]) continue;
      if (this.activeBodies.some(entry => entry.index === index)) continue;
      remaining.push(index);
    }
    remaining.forEach((index, slot) => {
      if (!this.cupActiveIndices.has(index)) this.addDieToCup(index, slot, true);
      this.releaseDieFromCup(index, slot * 0.2);
    });
    this.clearCupBodies();
    this.setCupLid(true);
    this.constrainBodies();
    this.syncActiveMeshes();
  }

  private isStable(body: CANNON.Body): boolean {
    return body.velocity.length() < STABLE_LINEAR
      && body.angularVelocity.length() < STABLE_ANGULAR
      && body.position.y <= STABLE_HEIGHT;
  }

  private syncActiveMeshes(): void {
    for (const { body, index } of this.activeBodies) {
      const die = this.bodies[index]!;
      const q = body.quaternion;
      die.pos.set(body.position.x, body.position.y, body.position.z);
      die.quat.set(q.x, q.y, q.z, q.w).normalize();
      die.mesh.position.copy(die.pos);
      die.mesh.quaternion.copy(die.quat);
      die.hit.position.copy(die.pos);
    }
  }

  private nudgeBodies(targets: readonly { body: CANNON.Body; index: number }[]): void {
    for (const { body } of targets) {
      const direction = Math.random() < 0.5 ? -1 : 1;
      body.velocity.x += direction * 1.8;
      body.velocity.y += 1.15;
      body.velocity.z += (Math.random() - 0.5) * 1.6;
      body.angularVelocity.set((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 8);
      if (typeof body.wakeUp === 'function') body.wakeUp();
    }
  }

  private forceSettle(): void {
    const active = this.activeBodies;
    for (const { body } of active) {
      body.velocity.set(0, 0, 0);
      body.angularVelocity.set(0, 0, 0);
      body.position.y = HALF;
    }
    for (let first = 0; first < active.length; first++) {
      for (let second = first + 1; second < active.length; second++) {
        const a = active[first]!.body;
        const b = active[second]!.body;
        let dx = b.position.x - a.position.x;
        let dz = b.position.z - a.position.z;
        let distance = Math.hypot(dx, dz);
        const minimum = DIE_SIZE * 1.08;
        if (distance >= minimum) continue;
        if (distance < 1e-4) { dx = 1; dz = 0; distance = 1; }
        const nx = dx / distance;
        const nz = dz / distance;
        const push = (minimum - distance) / 2;
        a.position.x -= nx * push;
        a.position.z -= nz * push;
        b.position.x += nx * push;
        b.position.z += nz * push;
      }
    }
    for (const { body } of active) {
      body.position.x = clamp(body.position.x, -INNER_WALL_X + HALF + 0.02, INNER_WALL_X - HALF - 0.02);
      body.position.z = clamp(body.position.z, RAIL_FRONT_Z + HALF + 0.02, FRONT_WALL_Z - HALF - 0.02);
      body.position.y = HALF;
      const q = body.quaternion;
      const face = topFaceFromQuaternion([q.x, q.y, q.z, q.w]).die;
      const snapped = faceUpQuaternion(face, 0);
      body.quaternion.set(snapped.x, snapped.y, snapped.z, snapped.w);
    }
    this.syncActiveMeshes();
  }

  private updateTumbling(now: number): void {
    if (this.activeBodies.length === 0) {
      this.cup.visible = false;
      this.cupPos.y = CUP_HIDDEN_Y;
      this.applyCupTransform();
      this.finalize();
      return;
    }
    const elapsed = now - this.tumbleStart;
    this.world.step(1 / 60, Math.min(0.05, Math.max(0.001, this.lastFrameDt)), 4);
    this.constrainBodies();
    let allSlow = this.activeBodies.length > 0;
    let allOnFloor = true;
    for (const { body } of this.activeBodies) {
      if (body.velocity.length() >= STABLE_LINEAR || body.angularVelocity.length() >= STABLE_ANGULAR) allSlow = false;
      if (body.position.y > STABLE_HEIGHT) allOnFloor = false;
    }
    const allStable = allSlow && allOnFloor;
    this.syncActiveMeshes();

    const awayElapsed = now - this.awayStart;
    if (awayElapsed < 0) {
      // Follow-through lingering hold right after pouring the dice out.
      const holdT = clamp((POUR_HOLD_SECONDS + awayElapsed) / POUR_HOLD_SECONDS, 0, 1);
      this.cupPos.copy(this.awayFromPos).addScaledVector(this.pourDir, holdT * 0.08);
      this.cupQuat.copy(this.awayFromQuat);
      this.cup.visible = true;
    } else {
      const awayProgress = clamp(awayElapsed / CUP_AWAY_SECONDS, 0, 1);
      const awayEased = easeInOutCubic(awayProgress);
      this.cupPos.lerpVectors(this.awayFromPos, this.awayTo, awayEased);
      // Lift over the wooden rim in a gentle arc instead of sinking through the board.
      this.cupPos.y += Math.sin(Math.PI * awayEased) * 0.65;
      this.cupQuat.slerpQuaternions(this.awayFromQuat, IDENTITY_QUAT, awayEased);
      const staysVisible = this.awayTo.x < 6.5;
      this.cup.visible = staysVisible || awayProgress < 1;
    }
    this.applyCupTransform();

    this.stableTime = allStable ? this.stableTime + this.lastFrameDt : 0;
    this.slowTime = allSlow ? this.slowTime + this.lastFrameDt : 0;
    if (this.stableTime >= SETTLE_SECONDS) {
      this.stableTime = 0;
      const cocked = this.activeBodies.filter(({ body }) => {
        const q = body.quaternion;
        return topFaceFromQuaternion([q.x, q.y, q.z, q.w]).alignment < FACE_ALIGNMENT;
      });
      if (cocked.length > 0) this.nudgeBodies(cocked);
      else { this.finalize(); return; }
    } else if (this.slowTime >= 0.5) {
      // Resting on top of another die (off the floor): nudge it so it rolls down flat.
      this.slowTime = 0;
      this.stableTime = 0;
      const stacked = this.activeBodies.filter(({ body }) => body.position.y > STABLE_HEIGHT);
      this.nudgeBodies(stacked.length > 0 ? stacked : this.activeBodies);
    }
    if (elapsed >= SETTLE_TIMEOUT) {
      this.forceSettle();
      this.finalize();
    }
  }

  private finalize(): void {
    if (this.finished) return;
    this.finished = true;
    const resolved = [...this.current.dice] as Die[];
    for (const { body, index } of this.activeBodies) {
      const held = this.current.held[index] ?? false;
      const q = body.quaternion;
      const face = topFaceFromQuaternion([q.x, q.y, q.z, q.w]).die;
      if (!held) resolved[index] = face;
      const die = this.bodies[index]!;
      const pos = new THREE.Vector3(body.position.x, body.position.y, body.position.z);
      const quat = new THREE.Quaternion(q.x, q.y, q.z, q.w).normalize();
      die.pos.copy(pos);
      die.quat.copy(quat);
      die.resting = { pos: pos.clone(), quat: quat.clone() };
      die.target.copy(pos);
      die.targetQuat.copy(quat);
      die.move = null;
      die.gather = null;
      die.insideCup = false;
      die.mesh.position.copy(pos);
      die.mesh.quaternion.copy(quat);
      die.hit.position.copy(pos);
      die.mesh.visible = true;
      die.hit.visible = true;
      this.world.removeBody(body);
    }
    this.activeBodies.length = 0;
    this.phase = 'idle';
    this.cpuShake = false;
    this.pointerHeld = false;
    this.buttonHeld = false;
    this.pendingPourAt = null;
    this.pendingRollsLeft = Math.max(0, this.current.rollsLeft - 1);
    const settled = resolved as unknown as Dice;
    this.current = { ...this.current, dice: settled };
    this.refreshIdleTargets(false);
    this.updateCursor();
    this.props().onRollComplete(settled);
  }

  private updateIdle(dt: number): void {
    const target = this.tempVec.copy(this.cupIdleTarget);
    if (this.cupHover && this.current.canRoll && this.cupIdleVisible) target.y += 0.07;
    if (this.cupIdleVisible) {
      this.cupPos.lerp(target, 1 - Math.exp(-dt * 8));
    } else {
      this.cupPos.y += (CUP_HIDDEN_Y - this.cupPos.y) * Math.min(1, dt * 10);
    }
    this.cupQuat.slerp(IDENTITY_QUAT, 1 - Math.exp(-dt * 10));
    this.applyCupTransform();
    this.cup.visible = this.cupPos.y > CUP_VISIBLE_Y;
    this.cupTiltX = 0;
    this.cupTiltZ = 0;

    if (this.cupActiveIndices.size > 0) this.syncCupDiceMeshes();

    this.bodies.forEach((die, index) => {
      if (die.insideCup) return;
      if (die.move) {
        const progress = clamp((performance.now() - die.move.start) / die.move.duration, 0, 1);
        const eased = easeOutCubic(progress);
        die.pos.lerpVectors(die.move.fromPos, die.move.toPos, eased);
        die.pos.y += Math.sin(Math.PI * eased) * die.move.arc;
        die.quat.slerpQuaternions(die.move.fromQuat, die.move.toQuat, eased);
        if (progress >= 1) {
          die.pos.copy(die.move.toPos);
          die.quat.copy(die.move.toQuat);
          die.move = null;
        }
      }
      const liftTarget = this.hovered === index && this.current.canHold ? 0.07 : 0;
      die.lift += (liftTarget - die.lift) * Math.min(1, dt * 14);
      die.mesh.position.set(die.pos.x, die.pos.y + die.lift, die.pos.z);
      die.mesh.quaternion.copy(die.quat);
      die.hit.position.copy(die.mesh.position);
    });
  }

  private updateCursor(): void {
    if (this.phase === 'shaking' && this.pointerId !== null) { this.canvas.style.cursor = 'grabbing'; return; }
    if (this.phase === 'idle' && this.cupHover && this.current.canRoll) { this.canvas.style.cursor = 'grab'; return; }
    if (this.phase === 'idle' && this.hovered !== null && this.current.canHold) { this.canvas.style.cursor = 'pointer'; return; }
    this.canvas.style.cursor = 'default';
  }

  private setRay(event: { clientX: number; clientY: number }): boolean {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return true;
  }

  private pickCup(event: { clientX: number; clientY: number }): boolean {
    if (!this.cup.visible || this.cupPos.y <= CUP_VISIBLE_Y) return false;
    if (!this.setRay(event)) return false;
    return this.raycaster.intersectObject(this.cupHit, false).length > 0;
  }

  private pickDie(event: { clientX: number; clientY: number }): number | null {
    if (!this.setRay(event)) return null;
    const hits = this.raycaster.intersectObjects(this.bodies.map(die => die.hit), false);
    const first = hits[0]?.object;
    if (!first) return null;
    const index = this.bodies.findIndex(die => die.hit === first);
    return index >= 0 ? index : null;
  }

  private projectToShakePlane(event: { clientX: number; clientY: number }): THREE.Vector3 | null {
    if (!this.setRay(event)) return null;
    const point = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.shakePlane, point) ? point : null;
  }

  private handlePointerDown(event: PointerEvent): void {
    if (this.lost || this.phase !== 'idle') return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (!this.current.canRoll || !this.pickCup(event)) return;
    event.preventDefault();
    const now = performance.now() / 1000;
    this.pointerId = event.pointerId;
    try { this.canvas.setPointerCapture(event.pointerId); } catch { /* capture is best-effort */ }
    this.pointerHeld = true;
    this.buttonHeld = false;
    this.lastPointerTime = now;
    this.lastPointerMoveAt = now;
    this.movedDistance = 0;
    this.dragVelocity.set(0, 0, 0);
    const pressed = this.projectToShakePlane(event);
    if (pressed) {
      this.pointerTarget.set(
        clamp(pressed.x, -SHAKE_X_LIMIT, SHAKE_X_LIMIT),
        SHAKE_Y,
        clamp(pressed.z, SHAKE_Z_MIN, SHAKE_Z_MAX),
      );
    } else {
      this.pointerTarget.set(this.cupPos.x, SHAKE_Y, this.cupPos.z);
    }
    this.shakeAnchor.set(this.pointerTarget.x, SHAKE_Y, this.pointerTarget.z);
    this.canvas.style.cursor = 'grabbing';
    this.cupHover = false;
    this.hovered = null;
    this.props().onShakeStart();
    this.startShakeInternal(false, now);
  }

  private handlePointerMove(event: PointerEvent): void {
    if (this.lost) return;
    if (this.phase === 'shaking' && this.pointerId === event.pointerId && this.pointerHeld) {
      const point = this.projectToShakePlane(event);
      if (!point) return;
      const now = performance.now() / 1000;
      const nextX = clamp(point.x, -SHAKE_X_LIMIT, SHAKE_X_LIMIT);
      const nextZ = clamp(point.z, SHAKE_Z_MIN, SHAKE_Z_MAX);
      const dt = Math.max(0.008, now - this.lastPointerTime);
      const dx = nextX - this.pointerTarget.x;
      const dz = nextZ - this.pointerTarget.z;
      const distance = Math.hypot(dx, dz);
      if (distance > 0.004) {
        this.movedDistance += distance;
        const vx = clamp(dx / dt, -10, 10);
        const vz = clamp(dz / dt, -10, 10);
        this.dragVelocity.x += (vx - this.dragVelocity.x) * 0.35;
        this.dragVelocity.z += (vz - this.dragVelocity.z) * 0.35;
        const dragMag = Math.hypot(this.dragVelocity.x, this.dragVelocity.z);
        if (dragMag > MAX_DRAG_SPEED) {
          this.dragVelocity.x *= MAX_DRAG_SPEED / dragMag;
          this.dragVelocity.z *= MAX_DRAG_SPEED / dragMag;
        }
        this.pointerTarget.x = nextX;
        this.pointerTarget.z = nextZ;
        this.lastPointerMoveAt = now;
      }
      this.lastPointerTime = now;
      return;
    }
    if (this.phase !== 'idle') {
      if (this.hovered !== null || this.cupHover) { this.hovered = null; this.cupHover = false; this.updateCursor(); }
      return;
    }
    if (this.current.canRoll && this.pickCup(event)) {
      this.cupHover = true;
      this.hovered = null;
      this.updateCursor();
      return;
    }
    this.cupHover = false;
    this.hovered = this.current.canHold ? this.pickDie(event) : null;
    this.updateCursor();
  }

  private handlePointerUp(event: PointerEvent): void {
    if (this.pointerId === null || event.pointerId !== this.pointerId) return;
    this.pointerId = null;
    try { this.canvas.releasePointerCapture(event.pointerId); } catch { /* already released */ }
    this.pointerHeld = false;
    this.lastCupInteraction = performance.now() / 1000;
    this.maybeRelease(this.lastCupInteraction);
    this.updateCursor();
  }

  private handleClick(event: MouseEvent): void {
    if (this.lost) return;
    const now = performance.now() / 1000;
    if (now - this.lastCupInteraction < 0.4) return;
    if (this.phase === 'pouring' || this.phase === 'tumbling') {
      this.skipRoll();
      return;
    }
    if (this.phase !== 'idle') return;
    const index = this.pickDie(event);
    if (index !== null && this.current.canHold) this.props().onToggleHold(index);
  }

  private tick = (): void => {
    if (!this.running) return;
    this.frame = requestAnimationFrame(this.tick);
    const now = performance.now() / 1000;
    const dt = clamp(now - this.lastFrame, 0, 0.05);
    this.lastFrame = now;
    this.lastFrameDt = dt;
    if (this.phase === 'shaking') this.updateShaking(now, dt);
    else if (this.phase === 'pouring') this.updatePouring(now, dt);
    else if (this.phase === 'tumbling') this.updateTumbling(now);
    else this.updateIdle(dt);
    this.applyCamera(false, dt);
    this.renderer.render(this.scene, this.camera);
  };

  start(): void {
    if (this.running) return;
    this.resize();
    this.running = true;
    this.lastFrame = performance.now() / 1000;
    this.frame = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.frame);
  }

  dispose(): void {
    this.stop();
    this.observer.disconnect();
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
    this.canvas.removeEventListener('lostpointercapture', this.onPointerAbort);
    this.canvas.removeEventListener('click', this.onClick);
    window.removeEventListener('blur', this.onPointerAbort);
    document.removeEventListener('visibilitychange', this.onPointerAbort);
    this.clearActiveBodies();
    this.clearCupBodies();
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    this.scene.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      geometries.add(object.geometry);
      if (Array.isArray(object.material)) object.material.forEach(material => materials.add(material));
      else materials.add(object.material);
    });
    geometries.forEach(geometry => geometry.dispose());
    materials.forEach(material => material.dispose());
    this.textures.forEach(texture => texture.dispose());
    this.renderer.dispose();
  }
}
function FallbackFace({ value }: { value: number }) {
  return <i className={`yt-fdice-face${value === 1 ? ' yt-fdice-red' : ''}`} aria-hidden="true">
    {PIP_LAYOUT[value]?.map(([x, y], index) => (
      <i key={index} className="yt-fdice-pip" style={{ left: `${x * 100}%`, top: `${y * 100}%` }} />
    ))}
  </i>;
}

function fallbackResolved(props: Pick<DiceStageProps, 'dice' | 'held' | 'rollsLeft'>): Dice {
  const first = props.rollsLeft === 3;
  return props.dice.map((die, index) => (first || !props.held[index] ? randomDie() : die)) as unknown as Dice;
}

const DiceStage = forwardRef<DiceStageHandle, DiceStageProps>(function DiceStage(props, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hostRef = useRef<HTMLElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const [fallback, setFallback] = useState(false);
  const [lost, setLost] = useState(false);
  const engineRef = useRef<DiceStageEngine | null>(null);
  const fallbackTimer = useRef<number | null>(null);

  useImperativeHandle(ref, () => ({
    startShake: () => engineRef.current?.startShake(),
    releaseShake: () => engineRef.current?.releaseShake(),
    triggerCpuRoll: () => engineRef.current?.triggerCpuRoll(),
    skipRoll: () => engineRef.current?.skipRoll(),
  }), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = hostRef.current;
    if (!canvas || !host) return;
    let engine: DiceStageEngine | null = null;
    try {
      engine = new DiceStageEngine(canvas, host, () => ({
        ...propsRef.current,
        onContextLost: () => setLost(true),
        onContextRestored: () => setLost(false),
      }));
      engineRef.current = engine;
    } catch {
      setFallback(true);
      engineRef.current = null;
    }
    return () => { engine?.dispose(); engineRef.current = null; };
  }, []);

  useEffect(() => {
    engineRef.current?.update(
      props.dice, props.held, props.rollsLeft, props.canHold, props.canRoll, props.rolling,
    );
  }, [props.dice, props.held, props.rollsLeft, props.canHold, props.canRoll, props.rolling]);

  useEffect(() => {
    engineRef.current?.reset(props.resetSeq);
  }, [props.resetSeq]);

  const fallbackMode = fallback || lost;
  useEffect(() => {
    if (!fallbackMode || !props.rolling) return;
    fallbackTimer.current = window.setTimeout(() => {
      fallbackTimer.current = null;
      const current = propsRef.current;
      current.onRollComplete(fallbackResolved(current));
    }, 920);
    return () => {
      if (fallbackTimer.current !== null) {
        window.clearTimeout(fallbackTimer.current);
        fallbackTimer.current = null;
      }
    };
  }, [fallbackMode, props.rolling]);

  function completeFallback() {
    if (fallbackTimer.current !== null) {
      window.clearTimeout(fallbackTimer.current);
      fallbackTimer.current = null;
    }
    const current = propsRef.current;
    current.onRollComplete(fallbackResolved(current));
  }

  function fallbackClick(event: ReactMouseEvent<HTMLElement>) {
    if (event.target === event.currentTarget && propsRef.current.rolling) completeFallback();
  }

  return <VStack ref={hostRef} className={`yt-stage${fallbackMode ? ' yt-stage-fallback' : ''}`} aria-label="サイコロトレイ">
    <canvas ref={canvasRef} className={`yt-canvas${fallbackMode ? ' yt-canvas-hidden' : ''}`}
      aria-label="3Dのサイコロトレイ。カップをドラッグまたは長押しで振り、サイコロをタップするとキープできます" />
    {fallbackMode && <section className="yt-fallback" aria-label="サイコロトレイ" onClick={fallbackClick}>
      {props.dice.map((value, index) => (
        <button key={index} type="button"
          className={`yt-fdice${props.held[index] ? ' yt-fdice-held' : ''}${value === 1 ? ' yt-fdice-one' : ''}`}
          aria-label={`${index + 1}個目のサイコロ ${value}${props.held[index] ? ' キープ中' : ''}`}
          disabled={!props.canHold}
          onClick={() => propsRef.current.onToggleHold(index)}>
          <FallbackFace value={value} />
        </button>
      ))}
    </section>}
  </VStack>;
});

export default DiceStage;
