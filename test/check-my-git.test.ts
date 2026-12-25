// Slice 3 tests: device-flow polling state machine, repo listing/ranking.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  requestDeviceCode,
  pollForToken,
  listAccessibleRepos,
  rankResults,
  summarizeAccount,
  AuthError,
  type RepoScanResult,
} from "../web/check-my-git.ts";
import { scanFiles } from "../src/scanner.ts";

function jsonFetch(handler: (url: string, init?: any) => { status?: number; body: any }): typeof fetch {
  return (async (url: string, init?: any) => {
    const hit = handler(String(url), init);
    return new Response(JSON.stringify(hit.body), { status: hit.status ?? 200 });
  }) as typeof fetch;
}

const noSleep = async () => {};

test("requestDeviceCode parses GitHub response", async () => {
  const fetchFn = jsonFetch(() => ({
    body: {
      device_code: "dc", user_code: "ABCD-1234",
      verification_uri: "https://github.com/login/device",
      expires_in: 900, interval: 5,
    },
  }));
  const d = await requestDeviceCode("client123", fetchFn);
  assert.equal(d.userCode, "ABCD-1234");
  assert.equal(d.intervalSec, 5);
  await assert.rejects(requestDeviceCode("", fetchFn),
    (e: unknown) => e instanceof AuthError && e.kind === "not-configured");
});

test("pollForToken: pending -> slow_down -> token", async () => {
  const answers = [
    { error: "authorization_pending" },
    { error: "slow_down" },
    { access_token: "tok123", token_type: "bearer" },
  ];
  let i = 0;
  const sleeps: number[] = [];
  const token = await pollForToken({
    clientId: "c", deviceCode: "dc", intervalSec: 5, expiresInSec: 900,
    fetchFn: jsonFetch(() => ({ body: answers[i++] })),
    sleep: async (ms) => { sleeps.push(ms); },
    now: () => 0,
  });
  assert.equal(token, "tok123");
  assert.deepEqual(sleeps, [5000, 5000, 10000], "slow_down must add 5s");
});

test("pollForToken: expired, denied, cancel, CORS", async () => {
  const base = { clientId: "c", deviceCode: "dc", intervalSec: 1, expiresInSec: 900, sleep: noSleep, now: () => 0 };
  await assert.rejects(
    pollForToken({ ...base, fetchFn: jsonFetch(() => ({ body: { error: "expired_token" } })) }),
    (e: unknown) => e instanceof AuthError && e.kind === "expired");
  await assert.rejects(
    pollForToken({ ...base, fetchFn: jsonFetch(() => ({ body: { error: "access_denied" } })) }),
    (e: unknown) => e instanceof AuthError && e.kind === "denied");
  await assert.rejects(
    pollForToken({ ...base, shouldContinue: () => false, fetchFn: jsonFetch(() => ({ body: {} })) }),
    (e: unknown) => e instanceof AuthError && e.kind === "denied");
  await assert.rejects(
    pollForToken({ ...base, fetchFn: (async () => { throw new TypeError("Failed to fetch"); }) as typeof fetch }),
    (e: unknown) => e instanceof AuthError && e.kind === "cors-or-network");
});

test("listAccessibleRepos merges installations, dedupes, sorts", async () => {
  const fetchFn = jsonFetch((url) => {
    if (url.includes("/user/installations?")) {
      return { body: { installations: [{ id: 1 }, { id: 2 }] } };
    }
    if (url.includes("/installations/1/repositories")) {
      return { body: { repositories: [
        { id: 10, name: "b", full_name: "me/b", private: true, default_branch: "main", html_url: "u", owner: { login: "me" } },
      ] } };
    }
    return { body: { repositories: [
      { id: 10, name: "b", full_name: "me/b", private: true, default_branch: "main", html_url: "u", owner: { login: "me" } },
      { id: 11, name: "a", full_name: "me/a", private: false, default_branch: "dev", html_url: "u", owner: { login: "me" } },
    ] } };
  });
  const repos = await listAccessibleRepos("tok", fetchFn);
  assert.deepEqual(repos.map((r) => r.fullName), ["me/a", "me/b"]);
  assert.equal(repos[1].isPrivate, true);
});

function result(name: string, files: { path: string; content: string }[]): RepoScanResult {
  return {
    repo: { id: 1, owner: "me", name, fullName: `me/${name}`, isPrivate: true, defaultBranch: "main", htmlUrl: "u", installationId: 1 },
    report: scanFiles(files, { repoName: `me/${name}` }),
  };
}

test("rankResults worst-first and summarizeAccount counts", () => {
  const pw = "Fake" + "Pass" + "12345";
  const clean = result("clean", [{ path: ".gitignore", content: ".env\n.claude/settings.local.json\n" }]);
  const leaking = result("leaking", [{
    path: ".claude/settings.local.json",
    content: JSON.stringify({ permissions: { allow: [`Bash(mysql -u root -p${pw})`] } }),
  }]);
  const failed: RepoScanResult = { ...clean, repo: { ...clean.repo, name: "err", fullName: "me/err" }, report: undefined, error: "boom" };
  const ranked = rankResults([clean, failed, leaking]);
  assert.deepEqual(ranked.map((r) => r.repo.name), ["leaking", "clean", "err"]);
  const s = summarizeAccount(ranked);
  assert.equal(s.total, 3);
  assert.equal(s.critical, 1);
  assert.equal(s.clean, 1);
  assert.equal(s.errors, 1);
  assert.ok(s.exposedSecrets >= 1);
  assert.equal(s.oldestExposureDays, null);
  assert.equal(s.fixFirst, "me/leaking");
  assert.ok(!JSON.stringify(ranked).includes(pw));
});
