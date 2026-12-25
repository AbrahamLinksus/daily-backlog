// Shared by scripts/build-crew.mjs and its modules.
export class ShapesError extends Error {}

export function ensure(condition, message) {
  if (!condition) throw new ShapesError(message);
}

export const isStroked = (shape) => shape.stroke !== undefined && shape.stroke !== 'none';
