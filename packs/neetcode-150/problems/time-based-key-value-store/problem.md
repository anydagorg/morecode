Build a key-value store that remembers the past: setting a key again does not erase its earlier
values, and a lookup asks what the key held at a given moment.

Write the class `TimeMap`:

- `TimeMap()` creates an empty store.
- `set(key, value, timestamp)` records that `key` holds `value` from time `timestamp` on.
- `get(key, timestamp)` returns the value recorded for `key` at the latest time that is not after
  `timestamp`. When there is none, it returns the empty string `""`.

Each call to `set` has a larger `timestamp` than every `set` before it. The times given to `get`
come in any order.

## Examples

**Example 1**

```
Input: calls = [["set", "door", "open", 3], ["get", "door", 3], ["get", "door", 9], ["set", "door", "shut", 10], ["get", "door", 9], ["get", "door", 10]]
Output: [null, "open", "open", null, "open", "shut"]
```

Each call's result, in order; `null` for the calls that return nothing. At time `9` the door is
still `open`, even after the later change has been recorded.

**Example 2**

```
Input: calls = [["get", "lamp", 5], ["set", "lamp", "on", 8], ["get", "lamp", 7], ["get", "lamp", 8]]
Output: ["", null, "", "on"]
```

Before time `8` nothing was recorded for `lamp`.

**Example 3**

```
Input: calls = [["set", "a", "x1", 1], ["set", "b", "y1", 2], ["set", "a", "x2", 4], ["get", "a", 3], ["get", "b", 3], ["get", "a", 100], ["get", "c", 100]]
Output: [null, null, null, "x1", "y1", "x2", ""]
```

## Constraints

- `1 <= len(key), len(value) <= 100`
- Keys and values are made of lowercase English letters and digits.
- `1 <= timestamp <= 10^7`
- The timestamps of the calls to `set` are strictly increasing.
- At most `2 * 10^5` calls in total.
