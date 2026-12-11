use std::process::Command;

#[test]
fn doctor_reports_every_sandbox_layer() {
    let output = Command::new(env!("CARGO_BIN_EXE_morecode"))
        .arg("doctor")
        .output()
        .expect("morecode should run");

    let stdout = String::from_utf8_lossy(&output.stdout);
    assert!(stdout.starts_with("sandbox: "), "{stdout}");
    for layer in ["bubblewrap", "cgroup v2", "rlimits", "separate uid"] {
        assert!(stdout.contains(layer), "{layer} missing from:\n{stdout}");
    }
    // A degraded sandbox is a failed check, so scripts can tell.
    assert_eq!(
        output.status.success(),
        !stdout.contains("DEGRADED"),
        "{stdout}"
    );
}
