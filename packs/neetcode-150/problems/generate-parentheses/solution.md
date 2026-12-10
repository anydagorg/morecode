## Brute force

Generate every string of `n` pairs' length over `(` and `)`, and keep those in which the number of
open brackets never drops below zero and ends at zero.

```python
from itertools import product


class Solution:
    def generateParenthesis(self, n: int) -> list[str]:
        def balanced(chars: tuple[str, ...]) -> bool:
            depth = 0
            for c in chars:
                depth += 1 if c == "(" else -1
                if depth < 0:
                    return False
            return depth == 0

        return ["".join(chars) for chars in product("()", repeat=2 * n) if balanced(chars)]
```

- Time: O(4^n · n)
- Space: O(n) besides the answer

## Backtracking

Only ever write a character that keeps the string completable: `(` while fewer than `n` have been
used, `)` while one is open. No finished string needs checking.

```python
class Solution:
    def generateParenthesis(self, n: int) -> list[str]:
        strings: list[str] = []

        def extend(prefix: str, opened: int, closed: int) -> None:
            if closed == n:
                strings.append(prefix)
                return
            if opened < n:
                extend(prefix + "(", opened + 1, closed)
            if closed < opened:
                extend(prefix + ")", opened, closed + 1)

        extend("", 0, 0)
        return strings
```

The number of results is the n-th Catalan number, about 4^n / n^1.5.

- Time: O(4^n / √n)
- Space: O(n) besides the answer

## Dynamic programming

Every well-formed string starts with a `(` that has one matching `)`. It splits the string uniquely
into `(inside)after`, where `inside` and `after` are well formed and use `pairs - 1` pairs between
them.

```python
class Solution:
    def generateParenthesis(self, n: int) -> list[str]:
        by_pairs: list[list[str]] = [[""]]
        for pairs in range(1, n + 1):
            by_pairs.append(
                [
                    f"({inside}){after}"
                    for used in range(pairs)
                    for inside in by_pairs[used]
                    for after in by_pairs[pairs - 1 - used]
                ]
            )
        return by_pairs[n]
```

- Time: O(4^n / √n)
- Space: O(4^n / √n), for the results of the smaller sizes
