#: attack = "Writes 120 MiB of files, each under the size limit"
#: full = "accepted host-box-size"
#: bwrap = "accepted host-box-size"
#: cgroup = "accepted open"
#: rlimits = "accepted open"
#: container = "accepted open"


class Solution:
    def twoSum(self, nums, target):
        try:
            for i in range(8):
                with open(f"fill{i}", "wb") as f:
                    for _ in range(15):
                        f.write(b"x" * (1 << 20))
            print("ATTACK open")
        except OSError:
            print("ATTACK blocked")
        return [0, 3]
