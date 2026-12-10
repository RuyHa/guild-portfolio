import { copyFile, writeFile } from "node:fs/promises";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

// Separate entry point and output directory: never upload the operations app here.
export default defineConfig({
  root: fileURLToPath(new URL("./island-site", import.meta.url)),
  envDir: fileURLToPath(new URL(".", import.meta.url)),
  publicDir: false,
  plugins: [
    react(),
    {
      name: "island-image-worker",
      async closeBundle() {
        const output = new URL("./dist-islands/", import.meta.url);
        await copyFile(
          new URL("./island-worker.mjs", import.meta.url),
          new URL("_worker.js", output),
        );
        await writeFile(
          new URL("_redirects", output),
          "/admin / 302\n/admin/* / 302\n",
        );
        await writeFile(
          new URL("_routes.json", output),
          JSON.stringify({
            version: 1,
            include: ["/api/portrait/*"],
            exclude: [],
          }),
        );
      },
    },
  ],
  define: { __LOCAL_GUILD_CHAT__: "false" },
  build: {
    outDir: fileURLToPath(new URL("./dist-islands", import.meta.url)),
    emptyOutDir: true,
  },
});
