"""What one server of today holds: an everyday one, one with much memory, and one with many disks."""

from visuals import at, column, scene, still


def machine(title, note, *holds, filled=1):
    s = scene(wide=(240, 170))
    slots = {}
    for i, (icon, figure, what) in enumerate(holds):
        s.part(f"h{i}", icon, at(44, 42 + i * 86, beside=True), name=figure, note=what, big=True)
        if icon == "cache":
            slots[f"h{i}"] = filled
    return column(s.draw(filled=slots), title=title, note=note)


still(
    "What one machine holds today. Check it before you split anything.",
    machine("General purpose", "An M6i.32xlarge.", ("cache", "512 GiB", "RAM"), ("server", "128", "vCPUs")),
    machine(
        "Most memory", "A few TB of busy data fit in one machine's memory.",
        ("cache", "4 TB", "RAM, X1e.32xlarge"), ("cache", "24 TB", "RAM, U-24tb1.metal"), filled=3,
    ),
    machine(
        "Most disk", "A large database fits on one machine's own SSDs.",
        ("database", "60 TB", "SSD, i3en.24xlarge"), ("database", "336 TB", "HDD, D3en.12xlarge"),
    ),
)
