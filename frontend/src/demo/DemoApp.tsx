import { useState } from "react";
import App from "../App";
import { createDemoRuntime } from "./runtime";

// The real admin view is shared. Only data/auth/network are replaced.
export default function DemoApp() {
  const [runtime] = useState(createDemoRuntime);
  return <App demo={runtime} />;
}
