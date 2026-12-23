+++
title = "Fixed window"
topics = ["Sliding Window"]
order = 1
problems = ["permutation-in-string", "sliding-window-maximum"]
+++

The window always holds `k` items. One comes in, one goes out: the middle is not counted again.

![The largest sum of three neighbours, with one number in and one out at each step](visuals/block-sum.json)

## Why the middle stays

![Every block added up again, beside a window that adds one number and takes one away](visuals/window-one-in-one-out.json)

The middle is in both blocks, so it is already counted. A step costs one addition and one
subtraction, however wide the block is: **O(n) time**. The space is what you know about the window.

## The example in code

```python example
def best_block(nums: list[int], k: int) -> int:
    """The largest sum of `k` neighbours."""
    total = best = sum(nums[:k])  # the first block
    for right in range(k, len(nums)):
        total += nums[right] - nums[right - k]  # one in, one out
        best = max(best, total)
    return best


best_block([4, -1, 2, 6, -3, 5, 1], 3)  # 8: 6 - 3 + 5
```

## Use it when

- The width is given: "every `k` days", "all blocks of `k`".
- The width is hidden: "does the text contain some ordering of this word?"
- You can undo an item, as in a sum or a count.

> **More detail.**
>
> The question about the word asks about every block as long as the word.
>
> A largest value can't be undone once it has left: use a
> [window with a deque](wiki:window-with-a-deque). When the width is what you are looking for, use a
> [variable window](wiki:variable-window).
>
> Negative numbers do no harm here. The width never depends on the sum, so there is nothing to
> decide.

## Template

Here what is known about the window is a count of each letter.

```python
from collections import Counter


def has_anagram(text: str, word: str) -> bool:
    """Whether some block of `text` has the letters of `word`, in any order."""
    k = len(word)
    wanted = Counter(word)
    window = Counter(text[:k])  # the first block
    if window == wanted:
        return True
    for right in range(k, len(text)):
        window[text[right]] += 1  # comes in
        window[text[right - k]] -= 1  # goes out
        if window == wanted:
            return True
    return False
```

> **More detail.**
>
> A `Counter` treats a letter it has 0 of like a letter it has never seen, so the zeros left behind
> do not spoil the comparison. Two plain dictionaries would be different.
>
> Comparing the two counts takes a fixed time, as there are only 26 letters. The space is one count
> for each letter here, and one number for a sum.

## Common mistakes

![The number after the right one goes out, beside the right one](visuals/window-wrong-one-out.json)

- Leaving the first block out. Check it before the loop starts.
- `sum(nums[right - k + 1:right + 1])` in the loop is right, but adds up the block each time: O(n × k).
