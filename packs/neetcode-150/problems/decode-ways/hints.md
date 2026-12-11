## Hint 1

Look at how a reading can end: its last letter used either the last digit alone, or the last two
digits together.

## Hint 2

The number of ways to read a prefix is the sum over those two endings, each counted only if it is a
real letter: a single digit from `1` to `9`, or a pair from `10` to `26`.

## Hint 3

Go left to right and keep only the counts for the two previous prefixes. The empty prefix has one
way.
