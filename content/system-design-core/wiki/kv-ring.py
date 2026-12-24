"""The three machines that keep one playlist, on a ring of twenty."""

from visuals import column, ring, still

ORDER = [14, 5, 7, 12, 3, 16, 9, 1, 18, 11, 6, 20, 2, 13, 8, 17, 4, 10, 19, 15]
assert sorted(ORDER) == list(range(1, 21))
SIZE = 100
machines = ring(*((number, i * SIZE // len(ORDER)) for i, number in enumerate(ORDER)), size=SIZE)
KEY, COPIES = 7, 3
first = ORDER.index(int(machines.owner(KEY)))
keepers = ORDER[first : first + COPIES]
assert keepers == [7, 12, 3] and ORDER[first + COPIES] == 16

still(
    "`playlist:trip` lands on the ring. The next three machines clockwise keep it.",
    column(
        machines.draw(
            keys=[(KEY, machines.at(keepers[0]))],
            arcs=[(KEY, machines.at(keepers[-1]), "now")],
            now=keepers, title="one key", note="on 7, 12 and 3",
        )
    ),
)
