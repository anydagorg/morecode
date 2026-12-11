## Hint 1

Sorting everything after each `add` works, but repeats nearly all of the same work. Which numbers
can never be the `k`th largest again?

## Hint 2

Only the `k` largest numbers matter. Of those, the answer is the smallest one.

## Hint 3

Keep those `k` numbers in a min-heap: its root is the answer. Push each new value, and pop the root
whenever the heap holds more than `k`.
