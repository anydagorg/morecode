A school offers `numCourses` courses, numbered from 0 to `numCourses - 1`. Some courses depend on
others: a pair `[a, b]` in `prerequisites` means that course `b` has to be completed before course
`a` may be started.

Decide whether there is an order in which every course can be completed. Return `True` if there is
and `False` if there is not.

## Examples

**Example 1**

```
Input: numCourses = 4, prerequisites = [[1, 0], [2, 0], [3, 1], [3, 2]]
Output: true
```

Taking the courses in the order 0, 1, 2, 3 respects every pair.

**Example 2**

```
Input: numCourses = 4, prerequisites = [[1, 0], [2, 1], [3, 2], [1, 3]]
Output: false
```

Courses 1, 2 and 3 each wait for another of the three, so none of them can ever start.

**Example 3**

```
Input: numCourses = 3, prerequisites = []
Output: true
```

## Constraints

- `1 <= numCourses <= 2000`
- `0 <= len(prerequisites) <= 5000`
- `len(prerequisites[i]) == 2`
- `0 <= a, b < numCourses` for every pair `[a, b]`
- No pair appears twice.
