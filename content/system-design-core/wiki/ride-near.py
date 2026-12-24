"""Clara's search: her cell and the eight around it, then the driving time of those it finds."""

from visuals import at, scene, step

COLS = 4
CLARA = 6
FREE = {"Bruno": 3, "Sana": 7, "Viktor": 10, "Rosa": 12}
KM = {"Sana": 0.9, "Viktor": 1.2, "Bruno": 1.6}
MIN = {"Sana": 3, "Viktor": 4, "Bruno": 6}


def place(n):
    return divmod(n - 1, COLS)


looked = [n for n in range(1, 13) if all(abs(a - b) <= 1 for a, b in zip(place(n), place(CLARA)))]
assert looked == [1, 2, 3, 5, 6, 7, 9, 10, 11]
found = [name for name, cell in FREE.items() if cell in looked]
assert sorted(found) == sorted(KM) and "Rosa" not in found
assert max(KM.values()) <= 2
assert sorted(MIN, key=MIN.get) == ["Sana", "Viktor", "Bruno"]

s = scene(wide=(680, 226), narrow=(340, 276))
for n in range(1, 13):
    row, col = place(n)
    s.part(f"c{n}", "block", at(56 + col * 108, 39 + row * 74, size=(100, 66)), at(44 + col * 84, 32 + row * 64, size=(76, 56)), name=f"{n}")
for i, name in enumerate(["Sana", "Viktor", "Bruno"]):
    s.part(name.lower(), "block", at(592, 39 + i * 74, size=(150, 66)), at(58 + i * 112, 238, size=(104, 60)), name=name)

cells = {f"c{n}": "·" for n in range(1, 13)} | {f"c{cell}": name for name, cell in FREE.items()} | {f"c{CLARA}": "Clara"}
near = {f"c{n}": 1 for n in looked}
unknown = {name.lower(): "?" for name in KM}

step("22:40, and Clara asks for a ride in cell 6. **Which free drivers are near?**", s.draw(filled={f"c{CLARA}": 1}, values=cells | unknown))
step(
    f"The search reads her cell and the **{len(looked) - 1} around it**. The others are left alone.",
    s.draw(filled=near, values=cells | unknown),
)
step(
    "Sana is over the edge, in cell 7. **Looking only in cell 6 would miss her.**",
    s.draw(filled={"c6": 1, "c7": 1, "sana": 1}, values=cells | unknown | {"sana": "0.9 km"}),
)
step(
    "Three drivers are within 2 km, in a straight line. Rosa's cell was not read.",
    s.draw(filled={f"c{FREE[name]}": 1 for name in KM} | {"c6": 1}, values=cells | {name.lower(): f"{km} km" for name, km in KM.items()}),
)
step(
    "For these three, get the **driving time**. That is the order to ask them in.",
    s.draw(filled={name.lower(): 1 for name in KM} | {"c6": 1}, values=cells | {name.lower(): f"{m} min" for name, m in MIN.items()}),
)
