## Hint 1

Trying every pair of a buying day and a later selling day is O(n²). Can one pass be enough?

## Hint 2

Suppose you sell on day `i`. Which of the earlier days would you want to have bought on?

## Hint 3

The cheapest one so far. Walk the days keeping the lowest price seen, and the best difference
between the current price and that low.
