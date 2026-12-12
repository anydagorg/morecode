"""The table of one row: each total looks back for the one total that leaves the wanted sum."""

from collections import Counter

from visuals import play, row, show


def count_stretches(nums, wanted):
    seen = Counter({0: 1})
    total = found = 0
    totals = [0]  # hide
    show(
        f"How many stretches add up to {wanted}? Before the first number the total is 0, and that counts as a "
        "total you have seen.",
        draw(nums, totals, now=0),
        found=found,
    )
    for x in nums:
        total += x
        totals.append(total)  # hide
        old = total - wanted  # hide
        at = [i for i, t in enumerate(totals[:-1]) if t == old]  # hide
        show(
            f"Add `{x}`: the total is {total}. A stretch that ends here adds up to {wanted} if it starts after "
            f"a total of {total} - {wanted} = {old}.",
            draw(nums, totals, now=len(totals) - 1),
            at=["for x", "total +="],
            found=found,
            **{"looking for": old},
        )
        found += seen[total - wanted]
        ends = len(totals) - 1  # hide
        say = f"No earlier total was {old}."  # hide
        if at:  # hide
            say = f"{times(len(at))}: {some([nums[i:ends] for i in at])}."  # hide
        seen[total] += 1
        show(
            say,
            draw(nums, totals, now=ends, done=at, arrows=[(i, ends, wanted, "done") for i in at]),
            found=found,
            **{"looking for": old},
        )
    count_stretches.totals = totals  # hide
    return found


def times(n):
    return {
        1: "That total was there once, so one stretch",
        2: "That total was there twice, so two stretches",
    }[n]


def some(stretches):
    return " and ".join(" ".join(f"`{x}`" for x in stretch) for stretch in stretches)


def draw(nums, totals, **state):
    cells = totals + [None] * (len(nums) + 1 - len(totals))
    return row(cells, "total", "number added", names=["", *nums], **state)


nums, wanted = [2, 3, -1, 1, 5, -3], 5
found = play(count_stretches, nums, wanted)
n = len(nums)
every = [(i, j) for i in range(n) for j in range(i + 1, n + 1) if sum(nums[i:j]) == wanted]
assert len(every) == found == 5
show(
    f"{found} stretches add up to {wanted}, one for each arrow. No window could find them all: with "
    "a negative number, a longer stretch can have a smaller sum.",
    draw(
        nums,
        count_stretches.totals,
        arrows=[(i, j, None, "done") for i, j in every],
    ),
    found=found,
)
