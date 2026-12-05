import { HashRouter, Route, Routes } from "react-router-dom";
import { Sidebar } from "./components/Sidebar";
import { WorkspaceProvider, useWorkspace } from "./state/workspace";
import { Home } from "./pages/Home";
import { Workspace } from "./pages/Workspace";
import { DataProfile } from "./pages/DataProfile";
import { CleaningStudio } from "./pages/CleaningStudio";
import { History } from "./pages/History";
import { Export } from "./pages/Export";
import styles from "./App.module.css";

function Toast() {
  const { toast } = useWorkspace();
  return toast ? <div className={styles.toast} role="status">{toast}</div> : null;
}

export default function App() {
  return (
    <WorkspaceProvider>
      <HashRouter>
        <div className={styles.app}>
          <Sidebar />
          <main className={styles.main}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/workspace" element={<Workspace />} />
              <Route path="/profile" element={<DataProfile />} />
              <Route path="/studio" element={<CleaningStudio />} />
              <Route path="/history" element={<History />} />
              <Route path="/export" element={<Export />} />
              <Route path="*" element={<Home />} />
            </Routes>
          </main>
          <Toast />
        </div>
      </HashRouter>
    </WorkspaceProvider>
  );
}
