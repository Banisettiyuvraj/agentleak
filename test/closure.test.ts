import test from "node:test";
import assert from "node:assert/strict";
import { scanFiles } from "../src/scanner.ts";
import {
  checklistForFinding,
  getChecklist,
  setChecklistStep,
  checklistProgress,
  diffReports,
  buildProofReceipt,
  finalizeReceipt,
  hashReceipt,
  receiptHtml,
  receiptShareText,
  saveReportToLibrary,
  loadSavedReports,
  deleteSavedReport,
  scoreTrend,
  recordFeatureUse,
  loadMetering,
  meteringLabel,
  validateTestimonial,
  saveTestimonial,
  testimonialText,
  type StorageLike,
} from "../web/closure.ts";

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  dump(): string {
    return [...this.map.values()].join("\n");
  }
}

// Synthetic only, assembled by concatenation so no realistic secret literal
// is committed (same rule as the corpus tests).
const fakeStripe = ["sk", "live", "SyntheticSlice4Value123456"].join("_");
const leakingFiles = [
  {
    path: ".claude/settings.local.json",
    content: JSON.stringify({
      permissions: { allow: [`Bash(curl -H "Authorization: Bearer ${fakeStripe}")`] },
    }),
  },
  { path: ".gitignore", content: ".env\n.claude/settings.local.json\nCLAUDE.local.md\n" },
];
const cleanFiles = [
  { path: ".claude/settings.json", content: JSON.stringify({ permissions: { allow: ["Bash(npm test)"] } }) },
  { path: ".gitignore", content: ".env\n.claude/settings.local.json\nCLAUDE.local.md\n" },
];

test("checklist is provider-aware, ordered and persisted without secret values", () => {
  const storage = new MemoryStorage();
  const report = scanFiles(leakingFiles, { repoName: "owner/repo" });
  assert.ok(report.findings.length >= 1);
  const finding = report.findings[0];
  const steps = checklistForFinding(finding);
  assert.match(steps[0].label, /Rotate\/revoke first/);
  assert.match(steps.at(-1)?.label ?? "", /Re-check/);

  assert.deepEqual(getChecklist(storage, "owner/repo", finding), steps.map(() => false));
  setChecklistStep(storage, "owner/repo", finding, 0, true);
  setChecklistStep(storage, "owner/repo", finding, 1, true);
  const saved = getChecklist(storage, "OWNER/REPO", finding);
  assert.equal(saved[0], true);
  assert.equal(saved[1], true);
  assert.equal(checklistProgress(storage, "owner/repo", report.findings).done, 2);
  assert.ok(!storage.dump().includes(fakeStripe), "checklist storage must not contain secret value");
});

test("before/after diff identifies closed, open and new findings", () => {
  const before = scanFiles(leakingFiles, { repoName: "owner/repo" });
  const afterClean = scanFiles(cleanFiles, { repoName: "owner/repo" });
  const cleanDiff = diffReports("owner/repo", before, afterClean);
  assert.equal(cleanDiff.closed.length, before.findings.length);
  assert.equal(cleanDiff.stillOpen.length, 0);
  assert.equal(cleanDiff.newlyFound.length, 0);
  assert.equal(cleanDiff.receiptEligible, before.counts.critical > 0);
  assert.match(cleanDiff.summary, /Clean re-check|critical findings are closed/);

  const sameDiff = diffReports("owner/repo", before, before);
  assert.equal(sameDiff.closed.length, 0);
  assert.equal(sameDiff.stillOpen.length, before.findings.length);
  assert.equal(sameDiff.receiptEligible, false);
});

test("proof receipt hashes canonically and contains no secret value", async () => {
  const before = scanFiles(leakingFiles, { repoName: "owner/repo" });
  const after = scanFiles(cleanFiles, { repoName: "owner/repo" });
  const diff = diffReports("owner/repo", before, after);
  const receipt = await finalizeReceipt(
    buildProofReceipt("owner/repo", before, after, diff, "main"),
  );
  assert.match(receipt.reportHash ?? "", /^[a-f0-9]{64}$/);
  assert.equal(await hashReceipt(receipt), receipt.reportHash);
  assert.match(receipt.statement, /does not prove that no breach occurred/);
  assert.match(receipt.limits, /Git history, forks/);

  const html = receiptHtml(receipt);
  const json = JSON.stringify(receipt);
  const share = receiptShareText(receipt);
  for (const output of [html, json, share]) {
    assert.ok(!output.includes(fakeStripe), "receipt output must not contain secret value");
  }
  assert.match(html, /Print \/ save as PDF/);
  assert.match(share, /proof receipt/);
});

test("saved library stores redacted metadata, trend and delete", () => {
  const storage = new MemoryStorage();
  const before = scanFiles(leakingFiles, { repoName: "owner/repo" });
  const after = scanFiles(cleanFiles, { repoName: "owner/repo" });
  // Force distinct timestamps for trend ordering.
  before.scannedAt = "2026-12-25T10:00:00.000Z";
  after.scannedAt = "2026-12-26T10:00:00.000Z";

  saveReportToLibrary(storage, "owner/repo", before, "main");
  saveReportToLibrary(storage, "owner/repo", after, "main");
  const reports = loadSavedReports(storage);
  assert.equal(reports.length, 2);
  assert.equal(reports[0].score, after.score);
  assert.deepEqual(scoreTrend(reports, "owner/repo").map((t) => t.score), [before.score, after.score]);
  assert.ok(!storage.dump().includes(fakeStripe), "library storage must not contain secret value");

  const remaining = deleteSavedReport(storage, reports[0].id);
  assert.equal(remaining.length, 1);
  assert.equal(loadSavedReports(storage).length, 1);
});

test("metering records uses but remains display-only", () => {
  const storage = new MemoryStorage();
  for (let i = 0; i < 7; i++) recordFeatureUse(storage, "closure-recheck");
  const state = loadMetering(storage);
  assert.equal(state["closure-recheck"], 7);
  assert.match(meteringLabel(state, "closure-recheck"), /0 of 5 free uses left/);
  assert.match(meteringLabel(state, "closure-recheck"), /not blocked/);
});

test("testimonial requires permission and stores locally only", () => {
  const storage = new MemoryStorage();
  const invalid = {
    quote: "It helped me close a leaked key quickly.",
    name: "Test User",
    role: "Indie dev",
    handle: "@test",
    permission: false,
  };
  assert.ok(validateTestimonial(invalid).some((e) => /permission/i.test(e)));
  assert.throws(() => saveTestimonial(storage, invalid), /permission/i);

  const saved = saveTestimonial(storage, { ...invalid, permission: true });
  assert.match(testimonialText(saved), /Permission to publish: yes/);
  assert.ok(!storage.dump().includes(fakeStripe));
});
