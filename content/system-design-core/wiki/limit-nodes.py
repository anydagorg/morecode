"""Four store nodes share the checks by key, until one client floods its node."""

from visuals import at, go, scene, step

NODES, PEAK, CAN = 4, 100_000, 50_000
GATEWAYS, FLOOD = 20, 40_000


def slot(key):
    """The hash slot of a key in a Redis Cluster: CRC16 modulo 16,384."""
    crc = 0
    for byte in key.encode():
        crc ^= byte << 8
        for _ in range(8):
            crc = (crc << 1 ^ 0x1021 if crc & 0x8000 else crc << 1) & 0xFFFF
    return crc % 16_384


assert slot("123456789") == 0x31C3 % 16_384  # the check value of the cluster specification
node = slot("surf-app") * NODES // 16_384
each = PEAK // NODES
assert each == 25_000 == CAN // 2
flooded = each + FLOOD
assert flooded == 65_000 > CAN

s = scene(wide=(680, 312), narrow=(340, 376))
s.part("app", "phone", at(60, 156), at(190, 44, beside=True), name="Surf app")
s.part("gates", "shield", at(250, 156, badge=(0, -52)), at(190, 156, badge=(-104, 0), beside=True), name="Gateways", note=f"{GATEWAYS} of them")
for i in range(NODES):
    s.part(f"n{i}", "cache", at(480, 42 + i * 76, 0.8, beside=True, value=(148, 0)), at(44 + i * 84, 290, 0.8, value=(0, 62)), name=f"Node {i + 1}")
s.wire("ask", "app", "gates", narrow={"points": [(190, 84), (190, 116)]})
for i in range(NODES):
    y = 42 + i * 76
    x = 44 + i * 84
    out, across = 138 + i * 12, 352 if i in (0, 3) else 372  # four ways that never cross
    down, turn = 172 + i * 12, 212 if i in (0, 3) else 228
    s.wire(f"w{i}", "gates", f"n{i}", points=[(284, out), (across, out), (across, y), (446, y)], narrow={"points": [(down, 196), (down, turn), (x, turn), (x, 256)]})
mine, line = f"n{node}", f"w{node}"
calm = {f"n{i}": f"{each:,}" for i in range(NODES)}

step(
    f"A hash of the client's key picks the node. `surf-app` is always on **node {node + 1}**.",
    s.draw(now=["ask", line], moves=[go("ask", line, tag="surf-app", ms=2000)]),
)
step(
    "At the peak each node gets **25,000 checks a second**, half of what it can do.",
    s.draw(now=[f"w{i}" for i in range(NODES)], values=calm, moves=[go(f"w{i}") for i in range(NODES)]),
)
step(
    "A bug makes the surf app ask 40,000 times a second. Its node gets **65,000**.",
    s.draw(bad=["ask", line], values=calm | {mine: (f"{flooded:,}", "bad")}, moves=[go("ask", line, tag="40,000", ms=2000)]),
)
step(
    "So each gateway **remembers a refusal** until the next token is due, 1 second.",
    s.draw(bad="ask", hidden=line, values=calm, badges={"gates": ("surf-app: wait", "now")}, moves=[go("ask", tag="40,000")]),
)
assert GATEWAYS * 1 == 20
step(
    "Now 20 gateways ask about once a second each. **The flood stops at the door.**",
    s.draw(bad="ask", now=line, values=calm, badges={"gates": ("surf-app: wait", "now")}, moves=[go(line, tag="20 a second")]),
)
