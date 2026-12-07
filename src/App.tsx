import { useEffect } from "react";
import { HashRouter, Route, Routes } from "react-router-dom";
import { DemoBanner } from "./components/DemoBanner";
import { Sidebar } from "./components/Sidebar";
import { WorkspaceProvider, useWorkspace } from "./state/workspace";
import { TourProvider, useTour } from "./tour/TourProvider";
import { Home } from "./pages/Home";
import { Workspace } from "./pages/Workspace";
import { DataProfile } from "./pages/DataProfile";
import { CleaningStudio } from "./pages/CleaningStudio";
import { History } from "./pages/History";
import { Export } from "./pages/Export";
import styles from "./App.module.css";

function Toast() {
  const { toast } = useWorkspace();
  const { panelOn } = useTour();
  // The demo caption uses the same corner, so messages wait until it is closed.
  if (!toast || panelOn) return null;
  return (
    <div className={styles.toast} role="status">
      <span>{toast.message}</span>
      {toast.action && (
        <button type="button" className={styles.toastAction} onClick={toast.action.run}>{toast.action.label}</button>
      )}
    </div>
  );
}

/** Ctrl or Cmd Z to undo, Ctrl or Cmd Shift Z (or Ctrl Y) to redo, outside text fields. */
function Shortcuts() {
  const { undo, redo, notify } = useWorkspace();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        const label = undo();
        if (label) notify(`Undone: ${label}`);
      } else if ((key === "z" && e.shiftKey) || key === "y") {
        e.preventDefault();
        const label = redo();
        if (label) notify(`Redone: ${label}`);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo, notify]);
  return null;
}

function Shell() {
  const { panelOn } = useTour();
  return (
    <div className={styles.app}>
      <Sidebar />
      <main className={`${styles.main} ${panelOn ? "tour-padding" : ""}`}>
        <DemoBanner />
        <div className={styles.content}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/workspace" element={<Workspace />} />
            <Route path="/profile" element={<DataProfile />} />
            <Route path="/studio" element={<CleaningStudio />} />
            <Route path="/history" element={<History />} />
            <Route path="/export" element={<Export />} />
            <Route path="*" element={<Home />} />
          </Routes>
        </div>
      </main>
      <Toast />
      <Shortcuts />
    </div>
  );
}

export default function App() {
  return (
    <WorkspaceProvider>
      <HashRouter>
        <TourProvider>
          <Shell />
        </TourProvider>
      </HashRouter>
    </WorkspaceProvider>
  );
}
