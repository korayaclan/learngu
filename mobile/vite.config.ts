import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const mobileDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(mobileDir, "..");
const mobileRequire = createRequire(path.join(mobileDir, "package.json"));

/**
 * Upstream dosyalar (../app, ../components, ../lib, ../hooks) mobile dışından içe aktarıldığı için
 * çıplak paket adlarını (react, zod, lucide-react vb.) mobile/node_modules altında çöz.
 */
function resolveFromMobileNodeModules(): Plugin {
  return {
    name: "learngu-resolve-mobile-deps",
    async resolveId(source, importer, options) {
      if (!importer || source.startsWith(".") || source.startsWith("/") || source.startsWith("@/")) return null;
      const inRoot = !path.resolve(importer).startsWith(mobileDir + path.sep);
      if (!inRoot) return null;
      const resolved = await this.resolve(source, path.join(mobileDir, "index.html"), {
        ...options,
        skipSelf: true,
      });
      if (resolved) return resolved;
      try {
        return mobileRequire.resolve(source);
      } catch {
        return null;
      }
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [resolveFromMobileNodeModules(), tailwindcss(), react()],
  resolve: {
    alias: [
      { find: "server-only", replacement: path.join(mobileDir, "src/shims/empty.ts") },
      { find: "next/link", replacement: path.join(mobileDir, "src/shims/next-link.tsx") },
      { find: "next/navigation", replacement: path.join(mobileDir, "src/shims/next-navigation.ts") },
      { find: "@/lib/db", replacement: path.join(mobileDir, "src/engine/db.ts") },
      { find: "@/lib/settings", replacement: path.join(mobileDir, "src/engine/settings.ts") },
      { find: "@/lib/profile", replacement: path.join(mobileDir, "src/engine/profile.ts") },
      { find: "@/lib/i18n/server", replacement: path.join(mobileDir, "src/engine/i18n-server.ts") },
      { find: "@/lib/ai", replacement: path.join(mobileDir, "src/engine/ai.ts") },
      { find: "@/lib/api-client", replacement: path.join(mobileDir, "src/engine/api-client.ts") },
      { find: "@/lib/api-error", replacement: path.join(mobileDir, "src/engine/api-error.ts") },
      { find: "@/lib/generated/prisma/client", replacement: path.join(mobileDir, "src/engine/prisma-types.ts") },
      { find: "@/hooks/use-speech-synthesis", replacement: path.join(mobileDir, "src/hooks/use-speech-synthesis.ts") },
      { find: "@/hooks/use-speech-recognition", replacement: path.join(mobileDir, "src/hooks/use-speech-recognition.ts") },
      { find: "@/hooks/use-passage-player", replacement: path.join(mobileDir, "src/hooks/use-passage-player.ts") },
      { find: /^@\/(.*)/, replacement: path.join(rootDir, "$1") },
    ],
    dedupe: ["react", "react-dom"],
  },
  server: {
    fs: {
      allow: [rootDir],
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2022",
  },
});
