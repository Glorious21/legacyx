export type InviteRole = "heir" | "lawyer";
export type Accepted = { account: string; keyData: string };
export type PlanRef = { account: string; ruleId: number };
export type InviteView = {
  role: InviteRole;
  expired: boolean;
  accepted: Accepted | null;
  plan: PlanRef | null;
};
