# The MoreCode server and its UI, served to a browser on port 4400 (D12).
# docs/architecture/desktop.md, "The Docker image", says why it is put together this way.

FROM node:26-trixie-slim AS ui
WORKDIR /src
COPY ui/package.json ui/package-lock.json ui/
RUN npm ci --prefix ui
COPY ui ui
COPY themes themes
# The mock API's visuals, which the type check reads.
COPY crates/morecode-judge/tests/fixtures/example/wiki/visuals crates/morecode-judge/tests/fixtures/example/wiki/visuals
COPY testdata/dev-packs/system-design/wiki/visuals testdata/dev-packs/system-design/wiki/visuals
RUN npm run build --prefix ui

FROM rust:1.100.1-trixie AS build
WORKDIR /src
COPY rust-toolchain.toml Cargo.toml Cargo.lock ./
COPY crates crates
# A release build embeds the UI.
COPY --from=ui /src/ui/dist ui/dist
RUN cargo build --release --locked -p morecode

# The pinned CPython and ruff, checked and precompiled.
FROM debian:trixie-slim AS runtime
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /src
COPY runtime.lock ./
COPY scripts/fetch-runtime.sh scripts/
RUN scripts/fetch-runtime.sh --dest /out/runtime

FROM debian:trixie-slim
# tini reaps what runs leave behind; libcap2-bin is for `setcap`; util-linux is for the judge's
# `/usr/bin/setsid` (the base has it; named so that no leaner base drops it).
# Runs take uids of their own and must not share a folder, so only the server's group may write
# where anyone could before.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libcap2-bin tini util-linux \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system --gid 10001 morecode \
    && useradd --system --uid 10001 --gid morecode --home-dir /data --no-create-home \
        --shell /usr/sbin/nologin morecode \
    && chown root:morecode /tmp /var/tmp \
    && chmod 1771 /tmp /var/tmp \
    && chmod 0755 /run/lock \
    && install -d -o morecode -g morecode -m 0700 /data

# The binary, `runtime/` and `packs/` side by side, as in the desktop packages. The server
# is not root: these capabilities let it give each run a uid, and only its group may execute it.
RUN --mount=type=bind,from=build,source=/src/target/release,target=/mnt/build \
    --mount=type=bind,from=runtime,source=/out/runtime,target=/mnt/runtime \
    --mount=type=bind,source=packs,target=/mnt/packs \
    mkdir -p /opt/morecode \
    && cp -a /mnt/runtime /opt/morecode/runtime \
    && cp -r /mnt/packs /opt/morecode/packs \
    && chmod -R a+rX,go-w /opt/morecode \
    && install -o root -g morecode -m 0750 /mnt/build/morecode /opt/morecode/morecode \
    && setcap cap_setuid,cap_setgid,cap_chown,cap_kill+ep /opt/morecode/morecode \
    && ln -s /opt/morecode/morecode /usr/local/bin/morecode
COPY --chmod=0755 docker/entrypoint.sh /opt/morecode/entrypoint.sh
COPY --chmod=0644 LICENSE /opt/morecode/LICENSE

LABEL org.opencontainers.image.title="MoreCode" \
    org.opencontainers.image.description="Practise coding interview problems offline" \
    org.opencontainers.image.source="https://github.com/anydagorg/morecode" \
    org.opencontainers.image.licenses="MIT"

ENV MORECODE_HOME=/data
USER 10001:10001
WORKDIR /data
VOLUME ["/data"]
EXPOSE 4400
ENTRYPOINT ["/usr/bin/tini", "--", "/opt/morecode/entrypoint.sh"]
CMD ["morecode", "serve", "--host", "0.0.0.0", "--allow-remote", "--port", "4400"]
