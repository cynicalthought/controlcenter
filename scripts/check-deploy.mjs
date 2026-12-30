import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SITE_FILE = /^(?:[^/]+\.(?:html|css|js|svg|webp)|(?:logos|fonts)\/[^/]+)$/;

function read(path) {
  try {
    return readFileSync(path);
  } catch {
    return null;
  }
}

// Returns the reasons this folder must not replace the live site.
export function deployProblems(root) {
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const problems = [];

  const changes = git("status", "--porcelain");
  if (changes) problems.push(`Commit or remove these changes first:\n${changes}`);

  try {
    git("fetch", "--quiet", "origin", "+refs/heads/main:refs/remotes/origin/main");
    const behind = Number(git("rev-list", "--count", "HEAD..origin/main"));
    const ahead = Number(git("rev-list", "--count", "origin/main..HEAD"));
    if (behind) problems.push(`GitHub's main has ${behind} commit(s) this copy lacks. Merge origin/main first.`);
    if (ahead) problems.push(`This copy has ${ahead} commit(s) that are not on GitHub's main. Push them first.`);
  } catch {
    problems.push("Could not compare this copy with GitHub's main.");
  }

  const stale = git("ls-files", "-z").split("\0").filter(name => SITE_FILE.test(name)).filter(name => {
    const staged = read(resolve(root, ".worker-assets", name));
    const source = read(resolve(root, name));
    return !staged || !source || !staged.equals(source);
  });
  if (stale.length) problems.push(`Run scripts/prepare-assets.mjs again. Staged files are out of date: ${stale.join(", ")}`);
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const problems = deployProblems(fileURLToPath(new URL("../", import.meta.url)));
  if (problems.length) {
    console.error(`Deployment stopped.\n\n${problems.join("\n\n")}`);
    process.exit(1);
  }
  console.log("This copy matches GitHub's main.");
}
