import type { ComponentProps } from "react";
import { RouterProvider } from "react-router/dom";
import type { Api } from "./api/client";
import { ApiProvider } from "./api/context";
import { ErrorBoundary } from "./shell/ErrorBoundary";
import { ThemeProvider } from "./theme/ThemeProvider";

type Router = ComponentProps<typeof RouterProvider>["router"];

export function App({ api, router }: { api: Api; router: Router }) {
  return (
    <ErrorBoundary>
      <ApiProvider api={api}>
        <ThemeProvider>
          <RouterProvider router={router} />
        </ThemeProvider>
      </ApiProvider>
    </ErrorBoundary>
  );
}
