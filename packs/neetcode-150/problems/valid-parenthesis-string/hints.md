## Hint 1

Trying all three choices for every `*` takes exponential time. While reading from the left, what
is the only thing about the choices so far that matters later?

## Hint 2

It is the number of `(` still open. It can never be negative, and it must be zero at the end.

## Hint 3

The open counts that are possible after each character form an unbroken range, so it is enough to
keep its smallest and largest value.
