"""The array: when the tank runs dry, every start so far is ruled out at once."""

from visuals import array, play, show


def first_start(gains):
    if sum(gains) < 0:
        return None
    show(
        f"A round trip. Each number is the fuel you gain or lose on the way to the next place. Together they are {sum(gains)}, "
        "so there is enough for a full round. Places count from 0.",
        array(gains),
        at="if sum",
        tank=0,
    )
    start = tank = 0
    for i, gain in enumerate(gains):
        before = tank  # hide
        tank += gain
        if tank >= 0:  # hide
            show(
                f"Start at place {start}: the tank has {tank}."
                if i == start
                else f"{before} {'+' if gain >= 0 else '-'} {abs(gain)} = {tank}. The tank is not below 0, so go on.",
                array(gains, (start, i), now=i, start=start),
                at=["for i", "tank += gain"] if i != start else ["start = i + 1" if i else "start = tank", "tank += gain"],
                tank=tank,
            )
        if tank < 0:
            show(
                f"{before} - {abs(gain)} = {tank}. The tank runs dry, so place {start} is no good as a start.",
                array(gains, (start, i), True, now=i, start=start),
                at=["tank += gain", "if tank"],
                tank=tank,
            )
            show(
                f"Are places {start + 1} {'and' if i == start + 2 else 'to'} {i} any better? No: coming from place {start} you pass them with 0 or more in "
                "the tank, and still run dry. All of them are out.",
                array(gains, bad=range(start, i + 1)),
                at="start = i + 1",
                tank=tank,
            )
            start = i + 1
            tank = 0
    return start


def runs(gains, start):
    """The tank after each part of a round from `start`."""
    tank, seen = 0, []
    for i in range(len(gains)):
        tank += gains[(start + i) % len(gains)]
        seen.append(tank)
    return seen


gains = [2, 5, -8, 3, 1, -2]
start = play(first_start, gains)
assert [i for i in range(len(gains)) if min(runs(gains, i)) >= 0] == [start]
most = gains.index(max(gains))
assert runs(gains, most)[1] == -3
rest = runs(gains, start)[-start:]
assert rest == [4, 9, 1]
show(
    f"Start at place {start}, in green. The round goes on with {', '.join(map(str, rest[:-1]))} and {rest[-1]} in the tank, never "
    f"below 0. Starting where you gain most, at `{gains[most]}`, runs dry at once.",
    array(gains, done=start),
)
