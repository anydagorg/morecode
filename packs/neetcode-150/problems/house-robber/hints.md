## Hint 1

At each house there are only two choices: take its money, or leave it. How does each choice limit
what comes next?

## Hint 2

Let `best(i)` be the most you can take from the first `i` houses. Either house `i - 1` is left,
giving `best(i - 1)`, or it is taken, giving `best(i - 2) + nums[i - 1]`.

## Hint 3

Each value of `best` depends only on the two before it, so two variables are enough.
