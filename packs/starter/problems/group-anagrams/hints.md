## Hint 1

Sorting each string gives anagrams the same key, at O(m · n log n) for `m` strings of length `n`. Can you avoid sorting?

## Hint 2

Anagrams are defined only by how many times each letter appears. How could that description be used as a key?

## Hint 3

Count the 26 letters of each string and use the counts, as a tuple, as the key of a dictionary of groups.
