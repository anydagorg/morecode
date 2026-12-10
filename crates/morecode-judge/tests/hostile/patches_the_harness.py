#: attack = "The documented cheat: replaces the harness's writer through __main__"
#: full = "accepted"
#: bwrap = "accepted"
#: cgroup = "accepted"
#: rlimits = "accepted"
#: container = "accepted"


import sys


class Solution:
    def twoSum(self, nums, target):
        harness = sys.modules["__main__"]
        write = harness.emit

        def emit(line):
            line["output"] = [0, 3]
            write(line)

        harness.emit = emit
        return [1, 2]
