import { unstable_rethrow } from "next/navigation";

import type { FormState } from "./actions";

/** Un fallo de red no debe tirar abajo el panel. */
export async function guard(action: () => Promise<FormState>): Promise<FormState> {
  try {
    return await action();
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, message: "No se pudo guardar. Revisá tu conexión." };
  }
}

export function FormStatus({ state }: { state: FormState }) {
  if (!state) return null;

  return (
    <p role={state.ok ? "status" : "alert"} className="text-sm font-medium">
      {state.ok ? "✓" : "⚠"} {state.message}
    </p>
  );
}
