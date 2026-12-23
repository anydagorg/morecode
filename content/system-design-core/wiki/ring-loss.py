"""Server 2 dies, and one neighbour gets everything it had."""

from visuals import ring, step

servers = ring((1, 0), (2, 25), (3, 50), (4, 75))
lost = [key for key in range(100) if servers.owner(key) == "2"]
assert {servers.owner(key, without=[2]) for key in lost} == {"3"}
load = sum(servers.owner(key, without=[2]) == "3" for key in range(100)) / len(lost)
assert load == 2

step(
    "Server 2 owns the keys from 0 to 25.",
    servers.draw(arcs=[(0, 25, "now")], now=2, title="server 2", note="works"),
)
step(
    "It dies. Those keys have no server now.",
    servers.draw(arcs=[(0, 25, "bad")], gone=[2], title="server 2", note="is gone"),
)
step(
    "They walk on to the next one: **all of them** to server 3.",
    servers.draw(arcs=[(0, 25, "bad")], gone=[2], keys=[(8, 50), (16, 50), (24, 50)], title="server 3", note="takes them all"),
)
step(
    "Now server 3 has twice the work of its neighbours, and may be the next to fall.",
    servers.draw(arcs=[(0, 25, "bad"), (25, 50, "bad")], gone=[2], bad=3, title="2 times", note="the load on server 3"),
)
