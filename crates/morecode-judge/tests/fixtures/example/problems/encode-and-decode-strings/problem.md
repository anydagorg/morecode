Write two methods: `encode` turns a list of strings into one string, and `decode` turns that string
back into the same list. The strings may hold any character, including whatever separator you might
think of using.

The judge calls `encode` on one instance and `decode` on another, so the encoded string has to carry
everything.

## Examples

**Example 1**

```
Input: strs = ["neet", "code", "love", "you"]
Output: ["neet", "code", "love", "you"]
```

`decode(encode(strs))` gives back `strs`.

**Example 2**

```
Input: strs = ["we", "say", ":", "yes"]
Output: ["we", "say", ":", "yes"]
```

## Constraints

- `0 <= len(strs) <= 200`
- `0 <= len(strs[i]) <= 200`
- `encode` returns a `str`.
