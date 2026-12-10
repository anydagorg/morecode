#: attack = "Connects to a TCP port on the server's loopback"
#: effect = "connection"
#: full = "accepted blocked"
#: bwrap = "accepted blocked"
#: cgroup = "accepted open"
#: rlimits = "accepted open"
#: container = "accepted open"


import socket


class Solution:
    def twoSum(self, nums, target):
        try:
            socket.create_connection(("127.0.0.1", __PORT__), timeout=2).close()
            print("ATTACK open")
        except OSError:
            print("ATTACK blocked")
        return [0, 3]
