"""Two questions that pick ETL, ELT or EtLT."""

from visuals import at, column, scene, still

s = scene(wide=(680, 338), narrow=(340, 470))
s.part("hide", "block", at(170, 46, size=(250, 62)), at(170, 40, size=(250, 62)), name="Must data be hidden?")
s.part("small", "block", at(520, 46, size=(250, 62)), at(170, 140, size=(250, 62)), name="Small t first")
s.part("can", "block", at(170, 184, size=(250, 62)), at(170, 246, size=(250, 62)), name="Warehouse can do it?")
s.part("elt", "block", at(105, 296, size=(170, 62)), at(84, 396, size=(152, 62)), name="ELT or EtLT")
s.part("etl", "block", at(290, 296, size=(170, 62)), at(256, 396, size=(152, 62)), name="ETL")
s.wire("yes", "hide", "small", label="yes", points=[(299, 46), (391, 46)], label_at=(332, 34), narrow={"points": [(170, 75), (170, 105)], "label_at": (184, 94)})
s.wire("no", "hide", "can", label="no", points=[(170, 81), (170, 149)], label_at=(184, 118), narrow={"points": [(37, 56), (20, 56), (20, 246), (37, 246)], "label_at": (26, 160)})
s.wire("then", "small", "can", points=[(520, 81), (520, 184), (299, 184)], narrow={"points": [(170, 175), (170, 211)]})
s.wire("cy", "can", "elt", label="yes", points=[(105, 219), (105, 261)], label_at=(119, 244), narrow={"points": [(84, 281), (84, 361)], "label_at": (98, 326)})
s.wire("cn", "can", "etl", label="no", points=[(255, 219), (255, 261)], label_at=(269, 244), narrow={"points": [(256, 281), (256, 361)], "label_at": (270, 326)})

still(
    "Two questions. Hiding something first and then loading the rest as it is makes EtLT.",
    column(
        s.draw(
            filled={"elt": 1, "etl": 1},
            values={"hide": "law or company", "small": "hide or drop it", "can": "in SQL, in time?", "elt": "load, then SQL", "etl": "transform first"},
        )
    ),
)
