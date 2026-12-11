# The fixed CPU benchmark of calibration: interpreter work of the kinds solutions do (integer
# arithmetic, list, dict and set access, calls, recursion, sorting), in little memory. Changing it
# changes what the speed factor means: bump `FORMAT` and measure `NOMINAL_NS` and `ANSWER` again.


class Solution:
    def bench(self, rounds: int) -> int:
        def depth(n):
            return 0 if n < 2 else 1 + depth(n // 2) + depth(n - n // 2) % 3

        total = 0
        for r in range(rounds):
            counts = {}
            seen = set()
            values = []
            for i in range(20_000):
                x = (i * 7919 + r) % 10_007
                counts[x] = counts.get(x, 0) + 1
                if x in seen:
                    total += x & 15
                else:
                    seen.add(x)
                values.append(x)
            values.sort()
            lo, hi = 0, len(values) - 1
            while lo < hi:
                if values[lo] + values[hi] < 10_006:
                    lo += 1
                else:
                    total += 1
                    hi -= 1
            total += depth(3_000) + max(counts.values())
        return total
