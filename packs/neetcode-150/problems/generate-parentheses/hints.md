## Hint 1

You could write all 2^(2n) strings of brackets and keep the valid ones. Most of them are doomed long
before they are finished: when?

## Hint 2

Build a string one character at a time, with backtracking. Which next characters can still lead to a
well-formed string?

## Hint 3

Count the brackets used so far. You may add `(` while fewer than `n` are used, and `)` only while
there are more `(` than `)`. A string of length `2 * n` built this way is always valid.
