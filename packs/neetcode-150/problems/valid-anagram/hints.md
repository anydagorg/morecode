## Hint 1

Reordering letters is free, so the order of each string tells you nothing. What does matter?

## Hint 2

Sorting both strings and comparing them works in O(n log n). Can you compare them without sorting?

## Hint 3

Count how often each letter appears in `s` and in `t`. The strings are anagrams exactly when the
two counts are equal.
