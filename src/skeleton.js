// The kitten's skeleton. Units are decimetres (1 = 10 cm), y up, facing +z, the kitten's left is +x.
// Every bone rests unrotated, so a bone is just the point it turns about.
export const JOINTS = {
  pelvis: [0, 1.12, -0.62], spine1: [0, 1.18, -0.30], spine2: [0, 1.20, 0.02], chest: [0, 1.17, 0.35],
  neck: [0, 1.27, 0.66], head: [0, 1.50, 0.92], jaw: [0, 1.47, 1.14],
  earL: [0.23, 1.90, 1.02], earR: [-0.23, 1.90, 1.02],
  tail0: [0, 1.20, -0.86], tail1: [0, 1.21, -1.05], tail2: [0, 1.21, -1.24], tail3: [0, 1.21, -1.43],
  tail4: [0, 1.21, -1.62], tail5: [0, 1.21, -1.80], tail6: [0, 1.21, -1.97], tail7: [0, 1.21, -2.13],
};
for (const [s, k] of [['L', 1], ['R', -1]]) Object.assign(JOINTS, {
  ['scap' + s]: [.13 * k, 1.28, .42], ['hum' + s]: [.19 * k, 1.05, .50], ['rad' + s]: [.23 * k, .66, .36], ['paw' + s]: [.21 * k, .22, .47],
  ['fem' + s]: [.18 * k, 1.05, -.60], ['tib' + s]: [.26 * k, .66, -.36], ['met' + s]: [.23 * k, .32, -.80], ['toe' + s]: [.23 * k, .08, -.64],
});
export const BONES = Object.keys(JOINTS);
export const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
export const TAIL_END = [0, 1.21, -2.28];
export const JAW_OPEN = 0.42; // the mesh is made with the jaw this far open, so the lips are separate surfaces
