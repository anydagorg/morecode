//! The system call filter: a small seccomp program that denies what the other layers cannot hide.
//!
//! - `keyctl`, `add_key`, `request_key`: the kernel keyrings are not namespaced by mounts or PIDs.
//!   The session keyring a process inherits links the user's own keyring, so without this a
//!   payload could read every key its user holds.
//! - `io_uring_setup`, `io_uring_enter`, `io_uring_register`: a large kernel surface no payload
//!   needs, and one seccomp cannot see into.
//!
//! They fail with `ENOSYS`, as on a kernel built without them, so a library that probes for one
//! falls back. A system call of another ABI (32-bit, or x32 on x86-64) kills the process: the
//! numbers above are only right for the native one.
//!
//! bubblewrap loads the program itself (`--seccomp`), just before it runs the payload; without
//! bubblewrap the child loads it in `pre_exec`.

/// The program, one `struct sock_filter` each, or `None` on an architecture it does not know.
pub(super) fn filter() -> Option<Vec<libc::sock_filter>> {
    let arch = native_arch()?;
    let denied = [
        libc::SYS_keyctl,
        libc::SYS_add_key,
        libc::SYS_request_key,
        libc::SYS_io_uring_setup,
        libc::SYS_io_uring_enter,
        libc::SYS_io_uring_register,
    ];
    let mut program = vec![
        load(ARCH_OFFSET),
        jump(BPF_JEQ, arch, 1, 0),
        ret(SECCOMP_RET_KILL_PROCESS),
        load(NR_OFFSET),
    ];
    // Where the instructions after the comparisons sit, counted from the start.
    let x32 = usize::from(cfg!(target_arch = "x86_64"));
    let first_check = program.len() + x32;
    let allow = first_check + denied.len();
    let deny = allow + 1;
    let kill = deny + 1;
    if x32 == 1 {
        let here = program.len();
        program.push(jump(BPF_JGE, X32_SYSCALL_BIT, offset(here, kill), 0));
    }
    for nr in denied {
        let here = program.len();
        let nr = u32::try_from(nr).expect("system call numbers are small");
        program.push(jump(BPF_JEQ, nr, offset(here, deny), 0));
    }
    program.push(ret(SECCOMP_RET_ALLOW));
    program.push(ret(SECCOMP_RET_ERRNO | ENOSYS));
    program.push(ret(SECCOMP_RET_KILL_PROCESS));
    debug_assert_eq!(program.len(), kill + 1);
    Some(program)
}

/// The program as bubblewrap's `--seccomp` reads it: the instructions' bytes, in native order.
pub(super) fn bytes(program: &[libc::sock_filter]) -> Vec<u8> {
    let mut bytes = Vec::with_capacity(program.len() * 8);
    for instruction in program {
        bytes.extend_from_slice(&instruction.code.to_ne_bytes());
        bytes.push(instruction.jt);
        bytes.push(instruction.jf);
        bytes.extend_from_slice(&instruction.k.to_ne_bytes());
    }
    bytes
}

// The kernel's ABI (linux/filter.h, linux/seccomp.h, linux/audit.h), stable for good.
/// `BPF_LD | BPF_W | BPF_ABS`.
const BPF_LD_W_ABS: u16 = 0x20;
const BPF_JMP_K: u16 = 0x05;
const BPF_RET_K: u16 = 0x06;
const BPF_JEQ: u16 = 0x10;
const BPF_JGE: u16 = 0x30;
/// `offsetof(struct seccomp_data, nr)` and `arch`.
const NR_OFFSET: u32 = 0;
const ARCH_OFFSET: u32 = 4;
const SECCOMP_RET_KILL_PROCESS: u32 = 0x8000_0000;
const SECCOMP_RET_ERRNO: u32 = 0x0005_0000;
const SECCOMP_RET_ALLOW: u32 = 0x7fff_0000;
const ENOSYS: u32 = libc::ENOSYS.unsigned_abs();
const X32_SYSCALL_BIT: u32 = 0x4000_0000;

fn native_arch() -> Option<u32> {
    if cfg!(target_arch = "x86_64") {
        Some(0xc000_003e) // AUDIT_ARCH_X86_64
    } else if cfg!(target_arch = "aarch64") {
        Some(0xc000_00b7) // AUDIT_ARCH_AARCH64
    } else {
        None
    }
}

fn load(offset: u32) -> libc::sock_filter {
    instruction(BPF_LD_W_ABS, 0, 0, offset)
}

fn jump(test: u16, value: u32, if_true: u8, if_false: u8) -> libc::sock_filter {
    instruction(BPF_JMP_K | test, if_true, if_false, value)
}

fn ret(action: u32) -> libc::sock_filter {
    instruction(BPF_RET_K, 0, 0, action)
}

fn instruction(code: u16, jt: u8, jf: u8, k: u32) -> libc::sock_filter {
    libc::sock_filter { code, jt, jf, k }
}

/// How many instructions a jump at `from` skips to land on `to`.
fn offset(from: usize, to: usize) -> u8 {
    u8::try_from(to - from - 1).expect("the program is short")
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Runs `program` the way the kernel would, for one system call.
    fn verdict(program: &[libc::sock_filter], arch: u32, nr: u32) -> u32 {
        let mut accumulator = 0;
        let mut pc = 0;
        loop {
            let i = program[pc];
            match i.code {
                BPF_LD_W_ABS => accumulator = if i.k == ARCH_OFFSET { arch } else { nr },
                code if code == BPF_RET_K => return i.k,
                code => {
                    let taken = match code & 0xf0 {
                        BPF_JEQ => accumulator == i.k,
                        BPF_JGE => accumulator >= i.k,
                        other => panic!("unexpected jump {other:#x}"),
                    };
                    pc += usize::from(if taken { i.jt } else { i.jf });
                }
            }
            pc += 1;
        }
    }

    #[test]
    fn keyrings_and_io_uring_are_denied_and_everything_else_allowed() {
        let Some(program) = filter() else { return };
        let arch = native_arch().unwrap();
        let nr = |n: libc::c_long| u32::try_from(n).unwrap();
        for denied in [
            libc::SYS_keyctl,
            libc::SYS_add_key,
            libc::SYS_request_key,
            libc::SYS_io_uring_setup,
            libc::SYS_io_uring_enter,
            libc::SYS_io_uring_register,
        ] {
            assert_eq!(
                verdict(&program, arch, nr(denied)),
                SECCOMP_RET_ERRNO | ENOSYS
            );
        }
        for allowed in [
            libc::SYS_read,
            libc::SYS_write,
            libc::SYS_execve,
            libc::SYS_clone,
            libc::SYS_exit_group,
        ] {
            assert_eq!(verdict(&program, arch, nr(allowed)), SECCOMP_RET_ALLOW);
        }
        // Another ABI's numbers mean other calls: never allowed.
        assert_eq!(
            verdict(&program, 0x4000_0003, nr(libc::SYS_read)),
            SECCOMP_RET_KILL_PROCESS
        );
        if cfg!(target_arch = "x86_64") {
            assert_eq!(
                verdict(&program, arch, X32_SYSCALL_BIT | nr(libc::SYS_keyctl)),
                SECCOMP_RET_KILL_PROCESS
            );
        }
    }

    #[test]
    fn bubblewrap_gets_eight_bytes_an_instruction() {
        let Some(program) = filter() else { return };
        let bytes = bytes(&program);
        assert_eq!(bytes.len(), program.len() * 8);
        assert_eq!(bytes[..2], program[0].code.to_ne_bytes());
        assert_eq!(bytes[4..8], program[0].k.to_ne_bytes());
    }
}
