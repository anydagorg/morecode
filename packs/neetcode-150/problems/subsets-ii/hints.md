## Hint 1

You could generate every subset by position and drop the repeats with a set. Can you avoid creating
the repeats in the first place?

## Hint 2

Sort the list first, so equal values sit next to each other. Then look at which recursive calls
would build the same group twice.

## Hint 3

When choosing the next value to add, do not try a value equal to one you have already tried at the
same step: skip `nums[i]` if `i > start` and `nums[i] == nums[i - 1]`.
