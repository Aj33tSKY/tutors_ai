import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";

// The nightly backup encrypts to this certificate. It must be committed (a `*.pem` rule in .gitignore once kept it out, and the
// first real run failed on "Missing backup-cert.pem"), and it must only ever be the PUBLIC half.
const path = "infra/backup/backup-cert.pem";

test("the backup certificate is committed, is a certificate, and contains no private key", () => {
  const tracked = execFileSync("git", ["ls-files", "--error-unmatch", path], { encoding: "utf8" }).trim();
  assert.equal(tracked, path);
  const text = readFileSync(path, "utf8");
  assert.match(text, /^-----BEGIN CERTIFICATE-----/);
  assert.doesNotMatch(text, /PRIVATE KEY/);
});

test("no private key file is tracked anywhere in the repository", () => {
  const files = execFileSync("git", ["ls-files", "*.pem", "*.key"], { encoding: "utf8" }).split("\n").filter(Boolean);
  assert.deepEqual(files, [path], "only the public backup certificate may be a tracked key-like file");
});
