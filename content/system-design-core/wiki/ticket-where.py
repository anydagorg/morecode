"""A hold in the seat's own row, or as a key in Redis that ends by itself."""

from visuals import at, column, scene, still

TTL = 10 * 60
assert TTL == 600


def in_row():
    s = scene(wide=(310, 270))
    s.part("api", "server", at(56, 116), name="Server")
    s.part("seats", "database", at(228, 116, value=(0, 72), badge=(0, -56)), name="Seats")
    s.wire("a", "api", "seats", label="hold, sell", points=[(90, 116), (194, 116)], label_at=(104, 104))
    return column(
        s.draw(now="a", values={"seats": ("held to 10:14", "now")}, badges={"seats": ("one place", "done")}),
        title="In the seat's row",
        note="One write decides, and a restart loses nothing. The cost: every read compares the end time with the clock.",
    )


def in_redis():
    s = scene(wide=(310, 270))
    s.part("api", "server", at(56, 116), name="Server")
    s.part("redis", "cache", at(236, 44, value=(0, 72)), name="Redis")
    s.part("seats", "database", at(236, 170, value=(0, 72)), name="Seats")
    s.wire("a", "api", "redis", label="hold", points=[(90, 106), (140, 106), (140, 44), (198, 44)], label_at=(148, 34))
    s.wire("b", "api", "seats", label="sell", points=[(90, 126), (140, 126), (140, 170), (202, 170)], label_at=(148, 160))
    return column(
        s.draw(now="a", filled={"redis": 1}, values={"redis": (f"{TTL} s left", "now"), "seats": "sold or not"}),
        title="A key in Redis",
        note="The key ends by itself, and holds are very fast. The cost: two places to ask, and a failover can lose a hold.",
    )


still("Where the server writes that Ines has `B14` until 10:14.", in_row(), in_redis())
