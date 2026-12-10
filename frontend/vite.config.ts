import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { fileURLToPath } from "node:url";
// @ts-expect-error Local middleware is a Node ES module.
import { localChat } from "../backend/chat/local-server.mjs";

export default defineConfig(({ mode, command }) => {
  const frontend = loadEnv(mode, process.cwd(), "VITE_");
  const local =
    frontend.VITE_APP_MODE === "remote" &&
    command === "serve" &&
    frontend.VITE_SUPABASE_URL === "http://127.0.0.1:54321";
  const backend = fileURLToPath(new URL("../backend", import.meta.url));
  return {
    plugins: [
      react(),
      ...(local
        ? [
            localChat(
              loadEnv(mode, backend, "OPENAI_"),
              frontend.VITE_SUPABASE_PUBLISHABLE_KEY,
            ),
          ]
        : []),
    ],
    build: { rollupOptions: { input: { operations: fileURLToPath(new URL("./index.html", import.meta.url)), islands: fileURLToPath(new URL("./island-site/index.html", import.meta.url)) } } },
    define: { __LOCAL_GUILD_CHAT__: JSON.stringify(local) },
  };
});
