A subsequence of a string is what remains after deleting any number of its characters (possibly
none) without reordering the others.

For the strings `text1` and `text2`, find the longest string that is a subsequence of each of
them, and return how many characters it has. If they share no character, that is `0`.

## Examples

**Example 1**

```
Input: text1 = "stripe", text2 = "tire"
Output: 3
```

`"tie"` can be read in order from both strings; so can `"tre"`.

**Example 2**

```
Input: text1 = "planet", text2 = "planet"
Output: 6
```

**Example 3**

```
Input: text1 = "dog", text2 = "cat"
Output: 0
```

## Constraints

- `1 <= len(text1), len(text2) <= 1000`
- Both strings contain only lowercase English letters.
