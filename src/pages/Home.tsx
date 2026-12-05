import { PageShell } from "../components/PageShell";
import styles from "./Home.module.css";

export function Home() {
  return (
    <PageShell
      title="Home"
      subtitle="Open a CSV file to inspect and clean it. Your data stays on this computer."
    >
      <div className={styles.grid}>
        <div className={styles.drop}>
          <h2>Import a CSV file</h2>
          <p>Drag a file here or choose one from your computer. The original file is never changed.</p>
          <button type="button" className="btn primary" disabled title="File import arrives in the next build step">
            Choose CSV file
          </button>
        </div>
        <div className={styles.side}>
          <h2>Recent datasets</h2>
          <p className={styles.muted}>No recent datasets. Import a CSV to begin.</p>
        </div>
      </div>
      <div className={styles.demo}>
        <div>
          <h2>Explore CSV Clinic</h2>
          <p className={styles.muted}>
            Try every feature on Sample Customer Records, a synthetic dataset with common problems.
          </p>
        </div>
        <button type="button" className="btn" disabled title="Demo mode arrives in a later build step">
          Open demo
        </button>
      </div>
    </PageShell>
  );
}
