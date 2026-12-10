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
  pack.toml                    format, name, version, licence, problem order, sources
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
pack's directory name equals its `name`; each problem's directory name is its slug. Hidden entries
(a name starting with `.`, such as `.DS_Store` or `.git`) in `problems/` and `tests/` are not part of
the pack and are ignored.

### `pack.toml`

```toml
format = 1                     # the pack format; this build reads 1
name = "example"               # a slug, equal to the directory name
version = "0.1.0"              # MAJOR.MINOR.PATCH
licence = "MIT"                # SPDX, for the pack's own content
problems = ["two-sum"]         # optional: the display order, by slug

[[sources]]                    # optional, one per upstream source; feeds NOTICE
name = "Example tests"
url = "https://example.org/tests"
licence = "MIT"
provides = "tests"             # optional: what the pack took from it
```

`problems` gives the order the pack's problems are shown in. Each entry is a problem of the pack
(a directory under `problems/`), listed once. Problems it does not list come after the listed ones,
sorted by slug; without it, every problem is sorted by slug.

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

Unknown keys are errors, so a typo cannot pass silently. That includes a key that belongs to another
checker kind: `kind = "exact"` with `tolerance = 0.5` is an error.

#### Types

```
value  := int | float | bool | str | ListNode | TreeNode | list[value]
return := value | None
```

| Type | JSON in a case | Notes |
|---|---|---|
| `int` | `3` | 64-bit signed, −9223372036854775808 to 9223372036854775807; a float is refused, and an integer outside that range is an error that names the range |
| `float` | `2.5` | finite; an integer reads as a float; written back as `2.0`, never `2` |
| `bool` | `true` | |
| `str` | `"abc"` | |
| `list[T]` | `[…]` | nests: `list[list[int]]`, `list[ListNode]` |
| `ListNode` | `[1, 2, 3]` | the values from head to tail; `[]` is `None` |
| `TreeNode` | `[1, null, 2, 3]` | level order, `null` for a missing child; `[]` is `None`; trailing `null`s are dropped |
| `None` | | return type only, for in-place methods |

A tree's root cannot be `null`, and a missing node has no children written: every present node opens
two child slots, every entry fills one, and an entry with no open slot is an error. Trailing `null`s
are allowed and dropped on reading, before that check: `[1, null, null, null]` is the tree `[1]`.

**Canonical form.** A value may be written more than one way; it has one canonical form, which is
what `Value::encode` writes and what `pack::load` stores:

- a `float` has a fractional part or an exponent: `[1, 2]` as `list[float]` is `[1.0, 2.0]`;
- a `TreeNode` has no trailing `null`s: `[1, 2, null]` is `[1, 2]`.

So a harness's output can be compared with a stored `expected` as JSON. Reading any spelling and
writing it gives the canonical form, and writing a value and reading it back gives the same value
and the same canonical JSON (property tests cover both, for every type; floats keep every bit).

#### Checkers

