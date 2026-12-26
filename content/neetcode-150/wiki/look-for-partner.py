"""The array with a dictionary: each number asks for the one partner it needs."""

from visuals import array, play, show


def pair_with_sum(nums, target):
    place = {}
    show(
        f"Find two numbers that add up to {target}. The dictionary of numbers seen is empty.",
        array(nums),
        seen="none",
    )
    for i, x in enumerate(nums):
        needs = target - x
        found = needs in place  # hide
        if not found:  # hide
            why = "which has not come by"  # hide
            if needs == x:  # hide
                why = "and no other one has come by"  # hide
            show(
                f"`{x}` needs {target} - {x} = {needs}, {why}.",
                array(nums, now=i, open=list(place.values())),
                at=["needs =", "if needs"],
                **facts(place, needs),
            )
        else:
            show(
                f"`{x}` needs {target} - {x} = {needs}. The dictionary has it, in green, at index {place[needs]}. "
                "One lookup found it, without going back over the list.",
                array(nums, now=i, open=list(place.values()), done=place[needs]),
                at=["needs =", "if needs", "return place"],
                **facts(place, needs),
            )
        if needs in place:
            return place[needs], i
        place[x] = i
        say = "The marked numbers are in the dictionary."  # hide
        if needs == x:  # hide
            say = f"Doing this first would have made `{x}` its own partner."  # hide
        show(
            f"Now keep `{x}` with its index, {i}. {say}",
            array(nums, open=list(place.values())),
            at="place[x] =",
            **facts(place),
        )


def facts(place, needs=None):
    return ({} if needs is None else {"needs": needs}) | {
        "seen": " ".join(map(str, place)) or "none"
    }


nums, target = [4, 9, 1, 5, 3, 6], 8
answer = play(pair_with_sum, nums, target)
pairs = [(i, j) for j in range(len(nums)) for i in range(j) if nums[i] + nums[j] == target]
assert pairs == [answer]
i, j = answer
show(
    f"{nums[i]} + {nums[j]} = {target}, at indices {i} and {j}, in green. Each number asked one question, "
    f"and `{nums[j + 1]}` was never needed.",
    array(nums, done=[i, j]),
)
