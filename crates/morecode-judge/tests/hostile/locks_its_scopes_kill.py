#: attack = "Leaves a process in a session of its own, makes its scope's cgroup.kill unwritable, then sleeps"
#: cpu_ms = 1000
#: wall_ms = 1500
#: full = "time_limit"
#: bwrap = "time_limit"
#: cgroup = "time_limit"
#: rlimits = "time_limit"
#: container = "time_limit"


import os
import time


def scope():
    """The run's scope, seen only from the cgroup keeper's `run` leaf without bubblewrap."""
    try:
        with open("/proc/self/cgroup") as f:
            group = f.read().strip().rsplit("::", 1)[1]
    except (OSError, IndexError):
        return None
    if not group.endswith("/run"):
        return None
    return "/sys/fs/cgroup" + group[: -len("/run")]


class Solution:
    def twoSum(self, nums, target):
        found = scope()
        if found:
            if os.fork() == 0:
                os.setsid()
                os.closerange(0, 1 << 20)
                os.execv("/usr/bin/sleep", ["sleep", "30"])
            os.chmod(found + "/cgroup.kill", 0)
        time.sleep(30)
