//! The shipped Data engineering pack (`packs/data-engineering-core/`). Its lessons land one issue at
//! a time and in any order, so what is held here is that each one that is there is in its place:
//! nothing here has to change for a new lesson or a new topic.

mod lesson_pack_common;

use lesson_pack_common::{a_topic, is_in_pictures, load, sections, topics};
use morecode_judge::pack::{Pack, Subject, visual_references};

/// A topic of the plan: its name, its overview, and the slug and title of its lessons in order.
type Topic = (
    &'static str,
    &'static str,
    &'static [(&'static str, &'static str)],
);

/// The whole plan, as "The Data engineering pack" in `docs/architecture/content.md` has it.
const PLAN: [Topic; 7] = [
    (
        "Foundations",
        "data-foundations",
        &[
            ("data-engineer-role", "What a data engineer builds"),
            ("transactions-vs-analytics", "Transactions vs analytics"),
            ("row-vs-column-storage", "Row vs column storage"),
            ("file-formats", "File formats and schema evolution"),
            ("warehouse-lake-lakehouse", "Warehouse, lake and lakehouse"),
            ("etl-vs-elt", "ETL vs ELT"),
        ],
    ),
    (
        "Data modeling",
        "dimensional-modeling",
        &[
            ("grain-and-star-schema", "Grain and the star schema"),
            ("fact-tables", "Fact tables"),
            ("dimension-tables", "Dimension tables"),
            ("slowly-changing-dimensions", "Slowly changing dimensions"),
            ("conformed-dimensions", "Conformed dimensions"),
            ("late-arriving-data", "Late-arriving data and bridge tables"),
        ],
    ),
    (
        "Pipelines",
        "pipelines",
        &[
            ("incremental-extraction", "Full vs incremental extraction"),
            ("change-data-capture", "Change data capture"),
            ("loading-data", "Loading: append, replace, merge"),
            ("transforming-data", "Transforming and deduplicating"),
            ("idempotency-and-backfills", "Idempotency and backfills"),
            ("orchestration", "Orchestration with DAGs"),
            (
                "schema-changes-and-contracts",
                "Schema changes and data contracts",
            ),
        ],
    ),
    (
        "Batch processing",
        "batch-processing",
        &[
            ("mapreduce-to-spark", "From MapReduce to Spark"),
            ("partitions-and-shuffles", "Partitions and shuffles"),
            ("joins-at-scale", "Joins at scale"),
            ("data-skew", "Data skew"),
            ("file-layout-and-tuning", "File layout and query tuning"),
        ],
    ),
    (
        "Streaming",
        "streaming",
        &[
            ("logs-and-kafka", "Logs and Kafka"),
            (
                "event-time-and-windows",
                "Event time, windows and late data",
            ),
            ("delivery-guarantees", "Delivery guarantees"),
            ("state-and-stream-joins", "State and stream joins"),
            ("lambda-vs-kappa", "Lambda vs Kappa"),
        ],
    ),
    (
        "Quality and operations",
        "quality-and-operations",
        &[
            ("data-quality-checks", "Data quality checks"),
            ("monitoring-and-freshness", "Monitoring and freshness"),
            ("catalog-and-lineage", "Catalog and lineage"),
            ("failure-and-recovery", "Failure and recovery"),
            ("privacy-and-access", "Privacy and access"),
            ("data-platform-cost", "Cost"),
        ],
    ),
    (
        CASE_STUDIES,
        "data-case-studies",
        &[
            ("design-retail-sales", "Design a retail sales warehouse"),
            ("design-inventory-snapshots", "Design inventory snapshots"),
            (
                "design-orders-pipeline",
                "Design an orders pipeline with CDC",
            ),
            ("design-bank-balances", "Design bank account balances"),
            ("design-clickstream", "Design clickstream analytics"),
            ("design-realtime-dashboard", "Design a real-time dashboard"),
            ("design-customer-360", "Design a customer 360"),
            ("design-feature-store", "Design a feature store"),
        ],
    ),
];

