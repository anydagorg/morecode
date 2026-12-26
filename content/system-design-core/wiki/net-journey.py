"""From a typed address to the page: DNS, the handshake, the request and the response."""

from visuals import at, go, scene, step

s = scene(wide=(680, 292), narrow=(340, 292))
s.part("dns", "table", (80, 38), at(50, 42, 0.8), name="DNS")
s.part("browser", "browser", (300, 38), at(170, 42, 0.8), name="Browser")
s.part("server", "server", at(600, 38, badge=(-70, 0)), at(292, 42, 0.8, badge=(-58, 0)), name="Server")

WIDE, NARROW = {"dns": 80, "browser": 300, "server": 600}, {"dns": 50, "browser": 170, "server": 292}
for part in WIDE:
    # The line of time under each of them.
    s.wire(
        f"time_{part}", part, part, plain=True,
        points=[(WIDE[part], 98), (WIDE[part], 288)],
        narrow={"points": [(NARROW[part], 98), (NARROW[part], 288)]},
    )


def message(id, a, b, row, label):
    y = 132 + row * 35

    def way(x):
        aside = 5 if x[a] < x[b] else -5
        return [(x[a] + aside, y), (x[b] - aside, y)]

    s.wire(id, a, b, label=label, points=way(WIDE), narrow={"points": way(NARROW)})


message("ask", "browser", "dns", 0, "example.com?")
message("ip", "dns", "browser", 1, "192.0.2.7")
message("syn", "browser", "server", 0, "SYN")
message("syn_ack", "server", "browser", 1, "SYN-ACK")
message("ack", "browser", "server", 2, "ACK")
message("get", "browser", "server", 3, "GET /")
message("page", "server", "browser", 4, "200 + page")
ORDER = ["ask", "ip", "syn", "syn_ack", "ack", "get", "page"]


def then(say, *now, **more):
    after = ORDER[ORDER.index(now[-1]) + 1 :]
    step(say, s.draw(now=list(now), hidden=after, moves=[go(*now)], **more))


is_open = {"badges": {"server": ("open", "done")}}
then("**DNS** turns the name `example.com` into an IP address.", "ask", "ip")
then("The browser knocks at that address: **SYN**.", "syn")
then("The server answers: **SYN-ACK**.", "syn_ack")
then("The browser confirms: **ACK**. The TCP connection is open.", "ack", **is_open)
then("Only now does it ask for the page: `GET /`.", "get", **is_open)
then("The page comes back. A new connection starts with a new handshake.", "page", **is_open)
