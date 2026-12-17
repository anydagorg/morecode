import { FileQuestion } from "lucide-react";
import { type RouteObject, useRouteError } from "react-router";
import { Home } from "./screens/Home";
import { Practice } from "./screens/Practice";
import { Progress } from "./screens/Progress";
import { ProblemsRedirect, RoadmapRedirect } from "./screens/practice/redirects";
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

export const routes: RouteObject[] = [
  {
    path: "/",
    element: <Shell />,
    errorElement: <ShellError />,
    children: [
      { index: true, element: <StartPlace /> },
      { path: "home", element: <Home /> },
      { path: "practice", element: <Practice /> },
      { path: "practice/:slug", element: <Workspace /> },
      { path: "progress", element: <Progress /> },
      // The addresses of earlier versions: each goes to its place under Practice.
      { path: "problems/:slug?", element: <ProblemsRedirect /> },
      { path: "roadmap/:id?", element: <RoadmapRedirect /> },
      { path: "workspace/:slug?", element: <ProblemsRedirect /> },
      { path: "wiki/:slug?", element: <Wiki /> },
      { path: "settings", element: <SettingsAddress /> },
      { path: "*", element: <EmptyState icon={FileQuestion} title="No such screen" /> },
    ],
  },
];
