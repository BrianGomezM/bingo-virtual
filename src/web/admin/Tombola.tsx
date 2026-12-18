import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer } from '@react-three/drei';
import { CuboidCollider, Physics, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import gsap from 'gsap';
import { ballMaterial } from './tombola/ballMaterials.ts';

export interface TombolaProps {
  remaining: number[]; //          balotas que siguen dentro del bombo (1–75)
  drawing: number | null; //       balota que se está sacando ahora; null = reposo
  onDrawDone: () => void; //       se llama UNA vez al terminar la animación de salida
  quality?: 'high' | 'low'; //     low = sin física ni sombras, para equipos lentos
  className?: string;
}

// ───────── Medidas del bombo (eje horizontal = X) ─────────
const R = 1.5; //           radio interior de la jaula
const L = 2.3; //           largo de la jaula
const BALL = 0.15; //       radio de cada balota
const WALL = 0.12; //       grosor de las paredes físicas
const SEGMENTS = 28; //     paredes que forman el cilindro físico
const STAND_Y = -R - 0.75; // altura de la base
const SPIN_TIME = 2500;
const EXIT_TIME = 1.2;

const IDLE_SPEED = 0.55;
const FAST_SPEED = 4.2;

const GOLD = new THREE.MeshStandardMaterial({ color: '#e0b25a', metalness: 1, roughness: 0.22 });
const GOLD_DARK = new THREE.MeshStandardMaterial({ color: '#a8782c', metalness: 1, roughness: 0.35 });
const VELVET = new THREE.MeshStandardMaterial({ color: '#3a1d78', metalness: 0, roughness: 0.7, emissive: '#10052a' });
const BALL_GEOMETRY = new THREE.SphereGeometry(BALL, 40, 24);

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Posiciones iniciales sin solaparse, dentro del cilindro. */
function spawnPositions(): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  const step = BALL * 2.25;
  const maxR = R - BALL - 0.1;
  for (let x = -L / 2 + BALL + 0.05; x <= L / 2 - BALL - 0.05; x += step) {
    for (let y = -maxR; y <= maxR; y += step) {
      for (let z = -maxR; z <= maxR; z += step) {
        if (y * y + z * z <= maxR * maxR) pts.push(new THREE.Vector3(x, y, z));
      }
    }
  }
  // Primero las de abajo: las balotas "descansan" en el fondo del bombo.
  pts.sort((a, b) => a.y - b.y);
  return pts;
}
const SPAWN = spawnPositions();

/** Mapa número → función que da su posición actual en el mundo. */
type PositionRegistry = Map<number, () => THREE.Vector3>;

// ───────── Jaula (visual) ─────────

