class Solution:
    def maxProfit(self, prices: list[int]) -> int:
        n = len(prices)
        # buy[i] and sell[i]: the best profit from day i on, without and with a share.
        buy = [0] * (n + 2)
        sell = [0] * (n + 2)
        for i in range(n - 1, -1, -1):
            buy[i] = max(buy[i + 1], sell[i + 1] - prices[i])
            sell[i] = max(sell[i + 1], buy[i + 2] + prices[i])
        return buy[0]
