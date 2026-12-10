Take a positive integer, square each of its decimal digits and add the squares up. That sum becomes
the new number, and you do the same to it again and again.

For some starting values this eventually produces `1`, after which it stays at `1`. For the others
it goes round a loop that never contains `1`. A number of the first kind is called happy.

Given `n`, return `True` if it is happy and `False` otherwise.

## Examples

**Example 1**

```
Input: n = 23
Output: true
```

23 → 13 → 10 → 1.

**Example 2**

```
Input: n = 4
Output: false
```

4 → 16 → 37 → 58 → 89 → 145 → 42 → 20 → 4, and the loop starts over.

**Example 3**

```
Input: n = 7
Output: true
```

7 → 49 → 97 → 130 → 10 → 1.

## Constraints

- `1 <= n <= 2^31 - 1`
