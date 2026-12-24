import { defineConfig } from "vite";

// https://vitejs.dev/config
export default defineConfig({
  build: {
    rolldownOptions: {
      external: ["electron-log"],
    },
    sourcemap: true,
  },
});
