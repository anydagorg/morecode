import { Code } from "lucide-react";
import { Link, useParams } from "react-router";
import { EmptyState } from "../shell/states";

export function Workspace() {
  const { slug } = useParams();
  return (
    <EmptyState icon={Code} title="Workspace">
      {slug ? (
        <p>
          The workspace for <code>{slug}</code> is not built yet.
        </p>
      ) : (
        <p>
          Pick a problem from <Link to="/problems">Problems</Link> to work on it.
        </p>
      )}
    </EmptyState>
  );
}
