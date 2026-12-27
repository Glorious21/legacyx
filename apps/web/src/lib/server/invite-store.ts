import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { InviteRole } from "../invite-types";

/** Mirrors the table in services/supabase/invites.sql. Holds no names or emails. */
export type InviteRow = {
  token_hash: string;
  owner_hash: string;
  role: InviteRole;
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
  };
}

export function supabaseStore(url: string, serviceKey: string): InviteStore {
  const request = async (method: string, query: string, body?: object): Promise<InviteRow[]> => {
    const response = await fetch(`${url}/rest/v1/invites${query}`, {
      method,
      headers: {
        apikey: serviceKey,
        authorization: `Bearer ${serviceKey}`,
        "content-type": "application/json",
        prefer: "return=representation",
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Supabase ${method} failed with ${response.status}`);
    return (await response.json()) as InviteRow[];
  };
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