function CageVisual() {
  const rings = useMemo(() => [-L / 2, -L / 4, 0, L / 4, L / 2], []);
  const bars = useMemo(() => Array.from({ length: 18 }, (_, i) => (i / 18) * Math.PI * 2), []);
  const spokes = useMemo(() => Array.from({ length: 6 }, (_, i) => (i / 6) * Math.PI), []);
  return (
    <group>
      {rings.map((x, i) => (
        <mesh key={`r${i}`} position={[x, 0, 0]} rotation={[0, Math.PI / 2, 0]} material={i % 4 === 0 ? GOLD : GOLD_DARK}>
          <torusGeometry args={[R + 0.02, i % 4 === 0 ? 0.045 : 0.022, 12, 96]} />
        </mesh>
      ))}
      {bars.map((a, i) => (
        <mesh
          key={`b${i}`}
          position={[0, Math.cos(a) * (R + 0.02), Math.sin(a) * (R + 0.02)]}
          rotation={[0, 0, Math.PI / 2]}
          material={GOLD}
        >
          <cylinderGeometry args={[0.014, 0.014, L, 8]} />
        </mesh>
      ))}
      {[-1, 1].map((side) => (
        <group key={side} position={[(side * L) / 2, 0, 0]}>
          {spokes.map((a, i) => (
            <mesh key={i} rotation={[a, 0, 0]} material={GOLD_DARK}>
              <cylinderGeometry args={[0.018, 0.018, 2 * R, 8]} />
            </mesh>
          ))}
          <mesh rotation={[0, 0, Math.PI / 2]} material={GOLD}>
            <cylinderGeometry args={[0.16, 0.16, 0.08, 32]} />
          </mesh>
        </group>
      ))}
      {/* Vidrio muy sutil para dar volumen */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[R + 0.01, R + 0.01, L, 64, 1, true]} />
        <meshPhysicalMaterial
          color="#c7b8ff"
          transparent
          opacity={0.06}
          roughness={0.05}
          metalness={0}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

/** Soporte fijo: eje, patas en A y base de terciopelo con borde dorado. */
function Stand() {
  const legX = L / 2 + 0.28;
  const legLen = Math.hypot(0.75, -STAND_Y);
  const legAngle = Math.atan2(0.75, -STAND_Y);
  return (
    <group>
      <mesh rotation={[0, 0, Math.PI / 2]} material={GOLD}>
        <cylinderGeometry args={[0.05, 0.05, L + 0.8, 16]} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * legX, 0, 0]}>
          {[-1, 1].map((dir) => (
            <mesh
              key={dir}
              position={[0, STAND_Y / 2, (dir * 0.75) / 2]}
              rotation={[dir * legAngle, 0, 0]}
              material={GOLD}
            >
              <cylinderGeometry args={[0.045, 0.06, legLen, 12]} />
            </mesh>
          ))}
          <mesh material={GOLD}>
            <sphereGeometry args={[0.1, 20, 16]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, STAND_Y - 0.09, 0]} material={VELVET}>
        <boxGeometry args={[L + 1.3, 0.18, 2.0]} />
      </mesh>
      <mesh position={[0, STAND_Y - 0.2, 0]} material={GOLD_DARK}>
        <boxGeometry args={[L + 1.4, 0.05, 2.1]} />
      </mesh>
    </group>
  );
}

// ───────── Velocidad de giro compartida ─────────

interface Spin {
  angle: number;
  speed: number;
  target: number;
}

function useSpinDriver(spin: React.RefObject<Spin>, fast: boolean, reduced: boolean) {
  useEffect(() => {
    spin.current.target = (fast ? FAST_SPEED : IDLE_SPEED) * (reduced ? 0.35 : 1);
  }, [fast, reduced, spin]);
  useFrame((_, dt) => {
    const s = spin.current;
    const d = Math.min(dt, 1 / 20);
    s.speed += (s.target - s.speed) * Math.min(1, d * 2.2);
    s.angle += s.speed * d;
  });
}

// ───────── Modo con física ─────────

const _q = new THREE.Quaternion();
const _axis = new THREE.Vector3(1, 0, 0);

function PhysicsCage({ spin }: { spin: React.RefObject<Spin> }) {
  const body = useRef<RapierRigidBody>(null);
  const walls = useMemo(
    () =>
      Array.from({ length: SEGMENTS }, (_, i) => {
        const a = (i / SEGMENTS) * Math.PI * 2;
        const r = R + WALL / 2;
        const half = (R + WALL) * Math.tan(Math.PI / SEGMENTS) + 0.02;
        return {
          position: [0, Math.cos(a) * r, Math.sin(a) * r] as [number, number, number],
          rotation: [a, 0, 0] as [number, number, number],
          half,
        };
      }),
    [],
  );
  useFrame(() => {
    _q.setFromAxisAngle(_axis, spin.current.angle);
    body.current?.setNextKinematicRotation(_q);
  });
  return (
    <RigidBody ref={body} type="kinematicPosition" colliders={false} friction={0.4} restitution={0.3}>
      {walls.map((w, i) => (
        <CuboidCollider key={i} args={[L / 2 + WALL, WALL / 2, w.half]} position={w.position} rotation={w.rotation} />
      ))}
      <CuboidCollider args={[WALL / 2, R + WALL, R + WALL]} position={[-L / 2 - WALL / 2, 0, 0]} />
      <CuboidCollider args={[WALL / 2, R + WALL, R + WALL]} position={[L / 2 + WALL / 2, 0, 0]} />
      <CageVisual />
    </RigidBody>
  );
}

