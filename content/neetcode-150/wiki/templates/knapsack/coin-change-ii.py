class Solution:
    def change(self, amount: int, coins: list[int]) -> int:
        return ways_with_reuse(coins, amount)
