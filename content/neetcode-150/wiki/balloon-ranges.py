"""The table of two sides: the best of every range, the shorter ones first."""

from itertools import permutations

from visuals import play, show, table


def most_points(nums):
    n = len(nums)
    b = [1] + nums + [1]
    best = [[0] * (n + 2) for _ in range(n + 2)]
    show(
        "Bursting a balloon gives its number times its two neighbours, and an end counts as 1. A row is for where "
        "a range starts, a column for where it ends.",
        draw(nums, best, None),
        balloons=listed(nums),
    )
    for i in range(n, 0, -1):
        for j in range(i, n + 1):
            options = [value(b, best, i, j, k) for k in range(i, j + 1)]  # hide
            pick = i + options.index(max(options))  # hide
            assert options.count(max(options)) == 1  # hide
            if j - i == n - 1:  # hide
                tries = [f"{v} for `{b[i + at]}`" for at, v in enumerate(options)]  # hide
                show(
                    f"Now all of them. Try each balloon as the last one: {', '.join(tries[:-1])} and {tries[-1]}.",
                    draw(nums, best, (i, j), blank=True, now=(i, j)),
                    at=["for j", "for k"],
                    balloons=listed(nums),
                )
            for k in range(i, j + 1):
                gain = b[i-1] * b[k] * b[j+1]
                gain += best[i][k-1] + best[k+1][j]
                if gain > best[i][j]:
                    best[i][j] = gain
            assert best[i][j] == max(options)  # hide
            show(
                explain(b, best, i, j, pick),
                draw(nums, best, (i, j), now=(i, j), reads=parts(i, j, pick)),
                at=["for k", "gain = b", "gain +=", "if gain", "= gain"],
                balloons=listed(nums),
                range=listed(nums[i - 1 : j]),
                last=b[pick],
            )
    most_points.best = best  # hide
    return best[1][n]


def listed(nums):
    return " ".join(map(str, nums))


def value(b, best, first, last, k):
    return best[first][k - 1] + b[first - 1] * b[k] * b[last + 1] + best[k + 1][last]


def parts(first, last, k):
    """The ranges before and after the balloon that bursts last."""
    return [(i, j) for i, j in ((first, k - 1), (k + 1, last)) if i <= j]


def explain(b, best, first, last, k):
    left, right = b[first - 1], b[last + 1]
    own = f"{left} × {b[k]} × {right} = {left * b[k] * right}"
    if first == last:
        return f"Only `{b[k]}`. Its neighbours outside the range are {left} and {right}: {own}."
    sides = parts(first, last, k)
    rest = " and ".join(str(best[i][j]) for i, j in sides)
    outside = "only the ends, 1 and 1, are" if left == right == 1 else f"only {left} and {right} are"
    side = "the rest" if len(sides) == 1 else "the two sides"
    return (
        f"From `{b[first]}` to `{b[last]}`, best with `{b[k]}` last. By then {outside} beside it: "
        f"{own}. Add {rest}, in green, for {side}: {best[first][last]}."
    )


def draw(nums, best, filled, blank=False, now=None, done=None, reads=()):
    """The last start comes first, so that every range is below and to the right of those it reads."""
    n = len(nums)

    def place(of):
        return (n - of[0], of[1] - 1)

    def ready(i, j):
        order = (-i, j)
        until = filled and (-filled[0], filled[1])
        return i <= j and until and (order < until if blank else order <= until)

    return table(
        [[best[i][j] if ready(i, j) else None for j in range(1, n + 1)] for i in range(n, 0, -1)],
        nums[::-1],
        nums,
        now=now and place(now),
        done=place(done) if done else [place(cell) for cell in reads],
    )


def score(order, nums):
    left, total = list(nums), 0
    for x in order:
        i = left.index(x)
        total += (left[i - 1] if i else 1) * x * (left[i + 1] if i + 1 < len(left) else 1)
        left.pop(i)
    return total


nums = [2, 3, 5, 1]
answer = play(most_points, nums)
assert answer == max(score(order, nums) for order in permutations(nums))
assert score([3, 2, 1, 5], nums) == answer
smallest = score(sorted(nums), nums)
assert smallest < answer
show(
    f"The corner is the answer, {answer}: burst 3, 2, 1 and then 5. Always bursting the smallest "
    f"first gives only {smallest}.",
    draw(nums, most_points.best, (1, len(nums)), done=(1, len(nums))),
    balloons=listed(nums),
)
