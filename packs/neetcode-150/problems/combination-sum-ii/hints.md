## Hint 1

Collecting combinations in a set removes repeats, but the search still does all the repeated work.
Sort the list and see which branches of the search are copies of each other.

## Hint 2

Backtrack over the sorted list, passing down how much of `target` is left. Each entry may be used
once, so the next call starts after the entry you took.

## Hint 3

At one step, skip an entry equal to the one before it that you already tried. And once an entry is
larger than what is left, every later one is too: stop the loop.
