Two non-negative whole numbers arrive as strings of decimal digits, `num1` and `num2`, and each may
be hundreds of digits long. Return their product, written the same way, with no leading zeros.

Do the arithmetic digit by digit: don't turn either string as a whole into an integer, and don't use
a big-number library.

## Examples

**Example 1**

```
Input: num1 = "41", num2 = "27"
Output: "1107"
```

**Example 2**

```
Input: num1 = "999", num2 = "999"
Output: "998001"
```

**Example 3**

```
Input: num1 = "5021", num2 = "0"
Output: "0"
```

## Constraints

- `1 <= len(num1), len(num2) <= 200`
- Both strings contain only the digits `0` to `9`.
- Neither number has a leading zero, unless it is `"0"` itself.
