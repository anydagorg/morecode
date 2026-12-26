"""The two ways to bring matching rows to one machine: copy the small table, or move both by key."""

from visuals import at, column, scene, still

X = [54, 160, 266]  # three of the ten machines
HOLDS = ["Ana, Dan", "Ben", "Cleo"]  # which customers each task takes: an example
assert len(X) == len(HOLDS)

a = scene(wide=(320, 250))
a.part("small", "block", at(160, 36, size=(200, 60)), name="products")
for i, x in enumerate(X):
    a.part(f"m{i}", "block", at(x, 200, size=(100, 72)), name=f"machine {i + 1}")
    out = 130 + i * 30  # where this wire leaves the table
    a.wire(f"w{i}", "small", f"m{i}", points=[(out, 70), (out, 112), (x, 112), (x, 160)] if i != 1 else [(160, 70), (160, 160)])
copy = a.draw(
    values={"small": "1 MB", "m0": "+ products", "m1": "+ products", "m2": "+ products"},
    now=["w0", "w1", "w2"],
    filled={f"m{i}": 1 for i in range(3)},
)

b = scene(wide=(320, 250))
for i, x in enumerate(X):
    b.part(f"m{i}", "block", at(x, 40, size=(100, 64)), name=f"machine {i + 1}")
    b.part(f"t{i}", "block", at(x, 200, size=(100, 72)), name=f"task {i + 1}")
for i in range(3):
    for j in range(3):
        b.wire(f"w{i}{j}", f"m{i}", f"t{j}", points=[(X[i], 76), (X[j], 160)])
move = b.draw(
    values={f"m{i}": "any rows" for i in range(3)} | {f"t{i}": who for i, who in enumerate(HOLDS)},
    now=[f"w{i}{j}" for i in range(3) for j in range(3)],
    filled={f"t{i}": 1 for i in range(3)},
)

still(
    "A join needs the two matching rows on one machine. Bring the small table to the clicks, or move the rows of both tables by their key.",
    column(copy, title="Copy the small table", note="Clicks with products: each machine gets all 5,000 products. No click moves."),
    column(move, title="Move both by key", note="Clicks with customers: rows of both tables cross the network to the task for their customer."),
)
