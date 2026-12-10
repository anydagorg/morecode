# The judge's sandbox and pipeline tests and its hostile corpus on top of a built MoreCode image,
# run as its server runs: not root, with the same capabilities and umask. docker/test-sandbox.sh
# builds and runs it.
ARG IMAGE=morecode:dev

FROM rust:1.100.1-trixie AS build
WORKDIR /src
COPY rust-toolchain.toml Cargo.toml Cargo.lock ./
COPY crates crates
RUN cargo test --release --locked -p morecode-judge --test sandbox --test pipeline --test hostile --no-run \
    && mkdir /tests \
    && for test in sandbox pipeline hostile; do \
        cp "$(find target/release -name "$test-*" -type f -executable)" "/tests/$test"; \
    done

FROM ${IMAGE}
USER root
# Where the tests were built from: they read their fixtures there, and write their scratch copies.
COPY --from=build /src/crates/morecode-judge/tests /src/crates/morecode-judge/tests
COPY packs/starter /src/packs/starter
RUN --mount=type=bind,from=build,source=/tests,target=/mnt/tests \
    chmod -R a+rX /src \
    && install -d -m 1777 /src/target/tmp \
    && cp -r /mnt/tests /tests \
    && setcap cap_setuid,cap_setgid,cap_chown,cap_kill+ep /tests/sandbox \
    && setcap cap_setuid,cap_setgid,cap_chown,cap_kill+ep /tests/pipeline \
    && setcap cap_setuid,cap_setgid,cap_chown,cap_kill+ep /tests/hostile
USER 10001:10001
ENV MORECODE_RUNTIME=/opt/morecode/runtime
# The sandbox tests and the corpus fail without the separate uid. The pipeline tests that need a
# cgroup skip instead: a container has none. They damage copies of the runtime that a run must read,
# hence their umask.
CMD ["sh", "-c", "export MORECODE_REQUIRE_SANDBOX=container && /tests/sandbox && MORECODE_HOSTILE=all /tests/hostile && unset MORECODE_REQUIRE_SANDBOX && umask 022 && /tests/pipeline"]
