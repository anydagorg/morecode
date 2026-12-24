+++
title = "Furthest reach"
topics = ["Greedy"]
order = 1
problems = ["jump-game", "jump-game-ii", "partition-labels", "valid-parenthesis-string"]
+++

Walk along the row and keep one number: the furthest place you know you can get to. You need not
decide how to get there.

![The fewest jumps to the last place, one block of places after another](visuals/fewest-jumps.json)

## Why one number is enough

![Jumps of an exact length leave a gap, and jumps that may be shorter leave none](visuals/greedy-no-gaps.json)

You can reach every place up to the furthest, so its number says it all. You look at each item once:
**O(n) time**. The space is O(1), or one entry for each different letter.

> **More detail.**
>
> The places after one jump form one block, and those after two jumps the next. Look at a whole block
> before you count the jump. Then no choice has to be taken back.

## The example in code

```python example
def fewest_jumps(nums: list[int]) -> int:
    """The fewest jumps to the last place, which can be reached."""
    jumps = end = reach = 0  # end: the last place of this block
    for i in range(len(nums) - 1):
        reach = max(reach, i + nums[i])
        if i == end:  # the whole block was looked at
            jumps += 1
            end = reach
    return jumps


fewest_jumps([2, 4, 1, 1, 3, 1, 1, 1])  # 3
```

## Use it when

- Each place says how far you can go **at most**, and every shorter step is allowed too.
- Each item pushes an end further, such as "this block must go on until the last `a`".
- Many states are possible, and they always form one unbroken range. Then keep its two ends.

> **More detail.**
>
> When a jump has an exact length, what you can reach has gaps, and one number does not describe it.
> [Fill a table](wiki:fill-a-table), or search [breadth-first](wiki:fewest-steps).

## Template

Three questions, and each keeps an end: of what you can reach, of a block, and of a range.

```python
def can_arrive(jumps: list[int]) -> bool:
    """Whether the last place can be reached from the first."""
    reach = 0
    for i, jump in enumerate(jumps):
        if i > reach:  # nobody gets here
            return False
        reach = max(reach, i + jump)
    return True


def block_sizes(text: str) -> list[int]:
    """The most blocks such that each letter is in one of them only."""
    last = {letter: i for i, letter in enumerate(text)}
    sizes = []
    start = end = 0
    for i, letter in enumerate(text):
        end = max(end, last[letter])  # the block can't end before this
        if i == end:
            sizes.append(end - start + 1)
            start = i + 1
    return sizes


def can_balance(text: str) -> bool:
    """Whether brackets match, when each `*` may be `(`, `)` or nothing."""
    low = high = 0  # the fewest and the most brackets that may be open
    for sign in text:
        low += 1 if sign == "(" else -1
        high += 1 if sign in "(*" else -1
        if high < 0:  # too many closed, whatever the stars are
            return False
        low = max(low, 0)  # a star need not close anything
    return low == 0
```

## Common mistakes

![After two jumps, the longest ones are behind the ones that look ahead](visuals/greedy-longest-jump.json)

- Reading `jumps[i]` before you know that `i` can be reached.
- Counting a jump at the last place. The loop of the animation stops one before it.
- Letting `low` fall below 0. Fewer than no open brackets is not possible.
