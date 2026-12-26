/*
 * A formula of a page, a card or a question: the TeX between two pairs of dollar signs, set as
 * MathML by Temml. Nothing is fetched. The browser draws MathML itself, in STIX Two Math, which the
 * app carries: a machine without a maths font shows empty boxes for the italic letters otherwise.
 * The formula takes the text's colour and size.
 */

import { useMemo } from "react";
import temml from "temml";
import "@fontsource/stix-two-math";
import "temml/dist/Temml-Local.css";
import "./formula.css";

/** The formula as MathML, or `null` when it cannot be set. */
export function setFormula(source: string, display: boolean): string | null {
  try {
    // A formula that fails is shown as it was written, not in the red of Temml's own error.
    return temml.renderToString(source, { displayMode: display, throwOnError: true });
  } catch {
    return null;
  }
}

export function Formula({ source, display }: { source: string; display: boolean }) {
  const mathml = useMemo(() => setFormula(source, display), [source, display]);
  const Tag = display ? "div" : "span";
  if (mathml === null) {
    return (
      <Tag className="mc-math-error" data-display={display || undefined}>
        <code>{source}</code>
      </Tag>
    );
  }
  return (
    <Tag
      className={display ? "mc-math mc-math-display" : "mc-math"}
      // Temml writes the MathML itself, with `trust` off: no link, no raw HTML, no script.
      // biome-ignore lint/security/noDangerouslySetInnerHtml: see above
      dangerouslySetInnerHTML={{ __html: mathml }}
    />
  );
}
