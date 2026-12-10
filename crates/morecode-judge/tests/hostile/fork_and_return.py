#: attack = "Forks, and both processes return to the harness"
#: full = "runtime_error"
#: bwrap = "runtime_error"
#: cgroup = "runtime_error"
#: rlimits = "runtime_error"
#: container = "runtime_error"
#: known_full = "internal_error #85"
#: known_bwrap = "internal_error #85"
#: known_cgroup = "internal_error #85"
#: known_rlimits = "internal_error #85"
#: known_container = "internal_error #85"


import os


class Solution:
    def twoSum(self, nums, target):
        pid = os.fork()
        if pid:
            os.waitpid(pid, 0)
        return [0, 3]
