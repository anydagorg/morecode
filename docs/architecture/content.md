# Content

The pack format (`morecode-judge::pack`) and the starter pack (`packs/starter/`).

## Decisions

- **D3.** Problems are plain files in packs (`packs/<pack>/problems/<slug>/`).
- **D9.** The starter pack has 18 problems chosen to exercise every case format and checker. Tests
  come from openleetcode; hints, articles and reference solutions from NeetCode; statements are
  rewritten in our own words.

## Pack format v1

A pack is a directory of plain files. `morecode-judge::pack` holds the types, reads a pack with
`pack::load(dir)` and lists everything wrong with one with `pack::validate(dir)`. The example pack
below is [`crates/morecode-judge/tests/fixtures/example/`](../../crates/morecode-judge/tests/fixtures/example/),
and a test keeps it valid.

```
<pack>/
  pack.toml                    format, name, version, licence, sources
  problems/<slug>/
    meta.toml                  title, difficulty, topics, signature, checker, limits, video
    problem.md                 the statement
    hints.md                   ## Hint 1, ## Hint 2, …
    solution.md                the solution article
    reference.py               the reference solution
    starter.py                 what the editor starts with
    check.py                   only with the `custom` checker
    tests/001.json, 002.json…  one case per file
```

A slug is lowercase letters and digits in groups joined by single hyphens (`two-sum`, `3sum`). The
pack's directory name equals its `name`; each problem's directory name is its slug.

### `pack.toml`

```toml
format = 1                     # the pack format; this build reads 1
name = "example"               # a slug, equal to the directory name
version = "0.1.0"              # MAJOR.MINOR.PATCH
licence = "MIT"                # SPDX, for the pack's own content

[[sources]]                    # optional, one per upstream source; feeds NOTICE
name = "Example tests"
url = "https://example.org/tests"
licence = "MIT"
provides = "tests"             # optional: what the pack took from it
```

### `meta.toml`

```toml
title = "Two Sum"
difficulty = "Easy"                        # Easy | Medium | Hard
topics = ["Arrays & Hashing"]              # the starter pack uses NeetCode's roadmap names
video = "https://example.org/videos/two-sum"   # optional; shown as a link, never fetched
examples = [1, 2]                          # optional; case numbers shown as examples (default: the first three)

[signature]
class = "Solution"                         # optional, defaults to Solution
method = "twoSum"
returns = "list[int]"
params = [
  { name = "nums", type = "list[int]" },
  { name = "target", type = "int" },
]

[checker]                                  # optional, defaults to kind = "exact"
kind = "unordered"

[limits]                                   # optional, every key has a default
time_factor = 3.0                          # time limit = factor × the reference's time (D7)
memory_mb = 256
```

Unknown keys are errors, so a typo cannot pass silently.

#### Types

```
value  := int | float | bool | str | ListNode | TreeNode | list[value]
return := value | None
```

| Type | JSON in a case | Notes |
|---|---|---|
| `int` | `3` | 64-bit signed; a float is refused |
| `float` | `2.5` | finite; an integer reads as a float; written back as `2.0`, never `2` |
| `bool` | `true` | |
| `str` | `"abc"` | |
| `list[T]` | `[…]` | nests: `list[list[int]]`, `list[ListNode]` |
| `ListNode` | `[1, 2, 3]` | the values from head to tail; `[]` is `None` |
| `TreeNode` | `[1, null, 2, 3]` | level order, `null` for a missing child; `[]` is `None` |
| `None` | | return type only, for in-place methods |

A tree's root cannot be `null`, and a missing node has no children written: every present node opens
two child slots, every entry fills one, and an entry with no open slot is an error. Trailing `null`s
are allowed and kept as written.

Writing a value and reading it back gives the same value, and the same JSON (a property test covers
every type; floats keep every bit).

#### Checkers

| `kind` | Extra keys | Compares | Needs |
|---|---|---|---|
| `exact` | | equal JSON | |
| `unordered` | | the same multiset of top-level items | a `list[T]` return |
| `unordered-nested` | | each inner list sorted, then the same multiset | a `list[list[T]]` return |
| `float` | `tolerance` (default `1e-5`), `relative` (default `false`) | floats within `tolerance` (absolute), or within `tolerance × abs(expected)` when `relative`; the rest exactly | a return containing `float` |
| `in-place` | `arg` | the named argument after the call, exactly | `returns = "None"` |
| `custom` | | `check.py` decides | a `check.py` |

A `None` return needs `in-place` or `custom`. `check.py` exists exactly when the checker is `custom`.
How each checker compares is the judge's (`docs/architecture/judge.md`); the format only names it.

### `tests/NNN.json`

