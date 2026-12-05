import { Link } from "react-router-dom";
import { EmptyState } from "../components/EmptyState";
import { PageShell } from "../components/PageShell";
import { useWorkspace } from "../state/workspace";

export function History() {
  const { dataset } = useWorkspace();
  return (
    <PageShell title="History" subtitle="Review, undo and redo every cleaning operation.">
      {!dataset ? (
        <EmptyState
          title="No dataset imported"
          message="Import a CSV or open the demo to start a cleaning history."
          action={<Link className="btn primary" to="/">Go to Home</Link>}
        />
      ) : (
        <EmptyState title="No cleaning operations yet" message="Applied operations will appear here. Open Cleaning Studio to start." />
      )}
    </PageShell>
  );
}
