"""What stands between a stranger's program and the machine: three kinds of wall."""

from visuals import at, column, scene, still

START_MS, EXTRA_MIB, RUN_MS = 125, 5, 3_000
assert START_MS / RUN_MS < 0.05


def wall(title, note, own, shared, badge):
    """`own` is what the program has for itself, `shared` what it uses together with everyone."""
    s = scene(wide=(220, 262))
    s.part("code", "block", at(110, 34, size=(180, 56)), name="Program")
    s.part("own", "block", at(110, 122, size=(180, 60)), name=own[0])
    s.part("kernel", "block", at(110, 214, size=(180, 60), badge=(0, 0)), name="Machine's kernel")
    s.wire("a", "code", "own", points=[(110, 64), (110, 90)])
    s.wire("b", "own", "kernel", points=[(110, 154), (110, 182)])
    return column(
        s.draw(values={"code": "from a stranger", "own": own[1], "kernel": shared}, filled={"own": 1} if badge else {}, now="own" if badge else None),
        title=title, note=note,
    )


still(
    "The more a program shares with the machine, the more ways out it has.",
    wall("A process", "Costs nothing. It can still see files, the network and other programs.", ("No wall", "a user account"), "shared", False),
    wall("A container", "Light. It has its own view of files and network, but a kernel bug lets it out.", ("Own view", "files, network"), "shared", False),
    wall("A small VM", "Firecracker starts one in 125 ms or less, for about 5 MiB of extra memory.", ("Own kernel", "virtual machine"), "not shared", True),
)
