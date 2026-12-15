import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

// Two pages: the control window and the transparent overlay that sits on top of iRacing
export default defineConfig({
  root: "src",
  base: "./",
  plugins: [react()],
  build: {
    outDir: "../dist-renderer",
    emptyOutDir: true,
    rollupOptions: { input: { index: resolve(__dirname, "src/index.html"), overlay: resolve(__dirname, "src/overlay.html") } },
  },
});
