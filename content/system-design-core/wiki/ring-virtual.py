"""Each server has many small places, so what one leaves is shared by the others."""

from collections import Counter

from visuals import ring, step

PLACES = {1: (4, 37, 70), 2: (11, 31, 57, 84), 3: (17, 50, 77, 90), 4: (24, 44, 63, 96)}
servers = ring(*((f"{n}-vn{i}", n, at) for n, places in PLACES.items() for i, at in enumerate(places, 1)))
two = [f"2-vn{i}" for i in range(1, len(PLACES[2]) + 1)]


def before(at):
    """The place before this one: where its slice begins."""
    return max((node["at"] for node in servers.nodes if node["at"] < at), default=None)


slices = [(before(at), at) for at in PLACES[2]]
heirs = [servers.owner(at, without=two) for at in PLACES[2]]
shares = Counter(heir.split("-")[0] for heir in heirs)
assert set(shares) == {"1", "3", "4"} and len(two) == 4

step(
    "Each server now has **many small places** on the ring, not one.",
    servers.draw(title="4 servers", note="15 places"),
)
step(
    "These four slices are server 2's.",
    servers.draw(now=two, arcs=[(a, b, "now") for a, b in slices], title="server 2", note="4 small slices"),
)
step(
    "Server 2 dies again.",
    servers.draw(gone=two, arcs=[(a, b, "bad") for a, b in slices], title="server 2", note="is gone"),
)
step(
    "Each slice walks on to its own next server. **All the others** share the work.",
    servers.draw(
        gone=two,
        done=heirs,
        arcs=[(a, b, "bad") for a, b in slices],
        keys=[(at, servers.at(heir)) for at, heir in zip(PLACES[2], heirs)],
        title="shared",
        note="by 1, 3 and 4",
    ),
)
