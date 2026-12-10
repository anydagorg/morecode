## Hint 1

A set of values already seen finds the repeat at once, but uses O(n) memory. Notice that every
value is also a valid index into `nums`.

## Hint 2

Read `nums[i]` as a pointer from position `i` to position `nums[i]`. Walking from position `0` then
behaves like a linked list. Two positions pointing at the same place means that list has a cycle.

## Hint 3

The repeated value is where the cycle begins. Floyd's slow and fast pointers find a meeting point
inside the cycle; then one pointer from `0` and one from the meeting point, both moving one step at
a time, meet at the entrance.
