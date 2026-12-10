use morecode_judge::pack;
use morecode_judge::pipeline::{Control, Judge};
use morecode_judge::runtime::Runtime;
use morecode_judge::sandbox::Sandbox;
use std::path::Path;
use std::time::Instant;

fn main() {
    let judge = Judge::new(Sandbox::detect(), Runtime::resolve().unwrap());
    let dir = std::env::var("PACK")
        .unwrap_or_else(|_| concat!(env!("CARGO_MANIFEST_DIR"), "/../../packs/starter").into());
    let problems = pack::load(Path::new(&dir)).unwrap().problems;
    let t = Instant::now();
    let c = judge
        .calibrate(&problems, 1024, &Control::default(), &mut |_| {})
        .unwrap();
    let cal = c.calibration;
    let trw = cal
        .problems
        .get("trapping-rain-water")
        .map(|r| r.runtime_ns as f64 / 1e6)
        .unwrap_or(0.0);
    let o = cal.other_work.unwrap();
    println!(
        "RESULT speed={:.2} other={:.2} cpus={} own={:.2} share={:.2} loaded={} busy={} trw={:.1}ms took={:.1}s level={:?}",
        cal.speed_factor,
        o.busy_cpus,
        o.cpus,
        o.own_cpus,
        o.share(),
        o.loaded(),
        cal.busy(),
        trw,
        t.elapsed().as_secs_f64(),
        judge.sandbox().detection().level()
    );
}