| `kind` | Extra keys | Compares | Needs |
|---|---|---|---|
| `exact` | | equal JSON | |
| `unordered` | | the same multiset of top-level items | a `list[T]` return |
| `unordered-nested` | | each inner list sorted, then the same multiset | a `list[list[T]]` return |
| `float` | `tolerance` (default `1e-5`), `relative` (default `false`) | floats within `tolerance` (absolute), or within `tolerance × abs(expected)` when `relative`; the rest exactly | a return containing `float` |
| `in-place` | `arg` | the named argument after the call, exactly | `returns = "None"` |
| `custom` | | [`check.py`](#checkpy) decides | a `check.py`; any return type, `None` included |

Each kind takes only the keys in its row. A `None` return needs `in-place` or `custom`. `check.py`
exists exactly when the checker is `custom`.
How each checker compares, and the reasons it gives, are in [`judge.md`](judge.md#checkers).

### `tests/NNN.json`

```json
{"args": [[3, 8, 11, 4], 7], "expected": [0, 3]}
```

- Named `001.json`, `002.json`, … numbered from 1 without gaps (`1000.json` after `999.json`); the
  numbers are compared as numbers, and `000.json` is an error. A file that is named right but does
  not parse is reported as such, not also as a gap.
- `args` has one value per parameter, in order, each of its parameter's type.
- `expected` is of the return type; with `in-place`, of the named argument's type (its value after
  the call); with `custom`, any JSON, given to `check.py` as is.
- `pack::load` stores each case in canonical form (`Case::canonical`): `args` and `expected` are
  re-encoded, except `expected` under `custom`, which stays exactly as written.

### Markdown and Python files

- **`problem.md`**: the statement in our own words. No level-1 heading (the title comes from
  `meta.toml`). By convention it has a description, then `## Examples` (bold `**Example N**`, a code
  block with `Input:` and `Output:`, an optional explanation), then `## Constraints` as a list.
- **`hints.md`**: `## Hint 1`, `## Hint 2`, … numbered from 1 without gaps, each with a non-empty
  Markdown body. Nothing but blank lines before the first; no other level-2 heading (use `###`
  inside a hint).
- In both, headings inside fenced code are ignored. Fences follow CommonMark: a run of three or more
  backticks or tildes, closed only by a run of the same character at least as long, so a
  ```` ```` ```` block can show a ```` ``` ```` fence. A UTF-8 byte order mark at the start of a file
  is ignored.
- **`solution.md`**: the solution article, non-empty; level-2 headings per approach.
- **`reference.py`** and **`starter.py`**: each defines `class <class>` with `def <method>(`
  (whitespace is allowed before `:`, `(` and the method's `(`). The check is textual; nothing is run.
- **`check.py`**: the custom checker, for problems no fixed comparison fits (Remove Duplicates
  returns `k` and changes `nums` in place; both matter). See [`check.py`](#checkpy).

#### `check.py`

A module that defines one function, called once per case:

```python
def check(args, after, returned, expected):
    ...
```

| Parameter | What |
|---|---|
| `args` | the case's arguments as they were before the call, one per parameter, in order (a list) |
| `after` | the same arguments after the method ran, so in-place changes show (a list) |
| `returned` | what the method returned; `None` when it returned nothing |
| `expected` | the case's `expected`, as written (any JSON) |

Every value is plain Python decoded from canonical JSON: `int`, `float`, `bool`, `str`, `None`,
`list` and `dict`. A `ListNode` is the list of its values and a `TreeNode` its level-order list, as
in a case file: `check.py` never sees node objects.

- Returning `None` passes the case.
- Returning a `str` fails it; the string is the reason shown to the user (cut at 500 characters).
- Raising, returning anything else (`True` and `False` included), exiting, or not finishing is a
  **checker error**: the case was not judged, and the answer is not called wrong.

```python
def check(args, after, returned, expected):
    """Remove Duplicates: `expected` is the distinct values, in order."""
    if returned != len(expected):
        return f"returned {returned}, expected {len(expected)}"
    kept = after[0][:returned]
    if kept != expected:
        return f"the first {returned} elements of nums are {kept}, expected {expected}"
    return None
```

`check.py` may import the standard library, not other files of the pack. It runs with the bundled
Python, apart from the user's code, in a process of its own for each case; it may `print`, which is
ignored. How the judge runs it is in [`judge.md`](judge.md#checkers).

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
path; each `Diagnostic` has a `path` relative to the pack and a one-line `reason`. Within a case
file, each argument and `expected` that does not match its type is a finding of its own, at the
first place in that value where it goes wrong:

```
pack.toml: name `example` differs from the pack's directory name `other`
problems/two-sum/hints.md: missing
problems/two-sum/meta.toml: line 13, column 29: unknown type `integer` (expected int, float, bool, str, ListNode, TreeNode or list[T])
problems/two-sum/tests/002.json: has 1 argument but the signature takes 2 (nums, target)
problems/two-sum/tests/004.json: args[0] (`nums`, list[int]): at [1]: expected int, found a string
```

`pack::load(dir)` returns the whole `Pack` (the manifest, and the problems in the pack's order, with
hints split and cases read in canonical form) or the same list of diagnostics.

### Public API (`morecode_judge::pack`)

| Item | What |
|---|---|
| `load`, `validate`, `Pack`, `Problem`, `Diagnostic` | read a pack; list what is wrong |
| `Manifest`, `Source`, `FORMAT` | `pack.toml` |
| `Meta`, `Difficulty`, `Signature`, `Param`, `Checker`, `Limits` | `meta.toml`; `Meta::parse`, `to_toml`, `errors`, `expected_type` |
| `ValueType`, `ReturnType` | the type grammar; `FromStr` and `Display` are inverses |
| `Value`, `DecodeError` | a typed case value; `Value::decode(ty, json)`, `encode()` |
| `Case`, `TypedCase` | a case file; `Case::decode(meta)` checks it against the signature and returns every finding; `Case::canonical(meta)` re-encodes it |
| `parse_hints`, `statement_errors`, `defines_method` | the Markdown and Python conventions |
| `case_file_name`, `*_FILE`, `*_DIR` | file names |
