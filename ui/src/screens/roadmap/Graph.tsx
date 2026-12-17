import { useEffect, useMemo, useRef } from "react";
import { Link, useSearchParams } from "react-router";
import type { Schemas } from "../../api/client";
import { TopicIcon } from "../../topics/TopicIcon";
import { layout, NODE, nodeParts, pathData, wrapName } from "./layout";

type Roadmap = Schemas["Roadmap"];
type Topic = Schemas["RoadmapTopic"];

/** What a node is called, for a screen reader. */
const topicLabel = ({ name, solved, total }: Topic) => `${name}, ${solved} of ${total} solved`;

/**
 * The topics, drawn from the server's layers and positions. Each node is a link that selects its
 * topic, so Tab and Enter work as everywhere, and Back from the workspace keeps the selection.
 */
export function Graph({ roadmap, selected }: { roadmap: Roadmap; selected: string | undefined }) {
  const { width, height, boxes, lines } = useMemo(
    () => layout(roadmap.topics, roadmap.edges),
    [roadmap],
  );
  const svg = useRef<SVGSVGElement>(null);

  // Coming back to a topic low in the graph, it is brought into view.
  useEffect(() => {
    svg.current
      ?.querySelector("[aria-current]")
      ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, []);

  return (
    <svg
      ref={svg}
      className="mc-graph"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-label={roadmap.title}
    >
      {lines.map(({ from, to, curves }) => (
        <path
          key={`${from}\n${to}`}
          className="mc-edge"
          data-from={from}
          data-to={to}
          d={pathData(curves)}
        />
      ))}
      {roadmap.topics.map((topic) => {
        const box = boxes.get(topic.name);
        return box && <Node key={topic.name} topic={topic} {...box} selected={selected} />;
      })}
    </svg>
  );
}

function Node({
  topic,
  x,
  y,
  selected,
}: {
  topic: Topic;
  x: number;
  y: number;
  selected: string | undefined;
}) {
  const name = wrapName(topic.name);
  // The view, the set and the filters stay as they are: only the topic changes.
  const [params] = useSearchParams();
  const search = new URLSearchParams(params);
  search.set("topic", topic.name);
  const parts = nodeParts({ x, y }, name.length);
  return (
    <Link
      to={{ search: `?${search}` }}
      replace
      className={topic.done ? "mc-node mc-node-done" : "mc-node"}
      aria-label={topicLabel(topic)}
      aria-current={topic.name === selected ? "true" : undefined}
    >
      <title>{topic.name}</title>
      <rect className="mc-node-box" x={x} y={y} width={NODE.width} height={NODE.height} rx={9} />
      <TopicIcon
        topic={topic.name}
        size={parts.icon.size}
        x={parts.icon.x}
        y={parts.icon.y}
        className="mc-node-icon"
      />
      <text>
        {parts.lines.map((line, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the lines of one name keep their places.
          <tspan key={i} x={line.x} y={line.y}>
            {name[i]}
          </tspan>
        ))}
      </text>
      <rect
        className="mc-node-track"
        x={parts.bar.x}
        y={parts.bar.y}
        width={parts.bar.width}
        height={parts.bar.height}
        rx={parts.bar.height / 2}
      />
      <rect
        className="mc-node-fill"
        x={parts.bar.x}
        y={parts.bar.y}
        width={topic.total > 0 ? (parts.bar.width * topic.solved) / topic.total : 0}
        height={parts.bar.height}
        rx={parts.bar.height / 2}
      />
    </Link>
  );
}
