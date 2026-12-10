An unfamiliar language is written with lowercase English letters, but its alphabet runs in an
order of its own. You are given `words`, a list taken from one of its dictionaries, which claims to
be sorted by that order.

As in any dictionary, two words are ranked by the first position where their letters differ, and a
word comes before any longer word that begins with it.

Return a string that lists every letter used in `words` exactly once, arranged in an alphabet order
under which the list really is sorted. If several orders work, any one of them is accepted. If no
order can make the list sorted, return `""`.

## Examples

**Example 1**

```
Input: words = ["ba", "bc", "ac", "cab"]
Output: "bac"
```

`"bc"` before `"ac"` puts `b` ahead of `a`, and `"ba"` before `"bc"` puts `a` ahead of `c`.

**Example 2**

```
Input: words = ["za", "zb", "ya"]
Output: "azby"
```

All that is known is that `a` precedes `b` and `z` precedes `y`, so orders such as `"zyab"` are
accepted too.

**Example 3**

```
Input: words = ["m", "n", "m"]
Output: ""
```

`m` cannot be both before and after `n`.

**Example 4**

```
Input: words = ["tree", "tr"]
Output: ""
```

A word can never come after a longer word that starts with it, whatever the alphabet.

## Constraints

- `1 <= len(words) <= 100`
- `1 <= len(words[i]) <= 100`
- `words[i]` is made of lowercase English letters.
- The same word may appear more than once.
