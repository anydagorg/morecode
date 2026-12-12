"""The array: every place one more jump can reach, as one block after another."""

from visuals import array, play, show


def fewest_jumps(nums):
    jumps = end = reach = 0
    first = 0  # hide
    show(
        "A number says how far you can jump from its place at most. Get to the last place in as few jumps as you can. "
        "Places count from 0.",
        array(nums, now=0, end=end),
        **facts(jumps, reach),
    )
    for i in range(len(nums) - 1):
        before = reach  # hide
        reach = max(reach, i + nums[i])
        if i and first <= len(nums) - 1 > end:  # hide
            show(
                looked(nums, i, before, reach),
                array(nums, (first, end), now=i, end=end, reach=reach),
                at="reach = max",
                **facts(jumps, reach),
            )
        if i == end:
            jumps += 1
            end = reach
            show(
                block(nums, i, jumps, first, end),
                array(nums, (i + 1, end), end=end),
                at=["if i == end", "jumps +=", "    end = reach"] if i else ["reach = max", "if i == end", "jumps +=", "    end = reach"],
                **facts(jumps, reach),
            )
            first = i + 1  # hide
    return jumps


def looked(nums, i, before, reach):
    far = i + nums[i]
    if far > before:
        goal = ", the last place" if far == len(nums) - 1 else ""
        return f"From place {i} you get as far as place {far}{goal}. That is further than {before}: remember it."
    return f"From place {i} you get to place {far} at most. Place {reach} is still the furthest."


def block(nums, i, jumps, first, end):
    if i == 0:
        return f"One jump gets you anywhere up to place {end}. Don't choose yet: look at all of these places first."
    goal = " The last place is in it." if end == len(nums) - 1 else ""
    return (
        f"Places {first} {'and' if i == first + 1 else 'to'} {i} are all looked at. The best of them reaches place {end}, so one more jump covers "
        f"all the places up to there.{goal}"
    )


def facts(jumps, reach):
    return {"jumps": jumps, "reach": reach}


def longest_jumps(nums):
    """Always jumping as far as possible."""
    at, path = 0, [0]
    while at < len(nums) - 1:
        at = min(at + nums[at], len(nums) - 1)
        path.append(at)
    return path


nums = [2, 4, 1, 1, 3, 1, 1, 1]
answer = play(fewest_jumps, nums)
path = [0, 1, 4, 7]
assert all(b - a <= nums[a] for a, b in zip(path, path[1:])) and len(path) - 1 == answer
eager = longest_jumps(nums)
assert eager == [0, 2, 3, 4, 7] and len(eager) - 1 > answer
show(
    f"{answer} jumps, over the green places {', '.join(map(str, path[:-1]))} and {path[-1]}. Always jumping as far as "
    f"possible lands on place {eager[1]} first and needs {len(eager) - 1}.",
    array(nums, done=path),
    jumps=answer,
)
