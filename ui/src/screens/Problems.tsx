import { List } from "lucide-react";
import { EmptyState } from "../shell/states";

export function Problems() {
  return (
    <EmptyState icon={List} title="Problems">
      <p>The problem list is not built yet.</p>
    </EmptyState>
  );
}
