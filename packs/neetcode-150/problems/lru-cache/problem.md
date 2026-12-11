A cache holds a limited number of entries. When a new one does not fit, a *least recently used*
(LRU) cache throws away the entry that has gone the longest without being used.

Write the class `LRUCache`:

- `LRUCache(capacity)` creates an empty cache that holds at most `capacity` keys.
- `get(key)` returns the value stored for `key`, or `-1` when the cache does not hold it.
- `put(key, value)` stores `value` for `key`, replacing the old value if the key is there. If this
  adds a key beyond the capacity, the least recently used key is removed.

A key counts as used when `put` writes it and when `get` finds it. Both methods should take constant
time on average.

## Examples

**Example 1**

```
Input: capacity = 2, calls = [["put", 1, 10], ["put", 2, 20], ["get", 1], ["put", 3, 30], ["get", 2], ["get", 3]]
Output: [null, null, 10, null, -1, 30]
```

Each call's result, in order; `null` for the calls that return nothing. Reading key `1` made key `2`
the least recently used, so key `2` is the one removed to make room for key `3`.

**Example 2**

```
Input: capacity = 2, calls = [["put", 1, 1], ["put", 2, 2], ["put", 1, 100], ["put", 3, 3], ["get", 1], ["get", 2]]
Output: [null, null, null, null, 100, -1]
```

Writing key `1` again uses it, and replacing a value removes nothing.

**Example 3**

```
Input: capacity = 1, calls = [["get", 7], ["put", 7, 5], ["get", 7], ["put", 8, 6], ["get", 7], ["get", 8]]
Output: [-1, null, 5, null, -1, 6]
```

## Constraints

- `1 <= capacity <= 3000`
- `0 <= key <= 10^4`
- `0 <= value <= 10^5`
- At most `2 * 10^5` calls in total.
