## Hint 1

Deciding for each region whether it is enclosed works, but the opposite question is easier: which
`"O"` cells are certainly safe?

## Hint 2

A region survives exactly when it touches the edge. Search outwards from every `"O"` on the border
and mark everything you reach with a third letter.

## Hint 3

Then make one pass over the board: marked cells go back to `"O"`, and every other cell becomes
`"X"`.
