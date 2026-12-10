A processor has a list of jobs to run. Each job is named by a capital letter in `tasks`, and several
jobs may share a letter. Time passes in equal slots, and in each slot the processor either runs one
job or sits idle.

There is a cooldown rule: after running a job, at least `n` further slots must go by before another
job **with the same letter** may run. You choose the order of the jobs freely.

Return the fewest slots, idle ones included, in which every job can be run.

## Examples

**Example 1**

```
Input: tasks = ["A", "A", "A", "B", "C"], n = 2
Output: 7
```

One best schedule is A, B, C, A, idle, idle, A.

**Example 2**

```
Input: tasks = ["X", "Y", "X", "Y", "Z"], n = 1
Output: 5
```

X, Y, Z, X, Y never needs to wait.

**Example 3**

```
Input: tasks = ["Q", "Q", "Q"], n = 0
Output: 3
```

## Constraints

- `1 <= len(tasks) <= 10^4`
- `tasks[i]` is an uppercase English letter.
- `0 <= n <= 100`
