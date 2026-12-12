+++
title = "Greedy"
topics = ["Greedy"]
overview = "Take the best one now"
problems = [
  "maximum-subarray",
  "jump-game",
  "jump-game-ii",
  "gas-station",
  "hand-of-straights",
  "merge-triplets-to-form-target-triplet",
  "partition-labels",
  "valid-parenthesis-string",
]
+++

Take the choice that looks best now, and never come back to it. That is fast and short to write. It
is only right when no later choice can make you regret it.

![Taking the largest number first is right for one problem and wrong for another](visuals/safe-or-not.json)

## What does your problem ask?

- How far you can get, in how many steps, or where a block can end: [Furthest
  reach](wiki:furthest-reach)
- Which one to take, drop or start from, and the next one seems obvious: [Is the greedy choice
  safe?](wiki:is-the-greedy-choice-safe)
- Which of several meetings to keep: [Count overlaps](wiki:intervals-count-overlaps)

## Two signs that it may work

- **One fact is enough.** You walk through the items once and keep a single number, such as the
  furthest place you can reach. Everything else about the past makes no difference.
- **After sorting, the next choice is clear.** The smallest card that is left must start a group, as
  no other card can come before it.

## When it does not work

A choice that takes something away from later ones is a warning. In the drawing, the 6 uses up the
places of 4 and 5. There you have to compare "take it" with "skip it", which is [dynamic
programming](wiki:1-d-dynamic-programming).

You can't see this from the examples of a problem: a wrong rule often passes all of them. Look for a
case that breaks the rule **before** you write it, with three or four small numbers.

## Cost

**O(n) time and O(1) space** for one walk, or O(n log n) when you sort first. That is why greedy is
worth a try: the table that would solve the same problem usually costs more.

## Common mistakes

- Trusting a rule because it works on the examples.
- Sorting by the wrong thing, such as the start of a meeting in place of its end.
- Leaving out equal choices. Say which of two to take, or why it makes no difference.
