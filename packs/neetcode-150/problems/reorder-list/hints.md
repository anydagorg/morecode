## Hint 1

With all the nodes in a Python list you can take them from both ends. That costs O(n) extra space;
can the links alone do it?

## Hint 2

Look at the result for `[1, 2, 3, 4, 5]`: it is the first half, `[1, 2, 3]`, interleaved with the
second half read backwards, `[5, 4]`.

## Hint 3

Find the middle with a slow and a fast pointer, cut the list there, reverse the second half, then
merge the two halves one node at a time.
