## Hint 1

Match from left to right. Without any `*` this is a simple comparison, one character at a time,
where `.` equals everything.

## Hint 2

Look one symbol ahead. If the next one is `*`, you have two options: drop the pair `x*`, or let it
consume one matching character of `s` and stay on the same pair.

## Hint 3

The state is the pair of positions in `s` and `p`. Take care that `s` may be used up while `p` can
still match nothing, as in `a*b*`.

## Hint 4

Remember the answer for each pair, or fill a table from the ends of both strings.
