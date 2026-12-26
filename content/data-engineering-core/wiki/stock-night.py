"""Thursday evening's stock in Lisbon, made from Wednesday evening's and Thursday's movements."""

from visuals import records, step

WED = {"pad": 12, "blue ink": 23, "green ink": 0, "gold ink": 6}
MOVES = {"pad": -12, "blue ink": -9}
THU = {name: left + MOVES.get(name, 0) for name, left in WED.items()}
assert THU == {"pad": 0, "blue ink": 14, "green ink": 0, "gold ink": 6}


def table(moved=False, new=(), **marks):
    rows = [
        [name, left, (f"−{-MOVES[name]}" if name in MOVES else "no row") if moved else "…", THU[name] if name in new else "…"]
        for name, left in WED.items()
    ]
    return records(["in Lisbon", "Wed", "moved", "Thu"], rows, **marks)


step("Friday, 02:00. The run starts from **Wednesday evening**, which is finished. Four products are shown.", table(focus="Wed"))
step("It adds up **Thursday's movements** for each product. The pads were sold three times, 12 in all.", table(moved=True, focus="moved"))
step("Wednesday plus the movements is **Thursday evening**: 12 − 12 = 0 pads, and 23 − 9 = 14 blue inks.", table(moved=True, new=["pad", "blue ink"], focus="Thu", now=[0, 1]))
step("Nothing moved the other two. They get a row all the same, **with the number they had**.", table(moved=True, new=list(WED), focus="Thu", now=[2, 3]))
step("The pads have a row too. **A zero says there were none**, and a missing row would say nothing.", table(moved=True, new=list(WED), focus="Thu", done=[0, 1, 2, 3]))
