"""A key walks clockwise around the ring to its server."""

from visuals import ring, step

servers = ring((1, 0), (2, 25), (3, 50), (4, 75))
assert [servers.owner(key) for key in (10, 60, 80)] == ["2", "4", "1"]


def walk(key):
    server = servers.owner(key)
    place = servers.at(server)
    return servers.draw(
        keys=[(key, place)],
        arcs=[(key, place, "now")],
        now=server,
        title=f"key {key}",
        note=f"goes to server {server}",
    )


step("Four servers sit on a circle with 100 places.", servers.draw(title="4 servers", note="0 to 99"))
step("A key gets a place on it too. This one is at 10.", servers.draw(keys=[10], title="key 10", note="whose is it?"))
step("It belongs to the first server **clockwise**: server 2.", walk(10))
step("Key 60 walks to server 4.", walk(60))
step("Key 80 walks past the top, and lands on server 1.", walk(80))
