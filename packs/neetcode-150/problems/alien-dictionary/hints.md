## Hint 1

What does one pair of neighbouring words tell you about the alphabet? Look at the first position
where they differ.

## Hint 2

That position gives one rule, "this letter comes before that one", and nothing after it matters.
Collect the rules from every neighbouring pair as arrows in a graph of letters. Watch for a word
that is followed by its own beginning.

## Hint 3

You need an order of the nodes that follows every arrow: a topological sort. If the graph has a
cycle, there is no such order.
