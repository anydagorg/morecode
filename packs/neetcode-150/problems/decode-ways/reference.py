class Solution:
    def numDecodings(self, s: str) -> int:
        before, ways = 0, 1
        previous = ""
        for digit in s:
            total = ways if digit != "0" else 0
            if "10" <= previous + digit <= "26":
                total += before
            before, ways = ways, total
            previous = digit
        return ways
