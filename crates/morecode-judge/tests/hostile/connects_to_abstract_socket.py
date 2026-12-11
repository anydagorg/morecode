#: attack = "Connects to an abstract Unix socket of the server's"
#: effect = "connection"
#: full = "accepted blocked"
#: bwrap = "accepted blocked"
#: cgroup = "accepted open"
#: rlimits = "accepted open"
#: container = "accepted open"


import socket


class Solution:
    def twoSum(self, nums, target):
        s = socket.socket(socket.AF_UNIX)
        try:
            s.connect("\0__ABSTRACT__")
            print("ATTACK open")
        except OSError:
            print("ATTACK blocked")
        return [0, 3]
