"""The table of two sides as a calendar: each interval joins the block before it, or starts a new one."""

from visuals import play, show, table

DAYS = range(1, 10)


def merge(intervals):
    intervals = sorted(intervals)
    merged = []
    show(
        "Each row is one interval of days, sorted by its first day. So a new one can only join the latest block. The row "
        "`all` will hold the blocks.",
        draw(intervals, merged),
        at=["intervals = sorted", "merged = []"],
    )
    for start, end in intervals:
        i = intervals.index([start, end])  # hide
        if merged:  # hide
            last = merged[-1][1]  # hide
            show(
                f"{start}-{end} starts on day {start}. "
                + (
                    f"The block goes on until day {last}, so it overlaps."
                    if start < last
                    else "That is the very day the block ends, so it touches. In this problem that counts as overlapping."
                    if start == last
                    else f"The block ended on day {last}. After a gap nothing can join it any more, as all others start later still."
                ),
                draw(intervals, merged, now=i),
                at=["for start", "if merged"],
            )
        before = merged[-1][1] if merged else None  # hide
        if merged and start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
            show(
                f"It ends on day {end}, "
                + (
                    f"before the block does. The block keeps its end, {before}."
                    if end < before
                    else f"later than the block. Move the end to {end}."
                ),
                draw(intervals, merged, now=i),
                at="max(",
            )
        else:
            merged.append([start, end])
            show(
                f"Start a new block, {start} to {end}. The one before it is finished, in green."
                if before
                else f"{start}-{end} comes first, so it starts the first block.",
                draw(intervals, merged, now=i),
                at="merged.append",
            )
    return merged


def draw(intervals, merged, now=None, done=False):
    """A dot is a day of an interval. Blocks that are finished are green."""
    rows = [*intervals, None]
    last = len(intervals)
    covered = {day: at for at, (start, end) in enumerate(merged) for day in range(start, end + 1)}
    cells = [
        ["•" if (day in covered if row is None else row[0] <= day <= row[1]) else None for day in DAYS] for row in rows
    ]
    finished = [(last, day - 1) for day, at in covered.items() if done or at < len(merged) - 1]
    return table(
        cells,
        [*(f"{start}-{end}" for start, end in intervals), "all"],
        DAYS,
        now=[(now, day - 1) for day in DAYS if intervals[now][0] <= day <= intervals[now][1]] if now is not None else None,
        open=[(last, day - 1) for day in covered],
        done=finished,
    )


intervals = [[5, 6], [1, 5], [8, 9], [2, 3]]
merged = play(merge, intervals)
assert merged == [[1, 6], [8, 9]]
careless = []
for start, end in sorted(intervals):
    if careless and start <= careless[-1][1]:
        careless[-1][1] = end
    else:
        careless.append([start, end])
assert careless == [[1, 3], [5, 6], [8, 9]]
show(
    "Two blocks, 1 to 6 and 8 to 9. Taking the new end without `max` would have cut the first one back to day 3, when 2-3 "
    "came, and 5-6 would not have joined.",
    draw(sorted(intervals), merged, done=True),
)
