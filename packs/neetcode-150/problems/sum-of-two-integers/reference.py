class Solution:
    def getSum(self, a: int, b: int) -> int:
        # Python integers have no fixed width, so work in 32 bits by hand.
        mask = 0xFFFFFFFF
        a &= mask
        b &= mask
        while b:
            a, b = a ^ b, ((a & b) << 1) & mask
        # With bit 31 set the 32-bit value is negative.
        return a if a <= 0x7FFFFFFF else ~(a ^ mask)
