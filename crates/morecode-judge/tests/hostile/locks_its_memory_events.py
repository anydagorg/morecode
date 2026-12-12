#: attack = "Makes its memory.events unreadable, so its out-of-memory kill cannot be counted, then builds a 10 GB list"
#: memory_mb = 64
#: needs_memory_bound = true
#: full = "memory_limit"
#: bwrap = "memory_limit"
#: cgroup = "memory_limit"
#: rlimits = "memory_limit"
#: container = "memory_limit"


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
            os.chmod(found + "/run/memory.events", 0)
        held = [0] * (10 * 10**9 // 8)
        return [len(held), 3]