```json
{"args": [[3, 8, 11, 4], 7], "expected": [0, 3]}
```

- Named `001.json`, `002.json`, … numbered from 1 without gaps (`1000.json` after `999.json`).
- `args` has one value per parameter, in order, each of its parameter's type.
- `expected` is of the return type; with `in-place`, of the named argument's type (its value after
  the call); with `custom`, any JSON, given to `check.py` as is.

### Markdown and Python files

- **`problem.md`**: the statement in our own words. No level-1 heading (the title comes from
  `meta.toml`). By convention it has a description, then `## Examples` (bold `**Example N**`, a code
  block with `Input:` and `Output:`, an optional explanation), then `## Constraints` as a list.
- **`hints.md`**: `## Hint 1`, `## Hint 2`, … numbered from 1 without gaps, each with a non-empty
  Markdown body. Nothing but blank lines before the first; no other level-2 heading (use `###`
  inside a hint). Headings inside fenced code are ignored.
- **`solution.md`**: the solution article, non-empty; level-2 headings per approach.
- **`reference.py`** and **`starter.py`**: each defines `class <class>` with `def <method>(`. The
  check is textual; nothing is run.
- **`check.py`**: the custom checker (its protocol belongs to the checkers issue).

### Example: the whole `two-sum` problem

`problem.md`:

````markdown
You are given a list of integers `nums` and an integer `target`. Find two different positions in
`nums` whose values add up to `target`, and return those two positions in any order.

Every input has exactly one answer, and the same position cannot be used twice.

## Examples

**Example 1**

```
Input: nums = [3, 8, 11, 4], target = 7
Output: [0, 3]
```

`nums[0] + nums[3]` is `3 + 4 = 7`.

**Example 2**

```
Input: nums = [5, 5], target = 10
Output: [0, 1]
```

## Constraints

- `2 <= len(nums) <= 10^4`
- `-10^9 <= nums[i], target <= 10^9`
- Exactly one pair adds up to `target`.
````

`hints.md`:

```markdown
## Hint 1

Checking every pair works, but takes O(n²) time. What would you need to know, at each number, to
find its partner at once?

## Hint 2

For each value `x`, the partner is `target - x`. Keep a dictionary from each value seen so far to
its index.
```

`starter.py`:

```python
class Solution:
    def twoSum(self, nums: list[int], target: int) -> list[int]:
        pass
```

`reference.py`:

```python
class Solution:
    def twoSum(self, nums: list[int], target: int) -> list[int]:
        seen: dict[int, int] = {}
        for i, x in enumerate(nums):
            if target - x in seen:
                return [seen[target - x], i]
            seen[x] = i
        return []
```

`tests/`:

```
001.json  {"args": [[3, 8, 11, 4], 7], "expected": [0, 3]}
002.json  {"args": [[5, 5], 10], "expected": [0, 1]}
003.json  {"args": [[-2, 7, 0, 15, -9], -11], "expected": [0, 4]}
```

`meta.toml` and `pack.toml` are the two shown above; `solution.md` is in the fixture.

### Validation

`pack::validate(dir) -> Vec<Diagnostic>` checks every file and returns every finding, sorted by
path; each `Diagnostic` has a `path` relative to the pack and a one-line `reason`:

```
pack.toml: name `example` differs from the pack's directory name `other`
problems/two-sum/hints.md: missing
problems/two-sum/meta.toml: line 13, column 29: unknown type `integer` (expected int, float, bool, str, ListNode, TreeNode or list[T])
problems/two-sum/tests/002.json: has 1 argument but the signature takes 2 (nums, target)
problems/two-sum/tests/004.json: args[0] (`nums`, list[int]): at [1]: expected int, found a string
```

`pack::load(dir)` returns the whole `Pack` (manifest and problems sorted by slug, with hints split
and cases read) or the same list of diagnostics.

### Public API (`morecode_judge::pack`)

| Item | What |
|---|---|
| `load`, `validate`, `Pack`, `Problem`, `Diagnostic` | read a pack; list what is wrong |
| `Manifest`, `Source`, `FORMAT` | `pack.toml` |
| `Meta`, `Difficulty`, `Signature`, `Param`, `Checker`, `Limits` | `meta.toml`; `Meta::parse`, `to_toml`, `errors`, `expected_type` |
| `ValueType`, `ReturnType` | the type grammar; `FromStr` and `Display` are inverses |
| `Value`, `DecodeError` | a typed case value; `Value::decode(ty, json)`, `encode()` |
| `Case`, `TypedCase` | a case file; `Case::decode(meta)` checks it against the signature |
| `parse_hints`, `statement_errors`, `defines_method` | the Markdown and Python conventions |
| `case_file_name`, `*_FILE`, `*_DIR` | file names |
