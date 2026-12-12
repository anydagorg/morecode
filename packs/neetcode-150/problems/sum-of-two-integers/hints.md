## Hint 1

Add two binary numbers by hand. At each position, which bit do you write down, and when do you carry?

## Hint 2

`a ^ b` is the sum without any carries, and `(a & b) << 1` is the carries. Adding those two gives the
same total, so repeat until there is no carry.

## Hint 3

Python integers have no fixed width, so a carry from a negative number never falls off the end. Keep
only 32 bits with a mask, and turn the result back into a negative number if bit 31 is set.
