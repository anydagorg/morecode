/*
 * A pack's Markdown. Raw HTML in it is not rendered. Nothing is fetched: an image shows when it is
 * in the text itself (`data:`) or is one of the pack's, which come with the text as `images`. A
 * `wiki:` link opens that page in the app, and a web link opens outside it. An image of a wiki page
 * that is one of its `visuals` is drawn where it stands. With `wikiHidden` a `wiki:` link, whose words
 * name a topic, is replaced by a note. A paragraph that starts with "**Key idea.**" is a callout, with
 * a lightbulb, and a quote that starts with a paragraph of "**More detail.**" alone is folded.
 * A formula is TeX between two pairs of dollar signs: in a line of text it stays in the line, and
 * with the pairs on lines of their own it is a block. One dollar sign is a dollar sign.
 */
import { Lightbulb } from "lucide-react";
import { Children, isValidElement, memo, useMemo } from "react";
import ReactMarkdown, {
  type Components,
  defaultUrlTransform,
  type ExtraProps,
  type Options,
} from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import type { Schemas } from "../../api/client";
import { WIKI_SCHEME, wikiTarget } from "../wiki/links";
import { Visual } from "../wiki/visual/Visual";
import { WikiLink } from "../wiki/WikiLink";
import { Formula } from "./Formula";
import "./markdown.css";

const outside = (url: string) => /^(https?|mailto):/i.test(url);

type Images = Readonly<Record<string, string>>;
type Visuals = Readonly<Record<string, Schemas["PageVisual"]>>;

const none = {};

/** Two dollar signs, never one: a price or a string with a `$` in it is not a formula. */
export const REMARK_PLUGINS: NonNullable<Options["remarkPlugins"]> = [
  remarkGfm,
  [remarkMath, { singleDollarTextMath: false }],
];

/** The words a paragraph starts with in bold that make it a callout. */
export const KEY_IDEA = "Key idea.";

/** The first line of a quote, in bold, that makes it a fold. */
export const MORE_DETAIL = "More detail.";

type Node = NonNullable<ExtraProps["node"]>["children"][number];

const textOf = (node: Node): string =>
  node.type === "text"
    ? node.value
    : node.type === "element"
      ? node.children.map(textOf).join("")
      : "";

/** The paragraph starts with "**Key idea.**". */
function isKeyIdea(paragraph: ExtraProps["node"]) {
  const [first] = paragraph?.children ?? [];
  return (
    first?.type === "element" && first.tagName === "strong" && textOf(first).trim() === KEY_IDEA
  );
}

/** The quote starts with "**More detail.**" on a line of its own. */
function isMoreDetail(quote: ExtraProps["node"]) {
  const first = quote?.children.find((child) => child.type === "element");
  const [words, ...others] = first?.type === "element" ? first.children : [];
  return (
    first?.type === "element" &&
    first.tagName === "p" &&
    others.length === 0 &&
    words?.type === "element" &&
    words.tagName === "strong" &&
    textOf(words).trim() === MORE_DETAIL
  );
}

const isMath = (node: Node | undefined, kind: "math-inline" | "math-display") => {
  const classes = node?.type === "element" ? node.properties.className : undefined;
  return Array.isArray(classes) && classes.includes("language-math") && classes.includes(kind);
};

/** The image that is all there is in a paragraph. */
function onlyImage(paragraph: ExtraProps["node"]) {
  const [image, ...others] = paragraph?.children ?? [];
  return image?.type === "element" && image.tagName === "img" && others.length === 0
    ? image.properties
    : null;
}

const componentsFor = (images: Images, visuals: Visuals, wikiHidden: boolean): Components => ({
  code: ({ node, children, className }) =>
    isMath(node, "math-inline") ? (
      <Formula source={String(children)} display={false} />
    ) : (
      <code className={className}>{children}</code>
    ),
  pre: ({ node, children }) => {
    const [code] = node?.children ?? [];
    return isMath(code, "math-display") ? (
      <Formula source={textOf(code as Node)} display />
    ) : (
      <pre>{children}</pre>
    );
  },
  p: ({ node, children }) => {
    const image = onlyImage(node);
    const path = String(image?.src);
    const visual = Object.hasOwn(visuals, path) ? visuals[path] : undefined;
    if (visual) return <Visual key={path} label={String(image?.alt ?? "")} of={visual} />;
    return isKeyIdea(node) ? (
      <div className="mc-key-idea">
        <Lightbulb aria-hidden="true" />
        <p>{children}</p>
      </div>
    ) : (
      <p>{children}</p>
    );
  },
  blockquote: ({ node, children }) => {
    if (!isMoreDetail(node)) return <blockquote>{children}</blockquote>;
    // Its first line is the summary, which the arrow beside it makes clear without the full stop.
    const at = Children.toArray(children).findIndex((child) => isValidElement(child));
    return (
      <details className="mc-more">
        <summary>{MORE_DETAIL.slice(0, -1)}</summary>
        <div>{Children.toArray(children).slice(at + 1)}</div>
      </details>
    );
  },
  a: ({ href, children }) => {
    const page = href ? wikiTarget(href) : null;
    if (page && wikiHidden) return <span className="mc-ws-missing">[topic hidden]</span>;
    if (page)
      return (
        <WikiLink slug={page.slug} hash={page.hash}>
          {children}
        </WikiLink>
      );
    return href && outside(href) ? (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    ) : (
      // The app's routes are in the hash, so any other link would lead to no screen.
      <span>{children}</span>
    );
  },
  img: ({ src, alt, title }) => {
    const url = typeof src === "string" && Object.hasOwn(images, src) ? images[src] : src;
    if (typeof url === "string" && url.startsWith("data:image/")) {
      return <img src={url} alt={alt ?? ""} title={title} />;
    }
    const label = alt || "Image";
    if (typeof src === "string" && Object.hasOwn(visuals, src)) {
      return <span className="mc-ws-missing">[{label}: it must be a paragraph of its own]</span>;
    }
    return typeof url === "string" && outside(url) ? (
      <a href={url} target="_blank" rel="noopener noreferrer">
        {label} (online)
      </a>
    ) : (
      <span className="mc-ws-missing">[{label}]</span>
    );
  },
});

/** `defaultUrlTransform` empties every scheme it does not know, these two included. */
const urls = (url: string, key: string) =>
  (key === "src" && url.startsWith("data:image/")) ||
  (key === "href" && url.startsWith(WIKI_SCHEME))
    ? url
    : defaultUrlTransform(url);

export const Markdown = memo(function Markdown({
  text,
  images = none,
  visuals = none,
  wikiHidden = false,
}: {
  text: string;
  images?: Images;
  visuals?: Visuals;
  wikiHidden?: boolean;
}) {
  const components = useMemo(
    () => componentsFor(images, visuals, wikiHidden),
    [images, visuals, wikiHidden],
  );
  return (
    <div className="mc-md">
      <ReactMarkdown remarkPlugins={REMARK_PLUGINS} components={components} urlTransform={urls}>
        {text}
      </ReactMarkdown>
    </div>
  );
});
