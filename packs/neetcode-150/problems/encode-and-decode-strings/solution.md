## Escaping the Separator

End every string with a separator, and make sure the separator cannot be mistaken for text: write
each `/` of a string as `//`, and end the string with `/;`. Reading the result, a `/` is always
followed by the character that says what it means.

```python
class Solution:
    def encode(self, strs: list[str]) -> str:
        return "".join(s.replace("/", "//") + "/;" for s in strs)

    def decode(self, s: str) -> list[str]:
        strs, current, i = [], [], 0
        while i < len(s):
            if s[i] != "/":
                current.append(s[i])
                i += 1
                continue
            if s[i + 1] == "/":
                current.append("/")
            else:
                strs.append("".join(current))
                current = []
            i += 2
        return strs
```

- Time: O(m + n), for `n` strings of `m` characters in all
- Space: O(m + n)

## Length Prefix

Write each string as its length, then `#`, then the string. The decoder reads the length up to the
first `#` and takes that many characters without looking at them, so nothing in a string can
confuse it.

```python
class Solution:
    def encode(self, strs: list[str]) -> str:
        return "".join(f"{len(s)}#{s}" for s in strs)

    def decode(self, s: str) -> list[str]:
        strs, i = [], 0
        while i < len(s):
            marker = s.index("#", i)
            end = marker + 1 + int(s[i:marker])
            strs.append(s[marker + 1 : end])
            i = end
        return strs
```

- Time: O(m + n)
- Space: O(m + n)
