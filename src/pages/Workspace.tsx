import { Link } from "react-router-dom";
import { EmptyState } from "../components/EmptyState";
import { PageShell } from "../components/PageShell";
import { useWorkspace } from "../state/workspace";

export function Workspace() {
  const { dataset } = useWorkspace();
  return (
    <PageShell title="Workspace" subtitle="Browse the rows and columns of the current dataset.">
      {!dataset ? (
        <EmptyState
          title="No dataset imported"
          message="Import a CSV or open the demo to see your data here."
          action={<Link className="btn primary" to="/">Go to Home</Link>}
        />
      ) : (
        <EmptyState title="Table coming soon" message="The data table is built in the next step." />
      )}
    </PageShell>
  );
}
