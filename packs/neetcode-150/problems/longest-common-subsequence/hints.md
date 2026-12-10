## Hint 1

Compare the first characters of the two strings. What can you do when they match, and what are your
options when they do not?

## Hint 2

On a match, count one and drop that character from both. Otherwise, drop it from one string or the
other and take the better result.

## Hint 3

There is one subproblem for each pair of positions, so fill a table of size
`len(text1) × len(text2)`. Each row needs only the row before it.
