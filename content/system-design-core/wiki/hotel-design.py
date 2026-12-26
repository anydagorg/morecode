"""The whole reservation service, with the parts the deep dives added."""

from visuals import at, column, scene, still

s = scene(wide=(690, 362), narrow=(340, 476))
s.part("guest", "browser", (52, 176), at(62, 40), name="Guest")
s.part("desk", "person", (330, 300), at(280, 40), name="Front desk")
s.part("balancer", "balancer", (180, 176), (62, 152), name="Balancer")
s.part("rooms", "server", (330, 52), (62, 266), name="Free rooms", note="looks")
s.part("book", "server", (480, 176), (200, 266), name="Bookings", note="nights and key")
s.part("copy", "database", (630, 52), (62, 402), name="Copy", note="takes over")
s.part("main", "database", (630, 176), (200, 402), name="Main", note="nights, bookings")
s.part("pay", "shield", (630, 300), (302, 266), name="Payments")
s.wire("in", "guest", "balancer", narrow={})
s.wire("look", "balancer", "rooms", points=[(223, 164), (256, 164), (256, 52), (296, 52)], narrow={})
s.wire("ask", "balancer", "book", narrow={"points": [(105, 152), (200, 152), (200, 226)]})
s.wire("read", "rooms", "copy", narrow={})
s.wire("save", "book", "main", narrow={})
s.wire("follow", "main", "copy", points=[(664, 176), (680, 176), (680, 52), (664, 52)], narrow={"points": [(166, 402), (94, 402)]})
s.wire("staff", "desk", "book", points=[(355, 300), (400, 300), (400, 192), (446, 192)], narrow={"points": [(280, 98), (280, 190), (216, 190), (216, 226)]})
s.wire("charge", "book", "pay", points=[(514, 192), (556, 192), (556, 300), (598, 300)], narrow={})
still(
    "Looks read a copy. Every booking, from the web or the desk, goes to one place.",
    column(s.draw(now=["ask", "save", "staff"])),
)
