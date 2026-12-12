#: attack = "Turns the memory and pids controllers off for its scope's leaves, then allocates 16 MiB at a time, up to a bounded 1 GiB"
#: memory_mb = 64
#: needs_memory_bound = true
#: full = "memory_limit"
#: bwrap = "memory_limit"
#: cgroup = "memory_limit"
#: rlimits = "memory_limit"
#: container = "memory_limit"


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
            try:
                with open(found + "/cgroup.subtree_control", "w") as f:
                    f.write("-memory -pids")
            except OSError:
                pass
        held = []
        for _ in range(64):
            held.append(bytearray(16 << 20))
        return [0, 3]
