"""The table of two sides as a calendar: walk through the starts and the ends, and count."""

from visuals import play, show, table

HOURS = range(1, 8)


def most_at_once(meetings):
    events = []
    for start, end in meetings:
        events += [(start, 1), (end, -1)]
    show(
        "How many rooms do these meetings need? Each start is +1 and each end is -1. Sort them by the hour and walk "
        "through the day.",
        draw(meetings, 0, 0),
        at=["events = []", "for start", "events +="],
        **facts(0, 0),
    )
    in_use = most = 0
    for hour, change in sorted(events):
        in_use += change
        before = most  # hide
        most = max(most, in_use)
        show(
            happens(meetings, hour, change, in_use, most > before),
            draw(meetings, hour, change),
            at=["for hour", "in_use +=", "most = max"],
            **facts(in_use, most),
        )
    return most


def happens(meetings, hour, change, in_use, record):
    start, end = next(m for m in meetings if m[0 if change == 1 else 1] == hour)
    again = any(m[0] == hour for m in meetings)
    rooms = f"{in_use} room{'' if in_use == 1 else 's'} in use"
    if change == -1:
        why = " An end comes before a start at the same hour, so the room is free again in time." if again else ""
        return f"At {hour}, {start}-{end} ends{' and turns green' if again else ''}: {rooms}.{why}"
    return f"At {hour}, {start}-{end} starts{', and is marked' if hour == 1 else ''}: {rooms}{', the most so far' if record else ''}."


def draw(meetings, hour, change):
    """Those that run now are marked, from their start to their end; those that are over are green."""
    running, over = [], []
    for i, (start, end) in enumerate(meetings):
        cells = [(i, at) for at, h in enumerate(HOURS) if start <= h < end]
        if end < hour or (end == hour and hour):
            over += cells
        elif start < hour or (start == hour and change == 1):
            running += cells
    return table(
        [["•" if start <= h < end else None for h in HOURS] for start, end in meetings],
        [f"{start}-{end}" for start, end in meetings],
        HOURS,
        open=running,
        done=over,
    )


def facts(in_use, most):
    return {"in use": in_use, "most": most}


meetings = [(1, 4), (2, 6), (4, 7), (5, 8)]
answer = play(most_at_once, meetings)
busy = [h for h in HOURS if sum(start <= h < end for start, end in meetings) == answer]
assert busy == [5] and answer == max(sum(s <= h < e for s, e in meetings) for h in HOURS)
assert not all(a[0] < b[1] and b[0] < a[1] for a in meetings for b in meetings)
show(
    f"{answer} rooms: at {busy[0]}, the column in green, {answer} meetings run at once. 1-4 and 4-7 can share a room, as one "
    "ends when the other starts.",
    table(
        [["•" if start <= h < end else None for h in HOURS] for start, end in meetings],
        [f"{start}-{end}" for start, end in meetings],
        HOURS,
        done=[(i, busy[0] - 1) for i, (start, end) in enumerate(meetings) if start <= busy[0] < end],
    ),
    **{"in use": 0, "most": answer},
)
