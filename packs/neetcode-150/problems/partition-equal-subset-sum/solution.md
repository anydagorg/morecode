## Recursion

Look for a group adding up to half the total, deciding for each element whether to take it.

```python
class Solution:
    def canPartition(self, nums: list[int]) -> bool:
        total = sum(nums)
        if total % 2:
            return False

        def fill(i: int, missing: int) -> bool:
            if missing == 0:
                return True
            if i == len(nums) or missing < 0:
                return False
            return fill(i + 1, missing - nums[i]) or fill(i + 1, missing)

        return fill(0, total // 2)
```

- Time: O(2ⁿ)
- Space: O(n)

## Dynamic programming over sums

`reachable[s]` says whether some of the elements seen so far add up to `s`. A new element `x` makes
`s` reachable when `s - x` already was. Going from high sums to low ones reads only values from
before `x`, so `x` is not counted twice.

```python
class Solution:
    def canPartition(self, nums: list[int]) -> bool:
        total = sum(nums)
        if total % 2:
            return False
        half = total // 2
        reachable = [False] * (half + 1)
        reachable[0] = True
        for x in nums:
            for s in range(half, x - 1, -1):
                reachable[s] = reachable[s] or reachable[s - x]
        return reachable[half]
```

- Time: O(n · t), where t is half the total
- Space: O(t)

## Bitset

The same table fits in one integer, with bit `s` set when sum `s` is reachable. Shifting by `x`
adds `x` to every sum at once.

```python
class Solution:
    def canPartition(self, nums: list[int]) -> bool:
        total = sum(nums)
        if total % 2:
            return False
        sums = 1
        for x in nums:
            sums |= sums << x
        return bool(sums >> (total // 2) & 1)
```

- Time: O(n · t / w), where w is the machine word size
- Space: O(t / w) words
