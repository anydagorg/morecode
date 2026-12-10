## Hint 1

Try each word that matches the start of `s`, then solve the same question for what is left. Which
questions get asked more than once?

## Hint 2

There are only `len(s) + 1` different positions to continue from. Record for each whether it works.

## Hint 3

A prefix of length `end` can be cut if, for some `start`, the prefix of length `start` can and
`s[start:end]` is a word. Put the words in a set, and only look back as far as the longest word.
