"use client";

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";

// --- Gesto -------------------------------------------------------------------
/** Píxeles antes de contar el movimiento como arrastre (y no como un toque). */
const INTENT_PX = 4;
/** Arrastre que equivale a media vuelta, en cada eje. */
const HALF_TURN_X = 220;
const HALF_TURN_Y = 160;
/** Giro a partir del cual, al soltar, se completa la vuelta. */
const COMMIT_DEG = 65;
/** Un deslizamiento corto pero rápido (px/ms) también completa la vuelta. */
const FLICK_SPEED = 0.5;
const FLICK_MIN_PX = 30;
/** Si el dedo estuvo quieto más que esto antes de soltar, no hubo flick. */
const STALE_MS = 80;

// --- Resorte -----------------------------------------------------------------
const STIFFNESS = 170;
const DAMPING = 17; // un poco bajo el amortiguamiento crítico: rebota apenas
const MAX_SPEED = 1400; // grados por segundo

// --- Forma de la tarjeta -------------------------------------------------------
/** Espesor del plástico. Frente y reverso quedan a ±THICKNESS/2. */
const THICKNESS = 4;
const CORNER = 24; // coincide con `rounded-3xl`

/** Giros en grados sobre cada eje. */
type Rotation = { x: number; y: number; z: number };

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
const toTransform = ({ x, y, z }: Rotation) => `rotateX(${x}deg) rotateY(${y}deg) rotateZ(${z}deg)`;

type Gesture = {
  id: number;
  x: number;
  y: number;
  time: number;
  dx: number;
  dy: number;
  dragging: boolean;
  lastX: number;
  lastY: number;
  lastTime: number;
  vx: number;
  vy: number;
};

const face = "absolute inset-0 min-w-0 overflow-hidden rounded-3xl backface-hidden @container";
// Safari de iOS y WebViews viejos todavía miran la propiedad con prefijo.
const faceStyle = { WebkitBackfaceVisibility: "hidden" } as const;

// Canto metálico: más oscuro que el color del local, con un brillo fino.
const metal = (direction: string) =>
  `linear-gradient(${direction}, color-mix(in oklab, var(--brand), black 55%), color-mix(in oklab, var(--brand), white 22%) 50%, color-mix(in oklab, var(--brand), black 55%))`;

/** Los cuatro cantos: tiras finas centradas sobre cada borde y giradas 90°. */
const edges: { style: React.CSSProperties }[] = [
  { style: { top: -THICKNESS / 2, left: CORNER, right: CORNER, height: THICKNESS, transform: "rotateX(90deg)", background: metal("90deg") } },
  { style: { bottom: -THICKNESS / 2, left: CORNER, right: CORNER, height: THICKNESS, transform: "rotateX(90deg)", background: metal("90deg") } },
  { style: { left: -THICKNESS / 2, top: CORNER, bottom: CORNER, width: THICKNESS, transform: "rotateY(90deg)", background: metal("180deg") } },
  { style: { right: -THICKNESS / 2, top: CORNER, bottom: CORNER, width: THICKNESS, transform: "rotateY(90deg)", background: metal("180deg") } },
];

/**
 * Tarjeta con espesor que se gira en los dos ejes. Arrastrar a los costados la da
 * vuelta; hacia arriba o abajo también (queda derecha, no de cabeza). Si el giro es
 * corto, vuelve a su cara con un resorte.
 */
