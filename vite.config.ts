import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  // Optional: BASE_PATH aus Umgebungsvariablen (z. B. für Subpfad-Hosting)
  const env = loadEnv(mode, process.cwd(), "");
  const base = env.BASE_PATH || "/";

  return {
    base,
    plugins: [react()],
    server: {
      port: 5173,
      host: true
    },
    build: {
      sourcemap: false,
      target: "es2020",
      outDir: "dist",
      assetsDir: "assets"
    }
  };
});