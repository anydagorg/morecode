import { FileQuestion } from "lucide-react";
import { Navigate, type RouteObject, useRouteError } from "react-router";
import { Problems } from "./screens/Problems";
import { Roadmap } from "./screens/Roadmap";
import { Settings } from "./screens/Settings";
import { Wiki } from "./screens/Wiki";
import { Workspace } from "./screens/Workspace";
import { Shell } from "./shell/Shell";
import { EmptyState, ErrorState } from "./shell/states";

/** For an error in the shell itself; a screen's error is caught inside it, under the top bar. */
function ShellError() {
  const error = useRouteError();
  return <ErrorState error={error instanceof Error ? error : new Error(String(error))} />;
}

export const routes: RouteObject[] = [
  {
    path: "/",
    element: <Shell />,
    errorElement: <ShellError />,
    children: [
      { index: true, element: <Navigate to="/problems" replace /> },
      { path: "problems", element: <Problems /> },
      { path: "roadmap/:id?", element: <Roadmap /> },
      { path: "workspace/:slug?", element: <Workspace /> },
      { path: "wiki/:slug?", element: <Wiki /> },
      { path: "settings", element: <Settings /> },
      { path: "*", element: <EmptyState icon={FileQuestion} title="No such screen" /> },
    ],
  },
];
