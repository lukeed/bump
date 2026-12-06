const PLAN = [
  "BUMP @acme/core 1.2.0 → 1.3.0  (changed)",
  "BUMP @acme/cli 0.4.1 → 0.4.2  (dependent)",
  'EDIT @acme/cli dependencies["@acme/core"] ^1.2.0 → ^1.3.0',
  'EDIT @acme/docs devDependencies["@acme/core"] ^1.2.0 → ^1.3.0',
];

export default {
  dry: [
    "$ bump minor --dryrun",
    ...PLAN,
    "DONE Dry run; no files were written",
  ].join("\n"),
  released: [
    "$ bump minor",
    ...PLAN,
    "DONE Committed 0394e49 release: @acme/core@1.3.0, @acme/cli@0.4.2",
    "     Tagged @acme/core@1.3.0, @acme/cli@0.4.2",
  ].join("\n"),
  config: [
    "{",
    '  "$schema": "https://unpkg.com/bump/schema.json",',
    '  "independent": true,',
    '  "packages": ["packages/*", "crates/*", "!packages/internal-*"],',
    '  "groups": {',
    "    // these always release together",
    '    "web": ["@acme/ui", "@acme/app"],',
    "  },",
    '  "tag": "{name}@{version}",',
    "}",
  ].join("\n"),
};
