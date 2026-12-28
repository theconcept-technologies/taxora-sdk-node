# Changelog

All notable changes to `@taxora/sdk` are documented here. Versions follow [SemVer](https://semver.org/).

## [Unreleased]

## [1.21.0] - 2026-12-28

Payment services by name (needs Taxora API 1.326.0). Existing calls work as before.

- `createTransaction()` / `updateTransaction()`: `paymentMethod` also takes the name of a payment service as Stripe
  and Adyen spell it (`klarna`, `paypal`, `vipps`, `apple_pay`, `ideal`, `card` …), without `paymentMethodText`. The
  invoice gets `online_payment` with the service's name; a text you send wins.
- An unknown `paymentMethod` string is no longer refused in the SDK but by the API (422, `ValidationException`),
  because the API knows the list of names.

## [1.20.0] - 2026-12-27

Contact on your e-invoices (UBL cac:Contact, Norway; needs Taxora API 1.324.0 and the feature enabled for
the account). Nothing changes for existing calls.

- `updateEnrollmentSettings(id, { invoiceContact: { email: 'post@acme.no', phone: '+47 22 12 34 56' } })`:
  changes the contact on invoices sent from then on. Only the fields you give change; `null` removes phone
  or contact person.
- `ComplianceEnrollment.invoiceContact` (`ComplianceInvoiceContact`) shows it; `null` when it cannot be changed.
- `updateEnrollmentSettings()`: `roundingAutoBalance` is now optional, give at least one setting.

## [1.19.0] - 2026-12-15

Rounding amount on e-invoices (EN 16931 BT-114, needs rounding enabled for the account; the field is
ignored otherwise). Nothing changes for invoices without a rounding amount.

- `createTransaction()` / `updateTransaction()` take `roundingAmount` (at most ±0.99, two decimals; sent
  as `rounding_amount`; `0` on update removes it). `total` is then subtotal + tax + roundingAmount.
- `updateEnrollmentSettings(id, { roundingAutoBalance: true })`: Taxora balances differences of up to
  ±0.99 between the total and lines + VAT itself (`PATCH /compliance/enrollments/{id}/settings`).
- `ComplianceEnrollment.invoiceRounding` / `roundingAutoBalance`;
  `ComplianceTransaction.roundingAmount` / `roundingAmountSource` (`request` or `auto`).
- `createCreditNote()` takes over the rounding amount on a full credit.

## [1.18.0] - 2026-12-14

Discounts on e-invoices, per line and on the whole invoice (needs discounts enabled for the account; the API answers
422 otherwise). Nothing changes for invoices without discounts.

### Added

- `discount` on `ComplianceInvoiceLineInput` (`{ percent }` or `{ amount }`, optional `reason`), sent as
  `invoice_lines_attributes[].discount`.
- `discounts` on `createTransaction()` / `updateTransaction()` (`ComplianceInvoiceDiscountInput`: `percent` or
  `amount`, optional `reason`, `taxPercent`, `taxCategory`); `[]` on update removes them.
- `calculateInvoiceTotals(lines, { discounts })` computes the amounts after all discounts exactly as the API does
  (VAT per tax rate on the reduced base).
- `ComplianceTransaction.discounts` and `invoiceLines[].discount` (`ComplianceTransactionDiscount`);
  `createCreditNote()` takes over line and invoice discounts on a full credit.

## [1.17.0] - 2026-12-10

Know when your e-invoices are paid. Needs Taxora API 1.280.0 (live).

### Added

- Webhook event `compliance.transaction.payment_changed` in `WebhookEventType` and `TaxoraWebhookEvent`, with
  `ComplianceTransactionPaymentChangedEvent` / `ComplianceTransactionPaymentWebhookObject` (`is_paid`, `paid_at`,
  `paid_source` `buyer` | `manual`). Opt-in: subscribe your endpoint to it. Fires when a sent e-invoice becomes paid
  (buyer's Peppol payment report or marked paid in Taxora) or a manual mark is taken back.

## [1.16.0] - 2026-12-02

Norway: the VAT in NOK for invoices in EUR or another currency. No new API version needed.

### Added

- `taxAmountInTaxCurrency` on `eReporting.createTransaction()` and `eReporting.updateTransaction()`
  (sent as `tax_amount_in_tax_currency`): Norway only, the VAT in NOK at your own exchange rate for
  an invoice in EUR or another currency. Without it Taxora converts the VAT at the ECB reference
  rate of the invoice date. Ignored for invoices in NOK. A value that is not a finite number throws
  `TaxoraException` before any request. Same field as PHP SDK 1.20.0; the API accepts it already.

## [1.15.0] - 2026-11-29

France results that rest only on the DGFiP list, and the enrollment for a country.
**Requires API version 1.231.0.**

### Added

- `eReporting.getEnrollmentForCountry(country, service?)` →
  `GET /v1/compliance/enrollments/country/{country}`: the enrollment to send transactions with for
  one country (a ready one first, then the newest), or `null` when the company has none in this
  environment. Enrollment ids differ between sandbox and live, so look the id up in each
  environment instead of hard-coding it. A country with both e-invoicing and e-reporting needs
  `service`; without it the API answers 409 (`HttpException`, code `service_required`).
- `eReporting.listEnrollments(page, perPage, { country, service })` filters by country and service.
- `VatResource.pendingViesConfirmation` (`boolean`, default `false`, also in `toArray()` as
  `pending_vies_confirmation`): `true` when FinanzOnline and VIES were unavailable and a French
  VAT number was checked against the DGFiP list of active intra-EU VAT numbers. `providerValid`
  then carries the DGFiP verdict (listed = `true`). VIES is asked again automatically; once it
  answers, the next result has `pendingViesConfirmation = false`.

## [1.14.0] - not published on its own

These changes ship with 1.15.0.

**Requires API version 1.135.0** — do not release before that API version is live.

### Added

- **Register facts for a VAT check:** `vat.registerFacts(uuid, { fetch, refresh })` →
  `GET /v1/vat/history/{uuid}/register-facts` as `VatRegisterFacts` — what the official commercial register says about
  a checked company (France: BODACC by SIREN, Spain: BORME): struck off, merged, sold, insolvency proceedings, newly
  registered, renamed, moved, with `note` and the `announcements` timeline. Without options only a cached result is
  returned (`not_checked` when there is none); `refresh: true` retries after a register `error` and implies `fetch`.
  Status as `RegisterFactsStatus` (`found`, `empty`, `error`, `not_checked`, `unavailable`; unknown values map to
  `unknown`).
- **Smart Enrichment results:** `SmartEnrichmentResource.registerFacts` (`RegisterFacts`) and `registerNote`
  (`RegisterNote`: `event`, `meaning`, `action`, `warning`, `severity`, `params`, `source`, `text.en` / `text.de`), also
  in `toArray()`. `registerNoteText(note, locale)` picks the text with English fallback; `toRegisterFacts()` /
  `toRegisterNote()` parse raw payloads.
- **CSV export:** `smartEnrichment.export({ locale: 'en' | 'de' })` sets the language of the new `registerNote` column
  (next to `registerSourceUrl`); an unknown locale is refused before the request.

## [1.13.0] - 2026-11-13

### Added

- **Germany, XRechnung seller contact:** `createGermanyEnrollment()` takes `contactPerson` and `phone`. They are the
  seller contact printed on every XRechnung (BT-41/42), which is always used for public buyers. **The API now requires
  both for Germany** and answers 422 without them.
- **Germany, SEPA by default:** an optional `iban` (+ `bic`). German invoices without their own payment method then go
  out as SEPA credit transfer (58) to that account. Without it, an XRechnung needs `paymentMethod` on each invoice.
- **Payment means by name:** `paymentMethod` on `createTransaction()` / `updateTransaction()` takes
  `ComplianceInvoicePaymentMeans` (`PaymentMeans.SEPA_CREDIT_TRANSFER`, `CREDIT_TRANSFER`, `SEPA_DIRECT_DEBIT`,
  `DIRECT_DEBIT`, `CREDIT_CARD`, `DEBIT_CARD`, `ONLINE_PAYMENT`, `CASH`, `CHEQUE`, `OTHER`;
  `COMPLIANCE_PAYMENT_MEANS`). `ONLINE_PAYMENT` (PayPal, Klarna, …) and `OTHER` need `paymentMethodText`. Numeric
  provider ids still work. Unknown values are refused before the request.
- **Already paid:** `paidAmount` for orders paid at checkout. The e-invoice shows it as prepaid and nothing as due.

## [1.12.0] - 2026-11-13

### Added

- **France enrollment, VAT regime:** `createEnrollment()` takes `vatRegime` (`ComplianceVatRegime`,
  `COMPLIANCE_VAT_REGIMES`: `reel_normal_mensuel`, `reel_normal_trimestriel`, `simplifie`, `franchise_en_base`).
  The API now requires it for France and answers 422 without it. Most foreign companies with a French VAT number file
  monthly: `reel_normal_mensuel`.
- **France enrollment, switching platform:** `migrationCode` for a company already registered with another approved
  platform (PA). Pass the one-time code that platform issued; it is used once and never returned.

## [1.11.0] - 2026-11-12

### Added

- **Germany e-invoicing (ZUGFeRD / XRechnung):** `eReporting.createGermanyEnrollment(input)` (or
  `createEnrollment({ country: 'DE', ... })`, type `CreateGermanyEnrollmentInput`) with `vatNumber` (DE + 9 digits,
  checked before the request), `companyName`, `address`, `city`, `postalcode` and `email`.
- **Peppol e-invoicing for BE, NL, AT, IE, DK, SE, FI, EE and GB:** `createEnrollment({ country: 'BE', ... })`
  (type `CreatePeppolEnrollmentInput`, `PeppolEInvoicingCountry`) with `vatNumber` (country prefix), `peppolId`
  (`"scheme:value"` or the bare value under the country's usual scheme) and the optional `reception`.
  `PEPPOL_PARTICIPANT_SCHEMES` lists the usual scheme per country.
- **Transaction fields for Germany:** `eInvoiceFormat` (`'zugferd'` default | `'xrechnung'`,
  `ComplianceEInvoiceFormat`) and `delivery` (`'email'` default | `'download'`, `ComplianceInvoiceDelivery`) on
  `createTransaction()`, `updateTransaction()` and `createCreditNote()`; unknown values are refused before the request.
  For the Peppol countries the buyer's Peppol id goes into the existing `counterpartyRegisterId`.

### Fixed

- **Login and token refresh** called `/v1/auth/login` and `/v1/auth/refresh`, which do not exist (404 on sandbox and
  production); they now call `/v1/login` and `/v1/refresh` like the API and the PHP SDK.
- **VAT endpoints aligned with the API:** `validateMultiple()` → `POST /vat/validate-multiple`, `validateSchema()` →
  `POST /vat/validate-schema`, `state()` → `POST /vat/state` (`vat_uid` in the body), `history()` → `POST /vat/history`,
  `search()` → `POST /vat/search` (`search`, `perPage` in the body), `certificate()` → `POST /vat/certificate`
  (`uuid`, `lang` in the body), `downloadBulkExport()` → `GET /vat/certificates/download/{exportId}`. Checked end to
  end against a running backend.

## [1.10.0] - 2026-11-03

### Added

- `ComplianceTax.rate()`, `zeroRated()`, `exempt()` and `reverseCharge()` build line taxes with the right category.
- `calculateInvoiceTotals(lines, { expectedTotal })` checks your own total against the lines and reports `roundingDifference`.

### Changed

- `createTransaction()` refuses impossible input before the request: an unknown tax category, a category `E` tax
  without its exemption code (`comment`), a percent outside 0–100, a currency or country code that is not letters
  (currency, counterparty country and tax categories are upper-cased), a due date before the invoice date, a credit
  note without `amendedNumber` (or `amendedNumber` without `isCreditNote`), a credit note reusing the number it corrects
  and a corrected invoice dated after the credit note.

### Added

- **`eReporting.createCreditNote(original, input)`** — credit an invoice you sent through Taxora. Buyer, lines, amounts,
  currency and the reference to the corrected invoice (number and date) are taken from `original`; partial credits pass
  `invoiceLines`, `subtotal`, `taxAmount` and `total` together. Refused up front for invoices that were never sent
  (`not_required`) and for credit notes.
- **`eReporting.decideDelivery(country, id, scheme?)`** — `peppolLookup()` turned into an action
  (`ComplianceDeliveryAction`: `einvoice`, `einvoice_pending`, `regular_invoice`) for a shop checkout.
- **`calculateInvoiceTotals(lines)`** — subtotal, VAT and total of invoice lines, rounded the way the e-invoice is built,
  so the header amounts of `createTransaction()` always match the lines.
- **`ComplianceTaxCategory`** (`S`, `AA`, `AAA`, `K`, `G`, `AE`, `E`, `Z`) and `parseComplianceTaxCategory()`.
- **`billing.getEInvoicingQuota(months?)`** — `GET /billing/einvoicing-quota` as `EInvoicingQuota` (documents included,
  used, still free and what is due per month); `null` without e-invoicing.

## [1.9.0] — 2026-10-27

### Added

- **`ComplianceCoverageCountry.support`** — `'yes' | 'cross_border_only' | 'coming_soon'` from
  `GET /compliance/offerings`: whether a country is fully served, reached only for invoices across the border, or not
  live yet (can still be requested). Defaults to `'yes'` for older API versions.
- **`eReporting.getNotificationSettings()` / `eReporting.updateNotificationSettings(input)`** —
  `GET` / `PUT /compliance/notification-settings`: the company's opt-in compliance emails as
  `ComplianceNotificationSettings` (`{ recipients, language, notOnPeppol, digest, digestSentAt }`). `notOnPeppol` =
  hourly email listing invoices held back because the buyer is not on Peppol; `digest` = `'off' | 'daily' | 'weekly'`
  summary. Updates send only the provided fields (`UpdateComplianceNotificationSettingsInput`, at least one; max 5
  recipients, validated before the request); 422 when an email is switched on without recipients, 403 `admin_only` /
  `read_only_role` for non-admins.
- **`eReporting.exportTransactionsCsv(filters)`** — `GET /compliance/transactions/export.csv`: all transactions
  matching the `listTransactions()` filters (without pagination, type `ComplianceTransactionExportFilters`) as a
  semicolon-separated CSV for bookkeeping, incl. internal reference, delivery state, buyer rejection and ECB EUR
  columns (max 50,000 rows). Returned verbatim as a string.
- **`ComplianceTransaction.eurEquivalent`** (`{ subtotal, taxAmount, total, rate, rateDate, source: 'ECB' }`): the
  amounts of a non-EUR invoice in EUR at the ECB reference rate of the invoice date; null for EUR invoices or when no
  rate is known.
- **E-invoicing status signals:** `compliance.transaction.state_changed` now fires for every real change (Taxora's
  own state and the provider's delivery state: accepted, refused, paid, …; never twice, never for `sending`).
  `ComplianceTransactionWebhookObject` gained the optional `internal_reference`, `previous_state`,
  `previous_provider_state`, `buyer_rejected`, `rejection_reason`, `submission_error` and `delivery_check`, plus the
  helper **`isTransactionBuyerRejected(object)`**.
- **`ComplianceTransaction.buyerRejected` / `.rejectionReason`** and the **`providerState`** filter on
  `listTransactions()` (e.g. `'refused'` = rejected by the buyer).
- **`eReporting.getTransactionPdf(id)`** downloads the invoice as a readable PDF (the attached seller PDF or the
  provider's rendering of the e-invoice) as `{ content, contentType, filename }`; 409 while no PDF is available.
  **`ComplianceTransaction.pdfUrl`** is set once a PDF is available.
- **Internal reference:** `internalReference` on `createTransaction()` and `updateTransaction()` (max 100 chars;
  an empty string clears it on update) and `ComplianceTransaction.internalReference`. Your own reference (order
  number, ERP id) for searching — never sent to the buyer or the tax authority. Also an optional CSV import column
  `internal_reference`.
- **`listTransactions()` filters `search`** (contains-match over invoice number, internal reference and buyer name)
  **and `internalReference`** (exact match), both max 100 chars.
- **`eReporting.getTransactionDocument(id)`** downloads the legal e-invoice of a sent transaction
  (`{ content: Uint8Array, contentType, filename }`); 409 while it is not available yet.
- **Invoice PDF attachment:** `invoicePdf` / `invoicePdfFilename` on `createTransaction()` and `updateTransaction()`
  (e-invoicing only). Bytes (`Buffer` / `Uint8Array` / `ArrayBuffer`) are checked (PDF, max 10 MB) and base64-encoded;
  strings are sent as-is (already base64).
- **`ComplianceTransaction.documentUrl`, `.deliveryCheck` and `.invoicePdf`** (`{ filename, size, attached }`).
- **`ComplianceTransactionState.NOT_REQUIRED`** (`not_required`): the buyer cannot receive e-invoices, so nothing was
  sent or billed.
- **`eReporting.exportRevenueTaxRatesCsv(filters)`**: net and VAT per month and tax rate as CSV (BOM preserved).
- **Self-service plans:** `eReporting.getOfferings()` (`ComplianceOfferings`), `createCheckout(country, plan)`,
  `confirmCheckout(sessionId)` and `createBillingPortalSession()`.
- **`client.billing`** (`BillingEndpoint`): `listUsageSummaries(page, perPage)` (`UsageSummaryPage`) and
  `getUsageSummaries(period)` (`UsageSummary[]` with events).
- **Per-country filters:** `complianceEnrollmentId` on `getRevenueStatistics()` and `exportRevenueTaxRatesCsv()`;
  `country` as 4th argument of `listTaxReports(page, perPage, state, country)`.
- README: compliance write requests by a read-only user return 403 with code `read_only_role` (HttpException).
- README: compliance webhook events (`compliance.transaction.state_changed`, `compliance.ledger.state_changed`) listed
  with their payloads.

### Fixed

- **`ComplianceOfferingPlan.requires`** is now typed `{ country: string; service: string } | null` and parsed from the
  object the API sends (e.g. `{ country: 'FR', service: 'e_reporting' }`). It was typed `unknown[] | null` and always
  came back `null`. Public type change.
- `createTransaction()` / `updateTransaction()` reject `invoicePdfFilename` without `invoicePdf`
  (`invoicePdfFilename requires invoicePdf.`), like the PHP SDK.
- README: `admin_only` (403) listed with the compliance error codes; the webhook example no longer mentions a
  `not_required` state event (it is never sent).

## [1.8.0] — 2026-10-25

### Added

- **`smartEnrichment.recheck(jobId, { rows?, dryRun? })`** searches again for rows without a usable answer
  (`not_found`, or a number registered to another company). Every recheck counts as a check like a new lookup (Deep
  Verify ×2), found or not; max 3 per row, 7 days apart; `no_vat_exists` and found rows are never rechecked.
  `dryRun` reports rows, skipped rows and cost without starting anything. Returns `SmartEnrichmentRecheck`
  (`rows`, `checks`, `skipped`, `dryRun`).
- **`SmartEnrichmentJob.recheck`** (`SmartEnrichmentRecheckState`: `eligible`, `runs`, `maxPerRow`, `cooldownDays`,
  `isActive()`) and **`recheckCount` / `lastRecheckedAt`** on each result.

### Changed

- Bundled OpenAPI specs (`resources/`) refreshed from the current API.

## [1.7.1] — 2026-10-24

### Fixed

- **`smartEnrichment.export()` keeps the CSV's UTF-8 BOM.** `Response.text()` silently dropped it, so Excel opened a
  saved export as ANSI and garbled umlauts. The body is now returned byte-for-byte, as documented.

## [1.7.0] — 2026-10-24

### Added

- **Smart Enrichment: `taxNumberType`, `taxNumberLabel`, `taxNumberSource`** next to `taxNumber`. `taxNumber` is now
  the company's local tax / business number: on `found` it is read off the confirmed VAT ID where that country's
  VAT ID contains it (`taxNumberSource` = `'vat_id'`: FR SIREN, IT Partita IVA, ES NIF, PL NIP, BE enterprise
  number, DK CVR, PT, RO, CZ IČO, SK DIČ, SE/NO orgnr, FI Y-tunnus, SI, HR OIB, BG EIK, GR AFM), otherwise a
  domestic number the company published (`'company_website'`, e.g. a DE/AT Steuernummer — not a VAT ID).
  `taxNumberType` is the code (`pl_nip`, `fr_siren`, `de_steuernummer` …), `taxNumberLabel` its national name.
  New type `SmartEnrichmentTaxNumberSource`.
- **Local tax numbers report** on `client.vat`: `localTaxNumbersCsv()` (raw CSV, UTF-8 with BOM),
  `localTaxNumbers()` (parsed `LocalTaxNumberRow[]` — BOM dropped, the Excel TAB guard before digit-only tax numbers
  trimmed, empty cells `null`) and `localTaxNumbersSummary()` (`{ companies, withTaxNumber }`). Filters: `dateFrom`,
  `dateTo`, `countries`, `onlyWithTaxNumber`. `parseLocalTaxNumbersCsv()` parses a saved file.

### Changed

- Bundled OpenAPI specs (`resources/`) refreshed from the current API.

## [1.6.0] — 2026-10-22

### Added

- **Smart Enrichment: `taxNumber`** — a domestic tax number (e.g. a German Steuernummer) a company's page shows
  instead of a VAT ID. It is not a VAT ID; the lookup stays `not_found`.
- **Smart Enrichment: the official VAT check behind a found number** — `vatValid`, `aiScore`, `nameMatch`
  (`'ok' | 'mismatch'`, plus `nameMismatch()`), `officialName` and `officialAddress`
  (`SmartEnrichmentOfficialAddress`). Lets you write the register's name and address back into your records.

### Changed

- Bundled OpenAPI specs (`resources/`) refreshed from the current API.

## [1.5.0] — 2026-10-22

### Added

- **Smart Enrichment: `sourceUrl` and `registeredOwner`** on `SmartEnrichmentResource`. `sourceUrl` is the page
  the VAT number was read from (usually the company's Impressum; only http(s) addresses are accepted).
  `registeredOwner` names the person the tax authority has the VAT ID under when that is not the trading name —
  typical for a German sole proprietorship (e.K.). `sourceUrls` lists every page the number was read from,
  `sourceUrl` first (each research pass that found the same number contributes its page).

### Changed

- Bundled OpenAPI specs (`resources/`) refreshed from the current API.

## [1.4.0] — 2026-10-21

### Added

- **Smart Enrichment: rejected VAT candidates.** `SmartEnrichmentResource.rejectedCandidates` lists VAT numbers
  a `not_found` lookup DID find but the official check threw out, each with a `reason`
  (`SmartEnrichmentRejectionReason`: `vat_invalid`, `name_mismatch`, `unbound`, `unverified`, `rejected`;
  unknown values map to `unknown`). Lets you tell "found one, it is invalid" apart from "found nothing".
  Plus `hasRejectedCandidates()`, `toSmartEnrichmentRejectionReason()` and
  `describeSmartEnrichmentRejectionReason()`.

### Changed

- Bundled OpenAPI specs (`resources/`) refreshed from the current API.

## [1.3.0] — 2026-10-13

### Added

- **Webhook signature verification** for Taxora's opt-in HMAC-signed webhooks (`Taxora-Signature: t=…,v1=…`):
  - `verifyWebhookSignature(rawBody, header, secret, { tolerance })` — constant-time comparison, timestamp
    tolerance against replays (default 300 s), accepts several `v1` entries (rotation) and several secrets.
  - `constructWebhookEvent(rawBody, header, secret, options)` — verifies, then returns a typed
    `TaxoraWebhookEvent` (discriminated union on `event`).
  - `generateWebhookSignatureHeader()` for testing your own handlers, plus `parseWebhookSignatureHeader()` and
    `computeWebhookSignature()`.
  - `WebhookSignatureVerificationError` with a machine-readable `reason`.
  - Event types: `vat.validated`, `vat.state_changed`, `compliance.ledger.state_changed`,
    `compliance.transaction.state_changed`, `enrichment.completed`, `enrichment.updated`, `webhook.test`.

## [1.2.0]

- Per-country compliance services incl. Norway e-invoicing (EHF / Peppol). See the GitHub release notes.
