---
title: Upgrade
summary: Move a repository from bump 1.0.0-next to bump 1.0, with the removed config keys, versions from the manifests, mixed versions, old tags, and --adopt.
group: Guides
order: 8
---

bump 1.0 reads versions from your manifests, not from `bump.json`. Most repositories need a small config change and, at most, one commit that sets one version in all manifests.

## From 0.x

The `bump` package on npm had 0.x versions from 2012 to 2014. They are a different tool, with a different author, and they share only the name. Nothing carries over. Remove the old package, and start with [Install](/install/).

## From 1.0.0-next

These steps start from a `1.0.0-next.0`, `1.0.0-next.1`, or `1.0.0-next.2` config such as this one:

```json [bump.json]
{
  "version": "1.2.0",
  "packages": ["packages"],
  "message": "chore: release v{VERSION}"
}
```

Run `bump patch --dryrun` after each step. Each error tells you the next thing to fix.

### Removed keys

bump 1.0 stops on three keys of the old config:

| Key | Error | Fix |
| --- | --- | --- |
| `version` | `"version" was removed: versions come from the manifests` | Remove the key. See [Versions](#versions). |
| `single` | `"single" was removed: use "packages": ["."]` | Use `"packages": ["."]`. |
| `all` | `"all" was removed: use --all` | Remove the key, and give `--all` on the command line. |

```console
$ bump patch
FAIL "version" was removed: versions come from the manifests in "/private/tmp/acme/bump.json"
```

### Message

The old placeholder was `{VERSION}`, in any case. Placeholders are now lowercase, and case-sensitive:

```console
$ bump patch
FAIL Unknown "{VERSION}" placeholder in "message" in "/private/tmp/acme/bump.json"
```

Change `{VERSION}` to `{version}`. The new default message in lockstep mode is `v{version}`, the same text as the old default, so you can also remove the key. See [Templates](/config/#templates).

### Packages

The old `packages` named directories that hold packages, and bump searched inside them. Now each glob matches the package directories themselves:

```console
$ bump patch
FAIL No packages found
```

Change `"packages": ["packages"]` to `"packages": ["packages/*"]`. Or remove the key: without it, bump reads `workspaces` in `package.json`, `pnpm-workspace.yaml`, and `[workspace]` in `Cargo.toml`. See [`packages`](/config/#packages).

The old default was the `packages` directory. The new default is your workspace files, else the root directory.

### Versions

The manifest is now the source of the version. bump reads the version of each package from its `package.json` or `Cargo.toml`, and it never writes `bump.json`.

In lockstep mode, all packages are one unit with one version. The old bump gave the new version only to the packages that changed, so the old packages can have different versions. bump 1.0 stops and lists them:

```console
$ bump patch
FAIL The members of the release must share one version:
│    @acme/cli  1.1.0
│    @acme/core  1.2.0
```

To fix it, set one version in all manifests and commit:

1. Use the version of the last release. That is the last `version` value of your old `bump.json`, and the name of the last `v` tag.
2. Set that version in each manifest that the error lists.
3. Commit the change.

```console
$ bump patch
BUMP 1.2.0 → 1.2.1  (changed)
     @acme/cli, @acme/core
DONE Committed 5ea8150 chore: release v1.2.1
     Tagged v1.2.1
```

If you want each package to keep its own version, use [independent mode](/modes/#independent) instead. Each package then needs a tag of its own. See [Old tags](#old-tags).

### Old tags

In lockstep mode, the default tag is still `v{version}`. So the tags of the old bump, such as `v1.2.0`, stay valid anchors. bump finds the tag of the manifest version, and diffs from it.

When there is no tag for the manifest version, bump stops. This happens when you set a version that was never tagged, when you move to independent mode, or when you change `tag`:

```console
$ bump minor
FAIL No tag found for 1 unit whose manifest is past 0.0.0
│
│      (lockstep)   manifest 1.4.0   expected tag v1.4.0
│
│    To continue from the last release, tag the commit that released it:
│      git tag -a v1.4.0 -m v1.4.0 <commit>
│
│    To use the manifest version as the base, run again with --adopt:
│      bump minor --adopt   →   1.5.0
```

### Adopt

You can fix a missing tag in two ways:

- Tag the commit of the last release, as the error shows. bump then finds the changes since that commit.
- Run once with `--adopt`. bump uses the manifest versions as the base, and releases every unit with no tag as changed:

```console
$ bump minor --adopt
BUMP 1.4.0 → 1.5.0  (adopted)
DONE Committed ee30982 v1.5.0
     Tagged v1.5.0
```

After that release, each unit has a tag, and you do not need `--adopt` again. `--adopt` has no effect on a unit that has a tag. See [No tag found](/errors/#no-tag-found).

### Runtime

bump 1.0 runs on [Bun](https://bun.sh) 1.4 or later, also when npm, pnpm, or Yarn installs it. See [Install](/install/).

## From 1.0.0-next.4

`1.0.0-next.4` has the 1.0 config and rules. These parts changed after it:

- The `log` option of the [JS API](/api/#log) gets a second argument, the kind of the line: `'plan'`, `'done'`, or `'warn'`. Use the kind to find warnings.
- The JS API has a `color` option.
- The CLI prints errors as `FAIL` blocks and warnings as `WARN` blocks, not as `error:` and `warning:` lines. See [Output](/cli/#output).
- The CLI has `--quiet`.
- A preid must start with a letter. A preid such as `1rc` is now an error, in `--preid` and in the config.
