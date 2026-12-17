"use client";

import { useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";

/** Píxeles antes de decidir si el gesto es un giro o un desplazamiento de la página. */
const INTENT_PX = 8;
/** Arrastre que equivale a media vuelta. */
const HALF_TURN_PX = 220;
/** Giro a partir del cual, al soltar, se cambia de cara. */
const COMMIT_DEG = 65;
/** Un deslizamiento corto pero rápido (px/ms) también cambia de cara. */
const FLICK_SPEED = 0.5;
const FLICK_MIN_PX = 30;

type Gesture = { id: number; x: number; y: number; time: number; dx: number; turning: boolean };

const face = "@container [grid-area:1/1] min-h-0 min-w-0 overflow-hidden rounded-3xl backface-hidden";
// Safari de iOS y WebViews viejos todavía miran la propiedad con prefijo.
const faceStyle = { WebkitBackfaceVisibility: "hidden" } as const;

/** Tarjeta que se da vuelta. Las dos caras ocupan la misma celda, con formato de tarjeta de crédito. */
export function FlipCard({ front, back }: { front: ReactNode; back: ReactNode }) {
  // Grados en reposo, múltiplo de 180. No se normaliza: gira hacia donde va el dedo.
  const [angle, setAngle] = useState(0);
  // Grados que suma el arrastre en curso; `null` si no se está arrastrando.
  const [drag, setDrag] = useState<number | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const dragged = useRef(false);

  const flipped = Math.abs(angle / 180) % 2 === 1;

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;

    dragged.current = false;
    gesture.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      time: performance.now(),
      dx: 0,
      turning: false,
    };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return;
    // El botón se soltó fuera de la tarjeta antes de que empezara el giro.
    if (event.buttons === 0) {
      gesture.current = null;
      return;
    }

    const dx = event.clientX - current.x;
    const dy = event.clientY - current.y;

    if (!current.turning) {
      if (Math.hypot(dx, dy) < INTENT_PX) return;
      // Vertical: es un desplazamiento de la página, no se toca.
      if (Math.abs(dy) >= Math.abs(dx)) {
        gesture.current = null;
        return;
      }
      current.turning = true;
      dragged.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }

    current.dx = dx;
    setDrag(Math.max(-180, Math.min(180, (dx / HALF_TURN_PX) * 180)));
  }

  // También para `pointercancel`, que no trae coordenadas fiables: vale el último movimiento.
  function release(event: PointerEvent<HTMLDivElement>) {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return;

    gesture.current = null;
    if (!current.turning) return;

    const { dx } = current;
    const speed = Math.abs(dx) / Math.max(1, performance.now() - current.time);
    const turned = (Math.abs(dx) / HALF_TURN_PX) * 180;

    if (turned >= COMMIT_DEG || (speed >= FLICK_SPEED && Math.abs(dx) >= FLICK_MIN_PX)) {
      setAngle((value) => value + Math.sign(dx) * 180);
    }
    setDrag(null);
  }

  // Soltar un arrastre encima de un botón o enlace no debe activarlo.
  function onClickCapture(event: MouseEvent) {
    // `detail` es 0 cuando el clic viene del teclado.
    if (!dragged.current || event.detail === 0) return;

    dragged.current = false;
    event.preventDefault();
    event.stopPropagation();
  }

  return (
    <div
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={release}
      onPointerCancel={release}
      onClickCapture={onClickCapture}
      onDragStart={(event) => event.preventDefault()}
      className={`relative touch-pan-y touch-pinch-zoom perspective-distant select-none ${drag === null ? "cursor-grab" : "cursor-grabbing"}`}
    >
      <div
        style={{
          transform: `rotateY(${angle + (drag ?? 0)}deg)`,
          WebkitTransformStyle: "preserve-3d",
        }}
        className={`grid aspect-[1.586/1] grid-rows-[minmax(0,1fr)] transform-3d ${
          drag === null
            ? "transition-transform duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            : "transition-none"
        }`}
      >
        <div inert={flipped} style={faceStyle} className={face}>
          {front}
        </div>
        <div inert={!flipped} style={faceStyle} className={`${face} rotate-y-180`}>
          {back}
        </div>
      </div>
      {/* Fuera de las caras: no gira y conserva el foco. */}
      <button
        type="button"
        onClick={() => setAngle((value) => value + (flipped ? -180 : 180))}
        aria-label={flipped ? "Ver frente" : "Ver reverso"}
        className="absolute top-2 right-2 flex size-11 items-center justify-center rounded-full border border-on-brand/40 bg-brand text-xl text-on-brand"
      >
        <span aria-hidden>{flipped ? "↺" : "↻"}</span>
      </button>
    </div>
  );
}
