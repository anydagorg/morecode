You hold a hand of cards; `hand[i]` is the number printed on card `i`. Decide whether all of the
cards can be dealt into piles of exactly `groupSize` cards each, where the numbers in every pile
form an unbroken run such as `4, 5, 6`.

Each card goes into one pile. Return `True` if such a split exists and `False` otherwise.

## Examples

**Example 1**

```
Input: hand = [11, 4, 10, 5, 3, 12], groupSize = 3
Output: true
```

The piles are `3, 4, 5` and `10, 11, 12`.

**Example 2**

```
Input: hand = [1, 2, 2, 3, 3, 5], groupSize = 3
Output: false
```

After `1, 2, 3`, the cards `2, 3, 5` do not form a run.

**Example 3**

```
Input: hand = [7, 7, 7], groupSize = 1
Output: true
```

## Constraints

- `1 <= len(hand) <= 10^4`
- `0 <= hand[i] <= 10^9`
- `1 <= groupSize <= len(hand)`
