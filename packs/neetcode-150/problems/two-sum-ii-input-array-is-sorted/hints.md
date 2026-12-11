## Hint 1

Trying every pair takes O(n²) time and ignores that the list is sorted. How can the order help?

## Hint 2

Look at the smallest and the largest value together. If their sum is more than `target`, can the
largest value be part of the answer at all?

## Hint 3

Keep one pointer at each end. Move the right one inwards when the sum is too big, and the left one
when it is too small, until the sum is exactly `target`.
