export type InviteRole = "heir" | "lawyer";
/** A backup link is for the owner's own second device. */
export type InviteKind = InviteRole | "backup";
export type Accepted = { account: string; keyData: string };
export type PlanRef = { account: string; ruleId: number };
export type InvitedPlan = { role: InviteRole; plan: PlanRef };
export type InviteView = {
  role: InviteKind;
  expired: boolean;
  accepted: Accepted | null;
  plan: PlanRef | null;
};
