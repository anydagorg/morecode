## Hint 1

Walk through `s` and decide for each character whether it is kept as the next character of `t`.

## Hint 2

With position `i` in `s` and `j` in `t`, you can always skip `s[i]`. If `s[i] == t[j]`, you may
also use it and advance both.

## Hint 3

If `t` is used up, you have found one way; if only `s` is used up, none. Add the counts of both
branches.

## Hint 4

There are only `m · n` different pairs `(i, j)`. Store them, or fill a table row by row.
