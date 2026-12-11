## Hint 1

Joining the strings with a separator breaks as soon as a string contains the separator, and there is
no character that cannot appear.

## Hint 2

Rather than searching for where a string ends, say in advance how long it is.

## Hint 3

Write each string as its length, a marker such as `#`, then the string. When decoding, read digits up
to the first `#`, then take exactly that many characters, whatever they are.
