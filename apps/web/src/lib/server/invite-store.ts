import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { InviteKind } from "../invite-types";
import { supabaseTable } from "./supabase";

/** Mirrors the table in services/supabase/invites.sql. Holds no names or emails. */
export type InviteRow = {
  token_hash: string;
  owner_hash: string;
  role: InviteKind;
  expires_at: string;
  account: string | null;
  key_data: string | null;
  plan_account: string | null;
  plan_rule: number | null;
};

export interface InviteStore {
  create(row: InviteRow): Promise<void>;
  find(tokenHash: string): Promise<InviteRow | null>;
  /** Succeeds once per invite, and only before it expires. */
  accept(tokenHash: string, account: string, keyData: string): Promise<InviteRow | null>;
  complete(tokenHash: string, planAccount: string, planRule: number): Promise<void>;
  /** Finished heir and lawyer invites that this account accepted. */
  plansOf(account: string): Promise<InviteRow[]>;
}

/** For local development. Safe within one server process only. */
export function fileStore(file: string): InviteStore {
  let queue: Promise<unknown> = Promise.resolve();
  const withRows = <T>(job: (rows: InviteRow[]) => { result: T; save: boolean }): Promise<T> => {
    const run = queue.then(async () => {
      let rows: InviteRow[] = [];
      try {
        rows = JSON.parse(await readFile(file, "utf8")) as InviteRow[];
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
      }
      const { result, save } = job(rows);
      if (save) {
        await mkdir(path.dirname(file), { recursive: true });
        await writeFile(`${file}.tmp`, JSON.stringify(rows, null, 2));
        await rename(`${file}.tmp`, file);
      }
      return result;
    });
    queue = run.catch(() => undefined);
    return run;
  };
  const byHash = (rows: InviteRow[], hash: string) =>
    rows.find((row) => row.token_hash === hash) ?? null;

  return {
    create: (row) => withRows((rows) => ({ result: void rows.push(row), save: true })),
    find: (hash) => withRows((rows) => ({ result: byHash(rows, hash), save: false })),
    accept: (hash, account, keyData) => withRows((rows) => {
      const row = byHash(rows, hash);
      if (!row || row.account !== null || Date.parse(row.expires_at) <= Date.now()) {
        return { result: null, save: false };
      }
      Object.assign(row, { account, key_data: keyData });
      return { result: row, save: true };
    }),
    complete: (hash, account, rule) => withRows((rows) => {
      const row = byHash(rows, hash);
      if (row) Object.assign(row, { plan_account: account, plan_rule: rule });
      return { result: undefined, save: row !== null };
    }),
    plansOf: (account) => withRows((rows) => ({
      result: rows.filter((row) => row.account === account && row.plan_account !== null && row.role !== "backup"),
      save: false,
    })),
  };
}

export function supabaseStore(url: string, serviceKey: string): InviteStore {
  const request = supabaseTable<InviteRow>(url, serviceKey, "invites");
  const match = (hash: string) => `?token_hash=eq.${encodeURIComponent(hash)}`;

  return {
    create: async (row) => void (await request("POST", "", row)),
    find: async (hash) => (await request("GET", match(hash)))[0] ?? null,
    accept: async (hash, account, keyData) => {
      const now = encodeURIComponent(new Date().toISOString());
      const open = `${match(hash)}&account=is.null&expires_at=gt.${now}`;
      return (await request("PATCH", open, { account, key_data: keyData }))[0] ?? null;
    },
    complete: async (hash, account, rule) =>
      void (await request("PATCH", match(hash), { plan_account: account, plan_rule: rule })),
    plansOf: (account) => request("GET",
      `?account=eq.${encodeURIComponent(account)}&plan_account=not.is.null&role=neq.backup&order=created_at.desc&limit=200`),
  };
}

let current: InviteStore | undefined;

export function store(): InviteStore {
  if (current) return current;
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VERCEL, INVITES_FILE } = process.env;
  if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
    current = supabaseStore(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  } else if (VERCEL) {
    throw new Error("Invites need SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on Vercel.");
  } else {
    current = fileStore(INVITES_FILE ?? path.join(process.cwd(), ".data", "invites.json"));
  }
  return current;
}
