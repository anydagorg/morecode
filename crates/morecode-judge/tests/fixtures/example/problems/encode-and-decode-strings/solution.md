## Length prefixes

Before each string, write its length and a `#`. Decoding reads digits up to the `#`, then takes
exactly that many characters, so a `#` inside a string is never mistaken for a marker.

```python
class Solution:
    def encode(self, strs: list[str]) -> str:
        return "".join(f"{len(s)}#{s}" for s in strs)

    def decode(self, s: str) -> list[str]:
        out, i = [], 0
        while i < len(s):
            j = s.index("#", i)
            n = int(s[i:j])
            out.append(s[j + 1 : j + 1 + n])
            i = j + 1 + n
        return out
```

**Complexity:** O(n) time and space, n being the total length of the strings.
