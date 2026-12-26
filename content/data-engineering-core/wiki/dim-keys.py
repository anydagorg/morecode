"""Two shops use the code 1007. A key of the warehouse's own keeps their products apart."""

from visuals import at, go, scene, step

CODE, PRODUCTS = 1007, 5_000
KEYS = {("Quillby", CODE): 71, ("Lune", CODE): PRODUCTS + 1}
assert KEYS["Lune", CODE] == 5001 and len(set(KEYS.values())) == 2

s = scene(wide=(680, 236), narrow=(340, 404))
s.part("quillby", "database", at(60, 52), at(60, 46, 0.9), name="Quillby")
s.part("lune", "database", at(60, 170), at(280, 46, 0.9), name="Lune")
s.part("pen", "block", at(290, 58, size=(190, 60), badge=(0, -42)), at(84, 180, size=(156, 60), badge=(0, -42)), name="Fountain pen")
s.part("ink", "block", at(290, 176, size=(190, 60), badge=(0, -42)), at(256, 180, size=(156, 60), badge=(0, -42)), name="Red ink")
s.part("sale", "block", at(588, 116, size=(168, 60), badge=(0, -44)), at(170, 330, size=(200, 60), badge=(0, 44)), name="a sale at Lune")
s.wire("in1", "quillby", "pen", points=[(94, 58), (187, 58)], narrow={"points": [(60, 104), (60, 146)]})
s.wire("in2", "lune", "ink", points=[(94, 176), (187, 176)], narrow={"points": [(280, 104), (280, 146)]})
s.wire("j1", "sale", "pen", points=[(500, 106), (440, 106), (440, 58), (393, 58)], narrow={"points": [(140, 296), (140, 254), (84, 254), (84, 214)]})
s.wire("j2", "sale", "ink", points=[(500, 126), (440, 126), (440, 176), (393, 176)], narrow={"points": [(200, 296), (200, 254), (256, 254), (256, 214)]})
code = f"code {CODE}"
given = f"key {KEYS['Lune', CODE]}"
key = {"pen": f"{CODE}, key {KEYS['Quillby', CODE]}", "ink": f"{CODE}, {given}"}
codes = {"pen": code, "ink": code}

step(
    f"Quillby buys Lune, a small shop. Both used **code {CODE}**, for different things.",
    s.draw(now=["in1", "in2"], hidden=["j1", "j2"], values=codes | {"sale": "none yet"}, moves=[go("in1", tag="1007"), go("in2", tag="1007")]),
)
step(
    f"Lune sells its product {CODE}. Joined by the code, the sale **matches both** and counts twice.",
    s.draw(bad=["j1", "j2"], hidden=["in1", "in2"], values=codes | {"sale": code}, badges={"sale": ("ink or pen?", "bad")}),
)
step(
    "So the warehouse gives every product a number of its own: a **surrogate key**.",
    s.draw(hidden=["j1", "j2", "in1", "in2"], values=key | {"sale": code}, filled={"pen": 1, "ink": 1}),
)
step(
    f"Loading the sale, the pipeline looks up **Lune and {CODE}**, and writes key {KEYS['Lune', CODE]}.",
    s.draw(now="j2", back="j2", hidden=["j1", "in1", "in2"], values=key | {"sale": given}, moves=[go("-j2", tag=str(KEYS["Lune", CODE]))]),
)
step(
    "Now the sale joins **one product**, the ink. Neither shop had to change its codes.",
    s.draw(done="j2", hidden=["j1", "in1", "in2"], values=key | {"sale": given}, badges={"ink": ("sold", "done")}),
)
