## Hint 1

Testing every substring is at least O(n²). What do you have to know about a substring to tell
whether it covers `t`?

## Hint 2

Only how many times each character occurs in it. Slide a window over `s`: extend it on the right
until it covers `t`.

## Hint 3

Once it does, shrink it from the left for as long as it still covers `t`, recording the shortest
window seen. Then carry on extending.

## Hint 4

Do not compare all the counts at every step. Keep one number saying how much is still missing,
and update it only when a count crosses what `t` needs.
