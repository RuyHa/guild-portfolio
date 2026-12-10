import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";
import IslandRouter from "./IslandRouter";
import DemoIsland from "../demo/DemoIsland";
const Root = import.meta.env.VITE_APP_MODE === "remote" ? IslandRouter : DemoIsland;
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
