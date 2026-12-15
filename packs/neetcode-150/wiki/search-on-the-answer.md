+++
title = "Search on the answer"
topics = ["Binary Search"]
order = 3
problems = ["koko-eating-bananas", "median-of-two-sorted-arrays"]
+++

Sometimes there is no list to search. But you can guess an answer, and check whether it is enough.
If a larger one is never worse, halve the range of guesses.

![Finding the slowest speed that finishes three piles in 6 hours](visuals/slowest-speed.json)

It is the same [boundary](wiki:find-a-boundary) as in a list. Up to some speed every answer is "too
slow", and from there on every answer is "enough".

## Use it when

- The question asks for the **smallest** speed, size or number of days that is enough, or the
  **largest** that still fits.
- Working out the answer is hard, but checking one guess is easy.
- Making the guess larger can only help. Say that sentence about your problem before you start: if
  it is not true, the search throws away the wrong half.

## Template

```python
def smallest_enough(low: int, high: int, enough) -> int:
    """The smallest number that is enough. `high` is known to be."""
    while low < high:
        guess = (low + high) // 2
        if enough(guess):
            high = guess
        else:
            low = guess + 1
    return low


def median(a: list[int], b: list[int]) -> float:
    """The middle value of two sorted lists together, without joining them."""
    if len(a) > len(b):
        a, b = b, a
    half = (len(a) + len(b)) // 2
    i = smallest_enough(0, len(a), lambda i: a[i] >= b[half - i - 1])
    j = half - i
    after = min(a[i : i + 1] + b[j : j + 1])  # a part may be empty
    if (len(a) + len(b)) % 2:
        return after
    before = max(a[max(i - 1, 0) : i] + b[max(j - 1, 0) : j])
    return (before + after) / 2
```

The three piles of the animation, and the median of two short lists:

```python example
def hours(speed: int) -> int:
    """For the three piles. A part of an hour counts as a whole one."""
    return sum(-(-pile // speed) for pile in [5, 8, 3])


smallest_enough(1, 8, lambda speed: hours(speed) <= 6)  # 3
median([1, 4], [2, 3, 5])  # 3
```

`median` guesses how many numbers of `a` are in the smaller half of all of them. The rest of that
half comes from `b`. The guess is enough when the next number of `a` is not smaller than the last
one taken from `b`. Then the two numbers beside the cut give the median.

## Cost

**O(log m) checks**, where m is the number of guesses, times the cost of one check. For piles that
is O(n log m). `median` checks in O(1) and guesses in the shorter list, so it takes
O(log(min(a, b))).

## Common mistakes

- A range without the answer in it. Ask what the smallest and the largest answer can be: a speed
  of 0 never finishes, and the size of the largest pile is always enough.
- `<` where exactly enough is enough. In the animation, speed 3 takes just the 6 hours there are.
- Rounding down what must be rounded up. A pile of 5 at speed 3 takes 2 hours, not 1. Write
  `(pile + speed - 1) // speed`.
- Trying the guesses one by one. With piles of a billion, that is a billion checks and not 30.
