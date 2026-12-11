## Hint 1

You can turn the number into a string and reverse it. Can you do it with arithmetic alone?

## Hint 2

`x % 10` is the last digit and `x // 10` removes it. Build the answer one digit at a time with
`result * 10 + digit`. Handle the sign separately, because Python rounds negative division down.

## Hint 3

Before adding a digit, check that `result * 10 + digit` will stay within the limit, by comparing
`result` with `(limit - digit) // 10`.
