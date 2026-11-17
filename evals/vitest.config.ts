import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Avaliação com a API real (pnpm eval:ia). Fica fora de `pnpm test` e do CI:
// precisa de GEMINI_API_KEY e gasta a cota gratuita.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("../src", import.meta.url)),
      "server-only": fileURLToPath(
        new URL("../tests/server/vazio.ts", import.meta.url),
      ),
    },
  },
  test: {
    root: fileURLToPath(new URL("..", import.meta.url)),
    include: ["evals/**/*.eval.ts"],
    environment: "node",
    testTimeout: 15 * 60_000,
  },
});
