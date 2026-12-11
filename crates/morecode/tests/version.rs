use std::process::Command;

#[test]
fn version_flag_prints_the_workspace_version() {
    let output = Command::new(env!("CARGO_BIN_EXE_morecode"))
        .arg("--version")
        .output()
        .expect("morecode should run");

    assert!(output.status.success());
    assert_eq!(
        String::from_utf8_lossy(&output.stdout),
        format!("morecode {}\n", env!("CARGO_PKG_VERSION"))
    );
}
