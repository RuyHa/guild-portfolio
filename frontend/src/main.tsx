import { applyTheme, readTheme } from "./theme";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import DemoApp from "./demo/DemoApp";
const Root = import.meta.env.VITE_APP_MODE === "remote" ? App : DemoApp;

applyTheme(readTheme());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
