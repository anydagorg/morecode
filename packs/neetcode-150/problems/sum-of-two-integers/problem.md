You are given two integers `a` and `b`, either of which may be negative. Return their sum, but do
not use the `+` or `-` operators to work it out. Bitwise operators are the intended tool.

The judge checks only the returned value; keeping to the rule is up to you.

## Examples

**Example 1**

```
Input: a = 5, b = 9
Output: 14
```

Both numbers are positive, and together they make 14.

**Example 2**

```
Input: a = -8, b = 3
Output: -5
```

The negative value is the larger in size, so the result stays below zero.

**Example 3**

```
Input: a = 7, b = -7
Output: 0
```

Opposite numbers cancel each other.

## Constraints

- `-1000 <= a, b <= 1000`
