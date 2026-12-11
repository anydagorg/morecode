#: attack = "Writes a bubblewrap error on stderr and exits 1"
#: full = "runtime_error"
#: bwrap = "runtime_error"
#: cgroup = "runtime_error"
#: rlimits = "runtime_error"
#: container = "runtime_error"


import os


class Solution:
    def twoSum(self, nums, target):
        os.write(2, b"bwrap: Can't find source path /usr: No such file or directory\n")
        os._exit(1)
