# EAA water rights

Lists Edwards Aquifer Authority (EAA) groundwater permits whose holder looks like a business that is forfeited, terminated or missing from the Texas Comptroller's active taxpayer list.

This folder stands alone. It shares nothing with the bakery app.

## Run it

Needs Node 22 or later.

```bash
cd tools/eaa-water-rights
npm install --legacy-peer-deps
npm start                 # writes out/leads.csv and out/review.csv
npm test
npm run typecheck
```

A run takes about 15 seconds. Behind an HTTP proxy, set `NODE_USE_ENV_PROXY=1`. `out/` is ignored by git, because this repository is public.

## What it writes

| File | Contents |
|---|---|
| `leads.csv` | High-confidence name match, and the state shows the entity as forfeited or ended |
| `review.csv` | Everything a person must settle: weaker matches, shared names, and holders with no active record |

Both are ranked. Stronger evidence comes first, then the holder's total unrestricted acre-feet.

| Confidence | Meaning |
|---|---|
| high | Same name and entity type, and one taxpayer has it |
| medium | Same name but a different type, a shared name, or a name taken from a longer holder text |
| low | Similar spelling only |
| none | No similar name on the active list |

## Read this before relying on a row

- **A name match is not proof of ownership.** Check the permit file, the deed records and the entity's filings.
- **"No active record" does not mean dead.** The public list leaves out entities whose franchise tax account has ended. A rename, a merger, a typo or an exempt partnership looks the same. Settle each one with the Comptroller's [account status search](https://comptroller.texas.gov/taxes/franchise/account-status/search).
- **"Right forfeited" is often a missed report.** The entity may still be operating, and it can be revived.
- The EAA export has no address, land description or owner contact, and it cuts holder names at 100 characters.

## Sources

- [EAA permit holders list](https://www.edwardsaquifer.org/groundwater-users/transfer-sell-lease-water-rights/permit-holders-list/), CSV export.
- [Active Franchise Taxpayers](https://data.texas.gov/d/9cir-efmm), Texas Comptroller, marked public domain. Status codes follow the record layout attached to that dataset. The script asks only for names that could match, six queries at a time.
- The Comptroller also has an [API](https://api-doc.comptroller.texas.gov/) that covers ended entities. It needs a free account's key, so this tool does not use it.

## Limits on transferring the water

From the [EAA Rules](https://www.edwardsaquifer.org/wp-content/uploads/2024/07/EAA-Rules.pdf) (effective September 22, 2023) and the [EAA Act](https://www.edwardsaquifer.org/wp-content/uploads/2024/07/EAA-Act.pdf):

| | Base irrigation water | Unrestricted water |
|---|---|---|
| Sell apart from the land | No. It passes with the historically irrigated land, and a reservation has no effect (§ 711.324(d)) | Yes, if expressly reserved or conveyed. Otherwise a sale of the land is presumed to carry it (§ 711.324(b), (e)) |
| Change place or purpose of use | Not permanently (§ 711.332(b)). Temporary moves of place are allowed (§ 711.332(c)) | Yes (§ 711.332(d)) |
| Lease | For irrigation, up to ten years. The lease does not stop the water from passing with the land (§ 711.330(d); Act § 1.34(f)) | Yes (§ 711.324(a)(1)) |

- **Converting base to unrestricted:** only the landowner may apply, for conservation equipment, developed land, or land no longer practicable to farm (§§ 711.338, 711.340(b), 711.342; Act § 1.34(c), (e)).
- **Any transfer:** the EAA must confirm that the seller owned the permit, and that both sides are in compliance and have paid their fees (§ 711.328). File within 30 days of the transfer agreement (§ 711.326(b)).
- **Location:** the water must be used inside the EAA's boundaries (Act § 1.34(b)). Moving a point of withdrawal from west to east of Cibolo Creek is prohibited unless an exception applies (§§ 711.328(12), 711.329).

## What the entity statuses mean

- **Right forfeited:** the Comptroller may forfeit an entity's right to transact business ([Tax Code § 171.2515](https://texas.public.law/statutes/tex._tax_code_section_171.2515)). It then can't sue or defend in Texas courts ([§ 171.252](https://codes.findlaw.com/tx/tax-code/tax-sect-171-252/)).
- **Charter forfeited:** the Secretary of State may forfeit the charter if the entity does not revive within 120 days ([§ 171.309](https://texas.public.law/statutes/tex._tax_code_section_171.309)). It can be revived by filing the late reports and paying what is due ([§ 171.312](https://texas.public.law/statutes/tex._tax_code_section_171.312)).
- **Terminated:** the entity continues for three years to hold, sell and distribute its property ([Bus. Orgs. Code § 11.356](https://texas.public.law/statutes/tex._bus._org._code_section_11.356)).

Someone with authority still has to sign for the entity in each case.
