// What things are made of, so that a step, a bullet or a falling body looks and sounds right wherever it lands.
import { rand, pick } from './core.js';
import { map } from './world.js';

/** Hand one of these to the physics (phys.made = MADE.wood) while building, and every shape made after that knows what it is. */
export const MADE = Object.fromEntries(['stone', 'brick', 'plaster', 'wood', 'metal', 'mud', 'dirt', 'snow', 'grass', 'gravel', 'sand', 'cloth', 'glass', 'leaf', 'water', 'ice'].map(k => [k, Object.freeze({ stuff: k })]));
const LOOSE = { crate: 'wood', box: 'wood', plank: 'wood', beam: 'wood', domino: 'wood', barrel: 'metal', boom: 'metal', pad: 'metal', gong: 'metal', wedge: 'stone', barrier: 'stone' };

/** The name of the material at a place. n: which way the surface faces. */
export function stuffAt(p, n, owner) {
  if (owner?.type) return LOOSE[owner.type] || 'stone'; if (owner?.stuff) return owner.stuff; if (owner?.metal) return 'metal';
  return map.stuff?.(p, n || UP) || 'stone';
}
const UP = { x: 0, y: 1, z: 0 };

/* step = footstep sound, hit = what a bullet sounds like, mark = which holes it leaves (see markTexture), tint = colour of the hole,
   dust = colours of the cloud, bits = colours of what flies off, and how many of each */
export const SORTS = {
  stone: { step: 'stepConcrete', hit: 'stone', ric: 0.2, mark: [0, 1, 2], dust: [[0.72, 0.73, 0.74]], bits: [[0.55, 0.56, 0.57], [0.75, 0.76, 0.77]], spark: 4, n: 7, cloud: 1 },
  brick: { step: 'stepConcrete', hit: 'stone', ric: 0.12, mark: [0, 1, 2], tint: '#d9a48e', dust: [[0.63, 0.4, 0.31]], bits: [[0.5, 0.24, 0.17], [0.66, 0.38, 0.28]], spark: 1, n: 9, cloud: 1.3 },
  plaster: { step: 'stepConcrete', hit: 'stone', ric: 0.04, mark: [0, 1, 2], tint: '#fff', dust: [[0.88, 0.87, 0.84]], bits: [[0.85, 0.84, 0.8], [0.7, 0.68, 0.64]], spark: 0, n: 9, cloud: 1.6 },
  wood: { step: 'stepWood', hit: 'hitWood', ric: 0, mark: [3, 4], dust: [[0.62, 0.52, 0.4]], bits: [[0.62, 0.46, 0.28], [0.44, 0.31, 0.18], [0.75, 0.6, 0.4]], spark: 0, n: 12, cloud: 0.5, splinter: true },
  metal: { step: 'stepMetal', hit: 'metal', ric: 0.55, mark: [5, 6], dust: [[0.6, 0.6, 0.62]], bits: [[0.4, 0.4, 0.42]], spark: 16, n: 2, cloud: 0.25 },
  mud: { step: 'stepMud', hit: 'hitDirt', ric: 0, mark: [7, 8], tint: '#6b5a45', dust: [[0.33, 0.27, 0.2]], bits: [[0.2, 0.15, 0.1], [0.28, 0.21, 0.14], [0.14, 0.11, 0.08]], spark: 0, n: 16, cloud: 0.6, clods: true },
  dirt: { step: 'stepGrass', hit: 'hitDirt', ric: 0, mark: [7, 8], tint: '#8a7357', dust: [[0.5, 0.42, 0.31]], bits: [[0.3, 0.23, 0.15], [0.42, 0.33, 0.22]], spark: 0, n: 13, cloud: 1.5, clods: true },
  grass: { step: 'stepGrass', hit: 'hitDirt', ric: 0, mark: [7, 8], tint: '#6e6244', dust: [[0.42, 0.37, 0.27]], bits: [[0.27, 0.21, 0.13], [0.25, 0.33, 0.13], [0.34, 0.42, 0.18]], spark: 0, n: 14, cloud: 1, clods: true },
  leaf: { step: 'stepGrass', hit: 'soft', ric: 0, mark: null, dust: [[0.4, 0.42, 0.3]], bits: [[0.2, 0.31, 0.12], [0.33, 0.42, 0.18]], spark: 0, n: 8, cloud: 0.2, flutter: true },
  gravel: { step: 'stepGravel', hit: 'hitDirt', ric: 0.12, mark: [7, 8], tint: '#8c8982', dust: [[0.6, 0.58, 0.54]], bits: [[0.45, 0.44, 0.42], [0.62, 0.6, 0.57]], spark: 1, n: 14, cloud: 1.1, clods: true },
  sand: { step: 'stepGrass', hit: 'hitDirt', ric: 0, mark: [7, 8], tint: '#9c8662', dust: [[0.66, 0.57, 0.42]], bits: [[0.62, 0.52, 0.36], [0.72, 0.62, 0.45]], spark: 0, n: 22, cloud: 0.8, pour: true },
  snow: { step: 'stepSnow', hit: 'hitSnow', ric: 0, mark: [7, 8], tint: '#aab6c8', dust: [[0.93, 0.95, 1]], bits: [[0.95, 0.97, 1], [0.86, 0.9, 0.97]], spark: 0, n: 14, cloud: 1.8, clods: true },
  ice: { step: 'stepConcrete', hit: 'stone', ric: 0.3, mark: [10], tint: '#e8f2ff', dust: [[0.9, 0.95, 1]], bits: [[0.85, 0.92, 1]], spark: 0, n: 10, cloud: 0.8 },
  cloth: { step: 'stepGrass', hit: 'soft', ric: 0, mark: [9], dust: [[0.6, 0.57, 0.52]], bits: [[0.7, 0.67, 0.6]], spark: 0, n: 4, cloud: 0.6 },
  glass: { step: 'stepConcrete', hit: 'glass', ric: 0, mark: [10], dust: [[0.9, 0.95, 1]], bits: [[0.8, 0.9, 0.95], [0.95, 1, 1]], spark: 0, n: 12, cloud: 0.2 },
  water: { step: 'stepWater', hit: 'hitWater', ric: 0.05, mark: null, dust: [[0.8, 0.84, 0.86]], bits: [[0.8, 0.85, 0.88], [0.92, 0.95, 0.97]], spark: 0, n: 20, cloud: 0.5, splash: true },
};
export const stepSound = (p, n, owner) => SORTS[stuffAt(p, n, owner)]?.step || 'stepConcrete';
/** Soft ground swallows the sound of a shell casing. */
export const isSoft = s => s === 'mud' || s === 'dirt' || s === 'grass' || s === 'snow' || s === 'sand' || s === 'leaf' || s === 'cloth' || s === 'water';
void rand; void pick;
