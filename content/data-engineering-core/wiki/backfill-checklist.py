"""What to answer before running 90 days again, with the answers for this one."""

from visuals import column, records, still

still(
    "Six questions to answer before a backfill, with the answers for Quillby's vouchers.",
    column(
        records(
            ["before you start", "this time"],
            [
                ["which days?", "5 Aug-2 Nov"],
                ["safe to rerun?", "replaces days"],
                ["raw data there?", "yes, by date"],
                ["who reads it?", "finance"],
                ["room tonight?", "3 at a time"],
                ["way back?", "old table"],
            ],
        )
    ),
)
