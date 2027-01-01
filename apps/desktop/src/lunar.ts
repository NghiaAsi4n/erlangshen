/**
 * Vietnamese lunar date, worked out from new moons and the sun's position at UTC+7.
 * Intl's "chinese" calendar is not used: it is set to Beijing time and puts Tết 2027 a day late.
 * Formulas are from Jean Meeus, "Astronomical Algorithms"; the month rules are the ones Ho Ngoc Duc describes.
 */
const UTC_OFFSET_DAYS = 7 / 24;
const LUNATION = 29.530588853;
const sin = (degrees: number) => Math.sin((degrees * Math.PI) / 180);

/** Julian day number of a calendar date. */
function dayNumber(year: number, month: number, day: number): number {
  return Math.round(Date.UTC(year, month - 1, day) / 86_400_000) + 2440588;
}

/** Local day number on which the k-th new moon since January 1900 falls. */
function newMoonDay(k: number): number {
  const t = k / 1236.85;
  const mean = 2415020.75933 + 29.53058868 * k + 0.0001178 * t * t + 0.00033 * sin(166.56 + 132.87 * t);
  const sun = 359.2242 + 29.10535608 * k - 0.0000333 * t * t;
  const moon = 306.0253 + 385.81691806 * k + 0.0107306 * t * t;
  const node = 21.2964 + 390.67050646 * k - 0.0016528 * t * t;
  const correction =
    (0.1734 - 0.000393 * t) * sin(sun) +
    0.0021 * sin(2 * sun) -
    0.4068 * sin(moon) +
    0.0161 * sin(2 * moon) -
    0.0004 * sin(3 * moon) +
    0.0104 * sin(2 * node) -
    0.0051 * sin(sun + moon) -
    0.0074 * sin(sun - moon) +
    0.0004 * sin(2 * node + sun) -
    0.0004 * sin(2 * node - sun) -
    0.0006 * sin(2 * node + moon) +
    0.001 * sin(2 * node - moon) +
    0.0005 * sin(2 * moon + sun);
  const clockDrift = -0.000278 + 0.000265 * t + 0.000262 * t * t;
  return Math.floor(mean + correction - clockDrift + 0.5 + UTC_OFFSET_DAYS);
}

/** Which twelfth of its yearly path the sun is in at the start of a local day; 9 starts at the winter solstice. */
function sunSector(day: number): number {
  const t = (day - 0.5 - UTC_OFFSET_DAYS - 2451545) / 36525;
  const anomaly = 357.5291 + 35999.0503 * t;
  const longitude =
    280.46645 + 36000.76983 * t + (1.9146 - 0.004817 * t) * sin(anomaly) + 0.019993 * sin(2 * anomaly) + 0.00029 * sin(3 * anomaly);
  return Math.floor((((longitude % 360) + 360) % 360) / 30);
}

/** Index of the new moon that starts lunar month 11, the month holding the winter solstice. */
function month11(year: number): number {
  const k = Math.floor((dayNumber(year, 12, 31) - 2415021) / LUNATION);
  return sunSector(newMoonDay(k)) >= 9 ? k - 1 : k;
}

export function lunarDate(date: Date): { day: number; month: number; leap: boolean } {
  const today = dayNumber(date.getFullYear(), date.getMonth() + 1, date.getDate());
  let k = Math.floor((today - 2415021) / LUNATION) + 1;
  while (newMoonDay(k) > today) k--;

  let start = month11(date.getFullYear());
  if (start > k) start = month11(date.getFullYear() - 1);
  const next = month11(date.getFullYear() + (start === month11(date.getFullYear()) ? 1 : 0));

  // Thirteen months between solstice months: the first one in which the sun changes no sector is the leap month
  let leapAt = Infinity;
  if (next - start === 13) {
    leapAt = start + 1;
    while (sunSector(newMoonDay(leapAt)) !== sunSector(newMoonDay(leapAt + 1))) leapAt++;
  }
  const index = k - start - (k >= leapAt ? 1 : 0);
  return { day: today - newMoonDay(k) + 1, month: ((index + 10) % 12) + 1, leap: k === leapAt };
}
