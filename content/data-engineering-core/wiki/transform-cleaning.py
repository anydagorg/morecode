"""What cleaning does, which is right for any report, beside what modeling decides for Quillby."""

from visuals import column, records, still

still(
    "Cleaning needs no knowledge of the business. Modeling is where someone has to decide.",
    column(
        records(["loaded", "cleaned"], [["de", "DE"], ["\"39.00\"", "39.00"], ["5201, 5201", "5201"]]),
        title="Cleaning", note="Right for every report that reads it.",
    ),
    column(
        records(["question", "Quillby says"], [["delivery counts?", "no"], ["cancelled counts?", "no"], ["whose midnight?", "Berlin's"]]),
        title="Modeling", note="Another company may say otherwise.",
    ),
)
