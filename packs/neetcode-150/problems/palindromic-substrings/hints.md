## Hint 1

Testing every substring takes O(n³). A palindrome is symmetric: where could you start from to find
them all?

## Hint 2

Every palindrome has a centre. From a centre, move outwards while the two characters are equal;
each successful step is one more palindrome.

## Hint 3

A centre is either one character (odd length) or the gap between two (even length). Add up the
counts over all `2n - 1` centres.
