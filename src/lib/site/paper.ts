// How much paper an event uses, for the calculator on the website.
// Pure module: unit tests import it directly.

/** Prints in one paper and ribbon set of a DNP DS-RX1HS or a Citizen CY-02, as their makers state. */
export const SET = 700;

/** One 4×6 sheet is two strips. */
export function paperFor({ hours, sessions, sheets }: { hours: number; /** In an hour. */ sessions: number; /** For each session. */ sheets: number }) {
  const total = hours * sessions * sheets;
  return { sheets: total, strips: total * 2, events: Math.floor(SET / total), sets: Math.ceil(total / SET) };
}
