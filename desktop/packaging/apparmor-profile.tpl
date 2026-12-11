# The .deb's AppArmor profiles, installed as /etc/apparmor.d/morecode-desktop by electron-builder's
# after-install script (only where AppArmor 4 parses it) and unloaded by its after-remove script.
#
# Ubuntu 24.04 and later allow unprivileged user namespaces only to a program a profile names, and
# both programs of the .deb need them. Each profile names one root-owned path, leaves the program
# otherwise unconfined and allows user namespaces and nothing else. What a program starts keeps
# its profile, so bubblewrap, which the server starts for every run, may make its namespaces; it
# denies them to the payload inside (--disable-userns). See docs/architecture/desktop.md.
abi <abi/4.0>,
include <tunables/global>

# The app: Chromium's sandbox.
profile "${executable}" "/opt/${sanitizedProductName}/${executable}" flags=(unconfined) {
  userns,

  # Site-specific additions and overrides. See local/README for details.
  include if exists <local/${executable}>
}

# The server, whoever starts it: the app, `morecode` from a terminal or an MCP client. The judge's
# sandbox is bubblewrap, which makes the namespaces each run is isolated in.
profile morecode-server "/opt/${sanitizedProductName}/resources/morecode" flags=(unconfined) {
  userns,

  include if exists <local/morecode-server>
}
