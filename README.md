<p>
  <img src="https://taxora.io/assets/logo/taxora_logo.svg" alt="Taxora Logo" width="220"/>
</p>

# @taxora/sdk

> **Official Node.js/TypeScript SDK for the [Taxora VAT Validation API](https://taxora.io)**
> Validate EU VAT numbers, generate compliance certificates, and integrate VAT checks into your Node.js services — with clean, modern TypeScript and zero runtime dependencies.

[![CI](https://github.com/theconcept-technologies/taxora-sdk-node/actions/workflows/ci.yml/badge.svg)](https://github.com/theconcept-technologies/taxora-sdk-node/actions)
[![npm](https://img.shields.io/npm/v/@taxora/sdk?color=cb3837&logo=npm&label=npm)](https://www.npmjs.com/package/@taxora/sdk)
[![Coverage](https://img.shields.io/badge/coverage-97%25-brightgreen)](#-testing)
[![Node](https://img.shields.io/badge/node-%3E%3D18-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

---

## 🚀 Overview

The **Taxora SDK** provides a clean, type-safe interface to the [Taxora API](https://taxora.io), supporting:

- ✅ Secure **API-Key** and **Bearer Token** authentication with auto-refresh
- ✅ Single & multiple VAT validation with AI-based company name matching
- ✅ VAT state history and full-text search endpoints
- ✅ Certificate generation (PDF) and bulk/list exports (ZIP or PDF)
- ✅ Strict TypeScript — full type coverage, zero `any`
- ✅ Native `fetch` (Node 18+) — **zero runtime dependencies**
- ✅ Dual **ESM + CJS** output for maximum compatibility

> 🔒 The SDK itself is free to use, but a **Taxora API subscription** is required.
> Obtain your `x-api-key` from your [Taxora account developer settings](https://app.taxora.io).

---

## 🧮 Installation

```bash
npm install @taxora/sdk
```

**Requirements:** Node.js ≥ 18 (uses native `fetch` — no polyfill needed)

---

## ⚙️ Quick Start

```ts
import { TaxoraClientFactory, Environment } from '@taxora/sdk';

const client = TaxoraClientFactory.create({
  apiKey: 'YOUR_X_API_KEY',
  environment: Environment.SANDBOX, // or Environment.PRODUCTION
});

// 1️⃣ Authenticate
await client.auth.login('user@example.com', 'superSecret');

// 2️⃣ Validate a VAT number
const vat = await client.vat.validate('ATU12345678', 'Example GmbH');
console.log(vat.state); // 'valid' | 'invalid' | 'fraud' | 'unknown'
console.log(vat.companyName); // Official company name from registry
console.log(vat.score); // Overall confidence score (0.0 – 1.0)
console.log(vat.hasApiError); // true when the official provider had a technical failure
console.log(vat.errorMessage); // technical provider error details, if returned
console.log(vat.nextApiRecheckAt); // planned retry timestamp, if returned

for (const step of vat.breakdown ?? []) {
  console.log(`${step.stepName} → ${step.scoreContribution}`);
}

// Optional: typed address input for fallback name scoring
import { VatValidationAddressInput } from '@taxora/sdk';

const addressInput = new VatValidationAddressInput({
  addressLine1: 'Ringstraße 1',
  postalCode: '1010',
  city: 'Vienna',
  countryCode: 'AT',
});
const vatWithAddress = await client.vat.validate('ATU12345678', 'Example GmbH', 'vies', addressInput);

// 3️⃣ Access company context
const company = await client.company.get();
console.log(company.api_rate_limit); // General API request limit
console.log(company.vat_rate_limit); // VAT validation request limit
console.log(company.rate_limit); // Deprecated legacy field, if returned by older API payloads

// 4️⃣ Export certificates
const exportJob = await client.vat.certificatesBulkExport('2024-01-01', '2024-12-31');
const zip = await client.vat.downloadBulkExport(exportJob.exportId);
import { writeFileSync } from 'fs';
writeFileSync('certificates.zip', zip);
```

`vat.validate()` returns a `VatResource` with the canonical VAT UID, status, company data, optional scoring details, and optional API error metadata. `state` remains backward-compatible and still reflects the canonical business result, while `hasApiError`, `errorMessage`, and `nextApiRecheckAt` let you detect cases where the official provider response was technically unreliable. The `score` reflects overall confidence (higher is better), while `breakdown` is an array of `ScoreBreakdown` objects describing each validation step, its score contribution, and metadata (e.g. matched addresses or mismatched fields).

Need a custom HTTP client (e.g. for logging or retries)? Pass it via the factory:

```ts
import { TaxoraClientFactory, HttpClientInterface } from '@taxora/sdk';

class LoggingHttpClient implements HttpClientInterface {
  async request(method: string, url: string, options?: RequestInit): Promise<Response> {
    console.log(`→ ${method} ${url}`);
    return fetch(url, { ...options, method });
  }
}

const client = TaxoraClientFactory.create({
  apiKey: 'YOUR_X_API_KEY',
  httpClient: new LoggingHttpClient(),
});
```

---

## 🧩 Architecture

The SDK follows clean separation of concerns:

```
TaxoraClientFactory.create()
  └── TaxoraClient
        ├── auth    → AuthEndpoint    (login, loginWithClientId, refresh)
        ├── vat     → VatEndpoint     (validate, history, search, certificates)
        ├── company → CompanyEndpoint (company info)
        ├── smartEnrichment → SmartEnrichmentEndpoint (reverse VAT lookup)
        ├── eReporting      → EReportingEndpoint      (compliance: enrollments, transactions, plans)
        └── billing         → BillingEndpoint         (usage summaries)
```

Each endpoint handles:

- Request signing with `x-api-key`
- Bearer token injection and proactive refresh if expired
- JSON/binary response parsing into typed DTOs

`client.company.get()` returns a typed company resource. Prefer `api_rate_limit` and `vat_rate_limit`; legacy `rate_limit` remains available only for older compatibility payloads and is deprecated.

`VatEndpoint` and `CompanyEndpoint` use the `AuthRetryHttpClient` wrapper, which transparently handles preemptive token refresh and 401 retry — `AuthEndpoint` always uses the raw HTTP client to avoid circular refresh calls.

---

## 📦 DTOs

| Class                       | Description                                                                                     |
| --------------------------- | ----------------------------------------------------------------------------------------------- |
| `VatResource`               | Single VAT validation result: state, score, breakdown, company name, address, provider document |
| `VatCollection`             | Iterable collection of `VatResource` objects with optional pagination `self` link               |
| `ScoreBreakdown`            | Per-step scoring fragment: step name, score contribution, and metadata context                  |
| `CompanyAddress`            | Structured company address; assembles `fullAddress` from components or parses JSON strings      |
| `VatValidationAddressInput` | Typed input for address-based fallback scoring (validates lengths, country code format)         |
| `Token`                     | Access token with type and expiry; 15-second buffer for proactive refresh                       |
| `VatCertificateExport`      | Bulk export job reference (`exportId` + optional message)                                       |
| `ProviderDocument`          | Attached provider document metadata (type, date, MIME, hash, nested line item)                  |
| `ComplianceEnrollment`      | Per-country compliance enrollment: country, regime, `service`, provisioning status              |
| `ComplianceTransaction`     | Recorded transaction / e-invoice: amounts, state, buyer fields, `documentType`, `providerState` |
| `ComplianceOfferings`       | Bookable compliance plans per country, coverage, unlocked services                              |
| `UsageSummary`              | Billed usage of one feature in one billing period (YYYY-MM), optionally with its events         |
| `ComplianceTaxReport`       | DGFiP tax report lifecycle of a transaction (France)                                            |
| `SireneLookupResult`        | Company data from the French SIRENE registry                                                    |
| `RegistryCompany`           | Company from a national register (Norway: Brønnøysund) — org number, VAT / register flags       |
| `PeppolLookupResult`        | Peppol directory lookup: `status` (reachable / not_reachable / pending), document types         |
| `VatRegisterFacts`          | Commercial register facts for a VAT check (`status`, `note`, `announcements`)                   |

All DTOs expose `toArray()` for serialization and a static `fromArray()` factory.

```ts
const dto = await client.vat.validate('ATU12345678');
console.log(dto.toArray());
```

---

## 🔄 Authentication Flow

### 1. Login

```ts
// Email + password
await client.auth.login('user@example.com', 'password', 'my-server-01');
// device_name is optional; omitted value falls back to os.hostname()

// Client ID + secret
await client.auth.loginWithClientId('client_abc123', 'client-secret', 'integration-box');

// Explicit identifier enum
import { LoginIdentifier } from '@taxora/sdk';
await client.auth.login('client_abc123', 'client-secret', undefined, LoginIdentifier.CLIENT_ID);
```

→ Stores and returns a `Token` DTO (valid for ~3600 seconds).

### 2. Auto-refresh

The SDK automatically refreshes the token in two scenarios:

| Trigger                                      | Behaviour                                       |
| -------------------------------------------- | ----------------------------------------------- |
| **Preemptive** (token expired + 15 s buffer) | Refreshes before the next request               |
| **Reactive** (API returns `401`)             | Refreshes once and retries the original request |

You never need to call `refresh()` manually in normal usage.

### 3. Manual refresh

```ts
await client.auth.refresh();
```

### 4. Custom token storage

By default, tokens are stored in-memory and lost on process restart. Provide your own storage for persistence:

```ts
import { TokenStorageInterface, Token } from '@taxora/sdk';

class RedisTokenStorage implements TokenStorageInterface {
  get(): Token | null {
    /* read from Redis */ return null;
  }
  set(token: Token): void {
    /* write with TTL = token.expiresAt */
  }
  clear(): void {
    /* delete key */
  }
}

const client = TaxoraClientFactory.create({
  apiKey: 'YOUR_X_API_KEY',
  tokenStorage: new RedisTokenStorage(),
});
```

---

## 🧾 VAT Validation

### Single Validation

```ts
// Basic — state only
const vat = await client.vat.validate('ATU12345678');

// With company name matching
const vat = await client.vat.validate('ATU12345678', 'Alpha Handels GmbH');

// With address input for enhanced score
const vat = await client.vat.validate('ATU12345678', 'Alpha Handels GmbH', 'vies', {
  address_line_1: 'Ringstraße 1',
  postal_code: '1010',
  city: 'Wien',
  country_code: 'AT',
});

console.log(vat.state); // VatState value
console.log(vat.score); // 0.0 – 1.0
console.log(vat.companyAddress?.toString()); // Full address string
console.log(vat.getBackendLink()); // https://app.taxora.io/vat/history/{uuid}

// Technical provider errors are additive and do not replace the canonical state.
const retryCase = await client.vat.validate('ATU44000001', 'Example GmbH');
if (retryCase.state === 'invalid' && retryCase.hasApiError) {
  console.log(retryCase.errorMessage);
  console.log(retryCase.nextApiRecheckAt);
}
```

### Schema Validation (format check only)

```ts
const result = await client.vat.validateSchema('ATU12345678');
```

### Batch Validation

```ts
const collection = await client.vat.validateMultiple(
  ['ATU12345678', 'DE123456789'],
  ['Alpha Handels GmbH', 'Beta Technik GmbH'],
);

for (const vat of collection) {
  console.log(vat.vatUid, vat.state);
}
console.log(collection.length); // 2
```

### VAT State Snapshot

```ts
const vat = await client.vat.state('ATU12345678');
```

### History

```ts
const history = await client.vat.history(); // all entries
const history = await client.vat.history('ATU12345678'); // filtered

for (const entry of history) {
  console.log(entry.checkedAt, entry.state);
}
```

### Search

```ts
const results = await client.vat.search('Alpha Handels', 25 /* perPage */);
```

### Register facts (France, Spain)

What the official commercial register says about a checked company — France via BODACC (by the SIREN in the VAT
ID), Spain via BORME: struck off, merged, sold, insolvency proceedings, newly registered, renamed, moved. On demand
only; never part of the validation.

```ts
import { Language, RegisterFactsStatus, registerNoteText } from '@taxora/sdk';

const vat = await client.vat.validate('FR40123456789');

// Without options only a cached result comes back ('not_checked' when there is none).
// `fetch: true` asks the register; `refresh: true` retries right away after an 'error'.
const facts = await client.vat.registerFacts(vat.uuid!, { fetch: true });
if (facts.status === RegisterFactsStatus.FOUND && facts.note) {
  console.log(facts.note.event, facts.note.severity); // 'struck_off_merger' 'error'
  console.log(registerNoteText(facts.note, Language.ENGLISH));
}
for (const a of facts.announcements) {
  console.log(a.date, a.kind, a.url); // the register timeline
}
// facts.status: 'found' | 'empty' | 'error' | 'not_checked' | 'unavailable'
```

---

## 🧾 Local tax numbers report

Every company you checked — single and bulk VAT checks and Smart Enrichment lookups — once, with its **local tax
number** (NIP, SIREN, Partita IVA, Steuernummer …), the number's national name and where it comes from (`vat_id` =
read off the confirmed VAT ID, `company_website` = published by the company). All filters are optional.

```typescript
import { parseLocalTaxNumbersCsv } from '@taxora/sdk';
import { writeFileSync } from 'node:fs';

// Parsed rows (BOM dropped, cells trimmed, empty cells null)
const rows = await client.vat.localTaxNumbers({
  dateFrom: '2026-10-01', // optional (YYYY-MM-DD or Date)
  dateTo: '2026-10-31', // optional
  countries: ['PL', 'IT'], // optional (ISO-2)
  onlyWithTaxNumber: true, // optional: skip companies without one
});
for (const row of rows) {
  // e.g. Orlen S.A. PL 5260250995 (NIP, vat_id)
  console.log(`${row.companyName} ${row.country} ${row.taxNumber} (${row.taxNumberName}, ${row.taxNumberSource})`);
}
// row.vatStatus: valid | invalid | unconfirmed | wrong_company | no_vat_id | not_found
// row.source: vat_check | smart_enrichment; row.checkId: the VAT check uuid or the lookup job id

// The raw CSV (UTF-8 with BOM) for a spreadsheet. Digit-only tax numbers carry a leading TAB so
// Excel keeps leading zeros; parseLocalTaxNumbersCsv() turns a saved file into rows.
writeFileSync('local-tax-numbers.csv', await client.vat.localTaxNumbersCsv({ countries: ['PL'] }));

// Counts for the same filters
const summary = await client.vat.localTaxNumbersSummary({ dateFrom: '2026-10-01' });
console.log(`${summary.withTaxNumber} of ${summary.companies} companies have a local tax number`);
```

## 🔎 Smart Enrichment (reverse VAT lookup)

Resolve a company **name + address + country → VAT number + confidence**. A confident match
returns synchronously; harder cases (and all bulk batches) are processed asynchronously and
delivered via the `enrichment.completed` webhook — poll with `get(jobId)` in the meantime.
Requires the Smart Enrichment add-on to be active on your account.

```ts
// Single lookup
let job = await client.smartEnrichment.lookup({
  companyName: 'Example Company GmbH',
  country: 'AT',
  street: 'Main Street 10',
  postalCode: '1010',
  city: 'Vienna',
});

if (job.isProcessing()) {
  // Resolved asynchronously — poll until done (or wait for the webhook)
  job = await client.smartEnrichment.waitForCompletion(job.jobId, {
    pollIntervalMs: 2000, // optional, default 2000
    timeoutMs: 120_000, // optional, default 120000 — throws TaxoraException on timeout
  });
}

const result = job.result();
console.log(result?.status); // 'found' | 'no_vat_exists' | 'not_found'
console.log(result?.vatNumber); // e.g. 'ATU12345678'
console.log(result?.confidence); // 0–100

// Search mode: 'default' searches with one AI provider and only consults a second one when
// the first finds nothing. 'complex' has two independent providers search from the start and
// puts every number either of them proposes through the tax authority's checks. Complex finds
// companies a single search misses — typically ones whose VAT only appears in a website
// Impressum — and costs more per lookup, so it is opt-in.
const deep = await client.smartEnrichment.lookup({
  companyName: 'Vodafone D2 GmbH',
  country: 'DE',
  postalCode: '40547',
  mode: SmartEnrichmentMode.COMPLEX,
});

// When more than one provider searched, you can see what each one concluded on its own.
// Two of them reporting the same number is the strongest confirmation this layer produces.
for (const verdict of deep.result()?.providerVerdicts ?? []) {
  console.log(`${verdict.provider}: ${verdict.vatNumber ?? 'nothing'}`);
}

// The API also grades the address you sent. Worth writing back into your own records: a
// 'postal_code_city_mismatch' / 'postal_code_unassigned' warning means the postal code in
// your source data is wrong, and `derivedPlace` is the area it actually points at.
const quality = deep.result()?.addressQuality;
if (quality && quality.warnings.length > 0) {
  console.log(quality.warnings.join(', '), '→', quality.derivedPlace);
}

// Where the number came from, and who it is registered to. `sourceUrl` is the page it was read
// from (usually the Impressum). `registeredOwner` is set when the tax authority has the VAT ID
// under a person rather than the trading name — a German e.K. — and confirmed it for them.
console.log(result?.sourceUrl ?? '—'); // e.g. 'https://example.de/impressum'
console.log(result?.sourceUrls.join(', ')); // every page it was found on, main one first
console.log(result?.registeredOwner ?? '—'); // e.g. 'Kevin Seibel'

// The official VAT check behind a found number. nameMatch 'mismatch' means the register has the
// number under a different name — another company, unless `registeredOwner` is set (an e.K. filed
// under its owner): then write officialName / officialAddress into your own records.
if (result?.nameMismatch()) {
  console.log(result.officialName, result.officialAddress);
}

// `taxNumber` is the company's LOCAL tax / business number — what domestic e-invoicing asks for.
// On 'found' it is read off the confirmed VAT ID where that country's VAT ID contains it
// (taxNumberSource 'vat_id': FR SIREN, IT Partita IVA, ES NIF, PL NIP, BE, DK CVR, CZ IČO, …).
// Otherwise it is a number the company published itself ('company_website', e.g. a German
// Steuernummer shown under the VAT ID heading) — that one is not a VAT ID.
console.log(result?.taxNumber ?? '—'); // e.g. '5260250995'
console.log(result?.taxNumberType ?? '—'); // e.g. 'pl_nip', 'fr_siren', 'de_steuernummer'
console.log(result?.taxNumberLabel ?? '—'); // e.g. 'NIP'
console.log(result?.taxNumberSource ?? '—'); // 'vat_id' | 'company_website'

// 'not_found' doesn't always mean nothing turned up. When the research found a VAT number but
// the official check threw it out (e.g. the tax authority reports it as invalid), the number
// and the reason are in `rejectedCandidates` — no need to re-check it yourself.
for (const candidate of result?.rejectedCandidates ?? []) {
  console.log(candidate.vatNumber, candidate.reason); // e.g. 'vat_invalid'
}

// Spain and France: what the official commercial register (BORME / BODACC) says about the company —
// newly founded, extinct after a merger, struck off, sold, insolvency proceedings … It explains why a
// VAT ID may not (yet / any more) be valid and never changes the status. `registerNote` puts it in
// three parts (codes + finished text in English and German) with the official publication;
// `warning` flags French insolvency proceedings, also on 'found' results.
const note = result?.registerNote;
if (note) {
  console.log(note.event, note.meaning, note.action); // 'founded_by_split' 'vat_not_active_yet' 'ask_roi_and_recheck'
  console.log(note.severity); // 'error' | 'warning' | 'info' | 'neutral'
  console.log(registerNoteText(note, Language.GERMAN)); // or note.text.en / note.text.de
  console.log(note.source?.url); // the BORME / BODACC publication
  if (note.warning) console.log('Insolvency proceedings: check open items'); // insolvency_liquidation | …
}
console.log(result?.registerFacts?.status ?? '—', result?.registerFacts?.successors ?? []); // structured facts

// Bulk lookup (always async → webhook + polling)
// The batch-level mode applies to every row; a row carrying its own `mode` overrides it,
// so you can pay for 'complex' on just the rows that need it.
const bulk = await client.smartEnrichment.bulkLookup([
  { companyName: 'A GmbH', country: 'DE', city: 'Berlin' },
  { companyName: 'B SARL', country: 'FR' },
]);
const done = await client.smartEnrichment.waitForCompletion(bulk.jobId);
for (const r of done.results) {
  console.log(r.status, r.vatNumber ?? '—', r.matchedAddress ?? '');
}

// Lookup history (paginated, newest first; perPage is capped at 100 server-side)
const history = await client.smartEnrichment.history(1, 25, 'Example GmbH' /* optional free-text search */);
console.log(`${history.total} lookups`);
console.log(history.stats?.total, history.stats?.found); // account-wide tiles (independent of the search filter)
for (const row of history) {
  console.log(row.queryCompanyName, '→', row.result?.vatNumber ?? row.status);
}
```

### Check rows again

Search once more for rows without a usable answer (`not_found`, or a number registered to another company). Every
recheck counts as a check like a new lookup (Deep Verify ×2), whether a VAT number is found or not. A row can be
rechecked up to 3 times, 7 days apart; `no_vat_exists` and found rows are never rechecked.

```ts
// What would run, and what it costs — nothing is started
const plan = await client.smartEnrichment.recheck(jobId, { dryRun: true });
console.log(plan.rows.length, 'rows,', plan.checks, 'checks, skipped:', plan.skipped);

await client.smartEnrichment.recheck(jobId); // every row that qualifies
await client.smartEnrichment.recheck(jobId, { rows: [3, 7] }); // or just these rows

// Improved rows arrive via the `enrichment.updated` webhook; or poll:
const job = await client.smartEnrichment.get(jobId);
console.log(job.recheck?.isActive() ? 'still rechecking' : 'done');
console.log(job.results[3]?.recheckCount, job.results[3]?.lastRecheckedAt);
```

### Quota usage & billing history

```ts
const usage = await client.smartEnrichment.usage();
console.log(usage.period, `${usage.used}/${usage.included}`, 'remaining:', usage.remaining);
console.log(usage.overageCount, '×', usage.overagePrice, '=', usage.overageAmount);
for (const entry of usage.history) {
  console.log(entry.period, entry.matches, entry.amount, entry.state); // 'billed' | 'pending'
}
```

### CSV export

Download your lookups as CSV in the bulk-input shape plus the resolved VAT columns (bulk jobs
are flattened to one line per input row). All filters are optional.

```ts
import { Language, SmartEnrichmentStatus } from '@taxora/sdk';
import { writeFileSync } from 'fs';

const csv = await client.smartEnrichment.export({
  dateFrom: '2026-01-01', // job created_at lower bound (YYYY-MM-DD)
  dateTo: '2026-06-30', // job created_at upper bound (YYYY-MM-DD)
  minConfidence: 80, // 0–100
  status: [SmartEnrichmentStatus.FOUND, SmartEnrichmentStatus.NO_VAT_EXISTS],
  onlyFound: true, // only rows that resolved to a VAT number
  locale: Language.GERMAN, // language of the registerNote column: 'en' (default) | 'de'
});
writeFileSync('smart-enrichment.csv', csv);
```

Spanish and French rows carry `registerNote` (what the commercial register says, as text) and `registerSourceUrl`
(the BORME / BODACC publication) as the last two columns.

### Statistics

Aggregated lookup statistics: headline totals, a time series and breakdowns by source, outcome
and confidence band. Defaults to the last 12 months and a monthly interval (server-side).

```ts
const stats = await client.smartEnrichment.statistics({
  dateFrom: '2026-01-01', // optional (YYYY-MM-DD)
  dateTo: '2026-06-30', // optional (YYYY-MM-DD)
  interval: 'month', // 'day' | 'week' | 'month'
});

console.log(stats.totals.items, 'items,', stats.totals.found, `found (${stats.totals.foundRate}%)`);
console.log('avg confidence:', stats.totals.avgConfidence);
for (const bucket of stats.timeSeries) {
  console.log(`${bucket.bucket}: ${bucket.found}/${bucket.items}`);
}
for (const band of stats.confidenceBuckets) {
  console.log(band.bucket, band.count); // high / medium / low
}
```

> Note: `no_vat_exists` means the company was identified but legitimately has **no** VAT/UID
> number (common for purely-domestic German firms). It is a definitive answer — not a failure —
> and is not billed.

---

## 🇫🇷 E-Reporting / Compliance (DGFiP Flux 10)

Full French e-reporting integration: enroll a company with the compliance provider, record and
submit transactions (individually or via CSV import), and track the resulting DGFiP tax reports.
All `compliance` routes require an active E-Reporting subscription / feature grant on your
account — except `requestEReportingAccess()`, which is how you ask for one.

**Per-country services:** each enrollment books one service for one country — `e_reporting`
(France, regime `dgfip_flux10`) or `e_invoicing` (Norway EHF / Peppol BIS 3.0, regime
`peppol_bis3`, see [below](#-e-invoicing-norway-ehf--peppol); Germany ZUGFeRD / XRechnung; BE, NL, AT, IE, DK, SE, FI,
EE and GB over Peppol BIS 3.0). Every country is unlocked and
billed separately (one-off setup fee + per document). Enrolling for a service your company does not
have yields a 403 `HttpException` whose body carries `code: "service_not_active"`.

### Request feature activation

Not enabled yet? This route is deliberately **not** gated — it requests activation of the
E-Reporting feature for your account (the authenticated user's name/email take precedence over
the form values):

```ts
await client.eReporting.requestEReportingAccess({
  company: 'Example GmbH',
  phone: '+43 660 1234567',
  message: 'Please activate e-reporting for our account.',
  language: 'de', // locale of the confirmation mail
  service: 'e_invoicing', // optional: 'e_reporting' (default) | 'e_invoicing'
  countries: ['NO'], // optional: the countries you want the service for
});
```

### 1. SIRENE lookup (prefill enrollment data)

Resolve company data by SIRET, SIREN or French VAT number via the French SIRENE registry.
**Rate-limited to 3 requests/minute per user** (protects the external French government API).

```ts
const company = await client.eReporting.sireneLookup('FR32123456789'); // or a SIRET/SIREN

console.log(company.companyName, company.siret);
console.log(company.nafCode, company.enterpriseSize); // e.g. "47", "pme"
```

### 2. Create an enrollment

Creates the local enrollment, provisions the provider account and (by default) activates the
DGFiP regime. Either `siret` or `siren` is required. On provider failure the API responds 502
(an `HttpException`) and the enrollment is persisted in an error state for retries.

```ts
const enrollment = await client.eReporting.createEnrollment({
  siret: company.siret!, // or siren: company.siren
  companyName: company.companyName,
  address: company.address ?? undefined,
  city: company.city ?? undefined,
  postalcode: company.postalcode ?? undefined,
  email: 'tax@acme.fr',
  nafCode: company.nafCode!, // 2-digit NAF division, e.g. "47"
  enterpriseSize: 'pme', // 'micro' | 'pme' | 'eti' | 'ge'
  typeOperation: 'mixed', // 'services' | 'goods' | 'mixed'
  vatRegime: 'reel_normal_mensuel', // required by the API — see COMPLIANCE_VAT_REGIMES
  reportingStartDate: '2026-09-01', // or a Date
  autoActivate: true, // optional — false creates the account without regime activation
  // migrationCode: 'ABC-123', // only when switching from another approved platform (PA)
});

console.log(enrollment.id, enrollment.status, enrollment.statusLabel);

const page = await client.eReporting.listEnrollments(1, 25); // paginated
const single = await client.eReporting.getEnrollment(enrollment.id);
```

**Which enrollment id do I send?** Enrollment ids differ between the sandbox and live, so don't hard-code them. Look the
enrollment up by country in each environment (once at start-up, then cache it):

```ts
const norway = await client.eReporting.getEnrollmentForCountry('NO'); // ComplianceEnrollment | null
const france = await client.eReporting.getEnrollmentForCountry('FR', 'e_reporting');

if (norway === null) {
  // not set up in this environment yet
}

// Or filter the list:
const noPage = await client.eReporting.listEnrollments(1, 25, { country: 'NO', service: 'e_invoicing' });
```

When a country has both e-invoicing and e-reporting, pass the service; without it the API answers 409 (`HttpException`,
code `service_required`).

### 3. Record & submit transactions

Records the transaction and (by default) submits it right away; pass `submitNow: false` to defer.
Creation is **idempotent** on the invoice's natural key (enrollment, type, invoice number,
invoice date, counterparty VAT) — a client retry returns the existing transaction instead of
creating a duplicate.

> **Note:** Immediate per-invoice submission (and `submitTransaction()`) requires the
> **e-invoicing** feature on your account. In pure e-reporting mode transactions are only
> recorded here and reported automatically via the aggregated daily ledgers —
> `submitTransaction()` then returns a 422 `ValidationException` explaining this.

```ts
const tx = await client.eReporting.createTransaction({
  complianceEnrollmentId: enrollment.id,
  transactionType: 'b2c_outbound', // | 'b2b_domestic_outbound' | 'b2b_domestic_inbound'
  //                                  | 'crossborder_outbound' | 'crossborder_inbound'
  invoiceNumber: 'TKT-2026-00001',
  invoiceDate: '2026-07-01', // or a Date
  currency: 'EUR', // optional, default EUR
  subtotal: 100,
  taxAmount: 20,
  total: 120,
  invoiceLines: [
    {
      description: 'Ticket',
      quantity: 1,
      price: 100,
      taxes: [{ name: 'TVA', percent: 20, category: 'S' }], // category E needs a VATEX `comment`
    },
  ],
  internalReference: 'ORDER-4711', // optional, max 100: your own reference (order no., ERP id) — never sent to the buyer or the tax authority
  submitNow: false, // record now, submit later
});

// Submit (or retry) a pending/error transaction later — replays the stored invoice lines
const submitted = await client.eReporting.submitTransaction(tx.id);
console.log(submitted.state, submitted.stateLabel); // e.g. "submitted"

// Manage recorded transactions (only `pending` ones can be edited/deleted)
const transactions = await client.eReporting.listTransactions({
  dateFrom: '2026-07-01', // or a Date
  dateTo: '2026-07-31',
  state: 'pending', // 'pending' | 'sending' | 'submitted' | 'error' | 'not_required'
  transactionType: 'b2c_outbound',
  complianceEnrollmentId: enrollment.id, // optional: one enrollment only
  country: 'FR', // optional: one country only
  search: 'ACME', // optional: contains-match over invoice number, internal reference and buyer name
  internalReference: 'ORDER-4711', // optional: exact match on your internal reference
  providerState: 'refused', // optional: provider delivery state, 'refused' = rejected by the buyer
  page: 1,
  perPage: 25,
});
const one = await client.eReporting.getTransaction(tx.id);
// Non-EUR invoices carry the EUR amounts at the ECB reference rate of the invoice date
// (null for EUR invoices or when no rate is known):
if (one.eurEquivalent) {
  const { total, rate, rateDate, source } = one.eurEquivalent; // decimal strings, e.g. '98.92', '11.6250'
  console.log(`${total} EUR @ ${rate} (${source}, ${rateDate})`);
}

// The same filters (without page/perPage) as a semicolon-separated CSV for your bookkeeping —
// incl. internal reference, delivery state, buyer rejection and the eur_rate / eur_rate_date /
// eur_subtotal / eur_tax_amount / eur_total columns. Max 50,000 rows; returned verbatim.
const bookkeepingCsv = await client.eReporting.exportTransactionsCsv({
  dateFrom: '2026-01-01',
  dateTo: '2026-09-30',
  country: 'NO',
});
await client.eReporting.updateTransaction(tx.id, { total: 130, taxAmount: 21.67 });
await client.eReporting.updateTransaction(tx.id, { internalReference: '' }); // empty string clears it
await client.eReporting.deleteTransaction(tx.id); // resolves void on 204
```

### CSV import

Bulk-import from a semicolon-separated CSV (one row per invoice line; rows sharing an
`invoice_number` are grouped into one transaction). Idempotent: re-uploading skips rows whose
invoice already exists. An optional `internal_reference` column sets your own reference per
invoice.

```ts
import { readFileSync } from 'fs';

const result = await client.eReporting.importTransactions(
  enrollment.id,
  readFileSync('transactions.csv', 'utf8'),
  'transactions.csv', // optional filename
);

console.log(result.created, result.skippedDuplicates);
for (const error of result.errors) console.warn(error); // row-level errors
```

### 4. Track tax reports

Every submitted transaction is tracked through the aggregated DGFiP ledger lifecycle
(`new → sent → acknowledged → registered` or `refused`/`error`).

```ts
const reports = await client.eReporting.listTaxReports(1, 25, 'refused', 'FR'); // state + country filters optional
for (const report of reports) {
  console.log(report.state, report.stateLabel, report.isTerminal, report.refusalReason);
}

const report = await client.eReporting.getTaxReport(reports.rows[0]!.id);
console.log(report.baseAmount, report.taxAmount, report.totalAmount); // precision-safe strings
```

### VAT rates & DGFiP tax categories

The canonical rates for a reporting country (the seller's reporting-country rates). Use these to
build the `taxes` entries of your invoice lines.

```ts
const rates = await client.eReporting.getVatRates('FR'); // defaults to FR when omitted

for (const rate of rates.rates) {
  console.log(rate.percent, rate.category, rate.taxName, rate.requiresVatex);
  // 20 'S' 'TVA' false … 0 'E' 'TVA' true (VATEX code required in the line's comment)
}
```

### Revenue statistics

Read-only turnover aggregation over your e-reporting transactions — totals, a time series and
breakdowns by transaction type, counterparty country and state. All headline figures are
expressed in the most frequent currency in the range (`primaryCurrency`); when more than one
currency is present, `isMultiCurrency` is `true` and `byCurrency` lists each one. Monetary values
are returned as 4-decimal strings to preserve precision.

```typescript
const stats = await client.eReporting.getRevenueStatistics({
  dateFrom: '2026-01-01', // optional — defaults to 12 months ago (server-side)
  dateTo: new Date(), // optional — defaults to today
  interval: 'month', // 'day' | 'week' | 'month' (default 'month')
  transactionType: 'b2c_outbound', // optional filter
  state: 'submitted', // optional filter
  complianceEnrollmentId: enrollment.id, // optional: one enrollment = one country's figures
});

console.log(stats.primaryCurrency); // e.g. EUR
console.log(stats.totals.total); // e.g. 120000.0000
for (const bucket of stats.timeSeries) {
  console.log(`${bucket.bucket}: ${bucket.total}`); // 2026-01: 10800.0000
}
for (const row of stats.byCountry) {
  console.log(`${row.country} → ${row.total}`); // 'unknown' groups NULL partners
}
```

### Tax-rate CSV

Net and VAT per month, currency and tax rate (semicolon-separated, computed from the invoice lines) — for reconciling
the reported figures with your VAT return. Same filters as `getRevenueStatistics()` without `interval`. The body is
returned byte-for-byte, a UTF-8 BOM included.

```ts
import { writeFileSync } from 'fs';

const csv = await client.eReporting.exportRevenueTaxRatesCsv({
  dateFrom: '2026-01-01',
  dateTo: '2026-12-31',
  complianceEnrollmentId: enrollment.id, // optional: one country only
});
writeFileSync('tax-rates.csv', csv);
```

### 🇳🇴 E-Invoicing Norway (EHF / Peppol)

Send EHF e-invoices and credit notes (Peppol BIS Billing 3.0) to Norwegian buyers. The
`e_invoicing` service for Norway is billed separately from French e-reporting (one-off setup
fee + per document) — ask for it via `requestEReportingAccess({ service: 'e_invoicing', countries: ['NO'] })`.

**1. Registry lookup** — resolve an organisation number, `NO…MVA` VAT number or company name in
the Brønnøysund register (rate-limited to 30 requests/minute; 404 when nothing is found):

```ts
import { NorwegianOrgNumber } from '@taxora/sdk';

const [company] = await client.eReporting.registryLookup('NO', '923609016');
console.log(company.companyName, company.vatNumber, company.vatRegistered, company.enterpriseRegister);

// Client-side helper (mod-11 check digit, accepts spaces / NO prefix / MVA suffix)
NorwegianOrgNumber.isValid('NO 923 609 016 MVA'); // true
NorwegianOrgNumber.normalize('923609016MVA'); // '923609016'
NorwegianOrgNumber.toVatNumber('923609016'); // 'NO923609016MVA'
```

**2. Enrollment** — registers your company as a Peppol participant. The organisation number is
validated and normalized before sending:

```ts
const noEnrollment = await client.eReporting.createNorwayEnrollment({
  orgNumber: company.orgNumber,
  companyName: company.companyName,
  address: company.address!,
  city: company.city!,
  postalcode: company.postalcode!,
  email: 'faktura@acme.no',
  vatRegistered: company.vatRegistered, // optional, default true → "MVA" on invoices
  enterpriseRegister: company.enterpriseRegister, // optional, default false → "Foretaksregisteret"
  reception: false, // optional: also receive e-invoices over Peppol
});
// Equivalent: client.eReporting.createEnrollment({ country: 'NO', ... })

console.log(noEnrollment.service, noEnrollment.regime); // 'e_invoicing' 'peppol_bis3'
```

**3. Peppol lookup** — check that the buyer can receive EHF invoices (free of charge). The
directory resolves asynchronously: `pending` means ask again in a few seconds.

```ts
let reach = await client.eReporting.peppolLookup('NO', '974760673'); // scheme defaults to 0192
if (reach.isPending) {
  await new Promise((r) => setTimeout(r, 3000));
  reach = await client.eReporting.peppolLookup('NO', '974760673');
}
console.log(reach.status, reach.reachable, reach.documentTypes); // 'reachable' true [...]
```

> **Testing in the sandbox:** the sandbox's Peppol directory lists real Norwegian companies, so they
> come back `reachable` — but the sandbox can only _deliver_ to Peppol test participants. For
> transactions you send in the sandbox, use the test buyer **`812345605`** (scheme 0192). An e-invoice
> to a real company fails there with "No suitable document type was found for this receiver"; in
> live, real buyers on Peppol receive it normally. Made-up org numbers come back `not_reachable`.

Or let the SDK turn the answer into an action (shop checkout, one call):

```ts
const decision = await client.eReporting.decideDelivery('NO', '974760673');
switch (decision.action) {
  case 'einvoice': // create the transaction, Taxora sends the e-invoice
  case 'einvoice_pending': // no answer yet: create it anyway, Taxora asks again before sending
    break;
  case 'regular_invoice': // not on Peppol: send your usual invoice, nothing is billed
    break;
}
```

The SDK refuses input that cannot be right before any request: unknown tax categories
(`ComplianceTaxCategory`: `S`, `AA`, `AAA`, `K`, `G`, `AE`, `E`, `Z`, any case), a category `E` line without its VATEX
exemption code, currency and country codes that are not letters (they are upper-cased), a due date before the invoice
date, and credit notes without (or invoices with) a corrected invoice. The API additionally checks that an e-invoice's
`subtotal`, `taxAmount` and `total` match its lines — compute them from the lines:

```ts
import { calculateInvoiceTotals } from '@taxora/sdk';

const { subtotal, taxAmount, total } = calculateInvoiceTotals(invoiceLines); // rounded like the e-invoice
```

Taxes without remembering category codes: `ComplianceTax.rate(25)` (category `S`, any rate above 0 %; in Norway 25/15/12 % are all `S`, for France's reduced rates pass `ComplianceTax.rate(10, 'TVA', 'AA')`), `zeroRated()` (`Z`),
`exempt('VATEX-EU-132')` (`E`, code mandatory) and `reverseCharge()` (`AE`). The rate itself is yours to know; the API checks
it against the country's catalogue. The tax name defaults to `VAT` (`ComplianceTax.rate(25, 'MVA')`).

If your own system already shows the buyer a total, pass it as a safety net:
`calculateInvoiceTotals(lines, { expectedTotal: 1249.99 })`. The totals always follow the lines, because the e-invoice is built
from them. A difference up to 0.05 is reported as `roundingDifference`; anything larger throws, since then quantities, prices or
rates are wrong. The invoice number is printed on the buyer's e-invoice and must be unique per enrollment (a different invoice
with a used number answers `409 invoice_number_taken`).

**Buyer check: organisation number or MVA number?**

- **Only the organisation number** → `registryLookup('NO', orgNumber)`: `company.vatRegistered` says whether
  the buyer has an MVA number, `company.vatNumber` is that number (`NO…MVA`).
- **MVA check with `vat.validate()`** → pass the number with its prefix
  (`NorwegianOrgNumber.toVatNumber(orgNumber)` → `NO923609016MVA`); a bare 9-digit organisation number is
  rejected with 422. A Norwegian number is only `valid` when the company is in the VAT register, so `invalid`
  also covers companies that exist but have no MVA. The reason is in the API response at
  `provider_audit.no_brreg.response.reason`: `not_vat_registered` (company exists, no MVA), `not_found`
  (number never issued) or `deleted`.
- **You don't have to send the buyer's MVA number**: when a transaction carries only the organisation number,
  Taxora looks the buyer up in the register before sending and adds `NO…MVA` to the e-invoice if the buyer is
  MVA-registered. A buyer without MVA still gets the e-invoice over its organisation number.

**4. Send an invoice** — Norway requires `transactionType: 'b2b_domestic_outbound'`, the buyer's
organisation number (`counterpartyRegisterId`) and `counterpartyName` (enforced server-side, 422):

```ts
const invoice = await client.eReporting.createTransaction({
  complianceEnrollmentId: noEnrollment.id,
  transactionType: 'b2b_domestic_outbound',
  invoiceNumber: 'NO-2026-0001',
  invoiceDate: '2026-09-25',
  dueDate: '2026-10-09',
  currency: 'NOK',
  subtotal: 2000,
  taxAmount: 500,
  total: 2500,
  counterpartyName: 'EXAMPLE BUYER AS',
  counterpartyCountry: 'NO',
  counterpartyRegisterId: '974760673',
  counterpartyAddress: 'Storgata 1',
  counterpartyCity: 'Oslo',
  counterpartyPostalcode: '0155',
  counterpartyEmail: 'ap@buyer.example', // optional
  buyerReference: 'PO-4711', // optional, defaults to the buyer's org number
  invoiceLines: [
    { description: 'Consulting', quantity: 2, price: 1000, taxes: [{ name: 'MVA', percent: 25, category: 'S' }] },
  ],
});

// `state` tracks submission; `providerState` the Peppol delivery (e.g. sent, accepted, refused, paid)
const current = await client.eReporting.getTransaction(invoice.id);
console.log(current.state, current.providerState, current.documentType); // … 'invoice'
```

**5. Send a credit note** — set `isCreditNote` and reference the corrected invoice:

```ts
const creditNote = await client.eReporting.createTransaction({
  complianceEnrollmentId: noEnrollment.id,
  transactionType: 'b2b_domestic_outbound',
  invoiceNumber: 'NO-2026-0001-CN',
  invoiceDate: '2026-09-30',
  currency: 'NOK',
  subtotal: 1000,
  taxAmount: 250,
  total: 1250,
  counterpartyName: 'EXAMPLE BUYER AS',
  counterpartyRegisterId: '974760673',
  isCreditNote: true,
  amendedNumber: 'NO-2026-0001', // required for credit notes in Norway
  amendedDate: '2026-09-25',
  extraInfo: 'Credit for one returned consulting day',
  invoiceLines: [
    { description: 'Consulting', quantity: 1, price: 1000, taxes: [{ name: 'MVA', percent: 25, category: 'S' }] },
  ],
});
console.log(creditNote.isCreditNote); // true

// Shorter and harder to get wrong: credit an invoice you already sent. Buyer, lines, amounts,
// currency and the reference to the corrected invoice are taken from it.
const credit = await client.eReporting.createCreditNote(invoice, { creditNoteNumber: 'NO-2026-0001-CN' });

// Partial credit: pass the credited lines and all amounts together.
await client.eReporting.createCreditNote(invoice, {
  creditNoteNumber: 'NO-2026-0001-CN2',
  invoiceLines: [
    { description: 'Consulting', quantity: 1, price: 1000, taxes: [{ name: 'MVA', percent: 25, category: 'S' }] },
  ],
  subtotal: 1000,
  taxAmount: 250,
  total: 1250,
});

// All Norwegian documents
const noDocs = await client.eReporting.listTransactions({ country: 'NO' });
```

**6. Attach your own invoice PDF** (e-invoicing only, max 10 MB) — pass the bytes (`Buffer` / `Uint8Array` /
`ArrayBuffer`); the SDK base64-encodes them. A string is sent as-is and must already be base64. The structured
e-invoice stays the legal document; whether the buyer's system shows the PDF depends on that system.

```ts
import { readFileSync } from 'fs';

const withPdf = await client.eReporting.createTransaction({
  ...invoiceInput,
  invoicePdf: readFileSync('NO-2026-0002.pdf'),
  invoicePdfFilename: 'NO-2026-0002.pdf', // optional, defaults to the invoice number
});
console.log(withPdf.invoicePdf); // { filename, size, attached } — attached once uploaded with the e-invoice

await client.eReporting.updateTransaction(withPdf.id, { invoicePdf: readFileSync('fixed.pdf') }); // replaces it
```

**7. Buyer not on Peppol / download the legal document**

```ts
const tx = await client.eReporting.getTransaction(invoice.id);

if (tx.state === 'not_required') {
  // The buyer cannot receive e-invoices: nothing was sent or billed — send your regular invoice.
  console.log(tx.deliveryCheck); // Peppol directory answer, e.g. { status: 'not_reachable', … }
}

if (tx.documentUrl !== null) {
  const doc = await client.eReporting.getTransactionDocument(tx.id); // 409 while not available yet
  writeFileSync(doc.filename ?? `${tx.invoiceNumber}.xml`, doc.content); // doc.contentType e.g. application/xml
}

// The invoice as a readable PDF (your attached PDF, or the provider's rendering of the e-invoice)
if (tx.pdfUrl !== null) {
  const pdf = await client.eReporting.getTransactionPdf(tx.id); // 409 while no PDF is available
  writeFileSync(pdf.filename ?? `${tx.invoiceNumber}.pdf`, pdf.content); // pdf.contentType: application/pdf
}
```

**8. Invoices in EUR or another currency: the VAT in NOK**

Norway needs the VAT in NOK as well. For an invoice in EUR (or any currency other than NOK), Taxora
converts the VAT at the ECB reference rate of the invoice date (weekends and holidays use the last
rate before it). To use your own rate (e.g. Norges Bank), send the NOK amount yourself:

```ts
await client.eReporting.createTransaction({
  ...invoiceInput,
  currency: 'EUR',
  taxAmount: 25, // VAT in EUR
  taxAmountInTaxCurrency: 267.16, // the same VAT in NOK, at your own rate (optional)
});
```

It is ignored for invoices in NOK. If there is no ECB rate within 10 days before the invoice date,
the invoice is not sent: `createTransaction()` throws a `ValidationException` (422), but the
transaction is stored as `pending`. It is not retried automatically. Add your NOK amount with
`updateTransaction(id, { taxAmountInTaxCurrency: … })` and call `submitTransaction(id)`.

### 🏷️ Discounts (e-invoicing)

Discounts go into the e-invoice as real allowances (EN 16931), so the buyer sees "10 % discount" instead of a
negative line. Negative lines keep working as before. Discounts need to be enabled for your account; without that
the API answers `422` with a message saying so.

```ts
import { calculateInvoiceTotals, type ComplianceInvoiceLineInput } from '@taxora/sdk';

const invoiceLines: ComplianceInvoiceLineInput[] = [
  // 10 % off this line (or { amount: 15 } for a fixed amount)
  {
    description: 'Calendar',
    quantity: 10,
    price: 15,
    taxes: [{ name: 'MVA', percent: 25, category: 'S' }],
    discount: { percent: 10 },
  },
  { description: 'Book', quantity: 4, price: 20, taxes: [{ name: 'MVA', percent: 15, category: 'S' }] },
];
// On the whole invoice: split over the tax rates by their net, or only one rate with taxPercent.
const discounts = [{ percent: 5, reason: 'Loyalty discount' }];

const { subtotal, taxAmount, total } = calculateInvoiceTotals(invoiceLines, { discounts }); // 204.25 + 43.46 = 247.71
await client.eReporting.createTransaction({ ...invoice, subtotal, taxAmount, total, invoiceLines, discounts });
```

Several invoice discounts are applied in the order given. `updateTransaction(id, { discounts: [] })` removes them;
without `discounts` the stored ones are split again over new lines. A full credit note
(`createCreditNote(original, ...)`) takes over the line and invoice discounts of the original.
`transaction.discounts` lists the invoice discounts of a stored transaction, `invoiceLines[i].discount` the line
discounts.

### 🪙 Rounding amount (e-invoicing, BT-114)

When your invoicing software rounds the amount due (for example to whole kroner), the total differs a
little from lines + VAT. Send that difference as `roundingAmount` (at most ±0.99): it goes into the
e-invoice as the rounding amount (EN 16931 BT-114, `PayableRoundingAmount`), the VAT stays as it is,
and `total` is subtotal + tax + roundingAmount. Rounding needs to be enabled for your account
(`enrollment.invoiceRounding`); without it the field is ignored.

```ts
const lines = [
  { description: 'Item', quantity: 5, price: 70.4832, taxes: [{ name: 'MVA', percent: 25, category: 'S' }] },
];
// Your system shows 441.00; the lines give 352.42 + 88.11 = 440.53.
const totals = calculateInvoiceTotals(lines, { expectedTotal: 441, tolerance: 0.99 });
await client.eReporting.createTransaction({
  ...invoice,
  subtotal: totals.subtotal,
  taxAmount: totals.taxAmount,
  total: 441,
  invoiceLines: lines,
  roundingAmount: totals.roundingDifference,
}); // 0.47
```

Or let Taxora do it for an enrollment: with `updateEnrollmentSettings(enrollmentId, { roundingAutoBalance: true })`
a difference of up to ±0.99 between your total and lines + VAT is added as the rounding amount when you
send none. `updateTransaction(id, { roundingAmount: 0 })` removes a rounding amount; a full credit note
takes it over. `transaction.roundingAmount` / `roundingAmountSource` (`request` or `auto`) show what was used.

### 📇 Contact on your invoices (Norway)

The email, phone and contact person your buyers see on the e-invoice (UBL `cac:Contact`). Only the fields you
give change; it applies to invoices sent from then on. `enrollment.invoiceContact` is `null` when you cannot
change it for the enrollment (the API then answers 422).

```ts
await client.eReporting.updateEnrollmentSettings(enrollmentId, {
  invoiceContact: { email: 'post@acme.no', phone: '+47 22 12 34 56', contactPerson: null }, // null removes it
});
```

### 💳 Payment method & already paid (all e-invoicing countries)

`paymentMethod` says how the invoice is or was paid (`PaymentMeans.*`, type `ComplianceInvoicePaymentMeans`). It
becomes the payment means code in the e-invoice. For shop orders paid at checkout, also set `paidAmount`: the
invoice then shows the amount as prepaid and **nothing as due**.

| Value                  | Use it for                                                                                                                                                                                                                                                                                                                                           | Code in the e-invoice |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| `sepa_credit_transfer` | Bank transfer in EUR to your IBAN ("Überweisung"). Germany: default when an IBAN is stored on the enrollment                                                                                                                                                                                                                                         | 58                    |
| `credit_transfer`      | Bank transfer outside SEPA, e.g. a domestic NOK transfer in Norway                                                                                                                                                                                                                                                                                   | 30                    |
| `sepa_direct_debit`    | SEPA direct debit under a mandate ("Lastschrift")                                                                                                                                                                                                                                                                                                    | 59                    |
| `direct_debit`         | Direct debit outside SEPA, e.g. Norwegian AvtaleGiro                                                                                                                                                                                                                                                                                                 | 49                    |
| `credit_card`          | Credit card charged directly (Visa, Mastercard, Amex), e.g. at a card terminal                                                                                                                                                                                                                                                                       | 54                    |
| `debit_card`           | Debit / bank card (girocard, Maestro, V Pay, BankAxept)                                                                                                                                                                                                                                                                                              | 48                    |
| `online_payment`       | Paid through an online payment service or checkout provider: **PayPal, Klarna (pay now / later / instalments), Stripe, Adyen, Mollie, Apple Pay, Google Pay, Amazon Pay, Vipps / MobilePay, Twint, iDEAL, Sofort, giropay, Trustly**, and card payments made at checkout through such a provider. Needs `paymentMethodText` with the provider's name | ZZZ ("PayPal")        |
| `cash`                 | Cash, e.g. cash on delivery ("Nachnahme")                                                                                                                                                                                                                                                                                                            | 10                    |
| `cheque`               | Cheque                                                                                                                                                                                                                                                                                                                                               | 20                    |
| `other`                | Anything else: gift card or voucher, store credit, set-off against a credit note. Needs `paymentMethodText`                                                                                                                                                                                                                                          | ZZZ                   |

**Rule of thumb for shops:** if the customer paid at checkout through a payment provider, use `ONLINE_PAYMENT` with the
provider's name, even when they paid by card on Stripe or Adyen. The card values are for a card that is charged
directly. A German XRechnung refuses the card values, because the card details would be required; `ONLINE_PAYMENT`
works there.

```ts
import { PaymentMeans } from '@taxora/sdk';

const tx = await client.eReporting.createTransaction({
  // … enrollment, invoice number, amounts, lines, buyer …
  paymentMethod: PaymentMeans.ONLINE_PAYMENT,
  paymentMethodText: 'PayPal', // the provider's name, as the buyer knows it
  paidAmount: 119, // already paid at checkout → nothing due
});
```

**Or just the name of the payment service:** `paymentMethod` also takes the names you know from Stripe and Adyen, e.g.
`klarna`, `paypal`, `vipps`, `mobilepay`, `swish`, `twint`, `apple_pay`, `google_pay`, `amazon_pay`,
`revolut_pay`, `ideal`, `bancontact`, `eps`, `p24`, `blik`, `trustly`, `afterpay_clearpay`, `riverty`, `billie`,
`scalapay`, `alma`, `stripe`, `adyen`, `mollie`, `card`. The invoice then gets
`online_payment` with the service's name as text ("Klarna"), so `paymentMethodText` can stay empty; a text you send
wins. `sepa_debit` becomes `sepa_direct_debit`, `giftcard` becomes `other`. Upper/lower case does not matter. The API
knows the list and answers an unknown name with a 422: use `ONLINE_PAYMENT` with `paymentMethodText` then.

```ts
const tx = await client.eReporting.createTransaction({
  // … enrollment, invoice number, amounts, lines, buyer …
  paymentMethod: 'klarna', // same as ONLINE_PAYMENT + paymentMethodText: 'Klarna'
  paidAmount: 119,
});
```

### 🇩🇪 E-Invoicing Germany (ZUGFeRD / XRechnung)

EN 16931 e-invoices for buyers in Germany. B2B invoices are sent by email as ZUGFeRD (Factur-X, PDF/A-3 with
embedded XML, the default) or XRechnung; public buyers (B2G) are reached over Peppol via their Leitweg-ID. Ask for it
via `requestEReportingAccess({ service: 'e_invoicing', countries: ['DE'] })`.

**1. Enrollment** — the VAT number is checked (`DE` + 9 digits) before sending:

```ts
const deEnrollment = await client.eReporting.createGermanyEnrollment({
  vatNumber: 'DE123456789',
  companyName: 'Acme GmbH',
  address: 'Hauptstraße 1',
  city: 'Berlin',
  postalcode: '10115',
  email: 'rechnung@acme.de', // "download" invoices are mailed here instead of to the buyer
});
// Equivalent: client.eReporting.createEnrollment({ country: 'DE', ... })
```

**2. Send an invoice** — Germany requires `counterpartyName`, `counterpartyAddress`, `counterpartyCity`,
`counterpartyPostalcode` and `counterpartyEmail` (the e-invoice is mailed there). `delivery: 'download'` sends no
mail to the buyer: fetch the file with `getTransactionDocument()` and pass it on yourself (then no email is needed).
A Leitweg-ID in `buyerReference` makes it XRechnung over Peppol (no email needed either). Reverse-charge (`AE`)
lines need `counterpartyVatNumber`. All of this is enforced server-side (422):

```ts
const deInvoice = await client.eReporting.createTransaction({
  complianceEnrollmentId: deEnrollment.id,
  transactionType: 'b2b_domestic_outbound',
  invoiceNumber: 'DE-2026-0001',
  invoiceDate: '2026-11-12',
  subtotal: 1000,
  taxAmount: 190,
  total: 1190,
  counterpartyName: 'Beispiel GmbH',
  counterpartyCountry: 'DE',
  counterpartyAddress: 'Musterweg 5',
  counterpartyCity: 'München',
  counterpartyPostalcode: '80331',
  counterpartyEmail: 'buchhaltung@beispiel.de',
  eInvoiceFormat: 'zugferd', // optional: 'zugferd' (default) | 'xrechnung'
  delivery: 'email', // optional: 'email' (default) | 'download'
  invoiceLines: [{ description: 'Beratung', quantity: 1, price: 1000, taxes: [ComplianceTax.rate(19, 'USt')] }],
});

// Public buyer (deInvoiceInput = the input above): the Leitweg-ID forces XRechnung over Peppol
await client.eReporting.createTransaction({ ...deInvoiceInput, buyerReference: '04011000-1234512345-06' });
```

Credit notes work as in Norway (`isCreditNote` + `amendedNumber`, or `createCreditNote()`); with
`createCreditNote()` pass `eInvoiceFormat` / `delivery` again when the original used `xrechnung` / `download`.

### 🇪🇺 E-Invoicing over Peppol (BE, NL, AT, IE, DK, SE, FI, EE, GB)

Peppol BIS 3.0 e-invoices for Belgium, the Netherlands, Austria, Ireland, Denmark, Sweden, Finland, Estonia and the
United Kingdom. Companies and buyers are addressed by their Peppol id: `"scheme:value"` (e.g. `0208:0123456789`) or
just the value under the country's usual scheme (`PEPPOL_PARTICIPANT_SCHEMES`: BE 0208, NL 0106, AT 9914, IE 9935,
DK 0184, SE 0007, FI 0216, EE 0191, GB 9932).

**1. Enrollment** — the VAT number must carry the country prefix (`GB` for the United Kingdom):

```ts
const beEnrollment = await client.eReporting.createEnrollment({
  country: 'BE',
  vatNumber: 'BE0123456789',
  peppolId: '0208:0123456789', // or '0123456789' (scheme 0208 in BE)
  companyName: 'Acme BV',
  address: 'Rue de la Loi 1',
  city: 'Brussels',
  postalcode: '1000',
  email: 'invoice@acme.be',
  reception: false, // optional: also receive e-invoices over Peppol
});
```

**2. Send an invoice** — the buyer's Peppol id goes into `counterpartyRegisterId`, and `counterpartyName` is required;
`buyerReference` defaults to the buyer's Peppol id. Reverse-charge (`AE`) lines need `counterpartyVatNumber`:

```ts
await client.eReporting.createTransaction({
  complianceEnrollmentId: beEnrollment.id,
  transactionType: 'b2b_domestic_outbound',
  invoiceNumber: 'BE-2026-0001',
  invoiceDate: '2026-11-12',
  subtotal: 1000,
  taxAmount: 210,
  total: 1210,
  counterpartyName: 'Buyer NV',
  counterpartyCountry: 'BE',
  counterpartyRegisterId: '0208:0987654321', // or '0987654321'
  counterpartyVatNumber: 'BE0987654321',
  invoiceLines: [{ description: 'Consulting', quantity: 1, price: 1000, taxes: [ComplianceTax.rate(21)] }],
});
```

### Self-service plans (Stripe)

Book compliance plans without contacting sales. These routes work for companies **without** compliance access.

```ts
const { offerings, coverage, access, accessByCountry } = await client.eReporting.getOfferings();
const plan = offerings.find((o) => o.country === 'NO')?.plans.find((p) => p.checkoutAvailable);

const session = await client.eReporting.createCheckout('NO', plan!.key); // 422 if contact-only / already active
// open session.url in the browser; Stripe returns the user to the Taxora portal
const state = await client.eReporting.confirmCheckout(session.id); // idempotent → { active, country, service, plan, status }

const portalUrl = await client.eReporting.createBillingPortalSession(); // invoices, payment method, cancel; 404 without a Stripe plan
```

### Notification emails

Opt-in e-reporting / e-invoicing emails for your company — readable by every member, changeable by company **admins**
only.

```ts
const settings = await client.eReporting.getNotificationSettings();
// { recipients: ['accounting@example.com'], language: 'de' | 'en', notOnPeppol: boolean,
//   digest: 'off' | 'daily' | 'weekly', digestSentAt: string | null }

// Only the provided fields change (at least one is required); recipients replaces the whole list (max 5):
await client.eReporting.updateNotificationSettings({
  recipients: ['accounting@example.com', 'cfo@example.com'],
  language: 'en',
  notOnPeppol: true, // hourly email listing invoices held back because the buyer is not on Peppol
  digest: 'weekly', // 'daily' = 08:00 for the day before, 'weekly' = Mondays for the last 7 days
});
```

Invalid input (more than 5 or invalid addresses, unknown `language` / `digest`, no field) throws a `TaxoraException`
before any request. Switching an email on without any recipient answers `422` (`ValidationException`); a non-admin
gets `403` with body code `admin_only` (or `read_only_role`) as `HttpException`. `notOnPeppol` only reports invoices
held back after it was switched on.

### Billing usage summaries

Read-only usage of your billable modules (E-Reporting / E-Invoicing, Smart Enrichment), per feature and billing
period.

```ts
const page = await client.billing.listUsageSummaries(1, 25); // newest period first
for (const summary of page) {
  console.log(summary.billingPeriod, summary.feature, summary.eventCount, summary.billableAmount, summary.state);
}

const september = await client.billing.getUsageSummaries('2026-09'); // with events; 404 for a period without usage
console.log(september[0]?.events.length);

// E-invoicing allowance: documents included per month, used, still free, what is due beyond it (null without e-invoicing)
const quota = await client.billing.getEInvoicingQuota();
console.log(quota?.current.freeRemaining, 'of', quota?.current.included, 'documents free this month');
```

---

## 📜 Certificates

### Single Certificate (PDF)

```ts
import { Language } from '@taxora/sdk';
import { writeFileSync } from 'fs';

const pdf = await client.vat.certificate('uuid-123', Language.GERMAN);
writeFileSync('certificate.pdf', pdf);
```

### Bulk Export (ZIP)

```ts
const exportJob = await client.vat.certificatesBulkExport(
  '2024-01-01', // or new Date('2024-01-01')
  '2024-12-31',
  ['AT', 'DE'], // optional: filter by country
  Language.ENGLISH, // optional: language
);

console.log(exportJob.exportId); // poll or use directly

const zip = await client.vat.downloadBulkExport(exportJob.exportId);
writeFileSync('certificates.zip', zip);
```

### List Export

```ts
const exportJob = await client.vat.certificatesListExport(new Date('2024-01-01'), new Date('2024-12-31'));
```

---

## 🌍 Environments

| Environment              | Base URL                       | Portal                          |
| ------------------------ | ------------------------------ | ------------------------------- |
| `Environment.SANDBOX`    | `https://sandbox.taxora.io/v1` | `https://app-sandbox.taxora.io` |
| `Environment.PRODUCTION` | `https://api.taxora.io/v1`     | `https://app.taxora.io`         |

With a sandbox login, sign in to the sandbox portal at `https://app-sandbox.taxora.io`: there you are always in the sandbox, with its own test data and sandbox API keys.

```ts
const client = TaxoraClientFactory.create({
  apiKey: 'YOUR_X_API_KEY',
  environment: Environment.PRODUCTION,
});
```

Need sandbox sample data? Known VAT UIDs with deterministic responses live in `tests/fixtures/SandboxVatFixtures.ts`.

---

## ⚠️ Error Handling

```ts
import { AuthenticationException, HttpException, ValidationException } from '@taxora/sdk';

try {
  await client.vat.validate('ATU12345678');
} catch (err) {
  if (err instanceof AuthenticationException) {
    // HTTP 401 — credentials invalid or token refresh failed
    console.error('Auth failed:', err.message);
  } else if (err instanceof ValidationException) {
    // HTTP 422 — request payload rejected by the API
    console.error('Validation errors:', err.getErrors()); // Record<string, string[]>
  } else if (err instanceof HttpException) {
    // Any other HTTP error
    console.error(`HTTP ${err.getStatusCode()}:`, err.message);
  }
}
```

**Exception messages are always short and safe to log.** A response body is
never used as the message: gateways in front of the API answer `502`/`503`/`504`
with a full HTML error page, and that page would otherwise land in every log
line of your application. The SDK uses the `message` / `error` field of a JSON
error body when there is one, and falls back to the status line
(`Taxora API request failed (HTTP 504 Gateway Timeout).`) otherwise. The
untouched body stays available via `err.getResponseBody()`.

**Compliance 403 codes.** Compliance 403s are `HttpException`s; the reason is the `code` in the JSON body
(`err.getResponseBody()`): `service_not_active` (the company has not booked the service/country),
`read_only_role` (a write request — create, update, delete, submit, import — by a user whose only role is
read-only) or `admin_only` (body `{ message, code: 'admin_only' }`: a developer-role user tried to create an
enrollment, `createCheckout()`, `confirmCheckout()`, `createBillingPortalSession()` or
`updateNotificationSettings()` — only admins can add countries, change plans or change the notification emails).

### Automatic retries

The SDK retries what never produced an answer from the API itself: **3 attempts,
with 500 ms and 1000 ms of backoff in between**. That covers

- **gateway failures (`502`, `503`, `504`)** — the infrastructure in front of the
  API, where a second attempt a moment later usually succeeds;
- **connection-level failures** — reset connections, client-side timeouts, DNS
  hiccups (`fetch failed`, `ECONNRESET`, `UND_ERR_CONNECT_TIMEOUT`, …). Once the
  attempts are used up, the original error is rethrown unchanged;
- **`429 Too Many Requests`, but only with a `Retry-After`** — then the SDK waits
  exactly as long as the API asked instead of using its own backoff. Without that
  header a retry would only hammer a rate limit that is already tripped, so the
  error is surfaced immediately. A `Retry-After` longer than `maxRetryAfterMs`
  (10 s by default) also fails immediately rather than blocking your worker — the
  raw header stays readable via `err.getRetryAfter()`.

Everything else fails on the first attempt, including any `5xx` the API produced
itself (a `500` is a bug, not a hiccup — repeating it just costs time).

Retries apply to read-only calls only — VAT validation, lookups, state, history,
search, certificate downloads, company and e-reporting reads, login and token
refresh. Calls that change state or cost quota (`certificatesBulkExport()`,
`smartEnrichment.lookup()`, e-reporting enrollment/transaction writes) are
**never** retried automatically, because a gateway timeout does not tell us
whether the API already processed the request.

Once the attempts are used up you get one clean error:

```
Taxora VAT validation failed after 3 attempts (HTTP 504 Gateway Timeout).
```

Tune or disable it via `RetryPolicy`:

```ts
import { RetryPolicy, TaxoraClientFactory } from '@taxora/sdk';

const client = TaxoraClientFactory.create({
  apiKey: 'YOUR_X_API_KEY',
  retryPolicy: new RetryPolicy({
    maxAttempts: 5,
    initialDelayMs: 250,
    retryableStatusCodes: [502, 503, 504], // add or drop status codes
    respectRetryAfter: true, // false = ignore the header entirely
    maxRetryAfterMs: 10_000, // longest wait accepted from Retry-After
    retryOnNetworkErrors: true, // false = surface transport errors at once
  }),
});

// or, for callers that do their own retrying (queue workers, cron jobs):
const noRetries = TaxoraClientFactory.create({ apiKey: '…', retryPolicy: RetryPolicy.disabled() });
```

---

## 🔐 Webhook Signatures

Taxora can sign every webhook request with HMAC-SHA256 (opt-in per endpoint: dashboard → **Developer → Webhooks**,
or `POST /v1/webhooks/{id}/signing/enable`). Signed requests carry:

```
Taxora-Signature: t=1716115200,v1=5257a869e7ecebeda32affa62cdca3fa51cad7e77a0e56ff536d0ce8e108d8bd
Taxora-Webhook-Id: 550e8400-e29b-41d4-a716-446655440000
```

`constructWebhookEvent` verifies the signature (constant-time, 5-minute replay window) and returns a typed event:

```ts
import express from 'express';
import { constructWebhookEvent, WebhookSignatureVerificationError } from '@taxora/sdk';

const app = express();

// express.raw — NOT express.json: the signature covers the exact bytes Taxora sent.
app.post('/taxora-webhook', express.raw({ type: 'application/json' }), (req, res) => {
  let event;
  try {
    event = constructWebhookEvent(req.body, req.header('Taxora-Signature'), process.env.TAXORA_WEBHOOK_SECRET!, {
      tolerance: 300, // seconds, default
    });
  } catch (err) {
    if (err instanceof WebhookSignatureVerificationError) {
      return res.status(400).send(err.message); // err.reason: 'no_matching_signature' | 'timestamp_outside_tolerance' | …
    }
    throw err;
  }

  switch (event.event) {
    case 'vat.validated':
      console.log(event.data.object.vat_uid, event.data.object.state); // typed
      break;
    case 'enrichment.completed':
      console.log(event.data.object.foundCount);
      break;
  }

  res.sendStatus(200);
});
```

Next.js App Router: `const rawBody = await request.text();` (not `request.json()`).

| Helper                                                                 | Purpose                                                      |
| ---------------------------------------------------------------------- | ------------------------------------------------------------ |
| `verifyWebhookSignature(rawBody, header, secret, { tolerance })`       | Returns `true` or throws `WebhookSignatureVerificationError` |
| `constructWebhookEvent(rawBody, header, secret, { tolerance })`        | Verifies, then parses into `TaxoraWebhookEvent`              |
| `generateWebhookSignatureHeader(rawBody, secret, timestamp?)`          | Builds a valid header — for testing your own handler         |
| `parseWebhookSignatureHeader(header)` / `computeWebhookSignature(...)` | Low-level building blocks                                    |

- **Rotation:** while Taxora rotates your secret, requests carry one `v1=` per live secret — any match is accepted.
  `secret` may also be an array, so you can accept old and new secret on your side during a deploy.
- **Raw body:** pass a `string`, `Buffer` or `Uint8Array`. Passing an already parsed object throws
  `reason: 'invalid_body'`.
- **Idempotency:** dedupe on `event.id` (= `Taxora-Webhook-Id`), which stays the same across retries.

### Events

| Event                                    | `data.object`                                                                                                 |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `vat.validated` / `vat.state_changed`    | `VatWebhookObject` (`id`, `vat_uid`, `state`, `company_name`, …)                                              |
| `compliance.transaction.state_changed`   | `ComplianceTransactionWebhookObject` (`id`, `state`, `previous_state`, `provider_state`, `buyer_rejected`, …) |
| `compliance.transaction.payment_changed` | `ComplianceTransactionPaymentWebhookObject` (`id`, `is_paid`, `paid_at`, `paid_source`, `state`, …)           |
| `compliance.ledger.state_changed`        | `ComplianceLedgerWebhookObject` (`id`, `state`, `ledger_type`, `ledger_date`)                                 |
| `enrichment.completed`                   | `EnrichmentCompletedWebhookObject` (`jobId`, `status`, `results`, …)                                          |
| `enrichment.updated`                     | `EnrichmentUpdatedWebhookObject` (`jobId`, `rowIndex`, `result`, …)                                           |
| `webhook.test`                           | `TestWebhookObject` (`message`)                                                                               |

`compliance.transaction.state_changed` fires for **every real change** of a transaction: Taxora's own state
(`submitted`, `error`, `not_required`) and the provider's delivery state (`accepted`, `refused`, `paid`, …). It is
never sent twice for the same state and never for the transient `sending`. Besides `id`, `invoice_number`,
`country` (lowercase), `state` and `provider_state` the object carries `internal_reference`, `previous_state`,
`previous_provider_state`, `buyer_rejected`, `rejection_reason`, `submission_error` and `delivery_check` — these are
optional in the type because older deliveries lack them.

```ts
import { isTransactionBuyerRejected } from '@taxora/sdk';

if (event.event === 'compliance.transaction.state_changed') {
  const tx = event.data.object;
  if (tx.state === 'not_required') {
    // The buyer cannot receive e-invoices (tx.delivery_check e.g. 'not_reachable'):
    // nothing was sent or billed — send your PDF to the buyer by e-mail yourself.
  }
  if (isTransactionBuyerRejected(tx)) {
    // The buyer refused the e-invoice (tx.rejection_reason) — issue a credit note.
  }
  if (tx.state === 'error') console.warn(tx.submission_error);
}
```

`compliance.transaction.payment_changed` is **opt-in** (subscribe the endpoint to it): it fires when a sent
e-invoice becomes paid — the buyer reported the payment over Peppol (`paid_source: 'buyer'`) or it was marked paid
in Taxora (`'manual'`) — and when a manual mark is taken back (`is_paid: false`). Not sent for French DGFiP
e-reporting transactions.

```ts
if (event.event === 'compliance.transaction.payment_changed') {
  const { id, is_paid, paid_at, paid_source } = event.data.object;
}
```

Transactions carry the same signal (`tx.buyerRejected`, `tx.rejectionReason`); find rejected invoices with
`listTransactions({ providerState: 'refused' })`.

---

## 🔌 VatState Helpers

```ts
import { VatState, getFailedVatStates, describeVatState } from '@taxora/sdk';

VatState.VALID; // 'valid'
VatState.INVALID; // 'invalid'
VatState.FRAUD; // 'fraud'
VatState.UNKNOWN; // 'unknown'

getFailedVatStates(); // ['invalid', 'fraud']
describeVatState(VatState.VALID); // 'The VAT number is valid and active.'
```

---

## 🧪 Testing

```bash
npm test                # Run all 129 tests
npm run test:coverage   # Run with v8 coverage report
npm run test:watch      # Watch mode during development
```

CI runs on **Node 18**, **20**, and **22**, verifying:

- 129 Vitest unit tests across 18 test files
- 97.8 % statement coverage / 87 % branch coverage / 100 % function coverage
- Strict TypeScript compilation

---

## 🏗️ Build

```bash
npm run build
# → dist/index.js   (ESM)
# → dist/index.cjs  (CommonJS)
# → dist/index.d.ts (TypeScript declarations)
```

---

## ⚠️ Deprecations

So fresh there aren't even any deprecated features yet. Check back in a few months when we're on v47 and have made some regrettable decisions. 🎉

---

## 🪪 License

Licensed under the **MIT License** © 2025 [theconcept technologies](https://www.theconcept-technologies.com).
The SDK is open-source, but API usage requires a valid **Taxora subscription**.

---

## 🤝 Contributing

Contributions and pull requests are welcome!

- Follow the existing TypeScript code style (strict mode, no `any`).
- Run `npm test` before submitting a PR.
- Ensure new endpoints include DTOs + tests.

---

## 💬 Support

Need help or enterprise support?
📧 **[support@taxora.io](mailto:support@taxora.io)**
🌐 [https://taxora.io](https://taxora.io)