function PhysicsBall({ n, index, registry }: { n: number; index: number; registry: PositionRegistry }) {
  const body = useRef<RapierRigidBody>(null);
  const start = SPAWN[index % SPAWN.length];
  useEffect(() => {
    registry.set(n, () => {
      const t = body.current?.translation();
      return t ? new THREE.Vector3(t.x, t.y, t.z) : start.clone();
    });
    return () => {
      registry.delete(n);
    };
  }, [n, registry, start]);

  // Si una balota se escapa (muy raro), vuelve al centro.
  useFrame(() => {
    const b = body.current;
    if (!b) return;
    const t = b.translation();
    if (Math.abs(t.x) > L / 2 + 0.3 || t.y * t.y + t.z * t.z > (R + 0.3) ** 2) {
      b.setTranslation({ x: 0, y: -R / 2, z: 0 }, true);
      b.setLinvel({ x: 0, y: 0, z: 0 }, true);
    }
  });

  return (
    <RigidBody
      ref={body}
      colliders="ball"
      position={[start.x, start.y, start.z]}
      rotation={[Math.random() * 6, Math.random() * 6, Math.random() * 6]}
      restitution={0.45}
      friction={0.25}
      linearDamping={0.15}
      angularDamping={0.3}
      ccd
    >
      <mesh geometry={BALL_GEOMETRY} material={ballMaterial(n)} />
    </RigidBody>
  );
}

// ───────── Modo ligero (sin física) ─────────

function LightBalls({ balls, spin, registry }: { balls: number[]; spin: React.RefObject<Spin>; registry: PositionRegistry }) {
  const refs = useRef(new Map<number, THREE.Mesh>());
  // Parámetros estables por número: las balotas "giran" a distinta velocidad dentro del bombo.
  const params = useMemo(() => {
    const m = new Map<number, { x: number; rho: number; phase: number; k: number }>();
    for (let n = 1; n <= 75; n++) {
      const h = Math.sin(n * 12.9898) * 43758.5453;
      const f = h - Math.floor(h);
      const g = (Math.sin(n * 78.233) * 12345.678) % 1;
      m.set(n, {
        x: -L / 2 + BALL + 0.05 + ((n * 0.37) % 1) * (L - 2 * BALL - 0.1),
        rho: 0.35 + Math.abs(g) * (R - BALL - 0.45),
        phase: f * Math.PI * 2,
        k: 0.35 + Math.abs(g) * 0.5,
      });
    }
    return m;
  }, []);
  const position = (n: number, angle: number) => {
    const p = params.get(n)!;
    const th = p.phase + angle * p.k;
    // Las balotas se concentran abajo, como si la gravedad las arrastrara.
    const y = -Math.abs(Math.cos(th)) * p.rho;
    const z = Math.sin(th) * p.rho;
    return new THREE.Vector3(p.x, y, z);
  };
  useEffect(() => {
    for (const n of balls) registry.set(n, () => position(n, spin.current.angle));
    return () => {
      for (const n of balls) registry.delete(n);
    };
  });
  useFrame(() => {
    const a = spin.current.angle;
    for (const [n, mesh] of refs.current) {
      mesh.position.copy(position(n, a));
      mesh.rotation.set(a * 1.3 + n, a * 0.7, 0);
    }
  });
  return (
    <>
      {balls.map((n) => (
        <mesh
          key={n}
          ref={(m) => {
            if (m) refs.current.set(n, m);
            else refs.current.delete(n);
          }}
          geometry={BALL_GEOMETRY}
          material={ballMaterial(n)}
        />
      ))}
    </>
  );
}

function LightCage({ spin }: { spin: React.RefObject<Spin> }) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    if (g.current) g.current.rotation.x = spin.current.angle;
  });
  return (
    <group ref={g}>
      <CageVisual />
    </group>
  );
}

// ───────── Balota que sale ─────────

