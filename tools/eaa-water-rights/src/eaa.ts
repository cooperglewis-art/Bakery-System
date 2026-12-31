import { parseCsv } from './csv';

export const EAA_CSV_URL =
  'https://www.edwardsaquifer.org/wp-content/themes/planeteriaweb/export-permit_csv.php';
export const EAA_LIST_URL =
  'https://www.edwardsaquifer.org/groundwater-users/transfer-sell-lease-water-rights/permit-holders-list/';

export interface Permit {
  permitNo: string;
  oldPermit: string;
  holder: string;
  entityNo: string;
  county: string;
  use: string;
  /** Acre-feet a year tied to the historically irrigated land. */
  base: number;
  /** Acre-feet a year that can be sold apart from the land. */
  unrestricted: number;
  authorized: number;
}

const HEADER = ['Permit No', 'Old Permit', 'Entity Name', 'Entity No', 'County', 'Use', 'Base', 'Unrestrict', 'Auth Use'];

/** The export wraps numbers as ="32.000" so that Excel keeps the decimals. */
export function parseAcreFeet(raw: string): number {
  const cleaned = raw.replace(/[="',\s]/g, '');
  const n = Number(cleaned);
  if (cleaned === '' || !Number.isFinite(n)) throw new Error(`Not an acre-feet amount: ${JSON.stringify(raw)}`);
  return n;
}

export function parsePermits(csv: string): Permit[] {
  const [header, ...rows] = parseCsv(csv);
  if (!header || HEADER.some((h, i) => header[i]?.trim() !== h)) {
    throw new Error(`The EAA export's columns changed. Got: ${header?.join(' | ')}`);
  }
  return rows
    .filter((r) => r.some((c) => c.trim() !== ''))
    .map((r) => ({
      permitNo: r[0].trim(),
      oldPermit: r[1].trim(),
      holder: r[2].replace(/\s+/g, ' ').trim(),
      entityNo: r[3].trim(),
      county: r[4].trim(),
      use: r[5].trim(),
      base: parseAcreFeet(r[6]),
      unrestricted: parseAcreFeet(r[7]),
      authorized: parseAcreFeet(r[8]),
    }));
}
