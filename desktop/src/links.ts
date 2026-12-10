/** Which addresses are the app's own, and which belong in the browser. */

export const APP_URL = "morecode://app/";

function parse(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

/** The one origin the window shows. */
export function isApp(url: string): boolean {
  const parsed = parse(url);
  return parsed?.protocol === "morecode:" && parsed.host === "app";
}

/** What may be handed to the system's browser; never a file or another program's scheme. */
export function isExternal(url: string): boolean {
  return ["http:", "https:", "mailto:"].includes(parse(url)?.protocol ?? "");
}
