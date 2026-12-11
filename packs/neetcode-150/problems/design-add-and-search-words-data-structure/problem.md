Build a small dictionary that can be searched with wildcards.

Write the class `WordDictionary`:

- `WordDictionary()` creates an empty dictionary.
- `addWord(word)` adds `word` to it.
- `search(word)` returns `True` when some added word matches `word`. Here `word` may contain dots:
  each `.` stands for exactly one letter, any letter. The other characters must be equal, and so
  must the lengths.

## Examples

**Example 1**

```
Input: calls = [["addWord", "lamp"], ["addWord", "limp"], ["search", "lamp"], ["search", "l.mp"], ["search", "lam"], ["search", ".a.p"]]
Output: [null, null, true, true, false, true]
```

Each call's result, in order; `null` for the calls that return nothing. `lam` is shorter than both
words.

**Example 2**

```
Input: calls = [["search", "."], ["addWord", "go"], ["search", ".o"], ["search", "g."], ["search", "g"]]
Output: [false, null, true, true, false]
```

**Example 3**

```
Input: calls = [["addWord", "sun"], ["addWord", "sit"], ["search", "s.t"], ["search", "..n"], ["search", "s.m"]]
Output: [null, null, true, true, false]
```

## Constraints

- `1 <= len(word) <= 25`
- A word given to `addWord` is made of lowercase English letters.
- A word given to `search` is made of lowercase English letters and at most `2` dots.
- At most `10^4` calls in total.
