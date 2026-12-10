/*
 * A pack's Markdown. Raw HTML in it is not rendered. Nothing is fetched: an image shows when it is
 * in the text itself (`data:`), and a link elsewhere opens outside the app.
 */
import { memo } from "react";
import ReactMarkdown, { type Components, defaultUrlTransform } from "react-markdown";
import remarkGfm from "remark-gfm";

const outside = (url: string) => /^(https?|mailto):/i.test(url);

const components: Components = {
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
    if (typeof src === "string" && src.startsWith("data:image/")) {
      return <img src={src} alt={alt ?? ""} title={title} />;
    }
    const label = alt || "Image";
    return typeof src === "string" && outside(src) ? (
      <a href={src} target="_blank" rel="noopener noreferrer">
        {label} (online)
      </a>
    ) : (
      <span className="mc-ws-missing">[{label}]</span>
    );
  },
};

const urls = (url: string, key: string) =>
  key === "src" && url.startsWith("data:image/") ? url : defaultUrlTransform(url);

export const Markdown = memo(function Markdown({ text }: { text: string }) {
  return (
    <div className="mc-md">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components} urlTransform={urls}>
        {text}
      </ReactMarkdown>
    </div>
  );
});
