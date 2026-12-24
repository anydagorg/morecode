"""The whole design of live comments, with the parts the deep dives added."""

from visuals import at, column, scene, still

s = scene(wide=(690, 346), narrow=(340, 466))
s.part("writers", "phone", (48, 50), (52, 40), name="Writers")
s.part("api", "server", (214, 50), (170, 40), name="Comment servers")
s.part("counter", "block", at(214, 170, size=(120, 60)), at(288, 40, size=(98, 60)), name="Counter")
s.part("ch", "queue", (420, 50), (170, 164), name="Channels", note="one per video")
s.part("db", "database", (420, 162), (52, 164), name="Comments")
s.part("live", "server", (610, 272), (276, 384), name="Live servers", note="recent ones kept", caches=True)
s.part("split", "balancer", (214, 272), (164, 384), name="Balancer", note="by video")
s.part("viewers", "phone", (48, 272), (52, 384), name="Viewers")
s.wire("post", "writers", "api", narrow={})
s.wire("number", "api", "counter", narrow={})
s.wire("save", "api", "db", points=[(248, 62), (320, 62), (320, 162), (386, 162)], narrow={"points": [(150, 98), (150, 112), (52, 112), (52, 125)]})
s.wire("publish", "api", "ch", points=[(248, 50), (376, 50)], narrow={})
s.wire("fan", "ch", "live", points=[(464, 50), (610, 50), (610, 232)], narrow={"points": [(170, 239), (170, 274), (290, 274), (290, 344)]})
s.wire("fill", "live", "db", points=[(576, 260), (520, 260), (520, 162), (454, 162)], narrow={"points": [(262, 344), (262, 308), (52, 308), (52, 222)]})
s.wire("open", "viewers", "split", narrow={})
s.wire("group", "split", "live", narrow={})
still(
    "Comments are stored and published once. The live servers do the multiplying.",
    column(s.draw(now=["post", "publish", "fan"], values={"counter": "per video"})),
)
