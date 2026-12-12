"""The table of two sides: taking the lowest 1 off a number until none is left."""

from visuals import play, show, table

WIDTH = 6


def count_ones(x):
    count = 0
    show(
        f"How many ones has {x} in bits? Looking at every bit works. This way takes one round for each 1, and no round for a 0.",
        draw(x),
        **facts(x, count),
    )
    while x:
        low = (x & -x).bit_length() - 1  # hide
        show(
            f"Take 1 away: {x} - 1 = {x - 1}. "
            + (
                f"The lowest 1, in column {2**low}, becomes 0 and all zeros after it become 1. The rest stays."
                if x.bit_count() == 3
                else f"Again only the lowest 1, in column {2**low}, and what comes after it change."
            ),
            draw(x, x - 1, now=[(row, WIDTH - 1 - i) for row in (0, 1) for i in range(low + 1)]),
            at=["while x", "x - 1"],
            **facts(x, count),
        )
        old = x  # hide
        x = x & (x - 1)
        count += 1
        show(
            f"`&` keeps the ones that both rows have: {old} & {old - 1} = {x}. "
            + (f"The lowest 1 is gone. That makes {count}." if x else f"Nothing is left, after {count} rounds."),
            draw(old, old - 1, x, done=[(2, i) for i, bit in enumerate(bits(x)) if bit]),
            at=["x = x &", "count += 1"],
            **facts(x, count),
        )
    return count


def bits(x):
    return [x >> i & 1 for i in reversed(range(WIDTH))]


def draw(x, less=None, both=None, **state):
    blank = [None] * WIDTH
    return table(
        [bits(x), blank if less is None else bits(less), blank if both is None else bits(both)],
        ["x", "x-1", "&"],
        [2**i for i in reversed(range(WIDTH))],
        **state,
    )


def facts(x, count):
    return {"x": x, "count": count}


x = 44
answer = play(count_ones, x)
assert answer == bin(x).count("1") == 3
show(
    f"{x} has {answer} ones, in green: {' + '.join(str(2**i) for i in reversed(range(WIDTH)) if x >> i & 1)}. If one round is "
    "enough, the number is a power of two.",
    draw(x, done=[(0, i) for i, bit in enumerate(bits(x)) if bit]),
    count=answer,
)
