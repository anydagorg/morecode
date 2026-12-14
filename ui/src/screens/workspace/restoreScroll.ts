/** What the reader does that says the box is now where they want it. */
const TAKEN_OVER = ["wheel", "pointerdown", "keydown", "touchstart"] as const;

/**
 * Scrolls `box` to `top`. While what is in it is still on its way (the submissions, a picture) there
 * is not yet room for that, so it is tried again as the content arrives, until it fits or the reader
 * moves it. Returns what stops the trying.
 */
export function restoreScroll(box: Element, top: number): () => void {
  box.scrollTop = top;
  if (box.scrollTop >= top - 1) return () => {};
  const retry = () => {
    box.scrollTop = top;
    if (box.scrollTop >= top - 1) stop();
  };
  const observer = new MutationObserver(retry);
  observer.observe(box, { childList: true, subtree: true });
  // A picture's size is known when it has loaded, which changes nothing in the tree.
  box.addEventListener("load", retry, true);
  const stop = () => {
    observer.disconnect();
    box.removeEventListener("load", retry, true);
    for (const type of TAKEN_OVER) box.removeEventListener(type, stop);
  };
  for (const type of TAKEN_OVER) box.addEventListener(type, stop, { passive: true });
  return stop;
}
