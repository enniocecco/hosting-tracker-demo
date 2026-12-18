import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Il database della demo legge il suo WebAssembly dal disco: non deve passare dal bundler.
  serverExternalPackages: ["@electric-sql/pglite"],
  // Niente AGENTS.md scritto da `next dev` nel repository di chi prova la demo.
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
