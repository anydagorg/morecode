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
