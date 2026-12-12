You need to complete `numCourses` courses, numbered `0` to `numCourses - 1`, taking one at a time.
Each pair `[a, b]` in `prerequisites` says that course `b` has to be finished before course `a` can
be started.

Return an order in which to take all of the courses that breaks none of these rules. When several
orders work, any one of them is accepted. When no order works, because some courses depend on each
other in a circle, return an empty list.

## Examples

**Example 1**

```
Input: numCourses = 3, prerequisites = [[0, 2], [1, 0]]
Output: [2, 0, 1]
```

Course 2 unlocks course 0, which unlocks course 1. This is the only valid order.

**Example 2**

```
Input: numCourses = 4, prerequisites = [[2, 0], [2, 1], [3, 2]]
Output: [0, 1, 2, 3]
```

`[1, 0, 2, 3]` is accepted as well.

**Example 3**

```
Input: numCourses = 2, prerequisites = [[0, 1], [1, 0]]
Output: []
```

Each course waits for the other.

## Constraints

- `1 <= numCourses <= 2000`
- `0 <= len(prerequisites) <= numCourses * (numCourses - 1)`
- `len(prerequisites[i]) == 2`
- `0 <= a, b < numCourses` and `a != b`
- No pair appears twice.
