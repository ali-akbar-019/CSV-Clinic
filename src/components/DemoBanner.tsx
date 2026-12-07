import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { RotateCcw } from "lucide-react";
import { SAMPLE_NAME, sampleTable } from "../demo/sample";
import { useTour } from "../tour/TourProvider";
import { useWorkspace } from "../state/workspace";
import { ConfirmDialog } from "./ConfirmDialog";
import styles from "./DemoBanner.module.css";

/** Shown on every page while the demo is open, so demo data is never mistaken for a real file. */
export function DemoBanner() {
  const { dataset, entries, openDataset, closeDataset, notify } = useWorkspace();
  const navigate = useNavigate();
  const tour = useTour();
  const [confirm, setConfirm] = useState<"reset" | "exit" | "tour" | null>(null);

  if (!dataset?.isDemo) return null;

  const reset = () => {
    openDataset(SAMPLE_NAME, sampleTable(), true, { encoding: "utf-8", delimiter: ",", hasHeader: true });
    notify("Demo reset. The sample data is back to its original state.");
  };
  const exit = () => {
    closeDataset();
    navigate("/");
  };
  const ask = (kind: "reset" | "exit" | "tour", action: () => void) => (entries.length > 0 ? setConfirm(kind) : action());

  return (
    <div className={styles.banner} role="region" aria-label="Demo mode">
      <p>
        <strong>Demo mode.</strong> You are exploring fictional sample data. Nothing is saved, and no file on your computer is changed.
      </p>
      <div className={styles.actions}>
        <button type="button" className="btn" disabled={tour.status === "running" || tour.status === "paused"} onClick={() => ask("tour", tour.start)}>
          Play guided demo
        </button>
        <button type="button" className="btn" onClick={() => ask("reset", reset)}>
          <RotateCcw size={16} strokeWidth={1.5} aria-hidden="true" /> Reset demo
        </button>
        <button type="button" className="btn" onClick={() => ask("exit", exit)}>Exit demo</button>
      </div>
      {confirm && (
        <ConfirmDialog
          title={confirm === "reset" ? "Reset the demo?" : confirm === "tour" ? "Play the guided demo?" : "Exit the demo?"}
          confirmLabel={confirm === "reset" ? "Reset demo" : confirm === "tour" ? "Play demo" : "Exit demo"}
          destructive
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            const kind = confirm;
            setConfirm(null);
            if (kind === "reset") reset();
            else if (kind === "tour") tour.start();
            else exit();
          }}
        >
          <p>
            {confirm === "tour" ? "The demo data is reset first, " : "Your "}{entries.length} cleaning {entries.length === 1 ? "step" : "steps"} and any column rules will be cleared. Demo data is never saved.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
