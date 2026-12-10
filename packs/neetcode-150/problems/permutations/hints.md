## Hint 1

Build one arrangement from left to right. At each position, which values are you still allowed to
put there?

## Hint 2

Backtrack: keep the values chosen so far and a flag per value saying whether it is taken. Try every
free value, recurse, then free it again.

## Hint 3

When the chosen list is as long as `nums`, it is a complete arrangement: save a copy of it.
