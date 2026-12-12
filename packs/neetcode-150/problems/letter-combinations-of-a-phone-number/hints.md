## Hint 1

Keep a table from each digit to its letters. Choosing the word is then one decision per digit.

## Hint 2

Backtrack over the digits: for each letter of the current key, add it and move to the next digit.
A word is complete when there are no digits left.

## Hint 3

Handle the empty string on its own: the recursion would otherwise return one empty word.
