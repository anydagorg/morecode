## Hint 1

Each rule says the same thing about a different group of nine cells: no digit twice. Which data
structure tells you quickly whether you have already seen a value?

## Hint 2

Keep one set for every row and one for every column. The boxes need sets too: how do you tell which
box a cell belongs to?

## Hint 3

The cell at row `r`, column `c` is in box `r // 3 * 3 + c // 3`. Visit each filled cell once; if its
digit is already in the set of its row, column or box, the board is invalid.
