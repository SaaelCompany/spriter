import { ExportPanel } from "./components/ExportPanel";
import { Hierarchy } from "./components/Hierarchy";
import { Inspector } from "./components/Inspector";
import { Shortcuts } from "./components/Shortcuts";
import { Timeline } from "./components/Timeline";
import { Toolbar } from "./components/Toolbar";
import { Viewport } from "./components/Viewport";
import { StoreProvider } from "./store";

export default function App() {
  return (
    <StoreProvider>
      <Shortcuts />
      <div className="app-shell">
        <Toolbar />
        <div className="workspace">
          <Hierarchy />
          <main className="stage">
            <Viewport />
            <ExportPanel />
          </main>
          <Inspector />
        </div>
        <Timeline />
      </div>
    </StoreProvider>
  );
}
