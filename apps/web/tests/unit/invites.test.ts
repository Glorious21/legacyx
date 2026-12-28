import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POLICY } from "@/lib/config";

const key = (fill: string) => `04${fill.repeat(64)}${fill.repeat(16)}`;
let dir: string;
let invites: typeof import("@/lib/server/invites");

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "legacyx-"));
  vi.stubEnv("INVITES_FILE", path.join(dir, "invites.json"));
  invites = await import("@/lib/server/invites");
});
afterAll(() => rm(dir, { recursive: true }));

describe("invites", () => {
  it("can be used once", async () => {
    const { token } = await invites.createInvite("heir");
    expect(await invites.openInvite(token)).toMatchObject({ role: "heir", accepted: null, expired: false });
    const results = await Promise.allSettled([
      invites.acceptInvite(token, key("aa")), invites.acceptInvite(token, key("bb")),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect((await invites.openInvite(token)).accepted?.keyData).toBe(key("aa"));
  });

  it("expires after 48 hours", async () => {
    const { token } = await invites.createInvite("lawyer");
    vi.useFakeTimers({ now: Date.now() + 48 * 3_600_000 + 1, toFake: ["Date"] });
    try {
      expect((await invites.openInvite(token)).expired).toBe(true);
      await expect(invites.acceptInvite(token, key("cc"))).rejects.toThrow(/expired/);
    } finally {
      vi.useRealTimers();
    }
  });

  it("only lets the owner attach the plan", async () => {
    const { token, ownerKey } = await invites.createInvite("heir");
    await expect(invites.completeInvite(token, "guess", POLICY, 1)).rejects.toThrow(/owner/);
    await invites.completeInvite(token, ownerKey, POLICY, 1);
    expect((await invites.openInvite(token)).plan).toEqual({ account: POLICY, ruleId: 1 });
  });

  it("finds the finished plans of someone who lost their link", async () => {
    const mine = key("dd");
    const join = async (role: string, rule: number | null, who = mine) => {
      const { token, ownerKey } = await invites.createInvite(role);
      const { accepted } = await invites.acceptInvite(token, who);
      if (rule !== null) await invites.completeInvite(token, ownerKey, POLICY, rule);
      return accepted!.account;
    };
    const account = await join("heir", 4);
    await join("heir", 4);
    await join("lawyer", 5);
    await join("heir", null);
    await join("backup", 6);
    await join("heir", 7, key("ee"));
    expect(await invites.plansFor(account)).toEqual([
      { role: "heir", plan: { account: POLICY, ruleId: 4 } }, { role: "lawyer", plan: { account: POLICY, ruleId: 5 } },
    ]);
    await expect(invites.plansFor("nonsense")).rejects.toThrow(/address/);
  });

  it("refuses unknown links, roles and keys", async () => {
    await expect(invites.openInvite("nope")).rejects.toThrow(/valid/);
    await expect(invites.openInvite(undefined)).rejects.toThrow(/valid/);
    await expect(invites.createInvite("admin")).rejects.toThrow();
    const { token } = await invites.createInvite("heir");
    await expect(invites.acceptInvite(token, "04")).rejects.toThrow(/passkey/);
  });

  it("stores only hashes of the secrets", async () => {
    const { token, ownerKey } = await invites.createInvite("heir");
    const saved = await readFile(path.join(dir, "invites.json"), "utf8");
    expect(saved).not.toContain(token);
    expect(saved).not.toContain(ownerKey);
  });
});
