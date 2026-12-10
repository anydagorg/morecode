/**
 * What covers the window while there is no server to talk to. It cannot come from the server, so
 * it is made here, with the system's colours.
 */

/** Following this link asks for another try; the main process catches it. */
export const RETRY_URL = "morecode://app/retry";

export interface Status {
  readonly title: string;
  readonly message: string;
  readonly retry: boolean;
}

const escapes: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (char) => escapes[char] ?? char);

export function statusPage({ title, message, retry }: Status): string {
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>MoreCode</title><style>
:root { color-scheme: light dark; font: 15px/1.5 Inter, system-ui, sans-serif; }
body { margin: 0; min-height: 100vh; display: grid; place-content: center; justify-items: center;
  gap: 12px; padding: 24px; box-sizing: border-box; background: Canvas; color: CanvasText;
  text-align: center; }
h1 { margin: 0; font-size: 20px; }
p { margin: 0; max-width: 70ch; white-space: pre-wrap; overflow-wrap: anywhere; }
a { padding: 6px 16px; border: 1px solid; border-radius: 6px; color: inherit;
  text-decoration: none; }
</style></head><body role="${retry ? "alert" : "status"}">
<h1>${escapeHtml(title)}</h1>
<p>${escapeHtml(message)}</p>
${retry ? `<a href="${RETRY_URL}">Try again</a>` : ""}
</body></html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}