export function FlipCard({ front, back }: { front: ReactNode; back: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  // Reposo: múltiplos de 180. No se normaliza, así gira hacia donde va el dedo.
  const rest = useRef<Rotation>({ x: 0, y: 0, z: 0 });
  const current = useRef<Rotation>({ x: 0, y: 0, z: 0 });
  const speed = useRef<Rotation>({ x: 0, y: 0, z: 0 });
  const frame = useRef(0);
  const clock = useRef(0);
  const gesture = useRef<Gesture | null>(null);
  const dragged = useRef(false);

  const [flipped, setFlipped] = useState(false);
  const [dragging, setDragging] = useState(false);

  function apply() {
    if (box.current) box.current.style.transform = toTransform(current.current);
  }

  function step(now: number) {
    const dt = Math.min(0.032, (now - clock.current) / 1000);
    clock.current = now;
    let moving = false;

    for (const axis of ["x", "y", "z"] as const) {
      const distance = rest.current[axis] - current.current[axis];
      const acceleration = distance * STIFFNESS - speed.current[axis] * DAMPING;
      speed.current[axis] = clamp(speed.current[axis] + acceleration * dt, MAX_SPEED);
      current.current[axis] += speed.current[axis] * dt;
      if (Math.abs(distance) > 0.05 || Math.abs(speed.current[axis]) > 1) moving = true;
    }

    if (!moving) {
      current.current = { ...rest.current };
      speed.current = { x: 0, y: 0, z: 0 };
    }
    apply();
    frame.current = moving ? requestAnimationFrame(step) : 0;
  }

  /** Lleva la tarjeta a `next` (un reposo) con el resorte, o de golpe si se pidió menos movimiento. */
  function settle(next: Rotation) {
    rest.current = next;
    // La cara visible depende de cuántas medias vueltas hay entre X e Y.
    setFlipped(Math.abs(next.x / 180 + next.y / 180) % 2 === 1);

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      current.current = { ...next };
      speed.current = { x: 0, y: 0, z: 0 };
      apply();
      return;
    }
    if (!frame.current) {
      clock.current = performance.now();
      frame.current = requestAnimationFrame(step);
    }
  }

  useEffect(() => {
    return () => cancelAnimationFrame(frame.current);
  }, []);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;

    dragged.current = false;
    gesture.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      time: performance.now(),
      dx: 0,
      dy: 0,
      dragging: false,
      lastX: event.clientX,
      lastY: event.clientY,
      lastTime: performance.now(),
      vx: 0,
      vy: 0,
    };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId) return;
    // El botón se soltó fuera de la tarjeta antes de que empezara el giro.
    if (event.buttons === 0) {
      gesture.current = null;
      return;
    }

    const dx = event.clientX - g.x;
    const dy = event.clientY - g.y;

    if (!g.dragging) {
      if (Math.hypot(dx, dy) < INTENT_PX) return;
      g.dragging = true;
      dragged.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      setDragging(true);
    }

    const now = performance.now();
    const elapsed = Math.max(1, now - g.lastTime);
    // Velocidad suavizada, en px/ms.
    g.vx = 0.6 * ((event.clientX - g.lastX) / elapsed) + 0.4 * g.vx;
    g.vy = 0.6 * ((event.clientY - g.lastY) / elapsed) + 0.4 * g.vy;
    g.lastX = event.clientX;
    g.lastY = event.clientY;
    g.lastTime = now;
    g.dx = dx;
    g.dy = dy;

    // Arrastrar a la derecha gira +Y; hacia abajo gira −X (el frente sigue al dedo).
    current.current = {
      x: rest.current.x + clamp((-dy / HALF_TURN_Y) * 180, 180),
      y: rest.current.y + clamp((dx / HALF_TURN_X) * 180, 180),
      z: rest.current.z,
    };
    speed.current = { x: 0, y: 0, z: 0 };
    apply();
  }

  // También para `pointercancel`, que no trae coordenadas fiables: vale el último movimiento.
  function release(event: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId) return;

    gesture.current = null;
    if (!g.dragging) return;
    setDragging(false);

    const stale = performance.now() - g.lastTime > STALE_MS;
    const vx = stale ? 0 : g.vx;
    const vy = stale ? 0 : g.vy;
    const turnedY = (Math.abs(g.dx) / HALF_TURN_X) * 180;
    const turnedX = (Math.abs(g.dy) / HALF_TURN_Y) * 180;
    const flipY = turnedY >= COMMIT_DEG || (Math.abs(vx) >= FLICK_SPEED && Math.abs(g.dx) >= FLICK_MIN_PX);
    const flipX = turnedX >= COMMIT_DEG || (Math.abs(vy) >= FLICK_SPEED && Math.abs(g.dy) >= FLICK_MIN_PX);

    // La inercia del dedo sigue como velocidad inicial del resorte.
    speed.current = {
      x: clamp((-vy * 1000 * 180) / HALF_TURN_Y, MAX_SPEED),
      y: clamp((vx * 1000 * 180) / HALF_TURN_X, MAX_SPEED),
      z: 0,
    };

    const base = rest.current;
    if (flipY && (!flipX || turnedY >= turnedX)) {
      settle({ ...base, y: base.y + Math.sign(g.dx) * 180 });
    } else if (flipX) {
      // Giro vertical: media vuelta en Z para que el reverso no quede de cabeza.
      const turn = Math.sign(-g.dy) * 180;
      settle({ x: base.x + turn, y: base.y, z: base.z + turn });
    } else {
      settle({ ...base });
    }
  }

  // Soltar un arrastre encima de un botón o enlace no debe activarlo.
  function onClickCapture(event: MouseEvent) {
    // `detail` es 0 cuando el clic viene del teclado.
    if (!dragged.current || event.detail === 0) return;

    dragged.current = false;
    event.preventDefault();
    event.stopPropagation();
  }

  function flipWithButton() {
    speed.current = { x: 0, y: 0, z: 0 };
    settle({ ...rest.current, y: rest.current.y + (flipped ? -180 : 180) });
  }

  return (
    <div
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={release}
      onPointerCancel={release}
      onClickCapture={onClickCapture}
      onDragStart={(event) => event.preventDefault()}
      // `touch-none` solo acá: el giro en dos ejes no compite con el desplazamiento de la página.
      className={`relative touch-none perspective-distant select-none ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
    >
      <div
        ref={box}
        style={{ WebkitTransformStyle: "preserve-3d", willChange: "transform" }}
        className="relative aspect-[1.586/1] transform-3d"
      >
        <div
          inert={flipped}
          style={{ ...faceStyle, transform: `translateZ(${THICKNESS / 2}px)` }}
          className={face}
        >
          {front}
        </div>
        <div
          inert={!flipped}
          style={{ ...faceStyle, transform: `rotateY(180deg) translateZ(${THICKNESS / 2}px)` }}
          className={face}
        >
          {back}
        </div>
        {edges.map(({ style }, index) => (
          <span key={index} aria-hidden style={style} className="absolute" />
        ))}
      </div>
      {/* Fuera de la tarjeta que gira: no se mueve y conserva el foco. */}
      <button
        type="button"
        onClick={flipWithButton}
        aria-label={flipped ? "Ver frente" : "Ver reverso"}
        className="absolute top-2 right-2 flex size-11 items-center justify-center rounded-full border border-on-brand/40 bg-brand text-xl text-on-brand"
      >
        <span aria-hidden>{flipped ? "↺" : "↻"}</span>
      </button>
    </div>
  );
}
