import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // The page calls "/api/...". Vite forwards those calls to FastAPI.
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8020",
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
});
