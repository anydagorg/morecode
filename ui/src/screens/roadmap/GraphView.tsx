import { type ReactNode, useEffect, useRef } from "react";
import { useApi } from "../../api/context";
import { rememberRoadmap, roadmapPlace, roadmapScroll } from "./lastView";

/**
 * The graph's scrolling area. It reports the scroll to the roadmap's memory, and on opening goes
 * back to where the graph was left, when this is the same roadmap.
 */
export function GraphView({ id, children }: { id: string | undefined; children: ReactNode }) {
  const api = useApi();
  const box = useRef<HTMLDivElement>(null);
  // After the graph's own effect, which brings the selected topic into view: the position it was
  // left at wins. Only a roadmap's second visit has one.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the screen opens.
  useEffect(() => {
    const view = box.current;
    if (!view) return;
    const { scrollTop, scrollLeft } = roadmapScroll(api, id);
    if (scrollTop === 0 && scrollLeft === 0) return;
    view.scrollTop = scrollTop;
    view.scrollLeft = scrollLeft;
  }, []);
  return (
    <div
      ref={box}
      className="mc-graph-view"
      onScroll={({ currentTarget }) =>
        rememberRoadmap(api, {
          ...roadmapPlace(api),
          id,
          scrollTop: currentTarget.scrollTop,
          scrollLeft: currentTarget.scrollLeft,
        })
      }
    >
      {children}
    </div>
  );
}
