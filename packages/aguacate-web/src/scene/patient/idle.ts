export interface SeatedIdleOffsets {
  breath: number;
  torsoYaw: number;
  headYaw: number;
  headPitch: number;
}

export type SeatedIdle = (seconds: number) => SeatedIdleOffsets;

const TAU = 2 * Math.PI;

export const attentiveIdle: SeatedIdle = (seconds) => {
  const breath = Math.sin((seconds * TAU) / 4.4);
  const glance = Math.sin((seconds * TAU) / 12) ** 4 * Math.sin((seconds * TAU) / 24);
  return {
    breath,
    torsoYaw: 0.028 * Math.sin((seconds * TAU) / 9),
    headYaw: 0.17 * glance,
    headPitch: -0.04 * Math.sin((seconds * TAU) / 7),
  };
};
