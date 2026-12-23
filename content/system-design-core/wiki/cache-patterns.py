"""Read-through, write-through and write-behind: what the cache does for the server."""

from visuals import at, column, scene, still


def pattern(title, first, second, note, later=False, returns=False):
    s = scene(wide=(220, 262))
    s.part("app", "server", at(72, 38, 0.86, beside=True), note="Server")
    s.part("cache", "cache", at(72, 132, 0.86, beside=True), note="Cache")
    s.part("db", "database", at(72, 228, 0.86, beside=True), note="Database")
    s.wire("one", "app", "cache", label=first, number=1, shift=(-6, -6), label_at=(114, 90))
    s.wire("two", "cache", "db", label=second, number=2, shift=(-6, -6), label_at=(114, 184))
    wires = ["one", "two"]
    if returns:
        s.wire("answer", "db", "cache", shift=(8, 8))
        wires.append("answer")
    marks = {"now": "one", "open": "two"} if later else {"now": wires}
    return column(s.draw(filled={"cache": 2}, **marks), title=title, note=note)


still(
    "In all three the server talks only to the cache.",
    pattern("Read-through", "read", "fetch a miss", "The cache fetches what it doesn't have, and keeps it.", returns=True),
    pattern("Write-through", "write", "write now", "Always in sync. Every write waits for both."),
    pattern("Write-behind", "write", "later, batch", "Fast writes. If the cache dies first, they are lost.", later=True),
)
