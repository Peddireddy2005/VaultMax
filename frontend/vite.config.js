import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" keeps every asset URL relative, so the build works from any static host or sub-folder.
export default defineConfig({
  base: "./",
  plugins: [react()],
  server: { port: 5173 }
});
