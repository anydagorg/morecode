"""A program that prints "40 of 40" where the verdict is made inside the box, and outside it."""

from visuals import at, column, scene, still


def judge(title, note, holds, icon, name, value, badge, mark):
    s = scene(wide=(320, 264))
    s.part("box", "block", at(160, 40, size=(200, 64)), name="In the box")
    s.part("judge", icon, at(160, 172, value=(94, 0), badge=(0, 76)), name=name)
    s.wire("say", "box", "judge", label="\"40 of 40\"", points=[(160, 80), (160, 132)], label_at=(172, 112))
    return column(s.draw(values={"box": holds, "judge": value}, badges={"judge": badge}, **{mark: "say"}), title=title, note=note)


still(
    "A cheat prints `40 of 40` and nothing else.",
    judge("Verdict from inside", "The worker reads a score out of the box. Any program can write one.", "cases, answers", "server", "Worker", "believes it", ("accepted", "bad"), "bad"),
    judge("Verdict from outside", "The box gives answers, and the checker compares. This text is no answer.", "inputs only", "shield", "Checker", "expects 2", ("wrong answer", "done"), "now"),
)
