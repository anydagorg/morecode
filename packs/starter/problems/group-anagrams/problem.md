Two strings are anagrams when one can be made by reordering the letters of the other, using every
letter exactly as often as it appears. Given a list of strings `strs`, put the anagrams together and
return the groups. Neither the order of the groups nor the order inside a group matters.

## Examples

**Example 1**

```
Input: strs = ["tops", "cat", "spot", "act", "pots", "dog"]
Output: [["act", "cat"], ["dog"], ["pots", "spot", "tops"]]
```

**Example 2**

```
Input: strs = [""]
Output: [[""]]
```

**Example 3**

```
Input: strs = ["z"]
Output: [["z"]]
```

## Constraints

- `1 <= len(strs) <= 10^4`
- `0 <= len(strs[i]) <= 100`
- Every string is made of lowercase English letters.
