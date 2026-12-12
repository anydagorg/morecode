class Solution:
    def change(self, amount: int, coins: list[int]) -> int:
        # ways[i][a]: the ways to pay a using only the first i coins.
        ways = [[0] * (amount + 1) for _ in range(len(coins) + 1)]
        ways[0][0] = 1
        for i, coin in enumerate(coins, 1):
            for a in range(amount + 1):
                ways[i][a] = ways[i - 1][a]
                if a >= coin:
                    ways[i][a] += ways[i][a - coin]
        return ways[len(coins)][amount]
