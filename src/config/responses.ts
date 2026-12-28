// Fills an empty database, in this order. After that, everything is edited in
// the app under Settings, and changes here only matter for a reset.
//
// `names` are the RCLootCouncil button names that count as this value. Case and
// extra spaces are ignored, so "SUPER BIS" matches "Super BiS".
export const defaultResponses: {
  color: string;
  countsAsLoot: boolean;
  name: string;
  names: string[];
  visibleTo: "members" | "officers";
}[] = [
  {
    color: "#f59e0b",
    countsAsLoot: true,
    name: "BiS",
    names: ["BiS", "Super BiS", "Mainspec/Need"],
    visibleTo: "members",
  },
  {
    color: "#a78bfa",
    countsAsLoot: true,
    name: "Mob Type BiS",
    names: ["Mob Type BiS"],
    visibleTo: "members",
  },
  {
    color: "#34d399",
    countsAsLoot: true,
    name: "Upgrade",
    names: ["Upgrade", "Minor Upgrade"],
    visibleTo: "members",
  },
  {
    color: "#60a5fa",
    countsAsLoot: true,
    name: "OS",
    names: ["OS", "Offspec", "Offspec/Greed", "Button4"],
    visibleTo: "members",
  },
  {
    color: "#a1a1aa",
    countsAsLoot: false,
    name: "Disenchant",
    names: ["Disenchant", "DE", "Button5"],
    visibleTo: "officers",
  },
];
