## Hint 1

Scanning the stack for its smallest element takes O(n). What could you store alongside each element
so that the answer is always at hand?

## Hint 2

Keep a second stack: each time you push, push the smaller of the new value and the current minimum.
