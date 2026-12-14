---
title: Releases
summary: What changed in each release of bump, newest first, with the notes you need when you upgrade.
group: Reference
order: 6
---

Each release of bump, newest first. The [GitHub releases](https://github.com/lukeed/bump/releases) have the same notes.

## 1.2.0

December 14, 2026

### Cargo workspace roots

The build inputs in the root folder of a virtual Cargo workspace now belong to the crates that inherit the version of the workspace:

- `Cargo.toml`
- `Cargo.lock`
- `rust-toolchain` and `rust-toolchain.toml`
- `.cargo/config.toml` and `.cargo/config`

Before, these files belonged to no crate. A new dependency in `Cargo.lock`, a new toolchain, or a change to `[workspace.dependencies]` released nothing. Now each one releases the unit of those crates, in lockstep and in independent mode. Other files in the root folder, such as `README.md` or `.github/`, still release nothing. See [Changes in the workspace root](/cargo/#changes-in-the-workspace-root). ([#12](https://github.com/lukeed/bump/pull/12))

### Upgrade

After you upgrade, a change to one of these files can release crates that bump did not release before. A workspace with a root crate, or with no crate that inherits the version, works as before.
