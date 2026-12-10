## Hint 1

Trying every pair of walls is O(n²). For a pair `i < j`, the water is
`min(height[i], height[j]) * (j - i)`.

## Hint 2

Start with the two outermost walls, which give the widest container. Every move inwards loses
width, so it only helps if the lower wall gets taller.

## Hint 3

Of the two walls, the lower one can never do better than it does now: any other partner is closer
and the water still stops at its top. Discard it by moving that pointer inwards.
