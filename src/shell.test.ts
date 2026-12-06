import { describe, expect, test } from "bun:test";

import * as shell from "./shell";

describe("command", () => {
  test("quotes only the arguments that need it", () => {
    expect(shell.command(["minor", "@acme/cli", "-C", "my repo", "it's"])).toBe(
      `bump minor @acme/cli -C 'my repo' 'it'\\''s'`,
    );
  });
});

describe("quote", () => {
  test("quotes only an argument that needs it, and escapes its quotes", () => {
    expect(
      ["v1.0.0", "@acme/cli@1.0.0", "a$b@1.0.0", "it's"].map(shell.quote),
    ).toEqual(["v1.0.0", "@acme/cli@1.0.0", "'a$b@1.0.0'", `'it'\\''s'`]);
  });
});

describe("adopt", () => {
  test("replaces the command of the --adopt line only", () => {
    let message =
      "No tag found\n\n  git tag -a v1.0.0 -m v1.0.0 <commit>\n  bump minor --adopt   →   1.1.0";
    expect(shell.adopt(message, ["minor", "-q", "--adopt"])).toBe(
      "No tag found\n\n  git tag -a v1.0.0 -m v1.0.0 <commit>\n  bump minor -q --adopt   →   1.1.0",
    );
    expect(shell.adopt("Other error", ["minor"])).toBe("Other error");
  });
});
