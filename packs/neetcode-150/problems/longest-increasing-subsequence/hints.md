## Hint 1

For each position, ask how long the best increasing subsequence ending there is. Which earlier
positions can it extend?

## Hint 2

That gives an O(n²) solution. To go faster, note that among subsequences of the same length, the
one ending in the smallest value is the easiest to extend.

## Hint 3

Keep a list where entry `k` is the smallest ending value of any increasing subsequence of length
`k + 1`. The list stays sorted, so binary search finds where each new value belongs.
