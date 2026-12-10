## Hint 1

Scanning every interval for every query costs O(n · m). Nothing forces you to answer the queries in
the order they came: what if you took them from smallest to largest?

## Hint 2

Sort the intervals by left end. As the query value grows, intervals whose left end has been passed
become candidates.

## Hint 3

Keep the candidates in a min-heap ordered by length, with their right ends. Before reading the top,
pop entries that ended before the current query; they can never match again.
