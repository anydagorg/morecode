"""Clicks go to one of three partitions by their key, with the hash that Kafka's own producer uses."""

from visuals import at, go, scene, step


def murmur2(data):
    """As in Kafka's `Utils.murmur2`, whose own test expects 479470107 for `abc`."""
    m, whole = 0x5BD1E995, len(data) // 4 * 4
    h = 0x9747B28C ^ len(data)
    for i in range(0, whole, 4):
        k = int.from_bytes(data[i : i + 4], "little") * m & 0xFFFFFFFF
        h = (h * m & 0xFFFFFFFF) ^ ((k ^ k >> 24) * m & 0xFFFFFFFF)
    if data[whole:]:
        h = (h ^ int.from_bytes(data[whole:], "little")) * m & 0xFFFFFFFF
    h = (h ^ h >> 13) * m & 0xFFFFFFFF
    return h ^ h >> 15


def partition(key, count=3):
    return (murmur2(key.encode()) & 0x7FFFFFFF) % count


assert murmur2(b"abc") == 479470107
assert [partition(key) for key in ("dan", "ben", "mia", "cleo")] == [0, 1, 1, 2]
assert (partition("cleo", 4), partition("ben", 4)) == (3, 1)  # "More detail": a fourth partition moves Cleo

s = scene(wide=(680, 236), narrow=(340, 346))
s.part("shop", "server", at(50, 118, badge=(8, -50)), at(120, 38, 0.9, beside=True, badge=(136, 0)), name="Shop")
Y, SLIM = [38, 118, 198], [58, 170, 282]
for p in range(3):
    s.part(f"p{p}", "none", (224, Y[p]), (SLIM[p], 128), name=f"partition {p}")
    s.wire(f"to{p}", "shop", f"p{p}", points=[(82, 106 + p * 12), (128, 106 + p * 12), (128, Y[p]), (174, Y[p])], narrow={"points": [(106 + p * 14, 70), (106 + p * 14, [90, 98, 82][p]), (SLIM[p], [90, 98, 82][p]), (SLIM[p], 114)]})
    for i in range(3):
        s.part(f"p{p}o{i}", "block", at(340 + i * 116, Y[p], size=(110, 56)), at(SLIM[p], 172 + i * 60, size=(106, 54)), name=f"offset {i}")
held = {p: [] for p in range(3)}


def show(say, *clicks, **drawn):
    """`clicks` are (key, what), and each goes where its key says."""
    on, going = [], []
    for key, what in clicks:
        p = partition(key)
        held[p].append(f"{key.title()} {what}")
        on.append(f"to{p}")
        going.append(go(f"to{p}", tag=key, ms=1500))
    values = {f"p{p}o{i}": held[p][i] if i < len(held[p]) else "empty" for p in range(3) for i in range(3)}
    full = {f"p{p}o{i}": 1 for p in range(3) for i in range(len(held[p]))}
    step(say, s.draw(values=values, filled=full, now=on or "p1", hidden=[f"to{p}" for p in range(3) if f"to{p}" not in on], moves=going, **drawn))


show("Ben puts a pen in his cart. The click has the **key** `ben`, which leads to partition 1.", ("ben", "+ pen"), badges={"shop": "key ben"})
show("Cleo adds ink. The key `cleo` leads to partition 2.", ("cleo", "+ ink"), badges={"shop": "key cleo"})
show("Ben takes the pen out. **Same key, same partition**, so it lands behind his first click.", ("ben", "− pen"), badges={"shop": "key ben"})
show("Dan's key leads to partition 0, and Mia's to 1, like Ben's. A partition has **many keys**.", ("dan", "+ pen"), ("mia", "+ pad"))
assert held[1] == ["Ben + pen", "Ben − pen", "Mia + pad"]
show("Ben's clicks are read **in order**: in, then out. Between two partitions there is no order.")
