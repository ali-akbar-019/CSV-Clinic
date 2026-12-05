import { Link } from "react-router-dom";
import { EmptyState } from "../components/EmptyState";
import { PageShell } from "../components/PageShell";
import { useWorkspace } from "../state/workspace";

export function CleaningStudio() {
  const { dataset } = useWorkspace();
  return (
    <PageShell title="Cleaning Studio" subtitle="Find problems, preview each fix, then apply it.">
      {!dataset ? (
        <EmptyState
          title="No dataset imported"
          message="Import a CSV or open the demo to look for problems."
          action={<Link className="btn primary" to="/">Go to Home</Link>}
        />
      ) : (
        <EmptyState title="Studio coming soon" message="Issue detection is built in a later step." />
      )}
    </PageShell>
  );
}
