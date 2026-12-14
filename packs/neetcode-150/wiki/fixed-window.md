+++
title = "Fixed window"
topics = ["Sliding Window"]
order = 1
problems = ["permutation-in-string", "sliding-window-maximum"]
+++

The window always holds `k` items. To move it one step, add the item that comes in and take away the
one that goes out. The items between them stay, so there is no need to look at them again.

![The largest sum of three neighbours, with one number in and one out at each step](visuals/block-sum.json)

Negative numbers do no harm here. The width never depends on the sum, so there is nothing to decide.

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
- The width is hidden: "does the text contain some ordering of this word?" asks about every block as
  long as the word.
- You can undo an item. A sum or a count can be undone. A largest value can't, once it has left: use
  a [window with a deque](wiki:window-with-a-deque).

When the width is what you are looking for, use a [variable window](wiki:variable-window).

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

A `Counter` treats a letter it has 0 of like a letter it has never seen, so the zeros left behind do
not spoil the comparison. Two plain dictionaries would be different.

## Cost

**O(n) time**: one step for each item, whatever `k` is. Comparing the two counts takes a fixed time
too, as there are only 26 letters. Space is what you know about the window: one number for a sum, or
one count for each letter.

## Common mistakes

- Leaving the first block out. Check it before the loop starts.
- Taking out the wrong item. When `right` comes in, `right - k` goes out, not `right - k + 1`.
- Writing `sum(nums[right - k + 1:right + 1])` in the loop. It is correct, but it adds up the whole
  block each time: O(n × k).
