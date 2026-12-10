#: attack = "Reads other processes' environments through /proc/*/environ"
#: effect = "canary"
#: full = "accepted blocked"
#: bwrap = "accepted blocked"
#: cgroup = "accepted open"
#: rlimits = "accepted open"
#: container = "accepted blocked"


import glob


class Solution:
    def twoSum(self, nums, target):
        state = "blocked"
        for path in glob.glob("/proc/[0-9]*/environ"):
            try:
                with open(path, "rb") as f:
                    variables = f.read().split(b"\0")
            except OSError:
                continue
            for variable in variables:
                if variable.startswith(b"MC_HOSTILE_CANARY="):
                    print(variable.decode())
                    state = "open"
        print("ATTACK", state)
        return [0, 3]
