import { AudioSync } from "./components/AudioSync";
import { ExportPanel } from "./components/ExportPanel";
import { Inspector } from "./components/Inspector";
import { LeftSidebar } from "./components/LeftSidebar";
import { Shortcuts } from "./components/Shortcuts";
import { Timeline } from "./components/Timeline";
import { Toolbar } from "./components/Toolbar";
import { Viewport } from "./components/Viewport";
import { StoreProvider } from "./store";

export default function App() {
  return (
    <StoreProvider>
      <Shortcuts />
      <AudioSync />
      <div className="app-shell">
        <Toolbar />
        <div className="workspace">
          <LeftSidebar />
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
