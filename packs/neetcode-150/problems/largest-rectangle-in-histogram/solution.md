## Brute force

Try every left edge and extend to the right, keeping the lowest bar seen: that is the tallest
rectangle for this pair of edges.

```python
class Solution:
    def largestRectangleArea(self, heights: list[int]) -> int:
        best = 0
        for left in range(len(heights)):
            lowest = heights[left]
            for right in range(left, len(heights)):
                lowest = min(lowest, heights[right])
                best = max(best, lowest * (right - left + 1))
        return best
```

- Time: O(n²)
- Space: O(1)

## Nearest shorter bar on each side

A rectangle as tall as bar `i` runs from just after the nearest shorter bar on its left to just
before the nearest shorter bar on its right. A stack finds all of those in one pass per direction.

```python
class Solution:
    def largestRectangleArea(self, heights: list[int]) -> int:
        def shorter(order: range, edge: int) -> list[int]:
            found = [edge] * len(heights)
            stack: list[int] = []
            for i in order:
                while stack and heights[stack[-1]] >= heights[i]:
                    stack.pop()
                if stack:
                    found[i] = stack[-1]
                stack.append(i)
            return found

        n = len(heights)
        left = shorter(range(n), -1)
        right = shorter(range(n - 1, -1, -1), n)
        return max(h * (right[i] - left[i] - 1) for i, h in enumerate(heights))
```

- Time: O(n)
- Space: O(n)

## One pass with a stack

Keep the rectangles that can still grow, as `(leftmost index, height)` with rising heights. A bar
that is not taller than the top ends those rectangles: pop each and measure it. The new height
reaches back to where the last popped one started.

```python
class Solution:
    def largestRectangleArea(self, heights: list[int]) -> int:
        best = 0
        # (leftmost index, height) of the rectangles that can still grow; heights rise.
        open_bars: list[tuple[int, int]] = []
        for i, height in enumerate(heights):
            start = i
            while open_bars and open_bars[-1][1] >= height:
                start, taller = open_bars.pop()
                best = max(best, taller * (i - start))
            open_bars.append((start, height))
        for start, height in open_bars:
            best = max(best, height * (len(heights) - start))
        return best
```

- Time: O(n)
- Space: O(n)
