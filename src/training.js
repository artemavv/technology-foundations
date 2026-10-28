// Training helpers: turning an answer ("375" + "Mya") into an age and judging it.

export const UNITS = ['Gya', 'Mya', 'Kya', 'BC']

// Above this number the units don't apply: it is a plain number of years ago ('Ya').
export const YEARS_ABOVE = 2000

// An answer counts as correct when its age is within this share of the real age.
export const TOLERANCE = 0.05

// Exam: an exam covers at most EXAM_MAX chronos, the most recently memorized ones that have not
// been passed yet, and at least EXAM_MIN. There is no time limit for a question, but the time
// it takes decides the competition points of an exact answer (see pointsForTime).
export const EXAM_FAST_MS = 7000 // up to this: 3 points
export const EXAM_MID_MS = 15000 // up to this: 2 points; slower: 1 point
export const EXAM_MAX = 50
export const EXAM_MIN = 5 // an exam needs at least this many chronos

// Competition points of an exact exam answer given after `ms`.
export const pointsForTime = (ms) => (ms <= EXAM_FAST_MS ? 3 : ms <= EXAM_MID_MS ? 2 : 1)

// A correct answer goes on to the next question by itself after this long (ms).
export const AUTO_NEXT_MS = 2000

// What is typed in the number field, cleaned up as it is typed: a comma is a
// decimal point; anything but digits and one point is dropped.
export function cleanNumber(text) {
  const [whole, ...rest] = text.replace(/,/g, '.').replace(/[^\d.]/g, '').split('.')
  return rest.length ? `${whole}.${rest.join('')}` : whole
}

// number + unit -> millions of years ago, the card's `mya`. Years BC count back
// from AD 2000, as on the timeline (so 3200 BC is 0.0052 Mya).
export function toMya(value, unit) {
  switch (unit) {
    case 'Gya':
      return value * 1000
    case 'Kya':
      return value / 1000
    case 'Ya':
      return value / 1e6
    case 'BC':
      return (value + 2000) / 1e6
    default:
      return value
  }
}

// Whether the guess is the real date (to within rounding), not just near it.
export const isExact = (guessMya, actualMya) => Math.abs(guessMya - actualMya) <= actualMya * 1e-9

export const isClose = (guessMya, actualMya) => Math.abs(guessMya - actualMya) <= actualMya * TOLERANCE

// a new array in random order (Fisher-Yates)
export function shuffle(list) {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
