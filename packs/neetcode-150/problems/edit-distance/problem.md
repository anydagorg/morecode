You are given two strings, `word1` and `word2`. You want to change `word1` until it reads like
`word2`, one edit at a time. Each edit is one of:

- adding a character at any position,
- removing a character,
- swapping one character for another.

Return the smallest number of edits that does it.

## Examples

**Example 1**

```
Input: word1 = "sunday", word2 = "saturday"
Output: 3
```

Add `a` and `t` after the `s`, then turn the `n` into an `r`.

**Example 2**

```
Input: word1 = "flaw", word2 = "lawn"
Output: 2
```

Remove the `f` and add an `n` at the end.

**Example 3**

```
Input: word1 = "plant", word2 = ""
Output: 5
```

Every character has to be removed.

## Constraints

- `0 <= len(word1), len(word2) <= 500`
- Both words contain only lowercase English letters.
