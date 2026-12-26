+++
title = "Find a boundary"
topics = ["Binary Search"]
order = 1
problems = ["binary-search", "search-a-2d-matrix", "time-based-key-value-store"]
+++

Do not look for the value. Look for the first place where "is it at least this large?" turns from no
to yes. That works when the value is missing, and when it is there several times.

![Finding the first number that is at least 6, where 6 comes three times](visuals/find-first.json)

## Why half can go

![A no goes for all before it, and a yes for all after it](visuals/search-one-look.json)

The answer never leaves the range, and when one place is left, that is it. Each look halves the
range: **O(log n) time, O(1) space**.

## Use it when

- A list is sorted, and you want a value, the first or last of equal ones, or the place for a new one.
- You want the nearest value on one side: the last entry not later than some moment.
- Any question about the places is no first, and then yes.

> **More detail.**
>
> If you only ask whether a value is there, and ask often, a [set](wiki:look-up-what-you-need) is
> faster. If the list was rotated, see [Rotated arrays](wiki:rotated-arrays).
>
> A table whose rows follow on from each other is one long list. Place `i` is in row `i // columns`,
> at column `i % columns`.

## Template

The last yes is always the place before the first no. So one loop finds the first and the last, and
there is only one to get right.

```python
def first_true(low: int, high: int, ok) -> int:
    """The first number from `low` to `high` that is ok. `high` if none before it is."""
    while low < high:
        middle = (low + high) // 2
        if ok(middle):
            high = middle  # it may be the first
        else:
            low = middle + 1  # it is not
    return low


def find(nums: list[int], target: int) -> int:
    """The first place of `target`, or -1."""
    i = first_true(0, len(nums), lambda i: nums[i] >= target)
    return i if i < len(nums) and nums[i] == target else -1


def last_up_to(nums: list[int], limit: int) -> int:
    """The place of the last number that is at most `limit`, or -1."""
    return first_true(0, len(nums), lambda i: nums[i] > limit) - 1
```

The list of the animation, where 6 comes three times:

```python example
nums = [1, 3, 3, 5, 6, 6, 6, 9]
find(nums, 6)  # 4: the first of the three
last_up_to(nums, 6)  # 6: the last of them
```

> **More detail.**
>
> In Python, [`bisect`](wiki:python-for-interviews#heapq-and-bisect) has it built in: `bisect_left`
> is the first place that is at least `x`, `bisect_right` the first that is larger.

## Common mistakes

![The middle thrown away, and the middle kept](visuals/search-lost-middle.json)

- `low = middle`. With two places left, the middle is `low` again, and the loop never ends.
- `high = len(nums) - 1` at the start. When all are too small, the answer is one past the last.
- Reading `nums[i]` without asking whether `i` is inside the list.
- Copying a part of the list, as in `nums[:middle]`. That makes it O(n).
