import IslandApp from "./IslandApp";

// Public deployment temporarily omits the management screen and its auth bundle.
// Keep the editor source for a later, explicitly requested restoration.
export default function IslandRouter() {
  return <IslandApp />;
}
