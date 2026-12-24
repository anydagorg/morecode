"""Three ways for news to reach a phone: ask again and again, a stream, or a connection open both ways."""

from visuals import column, scene, still

phones, every = 10_000_000, 5
assert phones // every == 2_000_000


def way(title, note, up, down, **marks):
    s = scene(wide=(216, 136))
    s.part("phone", "phone", (32, 68), name="Phone")
    s.part("server", "server", (180, 68), name="Server")
    s.wire("up", "phone", "server", label=up, shift=(-14, -14), label_at=(103 - len(up) * 3.9 - 1, 42))
    s.wire("down", "server", "phone", label=down, shift=(14, 14), label_at=(103 - len(down) * 3.9 - 1, 104))
    return column(s.draw(**marks), title=title, note=note)


still(
    "Jonas's phone should show a new message at once. Who can start?",
    way("Ask every 5 seconds", "10M phones ask 2M times a second. Nearly every answer is no.", "any news?", "no", bad="up", open="down"),
    way("SSE and POST", "The server can start, but each message we send is a request of its own.", "POST", "event", now="down"),
    way("WebSocket", "One connection stays open, and both sides write on it when they want.", "send", "new", now=["up", "down"]),
)
