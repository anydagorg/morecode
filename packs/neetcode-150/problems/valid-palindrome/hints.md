## Hint 1

Building the cleaned string and comparing it with its reverse works, but uses O(n) extra space.
Can you compare the characters where they are?

## Hint 2

A palindrome's first character matches its last, its second matches its second to last, and so
on. Keep one position at each end of `s`.

## Hint 3

Move the two positions towards each other, skipping any character that is not a letter or a
digit, and stop as soon as the two differ when lowercased.
