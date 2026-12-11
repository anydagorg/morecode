## Recursion

From position `i`, read one digit as a letter, or two if they form a number from 10 to 26, and
count the ways to finish from there. A `0` cannot start a letter.

```python
class Solution:
    def numDecodings(self, s: str) -> int:
        def ways_from(i: int) -> int:
            if i == len(s):
                return 1
            if s[i] == "0":
                return 0
            ways = ways_from(i + 1)
            if i + 1 < len(s) and int(s[i : i + 2]) <= 26:
                ways += ways_from(i + 2)
            return ways

        return ways_from(0)
```

- Time: O(2ⁿ)
- Space: O(n)

## Table

Let `ways[i]` count the readings of the first `i` digits. It adds `ways[i - 1]` when the last digit
is a letter on its own, and `ways[i - 2]` when the last two digits are one.

```python
class Solution:
    def numDecodings(self, s: str) -> int:
        ways = [1] + [0] * len(s)
        for i in range(1, len(s) + 1):
            if s[i - 1] != "0":
                ways[i] = ways[i - 1]
            if i > 1 and "10" <= s[i - 2 : i] <= "26":
                ways[i] += ways[i - 2]
        return ways[-1]
```

- Time: O(n)
- Space: O(n)

## Two variables

Each count needs only the two before it.

```python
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
```

- Time: O(n)
- Space: O(1)
