Write the decimal digits of the integer `x` in the opposite order, keeping its sign, and return the
number you get. Zeros that end up in front are dropped.

`x` fits in a signed 32-bit integer, but its mirror image might not. If the result would fall
outside `[-2^31, 2^31 - 1]`, return `0` instead. As an extra challenge, never hold a value that
needs 64 bits.

## Examples

**Example 1**

```
Input: x = 4821
Output: 1284
```

**Example 2**

```
Input: x = -9300
Output: -39
```

**Example 3**

```
Input: x = 2000000008
Output: 0
```

Reversed, this is `8000000002`, which is too large for 32 bits.

## Constraints

- `-2^31 <= x <= 2^31 - 1`
