"""The stock of pens over three evenings and two warehouses: which way the numbers add up."""

from visuals import records, step

NIGHTS = ["Mon", "Tue", "Wed"]
BERLIN, LYON = [50, 50, 48], [30, 30, 26]
both = [a + b for a, b in zip(BERLIN, LYON)]
assert both == [80, 80, 74] and sum(both) == 234 and sum(both) / len(NIGHTS) == 78
assert sum(BERLIN + LYON) / 6 == 39  # what a plain AVG over six rows, one for each evening and warehouse, gives

COLS = ["evening", "Berlin", "Lyon", "both"]


def shown(both_cells, last, **marks):
    return records(COLS, [[night, a, b, c] for night, a, b, c in zip(NIGHTS, BERLIN, LYON, both_cells)] + [last], **marks)


empty = ["…"] * 3
step("Every evening Quillby counts the **pens in stock**, in each of its two warehouses.", shown(empty, ["Mon to Wed", "…", "…", "…"]))
step(
    "On one evening, add the warehouses up: **80 pens on Monday**. That is right.",
    shown(both, ["Mon to Wed", "…", "…", "…"], focus="both", done=[0, 1, 2]),
)
step(
    "Add up the evenings and you get **234 pens**. Quillby never had that many.",
    shown(both, ["Mon to Wed", "…", "…", 234], focus="both", bad=3, notes={3: "same pens again"}),
)
step(
    "Over time, take the **average** of the evenings, 234 / 3 = 78, or the last one, 74.",
    shown(both, ["Mon to Wed", "…", "…", 78], focus="both", done=3, notes={3: "234 / 3"}),
)
