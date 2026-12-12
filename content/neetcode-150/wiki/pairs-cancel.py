"""The table of two sides: a list of numbers in bits, and the XOR of those seen so far."""

from collections import Counter

from visuals import play, show, table

WIDTH = 3


def odd_one_out(nums):
    result = 0
    show(
        "Every number comes twice, but for one. Each row is a number in bits, and the last row is the result. It starts at 0.",
        draw(nums, -1, result),
        result=result,
    )
    i = -1  # hide
    for x in nums:
        i += 1  # hide
        before = result  # hide
        result ^= x
        show(
            met(nums, i, before, result),
            draw(nums, i, result),
            result=result,
        )
    return result


def met(nums, i, before, result):
    x = nums[i]
    single = [n for n, times in Counter(nums[: i + 1]).items() if times % 2]
    check = 0
    for n in single:
        check ^= n
    assert check == result
    ones = [2**p for p in reversed(range(WIDTH)) if x >> p & 1]
    if x in nums[:i]:
        left = " and ".join(f"`{n}`" for n in single)
        return f"`{x}` again: the same bits flip back, as if it had never come. What is left is from {left} alone."
    if len(ones) == 1:
        return f"`{x}` has its 1 in column {ones[0]}. Flip that bit: {before} becomes {result}."
    return f"`{x}` has a 1 in columns {' and '.join(map(str, ones))}. Flip those bits: {before} becomes {result}."


def bits(x):
    return [x >> i & 1 for i in reversed(range(WIDTH))]


def draw(nums, i, result, answer=False):
    cells = [bits(x) for x in nums] + [bits(result)]
    last = len(nums)
    flipped = [(row, at) for row in (i, last) for at, bit in enumerate(bits(nums[i])) if bit] if i >= 0 else []
    return table(
        cells,
        [*nums, "^"],
        [2**p for p in reversed(range(WIDTH))],
        now=None if answer else flipped,
        done=[(row, at) for row in (nums.index(result), last) for at in range(WIDTH)] if answer else None,
    )


nums = [6, 3, 6, 5, 3, 1, 1]
answer = play(odd_one_out, nums)
assert Counter(nums)[answer] == 1
show(
    f"`{answer}` is left, in green. The pairs need not be next to each other: in every column, a bit that flips twice is "
    "back where it was.",
    draw(nums, len(nums) - 1, answer, answer=True),
    result=answer,
)
