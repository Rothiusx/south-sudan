// App value -> names accepted from RCLootCouncil.
// Case and extra spaces are ignored, so "SUPER BIS" matches "Super BiS".
export const responses = {
  BiS: ["BiS", "Super BiS", "Mainspec/Need"],
  Disenchant: ["Disenchant", "DE", "Button5"],
  "Mob Type BiS": ["Mob Type BiS"],
  OS: ["OS", "Offspec", "Offspec/Greed", "Button4"],
  Upgrade: ["Upgrade", "Minor Upgrade"],
} as const;
