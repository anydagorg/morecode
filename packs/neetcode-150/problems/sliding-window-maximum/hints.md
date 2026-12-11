## Hint 1

Taking the maximum of every window from scratch costs O(n · k). Consecutive windows share all but
two items: what can you carry over?

## Hint 2

A max-heap of `(value, index)` pairs gives the largest value at once. Items that have left the window
can stay in the heap until they reach the top.

## Hint 3

Once a new value arrives, any smaller value before it can never be a maximum again: it leaves the
window first. Throw those away.

## Hint 4

Keep a deque of indices whose values are in decreasing order. Drop smaller ones from the back before
adding an index, drop the front once it is outside the window, and the front is the maximum.
