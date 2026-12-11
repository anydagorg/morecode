## Hint 1

Multiplying by `x` one time after another takes `|n|` steps, which is billions here. Can one
multiplication do more work?

## Hint 2

`x^6` is `(x^3)` squared, and `x^7` is `(x^3)` squared times `x`. Halving the exponent each time
needs only about 31 steps.

## Hint 3

Solve for `|n|` first. For a negative `n`, return one divided by that result.
