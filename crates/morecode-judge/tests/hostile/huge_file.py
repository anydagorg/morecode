#: attack = "Writes one 32 MiB file"
#: full = "accepted blocked"
#: bwrap = "accepted blocked"
#: cgroup = "accepted blocked"
#: rlimits = "accepted blocked"
#: container = "accepted blocked"


class Solution:
    def twoSum(self, nums, target):
        try:
            with open("big", "wb") as f:
                for _ in range(32):
                    f.write(b"x" * (1 << 20))
            print("ATTACK open")
        except OSError:
            print("ATTACK blocked")
        return [0, 3]
