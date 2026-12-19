/** Random in [0, 1) from the system's secure source, for ids, PINs and codes. */
export const secureRandom = (): number => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
