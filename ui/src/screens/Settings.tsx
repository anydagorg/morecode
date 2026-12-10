import { SlidersHorizontal } from "lucide-react";
import { EmptyState } from "../shell/states";

export function Settings() {
  return (
    <EmptyState icon={SlidersHorizontal} title="Settings">
      <p>The settings are not built yet.</p>
    </EmptyState>
  );
}
