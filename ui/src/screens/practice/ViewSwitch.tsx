import { List, Route as RouteIcon } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { practiceAddress, type View, withView } from "./address";

const VIEWS = [
  { view: "list", label: "List", Icon: List },
  { view: "roadmap", label: "Roadmap", Icon: RouteIcon },
] as const satisfies readonly { view: View; label: string; Icon: unknown }[];

/**
 * List | Roadmap, at the end of the filter row. Each is a link to the same address in the other
 * view, so the set, the search, the filters, the topic and the roadmap come along, and Back
 * returns to the view before.
 */
export function ViewSwitch({ view }: { view: View }) {
  const [params] = useSearchParams();
  return (
    <nav className="mc-view-switch" aria-label="View">
      {VIEWS.map(({ view: one, label, Icon }) => (
        <Link
          key={one}
          to={practiceAddress(withView(params, one))}
          aria-current={one === view ? "true" : undefined}
        >
          <Icon aria-hidden="true" />
          {label}
        </Link>
      ))}
    </nav>
  );
}
