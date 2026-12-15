import { FileQuestion } from "lucide-react";
import { Navigate, type RouteObject, useLocation, useParams, useRouteError } from "react-router";
import { Learn } from "./screens/Learn";
import { lessonPath } from "./screens/learn/paths";
import { Problems } from "./screens/Problems";
import { Progress } from "./screens/Progress";
import { problemPath } from "./screens/problems/ProblemTable";
import { RoadmapRedirect } from "./screens/Roadmap";
import { Wiki } from "./screens/Wiki";
import { Workspace } from "./screens/Workspace";
import { SettingsAddress } from "./shell/SettingsDialog";
import { Shell } from "./shell/Shell";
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

/** The old Wiki: its home is Learn, and a page is the same page under Learn, at the same section. */
function WikiRedirect() {
  const { slug } = useParams();
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: slug ? lessonPath(slug) : "/learn", search, hash }} replace />;
}

export const routes: RouteObject[] = [
  {
    path: "/",
    element: <Shell />,
    errorElement: <ShellError />,
    children: [
      { index: true, element: <Navigate to="/problems" replace /> },
      { path: "problems", element: <Problems /> },
      { path: "problems/:slug", element: <Workspace /> },
      { path: "learn", element: <Learn /> },
      { path: "learn/:slug", element: <Wiki /> },
      { path: "roadmap/:id?", element: <RoadmapRedirect /> },
      { path: "progress", element: <Progress /> },
      { path: "workspace/:slug?", element: <WorkspaceRedirect /> },
      { path: "wiki/:slug?", element: <WikiRedirect /> },
      { path: "settings", element: <SettingsAddress /> },
      { path: "*", element: <EmptyState icon={FileQuestion} title="No such screen" /> },
    ],
  },
];
