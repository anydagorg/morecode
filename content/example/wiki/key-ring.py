"""Keys on a hash ring: one walks to its server, and a new server takes one slice."""

from visuals import ring, step

servers = ring((1, 0), (2, 25), (3, 50), (4, 75), (5, 90))
assert servers.owner(10, without=[5]) == "2"

step("Four servers sit on a circle.", servers.draw(hidden=[5], title="4 servers", note="0 to 100"))
step(
    "A key belongs to the first server **clockwise**.",
    servers.draw(
        hidden=[5],
        keys=[(10, servers.at(2))],
        arcs=[(10, servers.at(2), "now")],
        title="key 10",
        note="goes to server 2",
    ),
)
step(
    "Server 5 joins at 90. Only the keys from 75 to 90 change hands.",
    servers.draw(now=5, arcs=[(servers.at(4), servers.at(5), "now")], title="15%", note="of the ring moves"),
)
