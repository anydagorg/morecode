## Hint 1

Trying every starting point and extending until a repeat is O(n²) at best. Aim for O(n).

## Hint 2

Think of a window `s[left..right]` that never holds a repeated character, and slide it along.

## Hint 3

When `s[right]` is already in the window, drop characters from the left until it is not. A set of the window's characters makes the test quick.

## Hint 4

After each step the window is valid, so compare its length `right - left + 1` with the best so far.
