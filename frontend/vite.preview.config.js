// Local fixtures only. The application and routes are identical to the main build.
import { mergeConfig } from "vite";
import config from "./vite.config.js";

export default mergeConfig(config, {
  cacheDir: "node_modules/.vite-studio",
  server: { port: 3012, open: false, strictPort: true },
  define: { "import.meta.env.VITE_USE_MOCK": JSON.stringify("true") },
});
