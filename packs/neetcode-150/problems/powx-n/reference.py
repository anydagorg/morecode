class Solution:
    def myPow(self, x: float, n: int) -> float:
        result = 1.0
        square = x
        remaining = abs(n)
        while remaining:
            if remaining & 1:
                result *= square
            square *= square
            remaining >>= 1
        return result if n >= 0 else 1.0 / result
