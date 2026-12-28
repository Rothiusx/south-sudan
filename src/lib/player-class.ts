/** Colours from the game, by the class names that RCLootCouncil exports. */
const classColors = new Map([
  ["DRUID", "#ff7c0a"],
  ["HUNTER", "#aad372"],
  ["MAGE", "#3fc7eb"],
  ["PALADIN", "#f48cba"],
  ["PRIEST", "#ffffff"],
  ["ROGUE", "#fff468"],
  ["SHAMAN", "#4a9bff"],
  ["WARLOCK", "#a9a6f5"],
  ["WARRIOR", "#c69b6d"],
]);

export const getClassColor = (playerClass: string | null) =>
  classColors.get(playerClass ?? "");

/** "WARRIOR" -> "Warrior" */
export const formatClass = (playerClass: string) =>
  playerClass.slice(0, 1) + playerClass.slice(1).toLowerCase();
