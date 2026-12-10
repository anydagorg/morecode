## Hint 1

Simulating a lap from every pump takes O(n²) time. When can you say at once that no start works?

## Hint 2

If all the pumps together give less fuel than a lap burns, the answer is `-1`. Otherwise some
start does work.

## Hint 3

Suppose you set off from pump `a` and run short after pump `b`. No pump between `a` and `b` can do
better, so the next candidate is `b + 1`.
