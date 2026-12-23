"""Packet 2 of 3 is lost: TCP sends it again and keeps the order, UDP moves on."""

from visuals import at, go, scene, step

s = scene(wide=(680, 236), narrow=(340, 440))
ROWS = [("tcp", "TCP", "a web page", 56, 40), ("udp", "UDP", "a video call", 176, 266)]
for id, name, note, y, top in ROWS:
    s.part(
        id, "server", at(46, y, beside=True, badge=(222, -26)), at(46, top, beside=True, badge=(186, 50)),
        name=name, note=note,
    )
    for i in range(3):
        s.part(f"{id}{i + 1}", "block", at(478 + i * 78, y, size=(68, 62)), at(92 + i * 78, top + 138, size=(68, 62)), name=str(i + 1))
    s.wire(f"{id}_way", id, f"{id}1", points=[(184, y), (436, y)], narrow={"points": [(170, top + 40), (170, top + 103)]})
    s.wire(f"{id}_lost", id, f"{id}1", points=[(184, y), (300, y)], narrow={"points": [(170, top + 40), (170, top + 72)]})


def after(say, tcp, udp, moves, lost=False, badges=None, bad=None, now=None):
    """`tcp` and `udp` say what each of the three places holds: here, held, or nothing yet."""
    values = {f"{id}{i + 1}": what for id, places in (("tcp", tcp), ("udp", udp)) for i, what in enumerate(places)}
    step(
        say,
        s.draw(
            now=now, bad=bad, values=values, badges=badges,
            filled={id: 1 for id, what in values.items() if what in ("here", "played")},
            hidden=["tcp_way", "udp_way"] if lost else ["tcp_lost", "udp_lost"],
            moves=moves,
        ),
    )


ways = ["tcp_way", "udp_way"]
after(
    "The same three packets go out over TCP and UDP. Packet `1` arrives.",
    ["here", "...", "..."], ["played", "...", "..."], [go(w, tag="1") for w in ways], now=ways,
)
after(
    "Packet `2` gets **lost** on the way, on both.",
    ["here", "...", "..."], ["played", "...", "..."], [go("tcp_lost", tag="2"), go("udp_lost", tag="2")],
    lost=True, bad=["tcp_lost", "udp_lost"], badges={"tcp": ("lost", "bad"), "udp": ("lost", "bad")},
)
after(
    "Packet `3` arrives. UDP uses it at once. TCP holds it: `2` comes first.",
    ["here", "missing", "held"], ["played", "missing", "played"], [go(w, tag="3") for w in ways], now=ways,
)
after(
    "Nobody confirmed `2`, so **TCP sends it again**. UDP never looks back.",
    ["here", "here", "here"], ["played", "missing", "played"], [go("tcp_way", tag="2 again")], now="tcp_way",
)
after(
    "TCP has it all, in order, but later. UDP has a gap and never waited.",
    ["here", "here", "here"], ["played", "missing", "played"], [],
    badges={"tcp": ("complete", "done"), "udp": ("on time", "done")},
)
