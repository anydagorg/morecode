## Hint 1

A separator character fails as soon as a string contains it. What could tell `decode` where each
string ends without looking at its characters?

## Hint 2

Write each string's length, a marker such as `#`, then the string itself. `decode` reads the length
up to the marker and takes that many characters.
