+++
title = "Two pointers"
topics = ["Two Pointers"]
overview = "Both ends close in"
problems = [
  "valid-palindrome",
  "remove-duplicates-from-sorted-array",
  "two-sum-ii-input-array-is-sorted",
  "3sum",
  "container-with-most-water",
  "trapping-rain-water",
]
+++

Keep two places in a list, and move them by a rule that never has to go back. Each move settles
something for good, so one walk over the list is enough.

![How two pointers move: from both ends, as reader and writer, and beside a fixed place](visuals/three-pointer-moves.json)

## What does your problem ask?

- A pair in a sorted list, the best two walls, or text that reads the same both ways:
  [From both ends](wiki:from-both-ends)
- A list to clean up or rearrange without a second one:
  [Read and write in place](wiki:read-and-write-in-place)
- Three numbers that add up to something: [Fix one, move two](wiki:fix-one-move-two)

## In the code

Does a text read the same both ways? Each step settles two letters, and nobody has to look at them
again.

```python example
def same_both_ways(text: str) -> bool:
    left, right = 0, len(text) - 1
    while left < right:
        if text[left] != text[right]:
            return False
        left += 1
        right -= 1
    return True


same_both_ways("level")  # True
same_both_ways("lever")  # False
```

## Why it is fast

A list of n items has about n²/2 pairs. A pointer that moves leaves one item behind, and with it
**every** pair that item is still in. So n moves are enough for all of them: **O(n) time, O(1)
space**.

It only works if you can say why the pairs you skip can't be the answer. Find that reason before you
write the loop. In a sorted list it is the order: if the smallest number is too small even with the
largest one, it is too small with any.

## When it does not work

- The list is not sorted, and the rule needs it to be. Sorting costs O(n log n), and the items lose
  their places. If the answer is made of the old places,
  [look up what you need](wiki:look-up-what-you-need).
- What matters is what lies **between** the pointers, such as a sum or the letters in it. That is a
  [sliding window](wiki:sliding-window).

In a linked list, two pointers can't come from both ends. There they walk at two speeds: see
[Fast and slow](wiki:linked-list-fast-and-slow).
