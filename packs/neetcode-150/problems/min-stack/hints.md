## Hint 1

Looking through the whole stack in `getMin` takes O(n). What could you write down while pushing, so
that the answer is already there?

## Hint 2

The values below the top never change while it is there. So the smallest value of the stack, at each
height, can be worked out once.

## Hint 3

Keep a second stack beside the first: each entry is the smallest value from the bottom up to that
height. Push to and pop from both together.
