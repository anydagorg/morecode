/*
 * A pack's Markdown. Raw HTML in it is not rendered. Nothing is fetched: an image shows when it is
 * in the text itself (`data:`) or is one of the pack's, which come with the problem as `images`, and
 * a link elsewhere opens outside the app.
 */
import { memo, useMemo } from "react";
import ReactMarkdown, { type Components, defaultUrlTransform } from "react-markdown";
import remarkGfm from "remark-gfm";

const outside = (url: string) => /^(https?|mailto):/i.test(url);

type Images = Readonly<Record<string, string>>;

const none: Images = {};

const componentsFor = (images: Images): Components => ({
  a: ({ href, children }) =>
    href && outside(href) ? (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    ) : (
      // The app's routes are in the hash, so a link inside the text would leave the problem.
      <span>{children}</span>
    ),
  img: ({ src, alt, title }) => {
    const url = typeof src === "string" && Object.hasOwn(images, src) ? images[src] : src;
    if (typeof url === "string" && url.startsWith("data:image/")) {
      return <img src={url} alt={alt ?? ""} title={title} />;
    }
    const label = alt || "Image";
    return typeof url === "string" && outside(url) ? (
      <a href={url} target="_blank" rel="noopener noreferrer">
        {label} (online)
      </a>
    ) : (
      <span className="mc-ws-missing">[{label}]</span>
    );
  },
});

const urls = (url: string, key: string) =>
  key === "src" && url.startsWith("data:image/") ? url : defaultUrlTransform(url);

export const Markdown = memo(function Markdown({
  text,
  images = none,
}: {
  text: string;
  images?: Images;
}) {
  const components = useMemo(() => componentsFor(images), [images]);
  return (
    <div className="mc-md">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components} urlTransform={urls}>
        {text}
      </ReactMarkdown>
    </div>
  );
});
