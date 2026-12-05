import { Link } from "react-router-dom";
import { EmptyState } from "../components/EmptyState";
import { PageShell } from "../components/PageShell";
import { useWorkspace } from "../state/workspace";

export function DataProfile() {
  const { dataset } = useWorkspace();
  return (
    <PageShell title="Data Profile" subtitle="See the type, missing values and spread of every column.">
      {!dataset ? (
        <EmptyState
          title="No dataset imported"
          message="Import a CSV or open the demo to see its profile."
          action={<Link className="btn primary" to="/">Go to Home</Link>}
        />
      ) : (
        <EmptyState title="Profile coming soon" message="Column profiling is built in a later step." />
      )}
    </PageShell>
  );
}
