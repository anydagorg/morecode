"""Three ways for a phone to get new comments: ask again, one open answer, or a two-way connection."""

from visuals import at, column, scene, still

VIEWERS, EVERY = 4_000_000, 2
assert VIEWERS / EVERY == 2_000_000
between = 20_000 / 1_500  # seconds between two comments of a small video
assert round(between) == 13 and round(1 - EVERY / between, 2) == 0.85 and round(6 / 7, 2) == 0.86


def way(title, note, talk, badge=None, **marks):
    """`talk` is what is said, from the top: the words, and whether the phone says them."""
    s = scene(wide=(240, 250))
    s.part("phone", "block", at(40, 104, size=(76, 200)), name="Theo")
    s.part("server", "block", at(200, 104, size=(76, 200), badge=(-80, 124)), name="Live")
    for i, (words, up) in enumerate(talk):
        y = 36 + i * 46
        ends = [(82, y), (158, y)]
        s.wire(f"w{i}", *(("phone", "server") if up else ("server", "phone")), label=words, points=ends if up else ends[::-1])
    return column(
        s.draw(values={"phone": "phone", "server": "server"}, badges={"server": badge} if badge else None, **marks), title=title, note=note
    )


still(
    "Viewers mostly listen, so one direction is enough.",
    way(
        "Ask every 2 seconds", "2M requests a second from 4M viewers. In Rye at six, 6 in 7 bring nothing.",
        [("new?", True), ("no", False), ("new?", True), ("90", False)], ("mostly empty", "bad"), bad="w1",
    ),
    way(
        "Server-sent events", "One request, and its answer never ends. Plain HTTP, and it reconnects by itself.",
        [("open", True), ("89", False), ("90", False), ("91", False)], ("our pick", "done"), now=["w1", "w2", "w3"],
    ),
    way(
        "WebSocket", "Both sides may talk at any time. You write the reconnecting yourself.",
        [("upgrade", True), ("89", False), ("hello", True), ("90", False)], "if both talk",
    ),
)
