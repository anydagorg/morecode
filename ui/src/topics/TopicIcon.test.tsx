import { render } from "@testing-library/react";
import { expect, test } from "vitest";
import { hasTopicIcon, TopicIcon } from "./TopicIcon";

function drawing(topic: string): string {
  const { container } = render(<TopicIcon topic={topic} />);
  return container.querySelector("svg")?.innerHTML ?? "";
}

test("a topic with no drawing renders nothing: no fallback stands in for it", () => {
  for (const topic of ["A user's own topic", "Foundations", ""]) {
    const { container, unmount } = render(<TopicIcon topic={topic} />);
    expect(container.innerHTML).toBe("");
    expect(hasTopicIcon(topic)).toBe(false);
    unmount();
  }
  expect(drawing("Trees")).not.toBe("");
  expect(hasTopicIcon("Trees")).toBe(true);
});

test("the drawing is decoration: hidden from a screen reader, with no label", () => {
  const { container } = render(<TopicIcon topic="Trees" />);
  const svg = container.querySelector("svg");
  expect(svg?.getAttribute("aria-hidden")).toBe("true");
  expect(svg?.querySelector("title")).toBeNull();
  expect(svg?.getAttribute("aria-label")).toBeNull();
  expect(svg?.getAttribute("width")).toBe("24");
  expect(svg?.getAttribute("viewBox")).toBe("0 0 24 24");
});
