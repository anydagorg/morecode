A list of strings has to travel as a single string, and arrive as the same list. Write both ends:

- `encode(strs)` turns the list into one string.
- `decode(s)` turns a string made by `encode` back into the list.

The two run on separate instances of the class, so everything `decode` needs must be in the string
itself. The strings may hold any characters, including the ones you might want to use as
separators.

## Examples

**Example 1**

```
Input: strs = ["north", "south", "east"]
Output: ["north", "south", "east"]
```

What `decode(encode(strs))` gives back. The encoded string in between is up to you.

**Example 2**

```
Input: strs = ["a,b", "#4#", ""]
Output: ["a,b", "#4#", ""]
```

Punctuation and an empty string must survive the trip.

**Example 3**

```
Input: strs = []
Output: []
```

An empty list is not the same as a list holding one empty string, `[""]`.

## Constraints

- `0 <= len(strs) <= 200`
- `0 <= len(strs[i]) <= 200`
- A string may contain any Unicode characters.
