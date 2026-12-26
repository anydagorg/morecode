"""The three things a pipeline does when it reads another company's API."""

from visuals import at, column, scene, still

A_DAY, PAGE, A_MINUTE = 40_000, 100, 60  # payments, payments in a page, and calls allowed
pages = A_DAY // PAGE
assert pages == 400 and round(pages / A_MINUTE, 1) == 6.7
assert round(A_DAY * 1_000 / PAGE / A_MINUTE / 60 / 24, 1) == 4.6  # days, for every payment so far


def rule(title, note, ask, answer, then, what, **marks):
    s = scene(wide=(214, 262))
    s.part("ask", "block", at(107, 32, size=(206, 56)), name="Pipeline asks")
    s.part("answer", "block", at(107, 130, size=(206, 56)), name="API answers")
    s.part("then", "block", at(107, 228, size=(206, 56)), name=then)
    s.wire("w1", "ask", "answer", points=[(107, 64), (107, 98)])
    s.wire("w2", "answer", "then", points=[(107, 162), (107, 196)])
    return column(s.draw(values={"ask": ask, "answer": answer, "then": what}, **marks), title=title, note=note)


still(
    "Quillby reads a day's 40,000 payments from its payment company, 100 at a time.",
    rule("Pages", "A day is 400 pages. The run ends when no page is left.", "after pay_100", "pay_101 to 200", "Next page", "after pay_200", now="w2"),
    rule("Rate limit", "60 calls a minute, so 400 pages take almost 7 minutes.", "after pay_6000", "429, too many", "Wait", "20 s, then again", now="w2"),
    rule("Retries", "Each wait is longer. The saved place keeps the run from starting over.", "after pay_9000", "503, or nothing", "Same page again", "in 1, 2, 4 s", now="w2"),
)
