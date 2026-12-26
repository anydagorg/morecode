"""301 against 302: who sees the second click."""

from visuals import at, column, scene, still


def redirect(title, note, asks, opens, **marks):
    s = scene(wide=(310, 236))
    s.part("phone", "phone", (40, 104), name="Omar")
    s.part("snip", "server", at(226, 46, 0.86), name="snip.example")
    s.part("museum", "browser", at(226, 176, 0.86), name="museum.example")
    s.wire("ask", "phone", "snip", label=asks, points=[(66, 92), (100, 92), (100, 46), (194, 46)], label_at=(100, 34))
    s.wire("open", "phone", "museum", label=opens, points=[(66, 116), (100, 116), (100, 176), (188, 176)], label_at=(108, 194))
    return column(s.draw(**marks), title=title, note=note)


still(
    "Both send people to the museum. They differ in who sees the second click.",
    redirect(
        "301: moved for good", "The browser may remember it and skip us, so we can't count, change or end it.",
        "1st click", "2nd click", open="ask", now="open",
    ),
    redirect(
        "302: found, for now", "The browser asks us every time, so each click is counted and the link can end.",
        "each click", "then this", now="ask",
    ),
)
