import { useEffect, useMemo, useRef } from "react";
import { Link } from "react-router";
import type { Schemas } from "../../api/client";
import { layout, NODE, pathData, wrapName } from "./layout";

type Roadmap = Schemas["Roadmap"];
type Topic = Schemas["RoadmapTopic"];

const BAR = { inset: 12, height: 5, bottom: 8 };
/** The height of the name's lines, centred above the bar. */
const LINE = 14;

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
  const middle = x + NODE.width / 2;
  const track = NODE.width - 2 * BAR.inset;
  const bar = y + NODE.height - BAR.bottom - BAR.height;
  // The first line's middle, with the lines centred in what is above the bar.
  const first = (y + bar) / 2 - ((name.length - 1) * LINE) / 2;
  return (
    <Link
      to={{ search: `?${new URLSearchParams({ topic: topic.name })}` }}
      replace
      className={topic.done ? "mc-node mc-node-done" : "mc-node"}
      aria-label={topicLabel(topic)}
      aria-current={topic.name === selected ? "true" : undefined}
    >
      <title>{topic.name}</title>
      <rect className="mc-node-box" x={x} y={y} width={NODE.width} height={NODE.height} rx={9} />
      <text>
        {name.map((line, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the lines of one name keep their places.
          <tspan key={i} x={middle} y={first + i * LINE}>
            {line}
          </tspan>
        ))}
      </text>
      <rect
        className="mc-node-track"
        x={x + BAR.inset}
        y={bar}
        width={track}
        height={BAR.height}
        rx={BAR.height / 2}
      />
      <rect
        className="mc-node-fill"
        x={x + BAR.inset}
        y={bar}
        width={topic.total > 0 ? (track * topic.solved) / topic.total : 0}
        height={BAR.height}
        rx={BAR.height / 2}
      />
    </Link>
  );
}
