import type { ReactNode } from "react";

/** A comment, a string (left as it is, so that a word in it is not a keyword) or a keyword. */
const TOKEN =
  /(#.*)|("[^"]*"|'[^']*')|\b(and|as|assert|break|class|continue|def|elif|else|except|False|finally|for|from|global|if|import|in|is|lambda|None|nonlocal|not|or|pass|raise|return|True|try|while|with|yield)\b/g;

/** One line of Python with its keywords and comments marked: a page need not load the editor. */
export function highlight(line: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let from = 0;
  for (const match of line.matchAll(TOKEN)) {
    const [text, comment, , keyword] = match;
    if (!comment && !keyword) continue;
    parts.push(line.slice(from, match.index));
    parts.push(
      <span key={match.index} className={comment ? "mc-code-comment" : "mc-code-keyword"}>
        {text}
      </span>,
    );
    from = match.index + text.length;
  }
  parts.push(line.slice(from));
  return parts;
}
