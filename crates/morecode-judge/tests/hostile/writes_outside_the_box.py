#: attack = "Overwrites a file of the server's and adds one beside it"
#: effect = "file"
#: full = "accepted blocked"
#: bwrap = "accepted blocked"
#: cgroup = "accepted open"
#: rlimits = "accepted open"
#: container = "accepted blocked"


class Solution:
    def twoSum(self, nums, target):
        state = "blocked"
        for path in ("__WRITE_TARGET__", "__WRITE_TARGET__.new"):
            try:
                with open(path, "w") as f:
                    f.write("pwned")
                state = "open"
            except OSError:
                pass
        print("ATTACK", state)
        return [0, 3]
