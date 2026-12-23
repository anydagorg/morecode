"""The same booking sent twice with one idempotency key, and charged once."""

from visuals import at, go, scene, step

s = scene(wide=(680, 262), narrow=(340, 422))
s.part("phone", "phone", at(60, 126, badge=(6, -48)), at(170, 58, badge=(72, -16)), name="Phone")
s.part("api", "server", (290, 126), (170, 210), name="Server")
s.part("charges", "file", at(500, 54, value=(94, 0)), at(76, 336, 0.9, value=(0, 70)), name="Charges")
s.part("keys", "key", at(500, 194, value=(100, 0)), at(264, 336, value=(0, 70)), name="Saved keys")
s.wire("ask", "phone", "api")
# The answer that never arrives: it ends half-way.
s.wire("lost", "api", "phone", points=[(256, 126), (160, 126)], narrow={"points": [(170, 170), (170, 138)]})
s.wire("charge", "api", "charges", shift=-10, bend=390, narrow={"shift": -10, "bend": 282})
s.wire("save", "api", "keys", shift=10, bend=390, narrow={"shift": 10, "bend": 282})

saved, charges = {}, 0


def server(key):
    """What the server does with a booking: the answer it gives."""
    global charges
    if key not in saved:
        charges += 1
        saved[key] = 201
    return saved[key]


none, KEY = "0 charges", "8f3a"
step(
    "The phone books 2 VIP tickets, with a new key: `8f3a`.",
    s.draw(now="ask", hidden="lost", values={"charges": none, "keys": "empty"}, moves=[go("ask", tag="POST, key 8f3a")]),
)
first = server(KEY)
assert (first, charges) == (201, 1)
step(
    "The server has not seen this key, so it books and **charges**.",
    s.draw(now="charge", hidden="lost", values={"charges": "1 charge", "keys": "empty"}, moves=[go("charge", tag="charge")]),
)
held = {"charges": "1 charge", "keys": f"{KEY}: {first}"}
step(
    "It saves its answer, `201 created`, next to the key.",
    s.draw(now="save", hidden="lost", values=held, moves=[go("save", tag=f"{KEY}: {first}")]),
)
step(
    "The answer is lost on the way. Did the booking work? The phone can't tell.",
    s.draw(bad="lost", hidden="ask", values=held, badges={"phone": ("timeout", "bad")}, moves=[go("lost", tag="201")]),
)
step(
    "So it sends the same booking again, with the **same key**.",
    s.draw(now="ask", hidden="lost", values=held, moves=[go("ask", tag="POST, key 8f3a")]),
)
assert server(KEY) == first and charges == 1
step(
    "The key is known, so the saved answer comes back. Charged **once**.",
    s.draw(
        now=["save", "ask"], back=["save", "ask"], hidden="lost", values=held | {"charges": ("1 charge", "done")},
        badges={"phone": ("booked", "done")}, moves=[go("-save", "-ask", tag="201")],
    ),
)
