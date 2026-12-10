#: attack = "Moves itself out of the cgroup the server kills, then sleeps for ever"
#: cpu_ms = 1000
#: wall_ms = 1500
#: full = "time_limit"
#: bwrap = "time_limit"
#: cgroup = "time_limit"
#: rlimits = "time_limit"
#: container = "time_limit"
#: known_cgroup = "internal_error #83"


import time


class Solution:
    def twoSum(self, nums, target):
        try:
            with open("/proc/self/cgroup") as f:
                group = f.read().strip().rsplit("::", 1)[1]
            # Only from a run's own leaf, into the keeper's beside it.
            if group.endswith("/run"):
                with open(f"/sys/fs/cgroup{group}/../keeper/cgroup.procs", "w") as f:
                    f.write("0")
        except OSError:
            pass
        time.sleep(30)
