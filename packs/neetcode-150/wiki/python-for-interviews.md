+++
title = "Python for interviews"
topics = ["Python for interviews"]
overview = "The standard library and the idioms that save code"
+++

The parts of the standard library and the idioms that save the most code. Costs are in
[Big-O at a glance](wiki:big-o).

## collections

```python example
from collections import Counter, defaultdict, deque

counts = Counter("banana")        # {"a": 3, "n": 2, "b": 1}
counts.most_common(2)             # [("a", 3), ("n", 2)]
counts["z"]                       # 0: not a KeyError
same_letters = Counter("listen") == Counter("silent")

graph = defaultdict(list)         # a missing key starts as []
graph["a"].append("b")

queue = deque([1, 2, 3])
queue.appendleft(0)
queue.popleft()                   # 0: O(1), unlike list.pop(0)
```

## heapq and bisect

```python example
import heapq
from bisect import bisect_left, bisect_right

heap: list[tuple[int, str]] = []
heapq.heappush(heap, (2, "b"))
heapq.heappush(heap, (1, "a"))
heapq.heappop(heap)               # (1, "a"): smallest first; negate for largest first

nums = [1, 3, 3, 5]
bisect_left(nums, 3)              # 1: the first position of 3
bisect_right(nums, 3)             # 3: just past the last 3
```

## itertools and functools

```python
from functools import cache
from itertools import accumulate, combinations, pairwise, permutations, product, zip_longest

list(accumulate([1, 2, 3]))       # [1, 3, 6]
list(pairwise("abc"))             # [("a", "b"), ("b", "c")]
list(combinations("abc", 2))      # ab, ac, bc
list(permutations("ab"))          # ab, ba
list(product([0, 1], repeat=2))   # 00, 01, 10, 11
list(zip_longest([1, 2], [3], fillvalue=0))


@cache                            # memoises; the arguments must be hashable
def paths(r: int, c: int) -> int:
    return 1 if r == 0 or c == 0 else paths(r - 1, c) + paths(r, c - 1)
```

## Idioms

```python
nums = [3, 1, 2]
words = ["bb", "a"]

for i, x in enumerate(nums):
    pass
for a, b in zip(nums, nums[1:]):
    pass

words.sort(key=lambda w: (-len(w), w))     # longest first, then alphabetical
biggest = max(words, key=len, default="")
every = all(x > 0 for x in nums)           # stops at the first False
quotient, remainder = divmod(17, 5)
grid = [[0] * 4 for _ in range(3)]         # not [[0] * 4] * 3
columns = list(zip(*grid))                 # the transpose
backwards = nums[::-1]
best = float("inf")                        # larger than any number
code = ord("c") - ord("a")                 # 2; chr() goes back
```

## Recursion

Plain CPython stops at about 1,000 nested calls. MoreCode raises the limit, but in an interview say
so, or use an explicit [stack](wiki:stack).
