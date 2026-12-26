"""What is where for a video that many, a few or almost no people watch."""

from visuals import at, column, scene, still

SIZES = {"1080p": 375, "720p": 187.5, "360p": 37.5}  # MB for ten minutes
assert sum(SIZES.values()) == 600


def place(title, note, cdn, store, original, filled, **marks):
    s = scene(wide=(220, 254))
    for i, (id, name) in enumerate([("cdn", "CDN"), ("store", "Storage"), ("film", "Original")]):
        s.part(id, "block", at(110, 34 + i * 92, size=(190, 60)), name=name)
    s.wire("up", "store", "cdn")
    s.wire("again", "film", "store")
    return column(s.draw(values={"cdn": cdn, "store": store, "film": original}, filled={id: 1 for id in filled}, **marks), title=title, note=note)


still(
    "Storage has every video. The CDN fills itself with what people watch.",
    place(
        "Watched a lot", "Storage sends a segment once, and the CDN sends it thousands of times.",
        "all 3 sizes", "all 3 sizes", "cheap storage", ["cdn", "store"], now="up", open="again",
    ),
    place(
        "Watched now and then", "The first viewer in a region waits a little longer. Later the CDN drops its copy.",
        "empty", "all 3 sizes", "cheap storage", ["store"], open=["up", "again"],
    ),
    place(
        "Hardly ever watched", "Saves 375 MB of 600. The next viewer gets 720p until 1080p is made again.",
        "empty", "360p and 720p", "remakes 1080p", ["store"], open="up", now="again",
    ),
)