const CASE_STUDIES: &str = "Case studies";

/// What every data case study goes through, in order.
const STEPS: [&str; 6] = [
    "Requirements",
    "Sources and scale",
    "Data model",
    "Pipeline design",
    "Quality and operations",
    "Deep dives",
];

/// Loading it checks that it is valid and teaches Data engineering from lessons.
fn pack() -> Pack {
    load("data-engineering-core", Subject::DataEngineering)
}

/// The topics of the plan that are on the path.
fn on_the_path(pack: &Pack) -> Vec<Topic> {
    let there = topics(pack);
    PLAN.into_iter()
        .filter(|(name, ..)| there.contains(name))
        .collect()
}

#[test]
fn the_path_has_topics_of_the_plan_in_its_order_and_each_after_foundations() {
    let pack = pack();
    let planned: Vec<&str> = on_the_path(&pack).iter().map(|(name, ..)| *name).collect();
    assert_eq!(topics(&pack), planned);
    assert_eq!(planned[0], "Foundations");
    for topic in &pack.roadmaps[0].roadmap.topics {
        assert_eq!(topic.group.as_deref(), Some(topic.name.as_str()));
        let first = topic.name == "Foundations";
        assert!(
            first || topic.after.iter().any(|name| name == "Foundations"),
            "{} is not after Foundations",
            topic.name
        );
    }
}

#[test]
fn every_lesson_is_in_its_place_with_its_cards_and_quiz() {
    let pack = pack();
    let mut placed = 0;
    for (topic, overview, lessons) in on_the_path(&pack) {
        let parts = a_topic(&pack, topic, overview);
        assert!(!parts.is_empty(), "{topic} has no lesson");
        placed += 1 + parts.len();
        for page in parts {
            let at = lessons
                .iter()
                .position(|(slug, _)| *slug == page.slug)
                .unwrap_or_else(|| panic!("{}.md is no lesson of {topic}", page.slug));
            let (_, title) = lessons[at];
            assert_eq!(
                (page.title.as_str(), page.order),
                (title, Some(u32::try_from(at + 1).unwrap())),
                "{}.md",
                page.slug
            );
        }
    }
    assert_eq!(placed, pack.wiki.len(), "a page is of no topic of the path");
}

/// Ids are unique across packs, and System design has plain ones such as `foundations-caching`.
#[test]
fn the_ids_of_cards_and_quizzes_start_with_data() {
    let pack = pack();
    let cards = pack.decks.iter().flat_map(|deck| &deck.cards);
    let ids = cards.map(|card| card.id.as_str());
    for id in ids.chain(pack.quizzes.iter().map(|file| file.slug.as_str())) {
        assert!(id.starts_with("data-"), "{id}");
    }
}

/// A picture stands right under each `##` heading, or under the `###` heading it begins with.
#[test]
fn every_page_is_in_pictures_with_one_under_each_heading_of_a_lesson() {
    for page in &pack().wiki {
        is_in_pictures(page);
        if page.overview.is_some() {
            continue;
        }
        let blocks: Vec<&str> = page
            .body
            .split("\n\n")
            .map(str::trim)
            .filter(|block| !block.starts_with("### "))
            .collect();
        for pair in blocks.windows(2) {
            assert!(
                !pair[0].starts_with("## ") || pair[1].starts_with("!["),
                "{}.md: no picture under `{}`",
                page.slug,
                pair[0]
            );
        }
        let pictures = visual_references(&page.body).len();
        if page.topics[0] == CASE_STUDIES {
            assert_eq!(sections(page), STEPS, "{}.md", page.slug);
            let last = page.body.lines().rfind(|line| line.starts_with("### "));
            assert_eq!(last, Some("### The whole design"), "{}.md", page.slug);
            assert!((11..=13).contains(&pictures), "{}: {pictures}", page.slug);
        } else {
            assert!((5..=8).contains(&pictures), "{}: {pictures}", page.slug);
        }
    }
}
