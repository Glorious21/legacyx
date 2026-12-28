/** The example funds on the home page: one income of 1,000, split four ways. */
export const FUNDS = [
  { name: "Rent", amount: "400.00", share: "40%", colour: "#4b525d", ink: "#fff", rough: 0.34, petals: 9, metal: "steel" },
  { name: "Savings", amount: "250.00", share: "25%", colour: "#cdd1d7", ink: "#08090b", rough: 0.26, petals: 12, metal: "silver" },
  { name: "Ada", amount: "200.00", share: "20%", colour: "#e3b86f", ink: "#160c00", rough: 0.25, petals: 10, metal: "gold" },
  { name: "Main", amount: "150.00", share: "15%", colour: "#2a2d32", ink: "#fff", rough: 0.3, petals: 7, metal: "graphite" },
] as const;

export type Metal = (typeof FUNDS)[number]["metal"];
