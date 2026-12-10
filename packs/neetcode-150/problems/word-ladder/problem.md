A **word ladder** climbs from `beginWord` to `endWord` one rung at a time. Each rung changes
exactly one letter of the word before it, and every word after the first must be taken from
`wordList`. The starting word does not have to be in the list.

Return how many words the shortest such ladder contains, counting both the first and the last, or
`0` if `endWord` cannot be reached.

## Examples

**Example 1**

```
Input: beginWord = "cat", endWord = "dog", wordList = ["cot", "dot", "dog", "cog", "bat"]
Output: 4
```

One shortest ladder is `cat`, `cot`, `cog`, `dog`.

**Example 2**

```
Input: beginWord = "cat", endWord = "dog", wordList = ["cot", "dot", "cog", "bat"]
Output: 0
```

The goal word is missing from the list.

**Example 3**

```
Input: beginWord = "a", endWord = "z", wordList = ["m", "z"]
Output: 2
```

Single letters differ in one letter, so one step is enough.

## Constraints

- `1 <= len(beginWord) <= 10`
- `len(endWord) == len(beginWord)`
- `1 <= len(wordList) <= 5000`
- Every word in `wordList` has the length of `beginWord`.
- All words consist of lowercase English letters.
- `beginWord != endWord`
- No word appears twice in `wordList`.
