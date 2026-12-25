import { test } from "node:test";
import assert from "node:assert/strict";
import { repoFromUrl } from "../extension/src/repo-detect.ts";

test("repoFromUrl detects repo pages", () => {
  assert.deepEqual(repoFromUrl("https://github.com/Banisettiyuvraj/agentleak"),
    { owner: "Banisettiyuvraj", repo: "agentleak", branch: undefined });
  assert.deepEqual(repoFromUrl("https://github.com/owner/repo/tree/feature/x"),
    { owner: "owner", repo: "repo", branch: "feature/x" });
  assert.equal(repoFromUrl("https://github.com/owner/repo/pull/12")?.repo, "repo");
  assert.equal(repoFromUrl("https://github.com/owner/repo.git")?.repo, "repo");
});

test("repoFromUrl rejects non-repo pages", () => {
  for (const url of [
    "https://github.com/",
    "https://github.com/settings/profile",
    "https://github.com/explore",
    "https://github.com/Banisettiyuvraj",
    "https://example.com/owner/repo",
    "not a url",
  ]) {
    assert.equal(repoFromUrl(url), null, url);
  }
});
