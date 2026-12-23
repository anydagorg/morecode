"""The same request as a layer 4 and as a layer 7 load balancer sees it."""

from visuals import at, column, scene, still

OUTSIDE = [("ip", "IP address", "10.0.0.7"), ("port", "port", "443")]
INSIDE = [("url", "URL", "/users/42"), ("header", "header", "Accept"), ("cookie", "cookie", "session=8f")]


def balancer(title, read, note):
    s = scene(wide=(320, 260))
    s.part("lb", "balancer", (160, 30))
    s.part("outside", "none", (160, 86), note="outside: where it goes")
    s.part("inside", "none", (160, 184), note="inside: the HTTP request")
    values = {}
    for i, (id, name, value) in enumerate(OUTSIDE):
        s.part(id, "block", at(79 + i * 162, 130, size=(150, 60)), name=name)
        values[id] = value
    for i, (id, name, value) in enumerate(INSIDE):
        s.part(id, "block", at(52 + i * 108, 226, size=(96, 60)), name=name)
        values[id] = value if id in read else "not read"
    return column(s.draw(filled={id: 1 for id in read}, values=values), title=title, note=note)


outside, inside = ([id for id, *_ in of] for of in (OUTSIDE, INSIDE))
still(
    "The same request, `GET /users/42`. The solid parts are what each one reads.",
    balancer("L4 reads the outside", outside, "Fast. A connection stays on one server, which suits WebSockets."),
    balancer("L7 opens the request", outside + inside, "Routes `/users` and `/images` to different servers. Costs more CPU."),
)
