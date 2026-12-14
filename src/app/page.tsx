import { redirect } from "next/navigation";

// `src/proxy.ts` ya redirige `/` según la sesión; esto es solo un respaldo.
export default function Home() {
  redirect("/app");
}