function ExitBall({ n, from, onDone, leaving }: { n: number; from: THREE.Vector3; onDone: () => void; leaving: boolean }) {
  const group = useRef<THREE.Group>(null);
  const { camera, size } = useThree();
  const idle = useRef(false);
  const base = useRef(new THREE.Vector3());
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    const g = group.current;
    if (!g) return;
    // Destino: frente al bombo, centrado, con un tamaño relativo a lo que ve la cámara.
    const persp = camera as THREE.PerspectiveCamera;
    const dir = persp.getWorldDirection(new THREE.Vector3());
    const camToAxis = persp.position.length();
    const dist = Math.max(2.2, camToAxis - (R + 1.1));
    const target = persp.position.clone().addScaledVector(dir, dist);
    base.current.copy(target);
    const halfH = Math.tan(THREE.MathUtils.degToRad(persp.fov / 2)) * dist;
    const halfW = halfH * (size.width / size.height);
    const scale = (0.36 * Math.min(halfH, halfW)) / BALL;

    g.position.copy(from);
    g.scale.setScalar(1);
    g.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    idle.current = false;
    const turns = Math.PI * 2 * 2;
    // Orientación final: el número mirando a la cámara.
    const face = new THREE.Euler().setFromQuaternion(persp.quaternion);
    const tl = gsap.timeline({
      onComplete: () => {
        idle.current = true;
        doneRef.current();
      },
    });
    tl.to(g.position, { x: 0, y: R + 0.45, z: 0.2, duration: 0.42, ease: 'power2.out' }, 0)
      .to(g.scale, { x: 1.6, y: 1.6, z: 1.6, duration: 0.42, ease: 'power1.out' }, 0)
      .to(g.position, { x: target.x, y: target.y, z: target.z, duration: EXIT_TIME - 0.42, ease: 'back.out(1.4)' }, 0.42)
      .to(g.scale, { x: scale, y: scale, z: scale, duration: EXIT_TIME - 0.42, ease: 'back.out(1.6)' }, 0.42)
      .to(g.rotation, { x: face.x + turns, y: face.y + turns, z: face.z, duration: EXIT_TIME, ease: 'power3.out' }, 0);
    return () => {
      tl.kill();
    };
    // `from` es estable por balota; el destino se calcula al empezar.
  }, [n, from, camera, size.width, size.height]);

  useEffect(() => {
    const g = group.current;
    if (!leaving || !g) return;
    const tw = gsap.to(g.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.35, ease: 'power2.in' });
    return () => {
      tw.kill();
    };
  }, [leaving]);

  // Flota suavemente mientras espera, mostrando siempre el número de frente.
  useFrame(({ clock, camera }) => {
    const g = group.current;
    if (!g || !idle.current || leaving) return;
    const t = clock.elapsedTime;
    // Mira a la cámara (u = 0.25 apunta a +Z local) con un leve vaivén.
    g.quaternion.copy(camera.quaternion);
    g.rotateY(Math.sin(t * 0.9) * 0.22);
    g.rotateX(Math.sin(t * 1.4) * 0.08);
    g.position.set(base.current.x, base.current.y + Math.sin(t * 2) * 0.04, base.current.z);
  });

  return (
    <group ref={group}>
      <mesh geometry={BALL_GEOMETRY} material={ballMaterial(n)} />
    </group>
  );
}

// ───────── Cámara que se adapta al contenedor ─────────

function FitCamera() {
  const { camera, size } = useThree();
  useEffect(() => {
    const persp = camera as THREE.PerspectiveCamera;
    const aspect = size.width / Math.max(1, size.height);
    const tan = Math.tan(THREE.MathUtils.degToRad(persp.fov / 2));
    const halfW = L / 2 + 0.75;
    const halfH = (R + 0.25 - (STAND_Y - 0.2)) / 2;
    const dist = Math.max(halfH / tan, halfW / (tan * aspect)) * 1.08 + R * 0.7;
    const centerY = (R + 0.25 + STAND_Y - 0.2) / 2;
    // Vista de tres cuartos, un poco desde arriba: se aprecia el volumen del bombo.
    const yaw = aspect < 0.8 ? 0.28 : 0.42;
    const pitch = 0.2;
    persp.position.set(
      Math.sin(yaw) * Math.cos(pitch) * dist,
      centerY + Math.sin(pitch) * dist,
      Math.cos(yaw) * Math.cos(pitch) * dist,
    );
    persp.lookAt(0, centerY, 0);
    persp.updateProjectionMatrix();
  }, [camera, size.width, size.height]);
  return null;
}

