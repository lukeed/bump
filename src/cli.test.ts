import { join } from "node:path";
import { afterEach, beforeAll, describe, expect, test } from "bun:test";

import pkg from "../package.json" with { type: "json" };

import * as h from "./harness";

beforeAll(h.build);
afterEach(h.clean);

let lockstep = () => {
  let r = h.repo(
    {
      "package.json": h.manifest("root", undefined, {
        private: true,
        workspaces: ["packages/*"],
      }),
      "packages/a/package.json": h.manifest("a", "1.0.0"),
    },
    { tag: "v1.0.0" },
  );
  h.commit(r, { "packages/a/x.js": "1" });
  return r;
};

describe("cli", () => {
  test("--help wins over everything, then --version", () => {
    let r = h.repo({});
    let help = h.bump(r, "nope", "--bad", "-v", "--help");
    expect(help).toMatchObject({ code: 0, stderr: "" });
    expect(help.stdout).toStartWith(
      "\n  Usage\n    bump <type | version> [...targets] [options]\n",
    );
    expect(h.bump(r, "-h").stdout).toBe(help.stdout);
    expect(h.bump(r, "--bad", "--version")).toMatchObject({
      code: 0,
      stdout: `bump, v${pkg.version}\n`,
    });
    expect(h.bump(r, "patch", "-Dh").stdout).toBe(help.stdout);
    expect(h.bump(r, "-qv")).toMatchObject({
      code: 0,
      stdout: `bump, v${pkg.version}\n`,
    });
    expect(h.bump(r, "-Chome")).toMatchObject({ code: 1, stdout: "" });
  });

  test("refuses unknown options, missing values, and bad positionals", () => {
    let r = h.repo({});
    let cases: [string[], string][] = [
      [["patch", "--nope"], 'Unknown option "--nope"'],
      [["patch", "-x"], 'Unknown option "-x"'],
      [["patch", "-Dx"], 'Unknown option "-x"'],
      [["patch", "--preid"], "Missing value for --preid"],
      [["patch", "-C"], "Missing value for --cwd"],
      [["patch", "--all=1"], "Option --all takes no value"],
      [[], "Missing <type> argument"],
      [["huge"], 'Invalid <type> argument: "huge"'],
      [["1.0"], 'Invalid <type> argument: "1.0"'],
      [["v1.0.0"], 'Invalid <type> argument: "v1.0.0"'],
      [["1.0.0+build"], 'Invalid <type> argument: "1.0.0+build"'],
      [["patch", "--preid", "rc"], 'Cannot use --preid with "patch"'],
      [["2.0.0", "--preid", "rc"], 'Cannot use --preid with "2.0.0"'],
      [["prepatch", "--preid", "7"], 'Invalid --preid value: "7"'],
      [["patch", "a", "-A"], "Cannot combine --all with targets"],
      [["patch", "a"], 'Targets need "independent": true in bump.json'],
    ];
    for (let [args, message] of cases) {
      expect(h.bump(r, ...args)).toEqual({
        code: 1,
        stdout: "",
        stderr: `FAIL ${message}\n`,
      });
    }
  });

  test("accepts a type in any case, and --cwd", () => {
    let r = lockstep();
    let other = h.repo({});
    expect(h.bump(other, "MINOR", "-C", r.dir).code).toBe(0);
    expect(h.version(r, "packages/a")).toBe("1.1.0");
  });

  // Windows has no signals to send: kill() ends the process at once.
  test.skipIf(process.platform === "win32")(
    "SIGINT during the release undoes it, and exits 130",
    async () => {
      let r = lockstep();
      let head = h.git(r, "rev-parse", "HEAD");
      h.hook(r, "pre-commit", "touch .home/waiting\nsleep 5");

      let proc = Bun.spawn(
        [process.execPath, join(import.meta.dirname, "..", "bin.js"), "minor"],
        { cwd: r.dir, env: r.env, stderr: "pipe" },
      );
      while (!(await Bun.file(join(r.dir, ".home/waiting")).exists()))
        await Bun.sleep(20);
      proc.kill("SIGINT");

      expect(await proc.exited).toBe(130);
      expect(await new Response(proc.stderr).text()).toBe(
        "FAIL Stopped by SIGINT\n│    The release was undone: no files, commits, or tags changed.\n",
      );
      expect(h.git(r, "rev-parse", "HEAD")).toBe(head);
      expect(h.git(r, "status", "--porcelain")).toBe("");
      expect(h.git(r, "tag", "--list")).toBe("v1.0.0");
    },
    20_000,
  );

  test.skipIf(process.platform === "win32")(
    "SIGTERM during the release undoes it, and exits 143",
    async () => {
      let r = lockstep();
      h.hook(r, "pre-commit", "touch .home/waiting\nsleep 5");
      let proc = Bun.spawn(
        [process.execPath, join(import.meta.dirname, "..", "bin.js"), "minor"],
        { cwd: r.dir, env: r.env, stderr: "pipe" },
      );
      while (!(await Bun.file(join(r.dir, ".home/waiting")).exists()))
        await Bun.sleep(20);
      proc.kill("SIGTERM");
      expect(await proc.exited).toBe(143);
      expect(h.git(r, "status", "--porcelain")).toBe("");
    },
    20_000,
  );

  test.skipIf(process.platform === "win32")(
    "a signal keeps its exit code when the undo fails",
    async () => {
      let r = lockstep();
      let head = h.git(r, "rev-parse", "HEAD");
      h.hook(r, "pre-commit", "touch .home/waiting\nsleep 2");
      h.hook(
        r,
        "reference-transaction",
        `[ "$1" = prepared ] && grep -q " ${head} refs/heads/main" && exit 1\nexit 0`,
      );
      let proc = Bun.spawn(
        [process.execPath, join(import.meta.dirname, "..", "bin.js"), "minor"],
        { cwd: r.dir, env: r.env, stderr: "pipe" },
      );
      while (!(await Bun.file(join(r.dir, ".home/waiting")).exists()))
        await Bun.sleep(20);
      proc.kill("SIGINT");
      expect(await proc.exited).toBe(130);
      let stderr = await new Response(proc.stderr).text();
      expect(stderr).toStartWith(
        "FAIL Stopped by SIGINT\n│\n│    The undo failed too:\n",
      );
      expect(stderr).toContain(
        `│      commit ${h.git(r, "rev-parse", "HEAD")}\n`,
      );
    },
    20_000,
  );

  test("refuses to run without git on PATH", () => {
    let r = lockstep();
    let bare = { ...r, env: { ...r.env, PATH: join(r.dir, ".home", "bin") } };
    expect(h.bump(bare, "patch")).toEqual({
      code: 1,
      stdout: "",
      stderr: 'FAIL Missing "git" binary\n',
    });
  });

  test("--json prints an error on stderr only", () => {
    let r = lockstep();
    h.git(r, "tag", "-d", "v1.0.0");
    let run = h.bump(r, "minor", "--json");
    expect(run.code).toBe(1);
    expect(run.stdout).toBe("");
    expect(run.stderr).toStartWith("FAIL No tag found");
  });

  test("--quiet prints only the new tags, and keeps warnings", () => {
    let r = lockstep();
    expect(h.bump(r, "minor", "--quiet", "--dryrun")).toEqual({
      code: 0,
      stdout: "",
      stderr: "",
    });
    h.write(r, { "packages/a/x.js": "dirty" });
    expect(h.bump(r, "minor", "-q", "--dryrun")).toEqual({
      code: 0,
      stdout: "",
      stderr:
        "WARN A release needs a clean tree; these tracked files have changes:\n│    packages/a/x.js\n",
    });
    h.git(r, "checkout", "--", ".");
    expect(h.bump(r, "minor", "-q")).toEqual({
      code: 0,
      stdout: "v1.1.0\n",
      stderr: "",
    });
    expect(h.bump(r, "minor", "-q")).toEqual({
      code: 0,
      stdout: "",
      stderr: "",
    });
  });

  test("colors with FORCE_COLOR, and never with NO_COLOR or --json", () => {
    let r = lockstep();
    let run = (env: Record<string, string>, ...args: string[]) =>
      Bun.spawnSync(
        [process.execPath, join(import.meta.dirname, "..", "bin.js"), ...args],
        { cwd: r.dir, env: { ...r.env, ...env } },
      );
    let ESC = "\x1b[";
    expect(
      run({ FORCE_COLOR: "1" }, "minor", "--dryrun").stdout.toString(),
    ).toStartWith(`${ESC}34m${ESC}1mBUMP${ESC}22m${ESC}39m `);
    expect(run({ FORCE_COLOR: "1" }, "nope").stderr.toString()).toBe(
      `${ESC}31m${ESC}1mFAIL${ESC}22m${ESC}39m Invalid <type> argument: "nope"\n`,
    );
    expect(
      run({ NO_COLOR: "1" }, "minor", "--dryrun").stdout.toString(),
    ).not.toContain(ESC);
    expect(
      run(
        { FORCE_COLOR: "1" },
        "minor",
        "--dryrun",
        "--json",
      ).stderr.toString(),
    ).not.toContain(ESC);
    expect(run({ FORCE_COLOR: "1" }, "nope", "--json").stderr.toString()).toBe(
      'FAIL Invalid <type> argument: "nope"\n',
    );
    expect(run({ FORCE_COLOR: "1" }, "--json", "--bad").stderr.toString()).toBe(
      'FAIL Unknown option "--bad"\n',
    );
    expect(run({}, "minor", "--dryrun").stdout.toString()).not.toContain(ESC);
  });

  test("a closed stdout does not stop a release", async () => {
    let r = lockstep();
    let proc = Bun.spawn(
      [process.execPath, join(import.meta.dirname, "..", "bin.js"), "minor"],
      { cwd: r.dir, env: r.env, stdout: "pipe", stderr: "pipe" },
    );
    await proc.stdout.cancel();
    expect(await proc.exited).toBe(0);
    expect(await new Response(proc.stderr).text()).toBe("");
    expect(h.git(r, "tag", "--points-at", "HEAD")).toBe("v1.1.0");
  });
});
