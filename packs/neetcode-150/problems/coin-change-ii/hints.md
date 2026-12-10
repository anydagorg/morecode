## Hint 1

To avoid counting the same coins in a different order, decide about one coin value at a time and
never go back to an earlier one.

## Hint 2

At coin `i` with some amount left, you either use that coin once more (and stay at `i`) or give up
on it (and move to `i + 1`). Add the two counts.

## Hint 3

The state is just the coin index and the remaining amount, so store each result instead of
recomputing it.

## Hint 4

Filled bottom-up, one list over the amounts is enough if you loop over the coins on the outside.
