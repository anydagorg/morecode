class Solution:
    def minEatingSpeed(self, piles: list[int], h: int) -> int:
        return smallest_enough(
            1, max(piles), lambda speed: sum((pile + speed - 1) // speed for pile in piles) <= h
        )
