import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const mobileDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(mobileDir, "..");

export default defineConfig({
  resolve: {
    alias: [
      { find: "server-only", replacement: path.join(mobileDir, "src/shims/empty.ts") },
      { find: "@/lib/db", replacement: path.join(mobileDir, "src/engine/db.ts") },
      { find: "@/lib/settings", replacement: path.join(mobileDir, "src/engine/settings.ts") },
      { find: "@/lib/generated/prisma/client", replacement: path.join(mobileDir, "src/engine/prisma-types.ts") },
      { find: /^@\/(.*)/, replacement: path.join(rootDir, "$1") },
    ],
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
