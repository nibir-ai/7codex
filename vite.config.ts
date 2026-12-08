import { defineConfig } from "vite";

// No @vitejs/plugin-react in this project (JSX is handled by esbuild);
// the config exists for explicit chunking of the heavy vendors.
export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes("node_modules/motion") || id.includes("node_modules/framer-motion")) return "motion";
          if (id.includes("node_modules/react/") || id.includes("node_modules/react-dom/") || id.includes("node_modules/scheduler/")) return "vendor";
          return undefined;
        },
      },
    },
  },
});
