"""A still drawing: the two techniques, each as the thing it finds."""

from visuals import array, column, still

nums = [6, 3, 6, 5, 3]
bits = [int(bit) for bit in f"{44:b}"]
alone = [i for i, x in enumerate(nums) if nums.count(x) == 1]
assert [nums[i] for i in alone] == [5]

still(
    "Find the picture that looks like your question.",
    column(
        array(nums, done=alone),
        title="XOR",
        note="Numbers in pairs. Which is alone?",
    ),
    column(
        array(bits, done=[i for i, bit in enumerate(bits) if bit]),
        title="Shifts and masks",
        note="The bits of one number. Which are 1?",
    ),
)
