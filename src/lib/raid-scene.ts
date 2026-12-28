import barrow from "#/assets/scene-barrow.webp";
import hyjal from "#/assets/scene-hyjal.webp";
import onyxia from "#/assets/scene-onyxia.webp";

export const defaultScene = hyjal;

const scenes = [
  { image: barrow, name: "barrow" },
  { image: onyxia, name: "onyxia" },
];

/** Instances by how much dropped there, most first. */
export const rankInstances = (awards: { instance: string }[]) =>
  [...Map.groupBy(awards, ({ instance }) => instance)]
    .toSorted(([, a], [, b]) => b.length - a.length)
    .map(([instance]) => instance);

/** The picture of a raid. Raids without their own get Hyjal. */
export const getScene = (instance = "") =>
  scenes.find(({ name }) => instance.toLowerCase().includes(name))?.image ??
  defaultScene;
