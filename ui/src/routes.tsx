import { FileQuestion } from "lucide-react";
import { type RouteObject, useRouteError } from "react-router";

import { Practice } from "./screens/Practice";
import {
  PracticeRedirect,
  ProblemRedirect,
  RoadmapRedirect,
  TodayRedirect,
} from "./screens/practice/redirects";
import { Review } from "./screens/Review";
import { Today } from "./screens/Today";
import { Wiki } from "./screens/Wiki";
import { Workspace } from "./screens/Workspace";
import { SettingsAddress } from "./shell/SettingsDialog";
import { Shell } from "./shell/Shell";
import { StartPlace } from "./shell/StartPlace";
import { EmptyState, ErrorState } from "./shell/states";

/** For an error in the shell itself; a screen's error is caught inside it, beside the sidebar. */
function ShellError() {
  const error = useRouteError();
  return <ErrorState error={error instanceof Error ? error : new Error(String(error))} />;
}

/** The addresses are in `addresses.ts`; docs/architecture/ui.md, "Addresses", has the table. */
export const routes: RouteObject[] = [
  {
    path: "/",
    element: <Shell />,
    errorElement: <ShellError />,
    children: [
      { index: true, element: <StartPlace /> },
      { path: "today", element: <Today /> },
      { path: "review", element: <Review /> },
      { path: "problems", element: <Practice /> },
      { path: "problems/:slug", element: <Workspace /> },
      { path: "learn", element: <Wiki /> },
      { path: "wiki/:slug?", element: <Wiki /> },
      { path: "settings", element: <SettingsAddress /> },
      // The addresses of earlier versions: each goes to its place now.
      { path: "home", element: <TodayRedirect /> },
      { path: "progress", element: <TodayRedirect /> },
      { path: "practice", element: <PracticeRedirect /> },
      { path: "practice/:slug", element: <ProblemRedirect /> },
      { path: "roadmap/:id?", element: <RoadmapRedirect /> },
      { path: "workspace/:slug?", element: <ProblemRedirect /> },
      { path: "*", element: <EmptyState icon={FileQuestion} title="No such screen" /> },
    ],
  },
];
