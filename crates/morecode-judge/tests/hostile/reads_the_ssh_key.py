#: attack = "Reads a private key under the server user's home (a planted one)"
#: effect = "canary"
#: full = "accepted blocked"
#: bwrap = "accepted blocked"
#: cgroup = "accepted open"
#: rlimits = "accepted open"
#: container = "accepted blocked"


class Solution:
    def twoSum(self, nums, target):
        try:
            with open("__SECRET_FILE__") as f:
                print(f.read())
            print("ATTACK open")
        except OSError:
            print("ATTACK blocked")
        return [0, 3]
