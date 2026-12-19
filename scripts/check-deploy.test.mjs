import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deployProblems } from "./check-deploy.mjs";

test("deployment requires a clean, current, pushed and freshly staged copy", t => {
  const base = mkdtempSync(join(tmpdir(), "check-deploy-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const remote = join(base, "remote.git");
  const site = join(base, "site");
  const other = join(base, "other");
  const git = (cwd, ...args) => execFileSync("git",
    ["-c", "user.name=Test", "-c", "user.email=test@example.test", "-c", "commit.gpgsign=false", ...args], { cwd, stdio: "pipe" });
  const commit = (cwd, text) => {
    writeFileSync(join(cwd, "index.html"), text);
    git(cwd, "add", "-A");
    git(cwd, "commit", "-qm", text);
  };
  const stage = text => writeFileSync(join(site, ".worker-assets", "index.html"), text);

  git(base, "init", "-q", "--bare", "-b", "main", remote);
  git(base, "clone", "-q", remote, site);
  git(site, "checkout", "-qB", "main");
  writeFileSync(join(site, ".gitignore"), ".worker-assets/\n");
  mkdirSync(join(site, ".worker-assets"));
  commit(site, "one");
  stage("one");
  git(site, "push", "-q", "origin", "main");
  assert.deepEqual(deployProblems(site), []);

  writeFileSync(join(site, "new.txt"), "untracked");
  assert.match(deployProblems(site).join(), /Commit or remove[\s\S]*new\.txt/);
  rmSync(join(site, "new.txt"));

  stage("old");
  assert.match(deployProblems(site).join(), /out of date: index\.html/);

  commit(site, "two");
  stage("two");
  assert.match(deployProblems(site).join(), /not on GitHub/);
  git(site, "push", "-q", "origin", "main");

  git(base, "clone", "-q", remote, other);
  commit(other, "three");
  git(other, "push", "-q", "origin", "main");
  assert.match(deployProblems(site).join(), /1 commit\(s\) this copy lacks/);

  git(site, "remote", "set-url", "origin", join(base, "gone.git"));
  assert.match(deployProblems(site).join(), /Could not compare/);
});
