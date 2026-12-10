## Convert to integers

Read each list into an integer, add them and write the digits of the result into a new list.
Python's integers have no size limit, so this works, but in most languages 100 digits would
overflow, and an interviewer will usually want the digit-by-digit method.

- Time: O(n + m) arithmetic operations on big numbers
- Space: O(n + m)

## Recursion

Add the current two digits and the carry, make a node for the ones digit of that total, and let a
recursive call build the rest of the list.

```python
class Solution:
    def addTwoNumbers(
        self, l1: "ListNode | None", l2: "ListNode | None"
    ) -> "ListNode | None":
        def add(a: "ListNode | None", b: "ListNode | None", carry: int):
            if not a and not b and not carry:
                return None
            total = carry + (a.val if a else 0) + (b.val if b else 0)
            rest = add(a and a.next, b and b.next, total // 10)
            return ListNode(total % 10, rest)

        return add(l1, l2, 0)
```

- Time: O(max(n, m))
- Space: O(max(n, m)) for the call stack

## One pass with a carry

The same steps in a loop. A dummy node before the head avoids treating the first digit specially,
and testing `carry` in the loop condition adds the final extra digit when there is one.

```python
class Solution:
    def addTwoNumbers(
        self, l1: "ListNode | None", l2: "ListNode | None"
    ) -> "ListNode | None":
        dummy = tail = ListNode()
        carry = 0
        while l1 or l2 or carry:
            total = carry
            if l1:
                total += l1.val
                l1 = l1.next
            if l2:
                total += l2.val
                l2 = l2.next
            carry, digit = divmod(total, 10)
            tail.next = ListNode(digit)
            tail = tail.next
        return dummy.next
```

- Time: O(max(n, m))
- Space: O(1) besides the result
