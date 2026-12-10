## Hint 1

The letters matter only through how often each appears, and there are at most 26 of them.

## Hint 2

When several letters are free to run, take the one with the most jobs left: it is the one most
likely to force idle slots later.

## Hint 3

Simulate with a max-heap of remaining counts and a queue of letters that are cooling down, each
with the slot after which it returns to the heap.

## Hint 4

There is also a direct formula. Look at the letter with the highest count and the gaps its copies
force between them.
