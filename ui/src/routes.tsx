import { FileQuestion } from "lucide-react";
import { type RouteObject, useRouteError } from "react-router";
import { SYSTEM_DESIGN } from "./addresses";
import { Cards } from "./screens/Cards";
import { Learn } from "./screens/Learn";
import { Lesson } from "./screens/Lesson";
import { RoadmapRedirect, WikiRedirect } from "./screens/learn/redirects";
import { Problems } from "./screens/Problems";
import { ProblemRedirect, TodayRedirect } from "./screens/practice/redirects";
import { QuizScreen } from "./screens/Quiz";
import { Review } from "./screens/Review";
import { Settings } from "./screens/Settings";
import { Study } from "./screens/Study";
import { Today } from "./screens/Today";
import { Workspace } from "./screens/Workspace";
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
      { path: "problems", element: <Problems /> },
      { path: "problems/:slug", element: <Workspace /> },
      { path: "learn", element: <Learn /> },
      { path: "learn/:topic/:part?", element: <Lesson /> },
      // System design's section: the same screens, fed its subject's path (S5).
      { path: "sd/learn", element: <Learn subject={SYSTEM_DESIGN} /> },
      { path: "sd/learn/:topic/:part?", element: <Lesson subject={SYSTEM_DESIGN} /> },
      { path: "cards", element: <Cards /> },
      // A card session and a quiz are full screen, with a bar of their own, as a problem is (S10).
      { path: "study/:subject", element: <Study /> },
      { path: "study/:subject/:topic", element: <Study /> },
      { path: "quiz/:slug", element: <QuizScreen /> },
      { path: "settings", element: <Settings /> },
      // The addresses of 0.4.0: each goes to its place now.
      { path: "progress", element: <TodayRedirect /> },
      { path: "roadmap/:id?", element: <RoadmapRedirect /> },
      { path: "wiki/:slug?", element: <WikiRedirect /> },
      { path: "workspace/:slug?", element: <ProblemRedirect /> },
      { path: "*", element: <EmptyState icon={FileQuestion} title="No such screen" /> },
    ],
  },
];
