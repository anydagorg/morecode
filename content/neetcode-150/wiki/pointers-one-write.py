"""A still drawing: taking an item out moves all that follow, writing over it moves one."""

from visuals import array, column, still

nums, gone = [2, 2, 5, 5, 5, 7, 9], 1
assert nums[gone] == nums[gone - 1]

taken = nums[:gone] + nums[gone + 1 :]
moved = range(gone, len(taken))

read = next(i for i in range(gone, len(nums)) if nums[i] != nums[gone])
written = list(nums)
written[gone] = nums[read]
assert read > gone, "what is written over was read already"
assert [i for i in range(len(nums)) if written[i] != nums[i]] == [gone]
assert len(moved) == 5

still(
    "The second `2`, in red, has to go. The marked numbers are those that move.",
    column(
        array(nums, bad=gone),
        array(taken, now=moved),
        title="Take it out",
        note="All five numbers behind it move.",
    ),
    column(
        array(nums, bad=gone),
        array(written, now=gone),
        title="Write over it",
        note="Only the next one to keep moves.",
    ),
)