// ───────── Escena ─────────

function Scene({ remaining, drawing, onDrawDone, quality }: Required<Omit<TombolaProps, 'className'>>) {
  const reduced = useMemo(prefersReducedMotion, []);
  const spin = useRef<Spin>({ angle: 0, speed: IDLE_SPEED, target: IDLE_SPEED });
  const registry = useMemo<PositionRegistry>(() => new Map(), []);
  const [exit, setExit] = useState<{ n: number; from: THREE.Vector3 } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const doneFor = useRef<number | null>(null);
  const onDoneRef = useRef(onDrawDone);
  onDoneRef.current = onDrawDone;

  const spinning = drawing !== null && exit?.n !== drawing;
  useSpinDriver(spin, spinning, reduced);

  // Coreografía: girar rápido → sacar la balota.
  useEffect(() => {
    if (drawing === null) {
      doneFor.current = null;
      setLeaving(true);
      const t = setTimeout(() => {
        setExit(null);
        setLeaving(false);
      }, 380);
      return () => clearTimeout(t);
    }
    setLeaving(false);
    setExit((cur) => (cur && cur.n !== drawing ? null : cur));
    const t = setTimeout(() => {
      const from = registry.get(drawing)?.() ?? new THREE.Vector3(0, -R / 2, 0);
      setExit({ n: drawing, from });
    }, reduced ? 1000 : SPIN_TIME);
    return () => clearTimeout(t);
  }, [drawing, registry, reduced]);

  const handleExitDone = () => {
    if (drawing !== null && doneFor.current !== drawing) {
      doneFor.current = drawing;
      onDoneRef.current();
    }
  };

  const inCage = useMemo(() => remaining.filter((n) => n !== exit?.n), [remaining, exit]);
  const high = quality === 'high';

  return (
    <>
      <FitCamera />
      <ambientLight intensity={0.35} />
      <directionalLight position={[-3, 6, 5]} intensity={1.6} color="#fff1d6" />
      <pointLight position={[3, 1, 4]} intensity={18} distance={12} color="#b794ff" />
      <pointLight position={[-3, -1, 3]} intensity={10} distance={10} color="#5eead4" />
      <Environment resolution={high ? 256 : 64} frames={1}>
        <Lightformer form="rect" intensity={4} color="#fff3d6" position={[0, 5, 2]} scale={[10, 3, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={2} color="#c4b5fd" position={[-5, 1, 0]} scale={[3, 8, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={2.5} color="#fde68a" position={[5, 0, 1]} scale={[3, 8, 1]} target={[0, 0, 0]} />
        <Lightformer form="ring" intensity={3} color="#ffffff" position={[0, 1, 6]} scale={3} target={[0, 0, 0]} />
      </Environment>

      <Stand />
      {high ? (
        <Physics gravity={[0, -9.81, 0]} timeStep={1 / 60}>
          <PhysicsCage spin={spin} />
          {inCage.map((n, i) => (
            <PhysicsBall key={n} n={n} index={i} registry={registry} />
          ))}
        </Physics>
      ) : (
        <>
          <LightCage spin={spin} />
          <LightBalls balls={inCage} spin={spin} registry={registry} />
        </>
      )}

      {exit && <ExitBall key={exit.n} n={exit.n} from={exit.from} onDone={handleExitDone} leaving={leaving} />}

      {high && (
        <ContactShadows position={[0, STAND_Y - 0.19, 0]} opacity={0.55} scale={8} blur={2.4} far={3} resolution={256} frames={Infinity} />
      )}
    </>
  );
}

export default function Tombola({ remaining, drawing, onDrawDone, quality = 'high', className }: TombolaProps) {
  return (
    <div className={className ?? 'relative h-full w-full'}>
      <Canvas
        dpr={[1, 2]}
        camera={{ fov: 34, near: 0.1, far: 60, position: [0, 0, 9] }}
        gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
        style={{ background: 'transparent' }}
      >
        <Suspense fallback={null}>
          <Scene remaining={remaining} drawing={drawing} onDrawDone={onDrawDone} quality={quality} />
        </Suspense>
      </Canvas>
    </div>
  );
}
