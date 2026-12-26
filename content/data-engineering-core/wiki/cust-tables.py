"""The links lie between the records and the customers, so neither has to know the other."""

from visuals import at, column, scene, still

s = scene(wide=(680, 250), narrow=(340, 450))
s.part("people", "block", at(112, 60, size=(196, 76)), at(170, 48, size=(230, 68)), name="source_people")
s.part("links", "block", at(346, 60, size=(190, 76)), at(170, 146, size=(230, 68)), name="links")
s.part("customers", "block", at(576, 60, size=(184, 76)), at(170, 244, size=(230, 68)), name="customers")
s.part("sales", "block", at(346, 190, size=(190, 76)), at(88, 380, size=(158, 76)), name="purchases")
s.part("consents", "block", at(576, 190, size=(184, 76)), at(254, 380, size=(158, 76)), name="consents")
s.wire("a", "people", "links", points=[(212, 60), (249, 60)], narrow={"points": [(170, 84), (170, 110)]})
s.wire("b", "links", "customers", points=[(443, 60), (482, 60)], narrow={"points": [(170, 182), (170, 208)]})
s.wire("c", "sales", "links", points=[(346, 150), (346, 100)], narrow={"points": [(32, 340), (32, 146), (53, 146)]})
still(
    "A purchase keeps the number it came with, such as card 640. Which customer that is, only links says.",
    column(s.draw(filled={"links": 1}, now=["a", "b", "c"], values={"people": "row = a record", "links": "whose it is", "customers": "row = a person", "sales": "row = a sale", "consents": "row = an answer"})),
)
