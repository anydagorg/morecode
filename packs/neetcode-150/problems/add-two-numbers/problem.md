Each of the linked lists `l1` and `l2` spells out a non-negative whole number, one digit per node,
beginning with the **ones digit**. The number 742, for instance, is the list `2 -> 4 -> 7`.

Work out the sum of the two numbers and return it as a linked list written the same way, ones digit
first.

## Examples

**Example 1**

```
Input: l1 = [7, 1, 6], l2 = [5, 9, 2]
Output: [2, 1, 9]
```

The lists stand for 617 and 295, and 617 + 295 = 912.

**Example 2**

```
Input: l1 = [8, 6], l2 = [5, 4, 9]
Output: [3, 1, 0, 1]
```

68 + 945 = 1013, one digit longer than either input.

**Example 3**

```
Input: l1 = [0], l2 = [0]
Output: [0]
```

## Constraints

- Each list has between `1` and `100` nodes.
- `0 <= Node.val <= 9`
- Neither number is written with extra zeros at its high end: the last node of a list is `0` only
  when the number is zero itself.
