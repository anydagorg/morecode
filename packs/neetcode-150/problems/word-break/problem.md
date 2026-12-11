You are given a string `s` and a list of words, `wordDict`. Decide whether `s` can be cut into
pieces so that every piece is one of the words.

Return `True` if such a cut exists and `False` otherwise. A word may be used for as many pieces as
you like, and not every word has to be used.

## Examples

**Example 1**

```
Input: s = "bluebirdblue", wordDict = ["blue", "bird"]
Output: true
```

The pieces are `blue`, `bird` and `blue`.

**Example 2**

```
Input: s = "sunflowers", wordDict = ["sun", "flower"]
Output: false
```

After `sun` and `flower`, the final `s` is left over.

**Example 3**

```
Input: s = "goalspecial", wordDict = ["go", "goal", "goals", "special"]
Output: true
```

Cut it as `goal` and `special`. Taking `goals` first leads nowhere.

## Constraints

- `1 <= len(s) <= 300`
- `1 <= len(wordDict) <= 1000`
- `1 <= len(wordDict[i]) <= 20`
- `s` and every word contain only lowercase English letters.
- The words in `wordDict` are all different.
