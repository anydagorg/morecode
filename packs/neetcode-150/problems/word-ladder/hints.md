## Hint 1

Treat each word as a node, linked to the words that differ from it in one letter. What are you
looking for in that graph?

## Hint 2

You want a shortest path in an unweighted graph, so use a breadth-first search from `beginWord`.

## Hint 3

Comparing every pair of words to find the links is too slow for 5000 words. Instead, generate a
word's neighbours: change each position to each of the 26 letters, or group words by patterns such
as `h*t`.

## Hint 4

Remove a word from the set as soon as it is queued: the first time you reach it is by a shortest
route.
