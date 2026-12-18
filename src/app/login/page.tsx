import { Suspense } from "react";

import { ModuloAccesso } from "./ModuloAccesso";

export const metadata = { title: "Accedi" };

export default function PaginaLogin({ searchParams }: PageProps<"/login">) {
  return (
    <main className="ingresso">
      <Suspense fallback={<ModuloAccesso da="/" />}>
        <ConDestinazione searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ConDestinazione({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { da } = await searchParams;
  return <ModuloAccesso da={typeof da === "string" ? da : "/"} />;
}
