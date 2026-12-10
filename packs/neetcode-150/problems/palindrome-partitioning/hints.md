## Hint 1

Between any two neighbouring characters you either cut or you don't. How would you walk through all
of those choices?

## Hint 2

Backtrack on the position where the next piece starts. Try every end for that piece, and only
continue when the piece is a palindrome.

## Hint 3

When the start position reaches the end of the string, the pieces collected form one answer: save a
copy.
