class Solution:
    def coinChange(self, coins: list[int], amount: int) -> int:
        # No payment needs more than `amount` coins, so this means "cannot be paid".
        unpaid = amount + 1
        fewest = [0] + [unpaid] * amount
        for coin in coins:
            for total in range(coin, amount + 1):
                fewest[total] = min(fewest[total], fewest[total - coin] + 1)
        return fewest[amount] if fewest[amount] != unpaid else -1
