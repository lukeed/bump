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

## 1.1.0

December 6, 2026

### Release with other changes

A release no longer needs a clean tree. With [`--dirty`](/cli/#options), bump releases while other tracked files have changes, and leaves those changes out of the release commit. It still stops when a changed file is one that it reads or writes: a manifest, a lockfile, a workspace file, or `bump.json`. See [Dirty tree](/errors/#dirty-tree). ([#11](https://github.com/lukeed/bump/pull/11))

### Fixes

- A crate that its parent workspace excludes is now its own workspace root, as in Cargo. Before, bump used the parent workspace, so the crate's own `Cargo.lock` did not get the release edits.

## 1.0.0

December 5, 2026

The first stable release. bump finds the packages that changed since their last release, bumps them and the packages that depend on them, and makes one commit with one annotated tag per released unit. It works with `package.json` and `Cargo.toml` packages, in [lockstep or independent](/modes/) mode, with [groups](/groups/), [prereleases](/prereleases/), and [lockfile](/lockfiles/) updates. The docs site is new with this release; start with the [Introduction](/intro/). ([#10](https://github.com/lukeed/bump/pull/10))

### Fixes since 1.0.0-rc.0

- A preid must start with a letter, everywhere. Before, a dependent could take a numeric preid from the unit that released it, and then could not continue its own prerelease line.
- A `Cargo.toml` with a byte order mark or a multi-line string no longer fails the scan, and a scan error names the file.
- A broken symlink no longer stops the search for packages.
- A manifest version with build metadata finds its tag: tags and anchors drop the build metadata.
- When the undo fails, the message names the release commit and the step that failed, and a signal keeps its exit code, `130` or `143`.
- `-h` and `-v` work inside a short flag cluster, such as `-Dh`. An unknown option in a cluster keeps its dash in the error.
- With `--json`, errors about the arguments have no color either, also when `FORCE_COLOR` is set.
- The `--adopt` hint repeats the arguments that you gave, such as `-C`, `--json`, and `-q`, quoted for a shell.
- The no-tag error lists its units after a blank line, with an indent.
- The dirty-tree error lists plain paths, without git status codes or escaped non-ASCII characters.
- A `$schema` in `bump.json` must be a string.
- git and the package managers get the current environment, also when a JS API caller changes `process.env`.
