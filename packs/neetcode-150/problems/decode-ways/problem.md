A message written in capital letters was turned into digits by writing each letter's position in
the alphabet: `'A'` as `"1"`, `'B'` as `"2"`, and so on up to `'Z'` as `"26"`. The numbers were
then joined with nothing between them, so the same digits can often be read in more than one way.

Given the digit string `s`, return how many different messages could have produced it. A letter's
number never has a leading zero (`"06"` does not stand for `'F'`). If no message fits, return `0`.

## Examples

**Example 1**

```
Input: s = "1212"
Output: 5
```

The readings are 1 2 1 2, 12 1 2, 1 21 2, 1 2 12 and 12 12.

**Example 2**

```
Input: s = "2101"
Output: 1
```

The `0` can only belong to `10`, which leaves 2 10 1.

**Example 3**

```
Input: s = "100"
Output: 0
```

The last `0` cannot be read: there is no letter `0` or `00`.

## Constraints

- `1 <= len(s) <= 100`
- `s` contains only digits and may start with zeros.
- The answer fits in a signed 32-bit integer.
