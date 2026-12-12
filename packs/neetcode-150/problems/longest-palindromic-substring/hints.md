## Hint 1

Testing every substring for being a palindrome takes O(n³). A palindrome is symmetric: where could
you start from to build one?

## Hint 2

Every palindrome has a centre. From a centre, move outwards in both directions for as long as the
two characters are equal.

## Hint 3

A centre is either one character (odd length) or the gap between two (even length). Try all
`2n - 1` of them and keep the longest result.
