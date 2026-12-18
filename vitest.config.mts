import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

const daRadice = (percorso: string) => fileURLToPath(new URL(percorso, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": daRadice("./src"),
      // Fuori da Next il pacchetto vero rifiuta di essere importato.
      "server-only": daRadice("./test/server-only.ts"),
    },
  },
  test: {
    include: ["test/**/*.test.ts"],
    testTimeout: 30_000,
  },
});
