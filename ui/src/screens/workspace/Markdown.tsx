/*
 * A pack's Markdown. Raw HTML in it is not rendered. Nothing is fetched: an image shows when it is
 * in the text itself (`data:`) or is one of the pack's, which come with the text as `images`. A
 * `wiki:` link opens that page in the app, and a web link opens outside it. An image of a wiki page
 * that is one of its `visuals` is drawn where it stands. With `wikiHidden` a `wiki:` link, whose words
 * name a topic, is replaced by a note.
 */
import { memo, useMemo } from "react";
import ReactMarkdown, {
  type Components,
  defaultUrlTransform,
  type ExtraProps,
} from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Schemas } from "../../api/client";
import { WIKI_SCHEME, wikiTarget } from "../wiki/links";
import { Visual } from "../wiki/visual/Visual";
import { WikiLink } from "../wiki/WikiLink";

const outside = (url: string) => /^(https?|mailto):/i.test(url);

type Images = Readonly<Record<string, string>>;
type Visuals = Readonly<Record<string, Schemas["PageVisual"]>>;

const none = {};

/** The image that is all there is in a paragraph. */
function onlyImage(paragraph: ExtraProps["node"]) {
  const [image, ...others] = paragraph?.children ?? [];
  return image?.type === "element" && image.tagName === "img" && others.length === 0
    ? image.properties
    : null;
}

const componentsFor = (images: Images, visuals: Visuals, wikiHidden: boolean): Components => ({
  p: ({ node, children }) => {
    const image = onlyImage(node);
    const path = String(image?.src);
    const visual = Object.hasOwn(visuals, path) ? visuals[path] : undefined;
    return visual ? (
      <Visual key={path} label={String(image?.alt ?? "")} of={visual} />
    ) : (
      <p>{children}</p>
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
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components} urlTransform={urls}>
        {text}
      </ReactMarkdown>
    </div>
  );
});
