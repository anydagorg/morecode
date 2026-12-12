"""The array: a lower and an upper half, each a heap, with the middle at their tops."""

from heapq import heappop, heappush

from visuals import array, play, show

nums = [5, 2, 8, 9, 3]
in_order = sorted(nums)
here = []


def medians(nums):
    low, high = [], []  # low holds negatives
    found = []
    show(
        "Split the numbers into a smaller half, in the frame, and a larger half, in blue. The row is in "
        "order only for us to see: each heap just knows its top.",
        draw(low, high),
        **facts(low, high, found),
    )
    for x in nums:
        heappush(low, -x)
        top = -low[0]  # hide
        here.append(x)  # hide
        heappush(high, -heappop(low))
        back = len(high) > len(low)  # hide
        show(
            f"Put `{x}` in the smaller half. Then move the largest one there to the larger half: "
            f"{'that is' if top != x else 'again'} `{top}`.",
            draw(low, high, now=top),
            at=["heappush(low, -x)", "heappush(high"],
            **facts(low, high, found),
        )
        if len(high) > len(low):
            heappush(low, -heappop(high))
        if back:  # hide
            show(
                f"Now the larger half has one number more. Its smallest, `{-low[0]}`, moves back: the extra "
                "one is always kept in the smaller half.",
                draw(low, high, now=-low[0]),
                at=["if len(high)", "heappush(low, -heappop"],
                **facts(low, high, found),
            )
        if len(low) > len(high):
            found.append(-low[0])
        else:
            found.append((high[0] - low[0]) / 2)
        odd = len(low) > len(high)  # hide
        show(
            f"{len(here)} number{'s' if len(here) > 1 else ''}, so the median is the "
            + (
                f"top of the smaller half: {found[-1]}."
                if odd
                else f"middle of the two tops: ({-low[0]} + {high[0]}) / 2 = {found[-1]}."
            ),
            draw(low, high, done=[-low[0]] if odd else [-low[0], high[0]]),
            at=["found.append(-low" if odd else "found.append((high"],
            **facts(low, high, found),
        )
    return found


def place(values):
    return [in_order.index(value) for value in values]


def draw(low, high, now=None, done=()):
    """The numbers so far in their places, with a frame round the smaller half."""
    smaller = place(-x for x in low)
    assert all(-a <= b for a in low for b in high)
    return array(
        [x if x in here else "·" for x in in_order],
        (0, max(smaller)) if smaller else None,
        open=place(high),
        now=None if now is None else place([now]),
        done=place(done),
    )


def facts(low, high, found):
    return {
        "smaller half": " ".join(str(-x) for x in low) or "empty",
        "larger half": " ".join(map(str, high)) or "empty",
        "medians": " ".join(map(str, found)) or "none",
    }


found = play(medians, nums)
for n, middle in enumerate(found, 1):
    part = sorted(nums[:n])
    assert middle == (part[(n - 1) // 2] + part[n // 2]) / 2
show(
    "Five medians, and neither heap was ever sorted. A new number costs at most three pushes and two pops, "
    "O(log n) each, and the middle is always at the tops.",
    array(in_order, (0, 2), done=2),
    medians=" ".join(map(str, found)),
)
