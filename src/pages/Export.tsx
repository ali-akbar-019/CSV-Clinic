import { Link } from "react-router-dom";
import { EmptyState } from "../components/EmptyState";
import { PageShell } from "../components/PageShell";
import { useWorkspace } from "../state/workspace";

export function Export() {
  const { dataset } = useWorkspace();
  return (
    <PageShell title="Export" subtitle="Validate the cleaned data and save it as CSV, a recipe or a script.">
      {!dataset ? (
        <EmptyState
          title="No dataset imported"
          message="Import a CSV or open the demo before exporting."
          action={<Link className="btn primary" to="/">Go to Home</Link>}
        />
      ) : (
        <EmptyState title="Export coming soon" message="Validation and export are built in a later step." />
      )}
    </PageShell>
  );
}
