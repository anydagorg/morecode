import { render } from "@testing-library/react";
import { expect, test } from "vitest";
import { hasTopicIcon, TopicIcon } from "./TopicIcon";

function drawing(topic: string): string {
  const { container } = render(<TopicIcon topic={topic} />);
  return container.querySelector("svg")?.innerHTML ?? "";
}

test("a topic with no drawing gets the open frame", () => {
  const frame = drawing("A user's own topic");
  expect(frame).toBe(drawing("Another pack's topic"));
  expect(frame).not.toBe(drawing("Trees"));
  expect(hasTopicIcon("A user's own topic")).toBe(false);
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
