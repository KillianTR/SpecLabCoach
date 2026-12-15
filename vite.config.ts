import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

// Three pages: the launcher, the coach window (HUD) and the transparent layer for drawing on top of iRacing
export default defineConfig({
  root: "src",
  base: "./",
  plugins: [react()],
  build: {
    outDir: "../dist-renderer",
    emptyOutDir: true,
    rollupOptions: { input: { index: resolve(__dirname, "src/index.html"), hud: resolve(__dirname, "src/hud.html"), overlay: resolve(__dirname, "src/overlay.html") } },
  },
});
