import { accountExists, getBalance, getStatus, loadRules, type Backup, type Status } from "./chain";
import { fromHex } from "./bytes";
import { RELAYER } from "./config";
import { accountAddress, credentialIdOf, MAX_POT } from "./encoding";
import type { PlanRef } from "./invite-types";
import type { Session } from "./passkey";

/**
 * The site calls a pot a "fund". A pot is an account of its own, opened by the same passkey. Pots can't share an account: an
 * heir can take all of the token in one, so the first heir to claim could empty everybody's.
 */
export type Pot = {
  index: number;
  account: string;
  plan: PlanRef | null;
  status: Status | null;
  balance: bigint;
  backups: Backup[];
};

export const potAccount = (session: Session, index: number): string =>
  accountAddress(credentialIdOf(fromHex(session.mainKey ?? session.keyData)), RELAYER, index);

async function readPot(account: string, index: number): Promise<Pot> {
  const [{ plan, backups }, balance] = await Promise.all([loadRules(account), getBalance(account)]);
  return { index, account, plan, balance, backups, status: plan && await getStatus(plan) };
}

/** Pots are numbered in order, so the first missing one ends the list. This works on any device. */
export async function loadPots(main: Session): Promise<Pot[]> {
  const accounts = [main.account];
  for (let index = 1; index <= MAX_POT; index++) {
    const account = potAccount(main, index);
    if (!(await accountExists(account))) break;
    accounts.push(account);
  }
  return Promise.all(accounts.map(readPot));
}
