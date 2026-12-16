import { FileQuestion } from "lucide-react";
import { Navigate, type RouteObject, useParams, useRouteError } from "react-router";
import { Home } from "./screens/Home";
import { Problems } from "./screens/Problems";
import { Progress } from "./screens/Progress";
import { problemPath } from "./screens/problems/ProblemTable";
import { Roadmap } from "./screens/Roadmap";
import { Wiki } from "./screens/Wiki";
import { Workspace } from "./screens/Workspace";
import { SettingsAddress } from "./shell/SettingsDialog";
import { Shell } from "./shell/Shell";
import { StartPlace } from "./shell/StartPlace";
import { EmptyState, ErrorState } from "./shell/states";

/** For an error in the shell itself; a screen's error is caught inside it, under the top bar. */
function ShellError() {
  const error = useRouteError();
  return <ErrorState error={error instanceof Error ? error : new Error(String(error))} />;
}

/** The old address of a problem, and of the empty screen: both go where they are now. */
function WorkspaceRedirect() {
  const { slug } = useParams();
  return <Navigate to={slug ? problemPath(slug) : "/problems"} replace />;
}

export const routes: RouteObject[] = [
  {
    path: "/",
    element: <Shell />,
    errorElement: <ShellError />,
    children: [
      { index: true, element: <StartPlace /> },
      { path: "home", element: <Home /> },
      { path: "problems", element: <Problems /> },
      { path: "problems/:slug", element: <Workspace /> },
      { path: "roadmap/:id?", element: <Roadmap /> },
      { path: "progress", element: <Progress /> },
      { path: "workspace/:slug?", element: <WorkspaceRedirect /> },
      { path: "wiki/:slug?", element: <Wiki /> },
      { path: "settings", element: <SettingsAddress /> },
      { path: "*", element: <EmptyState icon={FileQuestion} title="No such screen" /> },
    ],
  },
];
