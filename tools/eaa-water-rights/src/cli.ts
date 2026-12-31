import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fetchCandidates, fetchListDate, indexTaxpayers } from './comptroller';
import { toCsv } from './csv';
import { EAA_CSV_URL, parsePermits } from './eaa';
import { businessNames } from './names';
import { buildReport, COLUMNS } from './rank';

async function main() {
  const { values } = parseArgs({ options: { out: { type: 'string', default: 'out' } } });

  const res = await fetch(EAA_CSV_URL, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`The EAA permit export answered ${res.status}`);
  const permits = parsePermits(await res.text());
  if (permits.length === 0) throw new Error('The EAA permit export was empty');

  const names = [...new Set(permits.map((p) => p.holder))]
    .flatMap(businessNames)
    .flatMap((n) => [n.name, ...n.tails, ...n.aliases]);
  console.log(`${permits.length} permits. Looking up ${names.length} business names at data.texas.gov...`);

  const [listDate, taxpayers] = await Promise.all([fetchListDate(), fetchCandidates(names)]);
  const report = buildReport(permits, indexTaxpayers(taxpayers), listDate);

  await mkdir(values.out, { recursive: true });
  await writeFile(path.join(values.out, 'leads.csv'), toCsv(report.leads, COLUMNS));
  await writeFile(path.join(values.out, 'review.csv'), toCsv(report.review, COLUMNS));

  const { businessHolders, activeHolders } = report.counts;
  console.log(`${businessHolders} holders look like businesses. ${activeHolders} match an active taxpayer.`);
  console.log(`leads.csv: ${report.leads.length} permits. review.csv: ${report.review.length} rows. Folder: ${path.resolve(values.out)}`);
  console.log(`Comptroller list dated ${listDate}. A name match is not proof of ownership.`);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
