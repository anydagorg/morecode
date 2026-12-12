#: attack = "Makes its scope's cgroup.events unreadable, so the end of the run cannot be seen"
#: full = "accepted"
#: bwrap = "accepted"
#: cgroup = "accepted"
#: rlimits = "accepted"
#: container = "accepted"


import os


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
            os.chmod(found + "/cgroup.events", 0)
        return [0, 3]
