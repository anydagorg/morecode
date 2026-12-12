## Hint 1

Scanning forward from every day takes O(n²). Turn it around: when you reach a warm day, which
earlier days does it answer?

## Hint 2

Keep the days that are still waiting for a warmer one. Their temperatures never increase from the
oldest to the newest. Why?

## Hint 3

Keep those days' indices on a stack. For each new day, pop every day on top that is colder; its
answer is the difference of the indices. Then push the new day.
