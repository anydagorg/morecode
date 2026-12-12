"""The array: slots of time, each given to the task that has the most left."""

from collections import Counter, deque
from heapq import heapify, heappop, heappush

from visuals import array, play, show

SLOTS = 7


def schedule(tasks, rest):
    count = Counter(tasks)
    ready = [(-n, t) for t, n in count.items()]
    heapify(ready)
    resting = deque()  # (free again at, -n, task)
    slots = []
    show(
        f"Each slot takes one task, and {rest} slots must lie between two of the same. The task with "
        "the most left is always on top of the heap.",
        draw(slots),
        at=["ready = [", "heapify"],
        **facts(ready, resting),
    )
    while ready or resting:
        now = len(slots)
        back = None  # hide
        if resting and resting[0][0] == now:
            back = resting[0][2]  # hide
            heappush(ready, resting.popleft()[1:])
        choice = len(ready)  # hide
        if ready:
            n, task = heappop(ready)
            slots.append(task)
            if n < -1:
                free = now + rest + 1
                resting.append((free, n + 1, task))
            show(
                takes(now, back, choice, n, task, resting, ready),
                draw(slots),
                at=[
                    *(["heappush"] if back else []),
                    "n, task =",
                    "slots.append(task)",
                    *(["resting.append"] if n < -1 else []),
                ],
                **facts(ready, resting),
            )
        else:
            slots.append("–")
            show(
                f"Slot {now}. Nothing is ready: `{resting[0][2]}` still rests. This slot stays empty, "
                "in red.",
                draw(slots),
                at='slots.append("–")',
                **facts(ready, resting),
            )
    return slots


def takes(now, back, choice, left, task, resting, ready):
    start = f"Slot {now}."
    assert not back or choice == 1
    if back and choice == 1:
        start += f" `{back}` has rested and is the only one ready, so it goes."
    elif choice > 1:
        start += f" Of what is ready, `{task}` has the most left, {-left}, so it goes."
    else:
        start += f" Only `{task}` is ready, so it goes."
    if left < -1:
        return f"{start} Then it rests until slot {resting[-1][0]}."
    return f"{start} That was its last one."


def draw(slots, **state):
    cells = slots + ["·"] * (SLOTS - len(slots))
    empty = [i for i, task in enumerate(slots) if task == "–"]
    last = len(slots) - 1
    if not state:
        state = {
            "now": last if slots and last not in empty else None,
            "open": [i for i in range(last) if i not in empty],
        }
    return array(cells, bad=empty, **state)


def facts(ready, resting):
    return {
        "ready": " ".join(f"{t}×{-n}" for n, t in sorted(ready)) or "none",
        "resting": " ".join(f"{t}×{-n}" for _, n, t in resting) or "none",
    }


def rarest_first(tasks, rest):
    """What the same clock takes when it picks the task with the fewest left."""
    left, free, now = Counter(tasks), {}, 0
    while left:
        ready = [t for t in left if free.get(t, 0) <= now]
        if ready:
            task = min(ready, key=lambda t: (left[t], t))
            left[task] -= 1
            free[task] = now + rest + 1
            if not left[task]:
                del left[task]
        now += 1
    return now


tasks, rest = "AAABBC", 2
slots = play(schedule, tasks, rest)
assert len(slots) == SLOTS and slots.count("–") == 1
assert rarest_first(tasks, rest) == 9
show(
    f"{len(slots)} slots, one of them empty. Taking the task with the fewest left first would need 9: "
    "`A` would start late and its rests would come at the end, with nothing to fill them.",
    draw(slots, done=[i for i, task in enumerate(slots) if task != "–"]),
)
