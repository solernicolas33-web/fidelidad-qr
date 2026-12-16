"use client";

import { Activity, useState, type ReactNode } from "react";

const TABS = [
  { id: "card", label: "Mi Tarjeta" },
  { id: "menu", label: "Carta" },
] as const;

export function CardTabs({ card, menu }: { card: ReactNode; menu: ReactNode }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("card");

  return (
    <>
      <div
        role="group"
        aria-label="Vista"
        className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-line p-1"
      >
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
            className={`min-h-11 rounded-xl font-bold ${tab === id ? "bg-surface-raised shadow" : "text-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {/* Activity conserva el QR en curso y apaga la cámara mientras no se ve. */}
      <Activity mode={tab === "card" ? "visible" : "hidden"}>{card}</Activity>
      <Activity mode={tab === "menu" ? "visible" : "hidden"}>{menu}</Activity>
    </>
  );
}
