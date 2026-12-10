Clean up a string `s` in two steps: turn every uppercase letter into lowercase, then throw away
every character that is neither a letter nor a digit. The string is a **palindrome** if what is
left reads the same from either end.

Return `True` if `s` is a palindrome in this sense, and `False` otherwise.

## Examples

**Example 1**

```
Input: s = "Step on no pets!"
Output: true
```

The cleaned string is `"steponnopets"`.

**Example 2**

```
Input: s = "open a door"
Output: false
```

The cleaned string is `"openadoor"`, which backwards is `"roodanepo"`.

**Example 3**

```
Input: s = ":- "
Output: true
```

Nothing is left after cleaning, and an empty string counts as a palindrome.

## Constraints

- `1 <= len(s) <= 2 * 10^5`
- `s` contains only printable ASCII characters (codes 32 to 126).
