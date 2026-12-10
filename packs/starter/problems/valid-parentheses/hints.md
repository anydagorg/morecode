## Hint 1

Repeatedly deleting adjacent pairs like `()` works but costs O(n²). Which data structure remembers what is still open?

## Hint 2

The bracket that must close first is the one opened last. Push opening brackets on a stack; when a closing one arrives, check the top.

## Hint 3

Fail at once on a mismatch or an empty stack. At the end the stack must be empty.
