## Hint 1

Take one stretch of `s`. To make all its characters equal with as few changes as possible, which
letter do you keep?

## Hint 2

Keep its most frequent letter. The stretch is possible when its length minus that letter's count
is at most `k`.

## Hint 3

Checking every stretch is O(n²). Instead slide a window over `s`: extend it on the right, and
move the left end when it needs more than `k` changes.
