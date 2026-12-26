"""What a day of tweets weighs: the text, and the media of one tweet in ten."""

from visuals import at, column, scene, still

tweets = 300_000_000
text, media = tweets * (64 + 140), tweets // 10 * 1_000_000
assert round(text / 1e9, -1) == 60
assert media == 30 * 10**12
assert media / 60e9 == 500

s = scene(wide=(680, 206), narrow=(340, 250))
s.part("tweets", "person", at(38, 103, 0.9, beside=True), at(40, 38, 0.9, beside=True), name="300M", note="tweets a day", big=True)
s.part("media", "file", at(546, 58, beside=True), at(40, 216, 0.8, beside=True), name="30 TB", note="media a day", big=True)
s.part("text", "table", at(546, 154, beside=True), at(222, 216, 0.8, beside=True), name="60 GB", note="text a day", big=True)
s.wire(
    "heavy", "tweets", "media", label="10% × 1 MB", width=34,
    points=[(176, 92), (310, 92), (310, 58), (498, 58)],
    narrow={"points": [(40, 86), (40, 170)], "label_at": (68, 152)},
)
s.wire(
    "light", "tweets", "text", label="each 204 bytes", width=2,
    points=[(176, 116), (310, 116), (310, 154), (504, 154)],
    narrow={"points": [(90, 78), (90, 114), (222, 114), (222, 186)], "label_at": (104, 104)},
)
still(
    "One tweet in ten has media. It weighs 500 times as much as all the text.",
    column(s.draw(now="heavy")),
)
