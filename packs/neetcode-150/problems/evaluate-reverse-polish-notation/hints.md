## Hint 1

An operator always applies to the two most recent values that have not been used yet. Which data
structure hands you the most recent item first?

## Hint 2

Push each number onto a stack. On an operator, pop two values, combine them, and push the result
back. What is left at the end?

## Hint 3

Mind the order: the first value popped is the right-hand side. And `//` rounds down, not toward zero,
so negative quotients need care.
