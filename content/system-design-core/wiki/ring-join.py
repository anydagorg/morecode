"""Server 5 joins the ring, and one slice changes hands."""

from visuals import ring, step

servers = ring((1, 0), (2, 25), (3, 50), (4, 75), (5, 90))
moved = [key for key in range(100) if servers.owner(key) != servers.owner(key, without=[5])]
assert {servers.owner(key, without=[5]) for key in moved} == {"1"}
assert (moved[0], moved[-1], len(moved)) == (76, 90, 15)
had = [key for key in range(100) if servers.owner(key, without=[5]) == "1"]
share = round(100 * len(moved) / len(had))
assert share == 60

step(
    "Server 1 owns everything from 75 up to the top: a quarter of the ring.",
    servers.draw(hidden=[5], arcs=[(75, 0, "open")], open=1, title="25%", note="is server 1's"),
)
step(
    "Server 5 joins at 90, in the middle of that.",
    servers.draw(arcs=[(75, 0, "open")], open=1, now=5, title="server 5", note="joins at 90"),
)
step(
    "Only the keys **from 75 to 90** change hands.",
    servers.draw(arcs=[(75, 90, "now")], now=5, title=f"{len(moved)}%", note="of the keys move"),
)
step(
    f"That is {share}% of what server 1 had. Servers 2, 3 and 4 do not notice.",
    servers.draw(arcs=[(75, 90, "now")], now=5, done=[2, 3, 4], title=f"{100 - len(moved)}%", note="stay where they are"),
)
