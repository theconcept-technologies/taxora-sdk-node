import { ComplianceDeliveryDecision } from '../dto/ComplianceDeliveryDecision.js';
import { ComplianceEnrollment } from '../dto/ComplianceEnrollment.js';
import { ComplianceOfferings } from '../dto/ComplianceOfferings.js';
import { ComplianceEnrollmentPage } from '../dto/ComplianceEnrollmentPage.js';
import { ComplianceTaxReport } from '../dto/ComplianceTaxReport.js';
import { ComplianceTaxReportPage } from '../dto/ComplianceTaxReportPage.js';
import { ComplianceTransaction, type ComplianceTransactionDiscount } from '../dto/ComplianceTransaction.js';
import { ComplianceTransactionPage } from '../dto/ComplianceTransactionPage.js';
import { ImportResult } from '../dto/ImportResult.js';
import { PeppolLookupResult } from '../dto/PeppolLookupResult.js';
import { RegistryCompany } from '../dto/RegistryCompany.js';
import { RevenueStatistics } from '../dto/RevenueStatistics.js';
import { SireneLookupResult } from '../dto/SireneLookupResult.js';
import { VatRates } from '../dto/VatRates.js';
import { ComplianceDocumentType } from '../enums/ComplianceDocumentType.js';
import { type ComplianceService } from '../enums/ComplianceService.js';
import { type ComplianceTaxReportState } from '../enums/ComplianceTaxReportState.js';
import { ComplianceTransactionState } from '../enums/ComplianceTransactionState.js';
import { type ComplianceTransactionType } from '../enums/ComplianceTransactionType.js';
import { type Language } from '../enums/Language.js';
import { HttpException } from '../exceptions/HttpException.js';
import { describeApiError } from '../exceptions/apiErrorMessage.js';
import { TaxoraException } from '../exceptions/TaxoraException.js';
import { ValidationException } from '../exceptions/ValidationException.js';
import { type HttpClientInterface } from '../http/HttpClientInterface.js';
import { RetryPolicy } from '../http/RetryPolicy.js';
import { withResponseRetries } from '../http/withRetries.js';
import { type TokenStorageInterface } from '../http/TokenStorageInterface.js';
import { NorwegianOrgNumber } from '../support/NorwegianOrgNumber.js';
import {
  COMPLIANCE_TAX_CATEGORY_CODES,
  type ComplianceTaxCategory,
  parseComplianceTaxCategory,
} from '../enums/ComplianceTaxCategory.js';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const NAF_CODE_REGEX = /^\d{2}$/;
const COUNTRY_REGEX = /^[A-Za-z]{2}$/;
const PEPPOL_SCHEME_REGEX = /^\d{4}$/;
/** Server-side limit for an attached invoice PDF. */
const INVOICE_PDF_MAX_BYTES = 10 * 1024 * 1024;
const INVOICE_PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"

/** Time-series bucket size accepted by the revenue statistics endpoint. */
export type EReportingInterval = 'day' | 'week' | 'month';

/** Enterprise size categories accepted by the DGFiP enrollment. */
export type ComplianceEnterpriseSize = 'micro' | 'pme' | 'eti' | 'ge';

/** Type of operations the enrolled company performs. */
export type ComplianceTypeOperation = 'services' | 'goods' | 'mixed';

/**
 * French VAT regime (régime d'imposition TVA). It sets how often e-reporting data goes to the tax office:
 * - `reel_normal_mensuel`: monthly VAT return (CA3) — almost every foreign company with a French VAT number
 * - `reel_normal_trimestriel`: quarterly CA3 (only with less than €4,000 VAT a year)
 * - `simplifie`: yearly return (CA12); abolished on 2027-01-01
 * - `franchise_en_base`: small business, no French VAT charged
 */
export type ComplianceVatRegime = 'reel_normal_mensuel' | 'reel_normal_trimestriel' | 'simplifie' | 'franchise_en_base';

/** Every accepted {@link ComplianceVatRegime}. */
export const COMPLIANCE_VAT_REGIMES: readonly ComplianceVatRegime[] = [
  'reel_normal_mensuel',
  'reel_normal_trimestriel',
  'simplifie',
  'franchise_en_base',
];

/** Services accepted on the request side (the tolerant `unknown` is response-only). */
export type ComplianceRequestService = Exclude<ComplianceService, 'unknown'>;

/** Transaction types accepted on the request side (the tolerant `unknown` is response-only). */
export type ComplianceTransactionRequestType = Exclude<ComplianceTransactionType, 'unknown'>;

/** Transaction states accepted as filters (the tolerant `unknown` is response-only). */
export type ComplianceTransactionRequestState = Exclude<ComplianceTransactionState, 'unknown'>;

/** Tax report states accepted as filters (the tolerant `unknown` is response-only). */
export type ComplianceTaxReportRequestState = Exclude<ComplianceTaxReportState, 'unknown'>;

/**
 * Germany only: the e-invoice format. `zugferd` (default) = Factur-X/ZUGFeRD EN 16931
 * (PDF/A-3 with embedded XML); `xrechnung` = XRechnung 3.0 (UBL). A Leitweg-ID in
 * `buyerReference` (public buyer) always makes it XRechnung over Peppol.
 */
export type ComplianceEInvoiceFormat = 'zugferd' | 'xrechnung';

/**
 * Germany only: how the e-invoice reaches the buyer. `email` (default) mails it to
 * `counterpartyEmail`; `download` sends no mail to the buyer — fetch the file with
 * getTransactionDocument() and pass it on yourself.
 */
export type ComplianceInvoiceDelivery = 'email' | 'download';

/**
 * How an invoice is (or was) paid — the `paymentMethod` transaction field; it becomes the payment means code (EN 16931
 * BT-81, UNTDID 4461) in the e-invoice. See {@link PaymentMeans} for what each value covers.
 *
 * Rule of thumb for shops: paid at checkout through a payment provider (PayPal, Klarna, Stripe, Adyen, Mollie, Apple
 * Pay, …) → `online_payment` with the provider's name in `paymentMethodText`, plus `paidAmount`.
 */
export type ComplianceInvoicePaymentMeans =
  | 'sepa_credit_transfer'
  | 'credit_transfer'
  | 'sepa_direct_debit'
  | 'direct_debit'
  | 'credit_card'
  | 'debit_card'
  | 'online_payment'
  | 'cash'
  | 'cheque'
  | 'other';

/**
 * A payment service by name, as Stripe and Adyen spell it: `'klarna'`, `'paypal'`, `'vipps'`, `'apple_pay'`, `'ideal'`,
 * `'card'` … The API knows the list, turns the name into `online_payment` with the service's name as text (so no
 * `paymentMethodText` is needed) and answers an unknown name with a 422.
 */
export type CompliancePaymentServiceName = string & {};

/** Named constants for {@link ComplianceInvoicePaymentMeans}, e.g. `PaymentMeans.ONLINE_PAYMENT`. */
export const PaymentMeans = {
  /** Bank transfer in EUR to your IBAN ("Überweisung"). Germany: default when an IBAN is stored. Code 58. */
  SEPA_CREDIT_TRANSFER: 'sepa_credit_transfer',
  /** Bank transfer outside SEPA, e.g. a domestic NOK transfer in Norway. Code 30. */
  CREDIT_TRANSFER: 'credit_transfer',
  /** SEPA direct debit under a mandate ("Lastschrift", "Bankeinzug"). Code 59. */
  SEPA_DIRECT_DEBIT: 'sepa_direct_debit',
  /** Direct debit outside SEPA, e.g. Norwegian AvtaleGiro. Code 49. */
  DIRECT_DEBIT: 'direct_debit',
  /**
   * Credit card charged directly (Visa, Mastercard, Amex), e.g. at a card terminal; name the scheme in
   * `paymentMethodText`. Code 54. Refused for a German XRechnung (card details required) — use `ONLINE_PAYMENT`.
   */
  CREDIT_CARD: 'credit_card',
  /** Debit / bank card (girocard, Maestro, V Pay, BankAxept). Code 48. Refused for a German XRechnung. */
  DEBIT_CARD: 'debit_card',
  /**
   * Paid through an online payment service or checkout provider: PayPal, Klarna (pay now / later / instalments),
   * Stripe, Adyen, Mollie, Apple Pay, Google Pay, Amazon Pay, Vipps / MobilePay, Twint, iDEAL, Sofort, giropay,
   * Trustly — also a card payment made at checkout through such a provider. Needs `paymentMethodText` with the
   * provider's name ("PayPal", "Klarna", "Kreditkarte via Stripe"). Code ZZZ.
   */
  ONLINE_PAYMENT: 'online_payment',
  /** Cash, e.g. cash on delivery ("Nachnahme") or at a shop counter. Code 10. */
  CASH: 'cash',
  /** Cheque. Code 20. */
  CHEQUE: 'cheque',
  /**
   * Anything else: gift card or voucher, store credit, set-off against a credit note ("Verrechnung"). Needs
   * `paymentMethodText`. Code ZZZ.
   */
  OTHER: 'other',
} as const satisfies Record<string, ComplianceInvoicePaymentMeans>;

/** Every accepted {@link ComplianceInvoicePaymentMeans}. */
export const COMPLIANCE_PAYMENT_MEANS: readonly ComplianceInvoicePaymentMeans[] = Object.values(PaymentMeans);

/** Countries served over plain Peppol BIS 3.0 (besides Norway, which has its own input). */
export type PeppolEInvoicingCountry = 'BE' | 'NL' | 'AT' | 'IE' | 'DK' | 'SE' | 'FI' | 'EE' | 'GB';

/**
 * The usual Peppol participant scheme per country: a bare Peppol id (without
 * "scheme:") is read under this scheme, e.g. "0123456789" in BE = "0208:0123456789".
 */
export const PEPPOL_PARTICIPANT_SCHEMES: Readonly<Record<PeppolEInvoicingCountry, string>> = {
  BE: '0208',
  NL: '0106',
  AT: '9914',
  IE: '9935',
  DK: '0184',
  SE: '0007',
  FI: '0216',
  EE: '0191',
  GB: '9932',
};

const PEPPOL_EINVOICING_COUNTRIES = Object.keys(PEPPOL_PARTICIPANT_SCHEMES) as PeppolEInvoicingCountry[];
const E_INVOICE_FORMATS: readonly ComplianceEInvoiceFormat[] = ['zugferd', 'xrechnung'];
const INVOICE_DELIVERIES: readonly ComplianceInvoiceDelivery[] = ['email', 'download'];

const INTERVALS: readonly EReportingInterval[] = ['day', 'week', 'month'];
const SERVICES: readonly ComplianceRequestService[] = ['e_reporting', 'e_invoicing'];
const ENTERPRISE_SIZES: readonly ComplianceEnterpriseSize[] = ['micro', 'pme', 'eti', 'ge'];
const TYPE_OPERATIONS: readonly ComplianceTypeOperation[] = ['services', 'goods', 'mixed'];
const NOTIFICATION_LANGUAGES: readonly Language[] = ['de', 'en'];
const NOTIFICATION_DIGESTS: readonly ComplianceNotificationDigest[] = ['off', 'daily', 'weekly'];
/** Server limit for notification-settings recipients. */
const NOTIFICATION_MAX_RECIPIENTS = 5;
const TRANSACTION_TYPES: readonly ComplianceTransactionRequestType[] = [
  'b2c_outbound',
  'b2b_domestic_outbound',
  'b2b_domestic_inbound',
  'crossborder_outbound',
  'crossborder_inbound',
];

export interface RevenueStatisticsFilters {
  dateFrom?: Date | string;
  dateTo?: Date | string;
  /** Time-series bucket size. Defaults to "month" server-side. */
  interval?: EReportingInterval;
  transactionType?: ComplianceTransactionRequestType;
  state?: ComplianceTransactionRequestState;
  /** Only this enrollment's transactions — one country's figures (e.g. France or Norway). */
  complianceEnrollmentId?: number;
}

/** Filters for exportRevenueTaxRatesCsv() — the revenue statistics filters without `interval`. */
export type RevenueTaxRatesCsvFilters = Omit<RevenueStatisticsFilters, 'interval'>;

/** A transaction download: the legal e-invoice document (getTransactionDocument()) or the invoice PDF (getTransactionPdf()). */
export interface ComplianceTransactionDocument {
  /** Raw bytes as delivered by the network (e.g. the EHF/UBL XML). */
  content: Uint8Array;
  /** Content-Type header of the download, e.g. "application/xml". */
  contentType: string;
  /** Filename from Content-Disposition; null when the header is missing. */
  filename: string | null;
}

/** createCheckout() result: open `url` in the browser to pay via Stripe Checkout. */
export interface ComplianceCheckoutSession {
  id: string;
  url: string;
}

/** Digest email schedule: daily at 08:00 for the day before, weekly on Mondays for the last 7 days. */
export type ComplianceNotificationDigest = 'off' | 'daily' | 'weekly';

/** getNotificationSettings() / updateNotificationSettings() result: the company's opt-in compliance emails. */
export interface ComplianceNotificationSettings {
  /** Up to 5 email addresses (lower-cased by the server). */
  recipients: string[];
  /** Language of the emails. */
  language: Language;
  /** Email (at most hourly) listing new invoices held back because the buyer is not on Peppol. */
  notOnPeppol: boolean;
  digest: ComplianceNotificationDigest;
  /** ISO 8601 timestamp of the last digest sent; null when none was sent yet. */
  digestSentAt: string | null;
}

/** updateNotificationSettings() input: only the provided fields change (at least one is required). */
/** updateEnrollmentSettings() input (e-invoicing enrollments). */
export interface UpdateComplianceEnrollmentSettingsInput {
  /**
   * When your total differs from lines + VAT by up to ±0.99 and you send no roundingAmount, Taxora adds the difference
   * as the rounding amount (BT-114) on the e-invoice; the VAT stays as it is.
   */
  roundingAutoBalance?: boolean;
  /**
   * The contact on your invoices (UBL cac:Contact), for enrollments that show `invoiceContact` (Norway). Only the
   * fields you give change; `null` removes phone or contactPerson, the email can only be replaced. Applies to
   * invoices sent from then on.
   */
  invoiceContact?: ComplianceInvoiceContactInput;
}

export interface ComplianceInvoiceContactInput {
  email?: string;
  phone?: string | null;
  contactPerson?: string | null;
}

export interface UpdateComplianceNotificationSettingsInput {
  /** Replaces the whole list (max 5 addresses); `[]` clears it. */
  recipients?: string[];
  language?: Language;
  notOnPeppol?: boolean;
  digest?: ComplianceNotificationDigest;
}

/** confirmCheckout() result: the plan state after the checkout. */
export interface ComplianceCheckoutConfirmation {
  active: boolean;
  country: string | null;
  service: string | null;
  plan: string | null;
  status: string | null;
}

/**
 * The seller's own invoice PDF: raw bytes (Uint8Array — a Node Buffer works —
 * or ArrayBuffer), base64-encoded by the SDK; or a string that is already
 * base64 (a `data:application/pdf;base64,` prefix is accepted).
 */
export type ComplianceInvoicePdfInput = Uint8Array | ArrayBuffer | string;

/**
 * E-invoicing only: attach your own invoice PDF as the e-invoice's visual
 * representation (max 10 MB). The structured e-invoice stays the legal
 * document. Rejected with 422 when the country is not booked as e-invoicing.
 */
export interface ComplianceInvoicePdfFields {
  invoicePdf?: ComplianceInvoicePdfInput;
  /** Filename for the PDF (max 120 chars); defaults server-side to the invoice number. */
  invoicePdfFilename?: string;
}

/**
 * France (DGFiP e-reporting) enrollment — the original createEnrollment() input.
 * For Norway use {@link CreateNorwayEnrollmentInput} (or createNorwayEnrollment()).
 */
export interface CreateComplianceEnrollmentInput {
  /** Reporting country (2-char ISO 3166-1 alpha-2). Defaults server-side (FR). "NO" selects the Norway input. */
  country?: string;
  /** Service to book. Defaults server-side to the country's default service (FR: "e_reporting"). */
  service?: ComplianceRequestService;
  /** Compliance regime, e.g. "dgfip_flux10". Defaults server-side. */
  regime?: string;
  /** 14-digit SIRET. Required unless `siren` is set. */
  siret?: string;
  /** 9-digit SIREN. Required unless `siret` is set. */
  siren?: string;
  vatNumber?: string;
  companyName?: string;
  address?: string;
  city?: string;
  postalcode?: string;
  province?: string;
  /** Notification email for the provider account. */
  email: string;
  /** 2-digit NAF division, e.g. "47". */
  nafCode: string;
  enterpriseSize: ComplianceEnterpriseSize;
  typeOperation: ComplianceTypeOperation;
  /**
   * The company's French VAT regime. The API requires it (422 without); it is optional in the type only so
   * existing code keeps compiling. Most foreign companies with a French VAT number: `reel_normal_mensuel`.
   */
  vatRegime?: ComplianceVatRegime;
  /** First date transactions are reported for (Date or strict YYYY-MM-DD). */
  reportingStartDate: Date | string;
  /** When false, only the provider account is created — the DGFiP regime is NOT activated. Defaults to true server-side. */
  autoActivate?: boolean;
  /**
   * Only when the company is already registered with another approved platform (PA): the one-time migration
   * code that platform issued. Used once at activation and never returned by the API.
   */
  migrationCode?: string;
}

/**
 * Norway e-invoicing (EHF / Peppol BIS 3.0) enrollment: registers the company
 * as a Peppol participant so it can send (and optionally receive) e-invoices.
 * Prefill it from registryLookup('NO', …).
 */
export interface CreateNorwayEnrollmentInput {
  country: 'NO';
  /** Service to book. Defaults server-side to "e_invoicing" (the only service for NO). */
  service?: ComplianceRequestService;
  /** Compliance regime. Defaults server-side ("peppol_bis3"). */
  regime?: string;
  /**
   * 9-digit Norwegian organisation number (mod-11 check digit). Spaces, a "NO"
   * prefix and an "MVA" suffix are accepted and stripped before sending.
   */
  orgNumber: string;
  companyName: string;
  address: string;
  city: string;
  postalcode: string;
  /** Notification email for the provider account. */
  email: string;
  vatNumber?: string;
  province?: string;
  /** Registered in Merverdiavgiftsregisteret (adds "MVA" to invoices). Defaults to true server-side. */
  vatRegistered?: boolean;
  /** Registered in Foretaksregisteret (adds "Foretaksregisteret" to invoices). Defaults to false server-side. */
  enterpriseRegister?: boolean;
  /** Also register to RECEIVE e-invoices over Peppol. Defaults to false server-side. */
  reception?: boolean;
  /** Country of the legal entity when it differs from NO (2-char ISO 3166-1 alpha-2). */
  legalCountry?: string;
  /** Optional first date transactions are recorded for (Date or strict YYYY-MM-DD). */
  reportingStartDate?: Date | string;
  /** When false, only the provider account is created — the Peppol registration is NOT activated. Defaults to true server-side. */
  autoActivate?: boolean;
}

/** createNorwayEnrollment() input — the Norway input without the fixed `country`. */
export type NorwayEnrollmentInput = Omit<CreateNorwayEnrollmentInput, 'country'>;

/**
 * Germany e-invoicing (ZUGFeRD / XRechnung) enrollment. B2B invoices go to the
 * buyer by email (or are downloaded, see `delivery` on the transaction); public
 * buyers (Leitweg-ID) are reached over Peppol.
 */
export interface CreateGermanyEnrollmentInput {
  country: 'DE';
  /** Service to book. Defaults server-side to "e_invoicing" (the only service for DE). */
  service?: ComplianceRequestService;
  /** Compliance regime. Defaults server-side. */
  regime?: string;
  /** German VAT number: "DE" + 9 digits (spaces are stripped before sending). */
  vatNumber: string;
  companyName: string;
  address: string;
  city: string;
  postalcode: string;
  /** Notification email for the provider account; "download" invoices are mailed here instead of to the buyer. */
  email: string;
  province?: string;
  /** Optional first date transactions are recorded for (Date or strict YYYY-MM-DD). */
  reportingStartDate?: Date | string;
  /** When false, only the provider account is created — the registration is NOT activated. Defaults to true server-side. */
  autoActivate?: boolean;
  /**
   * Seller contact person printed on every XRechnung (BT-41). The API requires it for Germany (422 without); optional
   * in the type only so existing code keeps compiling.
   */
  contactPerson?: string;
  /** Seller contact phone printed on every XRechnung (BT-42). Required by the API, like `contactPerson`. */
  phone?: string;
  /**
   * Optional seller IBAN: German invoices without their own payment method then go out as SEPA credit transfer (58) to
   * this account. Without it, an XRechnung needs a payment method on each invoice.
   */
  iban?: string;
  /** Optional BIC for the IBAN. */
  bic?: string;
}

/** createGermanyEnrollment() input — the Germany input without the fixed `country`. */
export type GermanyEnrollmentInput = Omit<CreateGermanyEnrollmentInput, 'country'>;

/**
 * Peppol BIS 3.0 e-invoicing enrollment for BE, NL, AT, IE, DK, SE, FI, EE or GB:
 * registers the company as a Peppol participant under `peppolId`.
 */
export interface CreatePeppolEnrollmentInput {
  country: PeppolEInvoicingCountry;
  /** Service to book. Defaults server-side to "e_invoicing". */
  service?: ComplianceRequestService;
  /** Compliance regime. Defaults server-side ("peppol_bis3"). */
  regime?: string;
  /** VAT number with the country prefix (GB for the United Kingdom), e.g. "BE0123456789". Spaces are stripped. */
  vatNumber: string;
  /**
   * The company's Peppol id: "scheme:value" (e.g. "0208:0123456789") or just the
   * value under the country's usual scheme ({@link PEPPOL_PARTICIPANT_SCHEMES}). Max 60 chars.
   */
  peppolId: string;
  companyName: string;
  address: string;
  city: string;
  postalcode: string;
  /** Notification email for the provider account. */
  email: string;
  province?: string;
  /** Also register to RECEIVE e-invoices over Peppol. Defaults to false server-side. */
  reception?: boolean;
  /** Optional first date transactions are recorded for (Date or strict YYYY-MM-DD). */
  reportingStartDate?: Date | string;
  /** When false, only the provider account is created — the Peppol registration is NOT activated. Defaults to true server-side. */
  autoActivate?: boolean;
}

/** Every enrollment input createEnrollment() accepts, selected by `country`. */
export type AnyComplianceEnrollmentInput =
  | CreateComplianceEnrollmentInput
  | CreateNorwayEnrollmentInput
  | CreateGermanyEnrollmentInput
  | CreatePeppolEnrollmentInput;

export interface ComplianceInvoiceTaxInput {
  /** Tax designation, e.g. "TVA". */
  name: string;
  /** VAT percentage, e.g. 20 or 5.5. */
  percent: number;
  /** Tax category code (S/AA/AAA/K/G/AE/E/Z, any case) — see getVatRates() for what a country accepts. */
  category: ComplianceTaxCategory | Lowercase<ComplianceTaxCategory>;
  /** VATEX exemption code; required when `category` is "E". */
  comment?: string;
}

/**
 * A discount on one invoice line (e-invoicing): exactly one of `percent` (of quantity × price, above 0 and at most
 * 100) or `amount` (in the invoice currency, at most the line). It goes into the e-invoice as a line allowance, so
 * the buyer sees the discount instead of a negative line. Needs discounts enabled for your account (422 otherwise).
 */
export interface ComplianceLineDiscountInput {
  percent?: number;
  amount?: number;
  /** Shown on the e-invoice (max 255 chars); defaults to "Discount 10 %". */
  reason?: string;
}

/**
 * A discount on the whole invoice (e-invoicing): exactly one of `percent` (of the net of all lines after their own
 * discounts) or `amount`. Without `taxPercent` it is split over the invoice's tax rates in proportion to their net
 * (the rounding cent goes to the largest rate); with `taxPercent` (and `taxCategory` when two categories share the
 * rate) it reduces only that rate. Several discounts apply in the order given. Needs discounts enabled for your
 * account (422 otherwise).
 */
export interface ComplianceInvoiceDiscountInput {
  percent?: number;
  amount?: number;
  /** Shown on the e-invoice (max 255 chars). */
  reason?: string;
  taxPercent?: number;
  /** Tax category code, e.g. "S". */
  taxCategory?: string;
}

export interface ComplianceInvoiceLineInput {
  description: string;
  quantity: number;
  price: number;
  /** UN/ECE unit code, e.g. 9 (each). */
  unit?: number;
  /** At least one tax per line. */
  taxes: ComplianceInvoiceTaxInput[];
  /** E-invoicing: a discount on this line. */
  discount?: ComplianceLineDiscountInput;
}

/**
 * Buyer and document fields interpreted per country. For Norway (EHF / Peppol)
 * `counterpartyRegisterId` (the buyer's organisation number) and
 * `counterpartyName` are required unless `providerContactId` is set, the
 * transaction type must be "b2b_domestic_outbound", and a credit note needs
 * `amendedNumber`. The other Peppol countries (BE, NL, AT, IE, DK, SE, FI, EE,
 * GB) need the buyer's Peppol id in `counterpartyRegisterId` and
 * `counterpartyName`. Germany needs `counterpartyName`, `counterpartyAddress`,
 * `counterpartyCity`, `counterpartyPostalcode` and — unless `delivery` is
 * "download" or `buyerReference` is a Leitweg-ID — `counterpartyEmail`. In
 * Germany and the Peppol countries a reverse-charge (AE) line needs
 * `counterpartyVatNumber`. The SDK does not know the enrollment's country —
 * those rules are enforced server-side (422).
 */
export interface ComplianceTransactionBuyerInput {
  /**
   * Buyer's company register id, max 30 chars. Norway: 9-digit organisation number
   * ("NO…MVA" is accepted). BE/NL/AT/IE/DK/SE/FI/EE/GB: the buyer's Peppol id,
   * "scheme:value" (e.g. "0208:0123456789") or the bare value under the buyer
   * country's usual scheme ({@link PEPPOL_PARTICIPANT_SCHEMES}).
   */
  counterpartyRegisterId?: string;
  counterpartyAddress?: string;
  counterpartyCity?: string;
  counterpartyPostalcode?: string;
  /** Buyer's email address. */
  counterpartyEmail?: string;
  /**
   * Buyer reference (Peppol BuyerReference); max 100 chars. Norway and the Peppol
   * countries default it to the buyer's register / Peppol id. Germany: a Leitweg-ID
   * (public buyer) here makes the invoice XRechnung over Peppol.
   */
  buyerReference?: string;
  /** Germany only: "zugferd" (default) or "xrechnung". Ignored when `buyerReference` is a Leitweg-ID (always XRechnung). */
  eInvoiceFormat?: ComplianceEInvoiceFormat;
  /** Germany only: "email" (default, to `counterpartyEmail`) or "download" (no mail to the buyer; fetch the file yourself). */
  delivery?: ComplianceInvoiceDelivery;
  /** Issue the document as a credit note. */
  isCreditNote?: boolean;
  /** Number of the invoice a credit note corrects (max 50 chars). */
  amendedNumber?: string;
  /** Date of the invoice a credit note corrects (Date or strict YYYY-MM-DD). */
  amendedDate?: Date | string;
  /** Free-text note printed on the invoice (max 1000 chars). */
  extraInfo?: string;
}

export interface CreateComplianceTransactionInput extends ComplianceTransactionBuyerInput, ComplianceInvoicePdfFields {
  complianceEnrollmentId: number;
  transactionType: ComplianceTransactionRequestType;
  invoiceNumber: string;
  /** Invoice date (Date or strict YYYY-MM-DD). */
  invoiceDate: Date | string;
  subtotal: number;
  total: number;
  /** At least one invoice line, each with at least one tax. */
  invoiceLines: ComplianceInvoiceLineInput[];
  dueDate?: Date | string;
  /** 3-char ISO 4217 code. Defaults to EUR server-side. */
  currency?: string;
  taxAmount?: number;
  counterpartyName?: string;
  /** 2-char ISO 3166-1 alpha-2 code. */
  counterpartyCountry?: string;
  counterpartyVatNumber?: string;
  providerContactId?: string;
  /**
   * How the invoice is or was paid (see {@link PaymentMeans}); required for cross-border outbound (France). Germany:
   * defaults to SEPA credit transfer to the IBAN stored on the enrollment. Payment services also work by name
   * (`'klarna'`, `'paypal'`, see {@link CompliancePaymentServiceName}). A raw provider id (number) still works.
   */
  paymentMethod?: ComplianceInvoicePaymentMeans | CompliancePaymentServiceName | number;
  remittanceInformation?: string;
  paymentMethodText?: string;
  paymentTerms?: string;
  /**
   * Amount already paid (e.g. a shop order paid at checkout). The e-invoice shows it as prepaid; the amount due becomes
   * total minus this (0 when fully paid). Cannot exceed the total.
   */
  paidAmount?: number;
  /**
   * Norway only: the VAT in NOK at your own exchange rate (e.g. Norges Bank), for an invoice in another currency
   * (e.g. EUR). Norway requires the VAT in NOK as well; without this field Taxora converts the VAT at the ECB reference
   * rate of the invoice date (or the last rate before it). Ignored for invoices in NOK.
   */
  taxAmountInTaxCurrency?: number;
  /**
   * Your own reference (order number, ERP id), max 100 chars. Stored for your search
   * only — never sent to the buyer or the tax authority.
   */
  internalReference?: string;
  /** When false, the transaction is only recorded — submission is deferred. Defaults to true server-side. */
  submitNow?: boolean;
  /**
   * E-invoicing: discounts on the whole invoice (max 10), applied in this order. The header amounts are after all
   * discounts — `calculateInvoiceTotals(lines, { discounts })` computes them.
   */
  discounts?: ComplianceInvoiceDiscountInput[];
  /**
   * E-invoicing: the rounding amount (EN 16931 BT-114, at most ±0.99 with two decimals) when your invoicing software
   * rounds the amount due, e.g. to whole kroner. `total` is then subtotal + tax + roundingAmount; the VAT stays as it
   * is. `calculateInvoiceTotals(lines, { expectedTotal, tolerance: 0.99 }).roundingDifference` gives it. Needs rounding
   * enabled for your account (otherwise the field is ignored).
   */
  roundingAmount?: number;
}

export interface UpdateComplianceTransactionInput extends ComplianceTransactionBuyerInput, ComplianceInvoicePdfFields {
  transactionType?: ComplianceTransactionRequestType;
  invoiceNumber?: string;
  invoiceDate?: Date | string;
  dueDate?: Date | string;
  /** 3-char ISO 4217 code. */
  currency?: string;
  subtotal?: number;
  taxAmount?: number;
  total?: number;
  counterpartyName?: string;
  /** 2-char ISO 3166-1 alpha-2 code. */
  counterpartyCountry?: string;
  counterpartyVatNumber?: string;
  providerContactId?: string;
  /** When set: at least one invoice line, each with at least one tax. */
  invoiceLines?: ComplianceInvoiceLineInput[];
  /**
   * How the invoice is or was paid (see {@link PaymentMeans}); required for cross-border outbound (France). Germany:
   * defaults to SEPA credit transfer to the IBAN stored on the enrollment. Payment services also work by name
   * (`'klarna'`, `'paypal'`, see {@link CompliancePaymentServiceName}). A raw provider id (number) still works.
   */
  paymentMethod?: ComplianceInvoicePaymentMeans | CompliancePaymentServiceName | number;
  remittanceInformation?: string;
  paymentMethodText?: string;
  paymentTerms?: string;
  /**
   * Amount already paid (e.g. a shop order paid at checkout). The e-invoice shows it as prepaid; the amount due becomes
   * total minus this (0 when fully paid). Cannot exceed the total.
   */
  paidAmount?: number;
  /**
   * Norway only: the VAT in NOK at your own exchange rate (e.g. Norges Bank), for an invoice in another currency
   * (e.g. EUR). Norway requires the VAT in NOK as well; without this field Taxora converts the VAT at the ECB reference
   * rate of the invoice date (or the last rate before it). Ignored for invoices in NOK.
   */
  taxAmountInTaxCurrency?: number;
  /**
   * Your own reference (order number, ERP id), max 100 chars. Stored for your search
   * only — never sent to the buyer or the tax authority. An empty string clears it.
   */
  internalReference?: string;
  /**
   * E-invoicing: replaces the invoice discounts (`[]` removes them). When left out, the stored ones are split again
   * over new lines.
   */
  discounts?: ComplianceInvoiceDiscountInput[];
  /**
   * E-invoicing: replaces the rounding amount (BT-114, at most ±0.99); `0` removes it. When left out, a rounding amount
   * you sent before stays and is checked against the new amounts.
   */
  roundingAmount?: number;
}

/**
 * createCreditNote() input. Without invoiceLines and amounts the whole invoice is
 * credited; for a partial credit pass invoiceLines, subtotal, taxAmount and total together.
 */
export interface CreateCreditNoteInput extends ComplianceInvoicePdfFields {
  /** The credit note's own number (max 50 chars). */
  creditNoteNumber: string;
  /** Defaults to today. */
  invoiceDate?: Date | string;
  /** Partial credit: the credited lines. */
  invoiceLines?: ComplianceInvoiceLineInput[];
  subtotal?: number;
  taxAmount?: number;
  total?: number;
  extraInfo?: string;
  /** Your own reference (order number, RMA id), max 100 chars. */
  internalReference?: string;
  /** Germany only: the credit note's format (not stored on the original, so pass it again if it was "xrechnung"). */
  eInvoiceFormat?: ComplianceEInvoiceFormat;
  /** Germany only: pass "download" again when the original invoice was not mailed to the buyer. */
  delivery?: ComplianceInvoiceDelivery;
  submitNow?: boolean;
}

export interface ComplianceTransactionFilters {
  /** Inclusive lower bound on the invoice date (Date or strict YYYY-MM-DD). */
  dateFrom?: Date | string;
  /** Inclusive upper bound on the invoice date (Date or strict YYYY-MM-DD). */
  dateTo?: Date | string;
  state?: ComplianceTransactionRequestState;
  transactionType?: ComplianceTransactionRequestType;
  /** Only transactions of this enrollment. */
  complianceEnrollmentId?: number;
  /** Only transactions of this country (2-char ISO 3166-1 alpha-2). */
  country?: string;
  /** Contains-match over invoice number, internal reference and buyer name (max 100 chars). */
  search?: string;
  /** Exact match on the internal reference (max 100 chars). */
  internalReference?: string;
  /** Provider delivery state (lowercase letters/underscore, max 30), e.g. `refused` = rejected by the buyer. */
  providerState?: string;
  page?: number;
  /** Page size (1-100, default 25 server-side). */
  perPage?: number;
}

/** Filters for exportTransactionsCsv() — the transaction list filters without pagination. */
export type ComplianceTransactionExportFilters = Omit<ComplianceTransactionFilters, 'page' | 'perPage'>;

export interface EReportingAccessRequestInput {
  name?: string;
  email?: string;
  company?: string;
  phone?: string;
  message?: string;
  /** Locale for the confirmation mail, e.g. "de" or "en". */
  language?: string;
  /** The service being requested. Defaults server-side to "e_reporting". */
  service?: ComplianceRequestService;
  /** The countries the service is requested for (2-char ISO codes), e.g. ["NO"]. */
  countries?: string[];
}

/**
 * E-Reporting / Compliance endpoints (per-country services).
 *
 * - France — e-reporting (DGFiP Flux 10): sireneLookup() to prefill company
 *   data, createEnrollment() to provision the provider account, then
 *   createTransaction() / importTransactions() to record invoices and
 *   listTaxReports() to track their DGFiP lifecycle.
 * - Norway — e-invoicing (EHF / Peppol BIS 3.0): registryLookup('NO', …) to
 *   prefill company/buyer data, createNorwayEnrollment() to register as a Peppol
 *   participant, peppolLookup('NO', …) to check a buyer is reachable, then
 *   createTransaction() to send invoices and credit notes.
 *
 * Each country/service is unlocked (and billed) separately; enrolling for a
 * service the company does not have yields a 403 with code `service_not_active`.
 * Write requests (create/update/delete/submit/import) by a user whose only role
 * is read-only yield a 403 (HttpException) with body code `read_only_role`.
 * All routes except requestEReportingAccess() require compliance access on the
 * account.
 */
export class EReportingEndpoint {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly tokenStorage: TokenStorageInterface,
    private readonly httpClient: HttpClientInterface,
    private readonly retryPolicy: RetryPolicy = new RetryPolicy(),
  ) {}

  // ---------------------------------------------------------------------
  // Enrollments
  // ---------------------------------------------------------------------

  /**
   * Create a compliance enrollment and provision the provider account. By
   * default the country regime is activated right away (France: DGFiP tax
   * report setting; Norway: Peppol registration); pass `autoActivate: false`
   * to only create the account.
   *
   * The input shape depends on `country`: omitted/"FR" takes the France input
   * (unchanged, backwards compatible), "NO" the Norway input, "DE" the Germany
   * input and BE/NL/AT/IE/DK/SE/FI/EE/GB the Peppol input — see also the
   * createNorwayEnrollment() and createGermanyEnrollment() shortcuts.
   *
   * Errors: 403 (HttpException, body code `service_not_active`) when the company
   * lacks the requested service; on provider failure 502 (HttpException) — the
   * enrollment is then persisted in `error_account`/`error_activation` state so
   * provisioning can be retried.
   */
  async createEnrollment(input: AnyComplianceEnrollmentInput): Promise<ComplianceEnrollment> {
    if (this.isNorwayEnrollmentInput(input)) {
      return this.createEnrollmentFromBody(this.buildNorwayEnrollmentBody(input));
    }
    if (this.isGermanyEnrollmentInput(input)) {
      return this.createEnrollmentFromBody(this.buildGermanyEnrollmentBody(input));
    }
    if (this.isPeppolEnrollmentInput(input)) {
      return this.createEnrollmentFromBody(this.buildPeppolEnrollmentBody(input));
    }

    this.validateEnrollmentInput(input);

    const body: Record<string, unknown> = {
      email: input.email,
      naf_code: input.nafCode,
      enterprise_size: input.enterpriseSize,
      type_operation: input.typeOperation,
      reporting_start_date: this.formatDate(input.reportingStartDate),
    };
    if (input.country !== undefined) body['country'] = input.country;
    if (input.service !== undefined) body['service'] = input.service;
    if (input.regime !== undefined) body['regime'] = input.regime;
    if (input.siret !== undefined) body['siret'] = input.siret;
    if (input.siren !== undefined) body['siren'] = input.siren;
    if (input.vatNumber !== undefined) body['vat_number'] = input.vatNumber;
    if (input.companyName !== undefined) body['company_name'] = input.companyName;
    if (input.address !== undefined) body['address'] = input.address;
    if (input.city !== undefined) body['city'] = input.city;
    if (input.postalcode !== undefined) body['postalcode'] = input.postalcode;
    if (input.province !== undefined) body['province'] = input.province;
    if (input.vatRegime !== undefined) body['vat_regime'] = input.vatRegime;
    if (input.autoActivate !== undefined) body['auto_activate'] = input.autoActivate;
    if (input.migrationCode !== undefined) {
      body['migrating'] = true;
      body['migration_code'] = input.migrationCode.trim();
    }

    return this.createEnrollmentFromBody(body);
  }

  /**
   * Enroll the company for Norway e-invoicing (EHF / Peppol BIS 3.0) — shortcut
   * for createEnrollment({ country: 'NO', ... }). The organisation number is
   * checked (mod-11) and normalized to 9 digits before sending.
   */
  async createNorwayEnrollment(input: NorwayEnrollmentInput): Promise<ComplianceEnrollment> {
    return this.createEnrollment({ ...input, country: 'NO' });
  }

  /**
   * Enroll the company for Germany e-invoicing (ZUGFeRD / XRechnung) — shortcut
   * for createEnrollment({ country: 'DE', ... }). The VAT number is checked
   * (DE + 9 digits) before sending.
   */
  async createGermanyEnrollment(input: GermanyEnrollmentInput): Promise<ComplianceEnrollment> {
    return this.createEnrollment({ ...input, country: 'DE' });
  }

  /**
   * Paginated list of the company's enrollments (newest first). `perPage` is capped at 100 server-side.
   * Optionally only one country (ISO 3166-1 alpha-2, e.g. `'NO'`) and/or one service (API 1.231.0).
   */
  async listEnrollments(
    page = 1,
    perPage = 25,
    filters: { country?: string; service?: ComplianceRequestService } = {},
  ): Promise<ComplianceEnrollmentPage> {
    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('per_page', String(perPage));
    if (filters.country !== undefined) {
      params.set('country', this.enrollmentCountry(filters.country));
    }
    if (filters.service !== undefined) {
      params.set('service', this.enrollmentService(filters.service));
    }

    const response = await this.sendRequest('GET', `${this.baseUrl}/compliance/enrollments?${params.toString()}`);
    // Double envelope: { success, data: { data: [...], meta: {...} } } — parseJsonResponse
    // unwraps the outer `data`; fromResponse reads the inner rows + pagination meta.
    return ComplianceEnrollmentPage.fromResponse(await this.parseJsonResponse(response));
  }

  /**
   * The enrollment to send transactions with for one country — pass its `id` as the enrollment id
   * of createTransaction(). Enrollment ids differ between sandbox and live, so look it up in each
   * environment instead of hard-coding it. Prefers a ready enrollment, then the newest.
   *
   * Resolves to `null` when the company has no enrollment for that country in this environment.
   * When the country has both e-invoicing and e-reporting, pass `service`; without it the API
   * answers 409 (an {@link HttpException}, code `service_required`). Needs API 1.231.0.
   */
  async getEnrollmentForCountry(
    country: string,
    service?: ComplianceRequestService,
  ): Promise<ComplianceEnrollment | null> {
    const code = this.enrollmentCountry(country);
    const params = new URLSearchParams();
    if (service !== undefined) {
      params.set('service', this.enrollmentService(service));
    }
    const query = params.toString();

    const response = await this.sendRequest(
      'GET',
      `${this.baseUrl}/compliance/enrollments/country/${code}${query === '' ? '' : `?${query}`}`,
    );
    if (response.status === 404) {
      return null;
    }
    const data = await this.parseJsonResponse(response);
    return ComplianceEnrollment.fromArray(data);
  }

  private enrollmentCountry(country: string): string {
    const code = country.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) {
      throw new TaxoraException('country must be an ISO 3166-1 alpha-2 code, e.g. "NO".');
    }
    return code;
  }

  private enrollmentService(service: ComplianceRequestService): string {
    // Runtime check for plain-JS callers.
    if (service !== 'e_invoicing' && service !== 'e_reporting') {
      throw new TaxoraException("service must be 'e_invoicing' or 'e_reporting'.");
    }
    return service;
  }

  /** Get a single enrollment by id. */
  async getEnrollment(id: number): Promise<ComplianceEnrollment> {
    this.validateId(id, 'id');

    const response = await this.sendRequest('GET', `${this.baseUrl}/compliance/enrollments/${id}`);
    const data = await this.parseJsonResponse(response);
    return ComplianceEnrollment.fromArray(data);
  }

  /**
   * Change an e-invoicing enrollment's settings; at least one, settings left out stay as they are:
   * automatic balancing of rounding differences (BT-114, needs `enrollment.invoiceRounding`) and the contact on your
   * invoices (needs `enrollment.invoiceContact`). The API answers 422 when a setting is not available and 502 when
   * the e-invoicing provider did not accept the contact (nothing was changed then).
   */
  async updateEnrollmentSettings(
    id: number,
    input: UpdateComplianceEnrollmentSettingsInput,
  ): Promise<ComplianceEnrollment> {
    this.validateId(id, 'id');
    const body: Record<string, unknown> = {};
    if (input.roundingAutoBalance !== undefined) {
      if (typeof input.roundingAutoBalance !== 'boolean') {
        throw new TaxoraException('roundingAutoBalance must be a boolean.');
      }
      body['rounding_auto_balance'] = input.roundingAutoBalance;
    }
    if (input.invoiceContact !== undefined) {
      const { email, phone, contactPerson } = input.invoiceContact;
      const contact: Record<string, string | null> = {};
      if (email !== undefined) contact['email'] = email;
      if (phone !== undefined) contact['phone'] = phone;
      if (contactPerson !== undefined) contact['contact_person'] = contactPerson;
      if (Object.keys(contact).length === 0) {
        throw new TaxoraException('invoiceContact needs email, phone or contactPerson.');
      }
      body['invoice_contact'] = contact;
    }
    if (Object.keys(body).length === 0) {
      throw new TaxoraException('Give at least one setting to change.');
    }

    const response = await this.sendRequest('PATCH', `${this.baseUrl}/compliance/enrollments/${id}/settings`, body);
    const data = await this.parseJsonResponse(response);
    return ComplianceEnrollment.fromArray(data);
  }

  /**
   * Look up company data by SIRET, SIREN or French VAT number via the French
   * SIRENE registry — ideal for prefilling createEnrollment().
   *
   * Rate-limited to 3 requests/minute per user (protects the external French
   * government API); exceeding it yields a 429 (mapped to an HttpException).
   */
  async sireneLookup(q: string): Promise<SireneLookupResult> {
    if (q.trim() === '') {
      throw new TaxoraException('q must not be empty.');
    }

    const params = new URLSearchParams();
    params.set('q', q);

    const response = await this.sendRequest('GET', `${this.baseUrl}/compliance/sirene-lookup?${params.toString()}`);
    const data = await this.parseJsonResponse(response);
    return SireneLookupResult.fromArray(data);
  }

  /**
   * Look up companies in a national company register — currently Norway
   * (Brønnøysund Enhetsregisteret). `q` is an organisation number, a "NO…MVA"
   * VAT number or a company name; an exact number match yields one result.
   * Ideal for prefilling createNorwayEnrollment() and the buyer fields of an
   * e-invoice. For France use sireneLookup().
   *
   * Errors: 404 (HttpException) when nothing is found, 422 (ValidationException)
   * on invalid input / unsupported country, 429 (HttpException) when the
   * per-user rate limit (30/min) is exceeded.
   */
  async registryLookup(country: string, q: string): Promise<RegistryCompany[]> {
    const normalizedCountry = this.normalizeLookupCountry(country);
    const query = q.trim();
    if (query === '') {
      throw new TaxoraException('q must not be empty.');
    }
    if (normalizedCountry === 'NO') {
      const digits = NorwegianOrgNumber.normalize(query);
      if (/^\d{9}$/.test(digits) && !NorwegianOrgNumber.isValid(digits)) {
        throw new TaxoraException(`Invalid Norwegian organisation number "${query}" (check digit).`);
      }
    }

    const params = new URLSearchParams();
    params.set('country', normalizedCountry);
    params.set('q', query);

    const response = await this.sendRequest('GET', `${this.baseUrl}/compliance/registry-lookup?${params.toString()}`);
    const data = await this.parseJsonResponse(response);
    const results = Array.isArray(data['results']) ? (data['results'] as unknown[]) : [];

    return results
      .filter((row): row is Record<string, unknown> => typeof row === 'object' && row !== null && !Array.isArray(row))
      .map((row) => RegistryCompany.fromArray(row));
  }

  /**
   * Check whether a participant (typically the buyer) can receive e-invoices
   * over Peppol. For Norway pass the organisation number (scheme defaults to
   * "0192"): `reachable === true` means the buyer is registered in ELMA and must
   * receive an EHF e-invoice. The directory resolves asynchronously —
   * `status === 'pending'` (`reachable === null`) means ask again in a few
   * seconds. Free of charge; definite answers are cached for 24h server-side.
   *
   * A Norwegian organisation number is checked (mod-11) and normalized before
   * sending. Errors: 422 (ValidationException) on invalid input, 502
   * (HttpException) on provider failure.
   */
  async peppolLookup(country: string, id: string, scheme?: string): Promise<PeppolLookupResult> {
    const normalizedCountry = this.normalizeLookupCountry(country);
    let participantId = id.trim();
    if (participantId === '') {
      throw new TaxoraException('id must not be empty.');
    }
    if (scheme !== undefined && !PEPPOL_SCHEME_REGEX.test(scheme)) {
      throw new TaxoraException('scheme must be a 4-digit Peppol identifier scheme, e.g. "0192".');
    }
    if (normalizedCountry === 'NO' && (scheme === undefined || scheme === NorwegianOrgNumber.PEPPOL_SCHEME)) {
      if (!NorwegianOrgNumber.isValid(participantId)) {
        throw new TaxoraException(`Invalid Norwegian organisation number "${participantId}".`);
      }
      participantId = NorwegianOrgNumber.normalize(participantId);
    }

    const params = new URLSearchParams();
    params.set('country', normalizedCountry);
    params.set('id', participantId);
    if (scheme !== undefined) params.set('scheme', scheme);

    const response = await this.sendRequest('GET', `${this.baseUrl}/compliance/peppol-lookup?${params.toString()}`);
    const data = await this.parseJsonResponse(response);
    return PeppolLookupResult.fromArray(data);
  }

  /**
   * What to do with an invoice to this buyer: peppolLookup() turned into an action,
   * e.g. in a shop checkout when a business buyer enters its number.
   *
   * - `einvoice`: create the transaction, Taxora sends the e-invoice;
   * - `regular_invoice`: the buyer is not on the network — send your regular invoice
   *   yourself (a transaction would end as not_required and is not billed);
   * - `einvoice_pending`: no definite answer yet — create the transaction anyway,
   *   Taxora asks the directory again before sending.
   */
  async decideDelivery(country: string, id: string, scheme?: string): Promise<ComplianceDeliveryDecision> {
    return ComplianceDeliveryDecision.fromLookup(await this.peppolLookup(country, id, scheme));
  }

  // ---------------------------------------------------------------------
  // Transactions
  // ---------------------------------------------------------------------

  /**
   * Record and (by default) submit a Flux 10 transaction. Pass `submitNow: false`
   * to only record it — submission can be triggered later via submitTransaction().
   *
   * Immediate per-invoice submission requires the e-invoicing feature on the
   * account; in pure e-reporting mode the transaction is only recorded and
   * reported via the aggregated daily ledgers.
   *
   * Creation is idempotent on the invoice's natural key (enrollment, type,
   * invoice number, invoice date, counterparty VAT): a re-sent create returns
   * the existing transaction with HTTP 200 instead of creating a duplicate.
   *
   * On provider failure the API responds 502 (mapped to an HttpException).
   */
  async createTransaction(input: CreateComplianceTransactionInput): Promise<ComplianceTransaction> {
    this.validateId(input.complianceEnrollmentId, 'complianceEnrollmentId');
    this.validateTransactionType(input.transactionType);
    this.validateInvoiceNumber(input.invoiceNumber);
    this.validateInvoiceLines(input.invoiceLines);
    if (input.discounts !== undefined) this.validateDiscounts(input.discounts);
    if (input.roundingAmount !== undefined) this.validateRoundingAmount(input.roundingAmount);
    this.validateOptionalCodes(input);
    this.validateBuyerFields(input);
    this.validateInternalReference(input.internalReference);
    this.validateInvoicePdfFilename(input);
    this.validateDocument(input);

    const body: Record<string, unknown> = {
      compliance_enrollment_id: input.complianceEnrollmentId,
      transaction_type: input.transactionType,
      invoice_number: input.invoiceNumber,
      invoice_date: this.formatDate(input.invoiceDate),
      subtotal: input.subtotal,
      total: input.total,
      invoice_lines_attributes: this.buildInvoiceLines(input.invoiceLines),
    };
    this.applyOptionalTransactionFields(body, input);
    if (input.submitNow !== undefined) body['submit_now'] = input.submitNow;
    if (input.discounts !== undefined && input.discounts.length > 0)
      body['discounts'] = this.buildDiscounts(input.discounts);
    if (input.roundingAmount !== undefined && input.roundingAmount !== 0)
      body['rounding_amount'] = input.roundingAmount.toFixed(2);

    const response = await this.sendRequest('POST', `${this.baseUrl}/compliance/transactions`, body);
    // 201 = created, 200 = idempotent replay of an already-recorded invoice.
    const data = await this.parseJsonResponse(response);
    return ComplianceTransaction.fromArray(data);
  }

  /**
   * Issue a credit note for an invoice you sent through Taxora. Everything that must
   * match the corrected invoice is taken from `original`: enrollment, transaction type,
   * currency, buyer (name, register id, address, e-mail, VAT number, buyer reference) —
   * and the reference to the corrected invoice (number and date) is set for you.
   *
   * Without invoiceLines and amounts it credits the whole invoice: lines and amounts are
   * taken over as they are (the document type, not the sign, makes it a credit note).
   * For a partial credit pass invoiceLines, subtotal, taxAmount and total together.
   *
   * Not possible for an invoice that was never sent to the buyer (state not_required)
   * or for a credit note. A buyer rejected the invoice? Correct it with a credit note and
   * send a new invoice (`original.buyerRejected`).
   */
  async createCreditNote(
    original: ComplianceTransaction,
    input: CreateCreditNoteInput,
  ): Promise<ComplianceTransaction> {
    if (original.documentType === ComplianceDocumentType.CREDIT_NOTE) {
      throw new TaxoraException('A credit note cannot be credited again; issue a new invoice instead.');
    }
    if (original.state === ComplianceTransactionState.NOT_REQUIRED) {
      throw new TaxoraException(
        'The invoice was never sent as an e-invoice (the buyer is not on the network), so there is nothing to credit; correct your regular invoice instead.',
      );
    }
    if (original.invoiceNumber === '') {
      throw new TaxoraException('The original transaction has no invoice number.');
    }
    if (original.transactionType === 'unknown') {
      throw new TaxoraException('The original transaction has an unknown transaction type.');
    }

    const partial = [input.invoiceLines, input.subtotal, input.taxAmount, input.total];
    if (![0, 4].includes(partial.filter((value) => value !== undefined).length)) {
      throw new TaxoraException('For a partial credit pass invoiceLines, subtotal, taxAmount and total together.');
    }

    let invoiceLines: ComplianceInvoiceLineInput[];
    let discounts: ComplianceInvoiceDiscountInput[] | undefined;
    let roundingAmount: number | undefined;
    let subtotal = input.subtotal;
    let taxAmount = input.taxAmount;
    let total = input.total;
    if (input.invoiceLines !== undefined) {
      invoiceLines = input.invoiceLines;
    } else {
      invoiceLines = original.invoiceLines.map((line) => ({
        description: line.description,
        quantity: line.quantity ?? 0,
        price: Number(line.price),
        ...(line.unit !== null ? { unit: line.unit } : {}),
        ...(line.discount !== null ? { discount: this.storedDiscount(line.discount) } : {}),
        taxes: line.taxes.map((tax) => ({
          name: tax.name,
          percent: tax.percent ?? 0,
          category: this.storedTaxCategory(tax.category),
          ...(tax.comment !== null ? { comment: tax.comment } : {}),
        })),
      }));
      if (invoiceLines.length === 0) {
        throw new TaxoraException(
          'The original transaction carries no invoice lines; pass invoiceLines and the amounts explicitly.',
        );
      }
      subtotal = Number(original.subtotal);
      taxAmount = Number(original.taxAmount);
      total = Number(original.total);
      // The invoice discounts belong to these amounts: the full credit carries them over.
      if (original.discounts.length > 0) discounts = original.discounts.map((d) => this.storedInvoiceDiscount(d));
      // So does the rounding amount: the total includes it.
      if (original.roundingAmount !== null) roundingAmount = Number(original.roundingAmount);
    }

    // Buyer data as it was on the corrected invoice; empty values are left out.
    const buyer = Object.fromEntries(
      Object.entries({
        counterpartyName: original.counterpartyName,
        counterpartyCountry: original.counterpartyCountry,
        counterpartyVatNumber: original.counterpartyVatNumber,
        counterpartyRegisterId: original.counterpartyRegisterId,
        counterpartyAddress: original.counterpartyAddress,
        counterpartyCity: original.counterpartyCity,
        counterpartyPostalcode: original.counterpartyPostalcode,
        counterpartyEmail: original.counterpartyEmail,
        buyerReference: original.buyerReference,
      }).filter(([, value]) => value !== null && value !== ''),
    );

    return this.createTransaction({
      complianceEnrollmentId: original.complianceEnrollmentId,
      transactionType: original.transactionType,
      invoiceNumber: input.creditNoteNumber,
      invoiceDate: input.invoiceDate ?? new Date(),
      subtotal: subtotal ?? 0,
      total: total ?? 0,
      invoiceLines,
      currency: original.currency,
      ...(taxAmount !== undefined ? { taxAmount } : {}),
      ...buyer,
      isCreditNote: true,
      amendedNumber: original.invoiceNumber,
      ...(original.invoiceDate !== null ? { amendedDate: original.invoiceDate } : {}),
      ...(input.extraInfo !== undefined ? { extraInfo: input.extraInfo } : {}),
      ...(input.internalReference !== undefined ? { internalReference: input.internalReference } : {}),
      ...(input.eInvoiceFormat !== undefined ? { eInvoiceFormat: input.eInvoiceFormat } : {}),
      ...(input.delivery !== undefined ? { delivery: input.delivery } : {}),
      ...(input.submitNow !== undefined ? { submitNow: input.submitNow } : {}),
      ...(input.invoicePdf !== undefined ? { invoicePdf: input.invoicePdf } : {}),
      ...(input.invoicePdfFilename !== undefined ? { invoicePdfFilename: input.invoicePdfFilename } : {}),
      ...(discounts !== undefined ? { discounts } : {}),
      ...(roundingAmount !== undefined ? { roundingAmount } : {}),
    });
  }

  /** Paginated list of the company's transactions (newest invoice date first), filterable by date / state / type / enrollment / country / search / internal reference / provider state. */
  async listTransactions(filters: ComplianceTransactionFilters = {}): Promise<ComplianceTransactionPage> {
    const params = this.buildTransactionFilterParams(filters);
    if (filters.page !== undefined) params.set('page', String(filters.page));
    if (filters.perPage !== undefined) params.set('per_page', String(filters.perPage));

    const queryString = params.toString();
    const url = `${this.baseUrl}/compliance/transactions${queryString ? `?${queryString}` : ''}`;

    const response = await this.sendRequest('GET', url);
    return ComplianceTransactionPage.fromResponse(await this.parseJsonResponse(response));
  }

  /**
   * All transactions matching the filters as raw CSV for bookkeeping
   * (semicolon-separated) — the same filters as listTransactions() without
   * pagination. Columns: invoice_number, internal_reference, invoice_date,
   * due_date, country, transaction_type, document_type, state, delivery_state,
   * buyer_rejected, rejection_reason, counterparty_name, counterparty_country,
   * counterparty_vat_number, currency, subtotal, tax_amount, total, eur_rate,
   * eur_rate_date, eur_subtotal, eur_tax_amount, eur_total, provider_invoice_id,
   * created_at. The eur_* columns hold the ECB reference conversion for non-EUR
   * invoices (empty for EUR). Max 50,000 rows server-side. The body is returned
   * verbatim, a UTF-8 BOM included when the API sends one.
   */
  async exportTransactionsCsv(filters: ComplianceTransactionExportFilters = {}): Promise<string> {
    const queryString = this.buildTransactionFilterParams(filters).toString();
    const url = `${this.baseUrl}/compliance/transactions/export.csv${queryString ? `?${queryString}` : ''}`;

    const response = await this.sendDownloadRequest(url, 'text/csv, application/json');
    if (!response.ok) {
      await this.parseJsonResponse(response); // throws with the shared 422/HTTP error mapping
    }
    // Not response.text(): it drops the BOM, which Excel needs to read the file as UTF-8.
    return new TextDecoder('utf-8', { ignoreBOM: true }).decode(await response.arrayBuffer());
  }

  /** Get a single transaction by id (includes its tax report when one exists). */
  async getTransaction(id: number): Promise<ComplianceTransaction> {
    this.validateId(id, 'id');

    const response = await this.sendRequest('GET', `${this.baseUrl}/compliance/transactions/${id}`);
    const data = await this.parseJsonResponse(response);
    return ComplianceTransaction.fromArray(data);
  }

  /** Update a still-pending transaction. Only the provided fields are sent; already-submitted transactions are rejected with 422. */
  async updateTransaction(id: number, input: UpdateComplianceTransactionInput): Promise<ComplianceTransaction> {
    this.validateId(id, 'id');
    if (input.transactionType !== undefined) this.validateTransactionType(input.transactionType);
    if (input.invoiceNumber !== undefined) this.validateInvoiceNumber(input.invoiceNumber);
    if (input.invoiceLines !== undefined) this.validateInvoiceLines(input.invoiceLines);
    if (input.discounts !== undefined) this.validateDiscounts(input.discounts);
    if (input.roundingAmount !== undefined) this.validateRoundingAmount(input.roundingAmount);
    this.validateOptionalCodes(input);
    this.validateBuyerFields(input);
    this.validateInternalReference(input.internalReference);
    this.validateInvoicePdfFilename(input);

    const body: Record<string, unknown> = {};
    if (input.transactionType !== undefined) body['transaction_type'] = input.transactionType;
    if (input.invoiceNumber !== undefined) body['invoice_number'] = input.invoiceNumber;
    if (input.invoiceDate !== undefined) body['invoice_date'] = this.formatDate(input.invoiceDate);
    if (input.subtotal !== undefined) body['subtotal'] = input.subtotal;
    if (input.total !== undefined) body['total'] = input.total;
    if (input.invoiceLines !== undefined) body['invoice_lines_attributes'] = this.buildInvoiceLines(input.invoiceLines);
    this.applyOptionalTransactionFields(body, input);
    // An empty list is sent on purpose: it removes the invoice discounts.
    if (input.discounts !== undefined) body['discounts'] = this.buildDiscounts(input.discounts);
    // 0 is sent on purpose: it removes the rounding amount.
    if (input.roundingAmount !== undefined) body['rounding_amount'] = input.roundingAmount.toFixed(2);

    const response = await this.sendRequest('PUT', `${this.baseUrl}/compliance/transactions/${id}`, body);
    const data = await this.parseJsonResponse(response);
    return ComplianceTransaction.fromArray(data);
  }

  /** Delete a still-pending transaction. Already-submitted transactions are rejected with 422. */
  async deleteTransaction(id: number): Promise<void> {
    this.validateId(id, 'id');

    const response = await this.sendRequest('DELETE', `${this.baseUrl}/compliance/transactions/${id}`);
    await this.assertNoContentResponse(response);
  }

  /**
   * Submit (or retry) an existing `pending`/`error` transaction to the provider.
   * Replays the invoice lines stored at creation, so they don't have to be re-sent.
   *
   * Requires the e-invoicing feature on the account — pure e-reporting customers
   * get a 422 (transactions are reported via the aggregated daily ledgers instead).
   *
   * On provider failure the API responds 502 (mapped to an HttpException);
   * already-submitted transactions are rejected with 422.
   */
  async submitTransaction(id: number): Promise<ComplianceTransaction> {
    this.validateId(id, 'id');

    const response = await this.sendRequest('POST', `${this.baseUrl}/compliance/transactions/${id}/submit`);
    const data = await this.parseJsonResponse(response);
    return ComplianceTransaction.fromArray(data);
  }

  /**
   * Download the legal e-invoice document of a sent transaction (e-invoicing,
   * e.g. the EHF/UBL XML for Norway). Available once `documentUrl` on the
   * transaction is set.
   *
   * Errors: 404 (HttpException) for an unknown transaction; 409 (HttpException)
   * when no document exists (yet) — e.g. e-reporting, not sent, or the network
   * has not produced it yet (try again in a few minutes); 502 on provider failure.
   */
  async getTransactionDocument(id: number): Promise<ComplianceTransactionDocument> {
    this.validateId(id, 'id');

    const response = await this.sendDownloadRequest(`${this.baseUrl}/compliance/transactions/${id}/document`, '*/*');
    if (!response.ok) {
      await this.parseJsonResponse(response); // throws with the shared error mapping
    }

    return {
      content: new Uint8Array(await response.arrayBuffer()),
      contentType: response.headers.get('content-type') ?? 'application/octet-stream',
      filename: this.filenameFromDisposition(response.headers.get('content-disposition')),
    };
  }

  /**
   * Download the invoice as a readable PDF — the seller's attached PDF, or the
   * provider's rendering of the e-invoice. Available once `pdfUrl` on the
   * transaction is set.
   *
   * Errors: 404 (HttpException) for an unknown transaction; 409 (HttpException)
   * when no PDF exists (yet); 502 on provider failure.
   */
  async getTransactionPdf(id: number): Promise<ComplianceTransactionDocument> {
    this.validateId(id, 'id');

    const response = await this.sendDownloadRequest(`${this.baseUrl}/compliance/transactions/${id}/pdf`, '*/*');
    if (!response.ok) {
      await this.parseJsonResponse(response); // throws with the shared error mapping
    }

    return {
      content: new Uint8Array(await response.arrayBuffer()),
      contentType: response.headers.get('content-type') ?? 'application/octet-stream',
      filename: this.filenameFromDisposition(response.headers.get('content-disposition')),
    };
  }

  /**
   * Bulk-import transactions from a semicolon-separated CSV (one row per invoice
   * line; rows sharing an invoice_number are grouped into one transaction).
   * Required columns: invoice_number, invoice_date, transaction_type, subtotal,
   * total, line_description, line_quantity, line_price, tax_name, tax_percent,
   * tax_category.
   *
   * The import is idempotent: re-uploading the same file skips rows whose
   * invoice already exists (reported via `skippedDuplicates`).
   */
  async importTransactions(
    enrollmentId: number,
    csvContent: string,
    filename = 'transactions.csv',
  ): Promise<ImportResult> {
    this.validateId(enrollmentId, 'enrollmentId');
    if (csvContent.trim() === '') {
      throw new TaxoraException('csvContent must not be empty.');
    }

    const form = new FormData();
    form.set('compliance_enrollment_id', String(enrollmentId));
    form.set('file', new Blob([csvContent], { type: 'text/csv' }), filename);

    const response = await this.sendMultipartRequest('POST', `${this.baseUrl}/compliance/transactions/import`, form);
    const data = await this.parseJsonResponse(response);
    return ImportResult.fromArray(data);
  }

  // ---------------------------------------------------------------------
  // Analytics, configuration & reports
  // ---------------------------------------------------------------------

  /**
   * Aggregated turnover statistics for the authenticated company's e-reporting
   * transactions. All arguments are optional — the API defaults to the last 12
   * months and a monthly interval.
   */
  async getRevenueStatistics(filters: RevenueStatisticsFilters = {}): Promise<RevenueStatistics> {
    if (filters.complianceEnrollmentId !== undefined) {
      this.validateId(filters.complianceEnrollmentId, 'complianceEnrollmentId');
    }
    if (filters.interval !== undefined && !INTERVALS.includes(filters.interval)) {
      throw new TaxoraException(
        `Invalid statistics interval "${String(filters.interval)}". Expected one of: ${INTERVALS.join(', ')}.`,
      );
    }

    const params = new URLSearchParams();
    if (filters.dateFrom !== undefined) params.set('date_from', this.formatDate(filters.dateFrom));
    if (filters.dateTo !== undefined) params.set('date_to', this.formatDate(filters.dateTo));
    if (filters.interval !== undefined) params.set('interval', filters.interval);
    if (filters.transactionType !== undefined) params.set('transaction_type', filters.transactionType);
    if (filters.state !== undefined) params.set('state', filters.state);
    if (filters.complianceEnrollmentId !== undefined) {
      params.set('compliance_enrollment_id', String(filters.complianceEnrollmentId));
    }

    const queryString = params.toString();
    const url = `${this.baseUrl}/compliance/revenue-statistics${queryString ? `?${queryString}` : ''}`;

    const response = await this.sendRequest('GET', url);
    const data = await this.parseJsonResponse(response);

    return RevenueStatistics.fromArray(data);
  }

  /**
   * Net and VAT per month, currency and tax rate as raw CSV (semicolon-separated,
   * computed from the invoice lines) — for reconciling the reported figures with
   * your VAT return. Same filters as getRevenueStatistics() (without
   * `interval`); defaults to the last 12 months. The body is returned verbatim,
   * a UTF-8 BOM included when the API sends one.
   */
  async exportRevenueTaxRatesCsv(filters: RevenueTaxRatesCsvFilters = {}): Promise<string> {
    if (filters.complianceEnrollmentId !== undefined) {
      this.validateId(filters.complianceEnrollmentId, 'complianceEnrollmentId');
    }
    const params = new URLSearchParams();
    if (filters.dateFrom !== undefined) params.set('date_from', this.formatDate(filters.dateFrom));
    if (filters.dateTo !== undefined) params.set('date_to', this.formatDate(filters.dateTo));
    if (filters.transactionType !== undefined) params.set('transaction_type', filters.transactionType);
    if (filters.state !== undefined) params.set('state', filters.state);
    if (filters.complianceEnrollmentId !== undefined) {
      params.set('compliance_enrollment_id', String(filters.complianceEnrollmentId));
    }

    const queryString = params.toString();
    const url = `${this.baseUrl}/compliance/revenue-statistics/tax-rates.csv${queryString ? `?${queryString}` : ''}`;

    const response = await this.sendDownloadRequest(url, 'text/csv, application/json');
    if (!response.ok) {
      await this.parseJsonResponse(response); // throws with the shared 422/HTTP error mapping
    }
    // Not response.text(): it drops the BOM, which Excel needs to read the file as UTF-8.
    return new TextDecoder('utf-8', { ignoreBOM: true }).decode(await response.arrayBuffer());
  }

  /**
   * The canonical VAT rates & DGFiP tax categories for a reporting country
   * (the seller's reporting-country rates, not the counterparty's). Falls back
   * to the configured default country (FR) when none/unknown is given.
   */
  async getVatRates(country?: string): Promise<VatRates> {
    const params = new URLSearchParams();
    if (country !== undefined) params.set('country', country);

    const queryString = params.toString();
    const url = `${this.baseUrl}/compliance/vat-rates${queryString ? `?${queryString}` : ''}`;

    const response = await this.sendRequest('GET', url);
    const data = await this.parseJsonResponse(response);
    return VatRates.fromArray(data);
  }

  /**
   * Paginated list of the company's tax reports (newest first), optionally
   * filtered by state and by country (2-letter ISO code, case-insensitive).
   */
  async listTaxReports(
    page = 1,
    perPage = 25,
    state?: ComplianceTaxReportRequestState,
    country?: string,
  ): Promise<ComplianceTaxReportPage> {
    if (country !== undefined && !COUNTRY_REGEX.test(country)) {
      throw new TaxoraException('country must be a 2-character ISO 3166-1 alpha-2 code.');
    }

    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('per_page', String(perPage));
    if (state !== undefined) params.set('state', state);
    if (country !== undefined) params.set('country', country.toUpperCase());

    const response = await this.sendRequest('GET', `${this.baseUrl}/compliance/tax-reports?${params.toString()}`);
    return ComplianceTaxReportPage.fromResponse(await this.parseJsonResponse(response));
  }

  /** Get a single tax report by id. */
  async getTaxReport(id: number): Promise<ComplianceTaxReport> {
    this.validateId(id, 'id');

    const response = await this.sendRequest('GET', `${this.baseUrl}/compliance/tax-reports/${id}`);
    const data = await this.parseJsonResponse(response);
    return ComplianceTaxReport.fromArray(data);
  }

  /**
   * Request activation of the E-Reporting feature for the account. This route
   * is deliberately NOT gated by compliance access — it exists precisely for
   * accounts that do not have the feature yet. The authenticated user's
   * name/email take precedence over the form values server-side.
   *
   * Note: unlike the other compliance routes, validation failures here are
   * returned as HTTP 400 (surfaced as HttpException), not 422.
   */
  async requestEReportingAccess(input: EReportingAccessRequestInput = {}): Promise<void> {
    if (input.service !== undefined) this.validateService(input.service);
    if (input.countries !== undefined) {
      input.countries.forEach((country, index) => {
        if (!COUNTRY_REGEX.test(country)) {
          throw new TaxoraException(`countries[${index}] must be a 2-character ISO 3166-1 alpha-2 code.`);
        }
      });
    }

    const body: Record<string, unknown> = {};
    if (input.name !== undefined) body['name'] = input.name;
    if (input.email !== undefined) body['email'] = input.email;
    if (input.company !== undefined) body['company'] = input.company;
    if (input.phone !== undefined) body['phone'] = input.phone;
    if (input.message !== undefined) body['message'] = input.message;
    if (input.language !== undefined) body['language'] = input.language;
    if (input.service !== undefined) body['service'] = input.service;
    if (input.countries !== undefined) body['countries'] = input.countries.map((c) => c.toUpperCase());

    const response = await this.sendRequest('POST', `${this.baseUrl}/compliance/e-reporting-request`, body);
    await this.parseJsonResponse(response);
  }

  // ---------------------------------------------------------------------
  // Self-service plans (Stripe) — not gated by compliance access
  // ---------------------------------------------------------------------

  /**
   * Bookable compliance plans per country (net EUR prices), every country
   * Taxora reaches, and which services the company has unlocked. Works for
   * companies without compliance access.
   */
  async getOfferings(): Promise<ComplianceOfferings> {
    const response = await this.sendRequest('GET', `${this.baseUrl}/compliance/offerings`);
    return ComplianceOfferings.fromArray(await this.parseJsonResponse(response));
  }

  /**
   * Start a Stripe Checkout for a plan (see getOfferings() — `checkoutAvailable`).
   * Open the returned `url` in the browser. After payment Stripe redirects to
   * the Taxora portal, which activates the plan; call confirmCheckout() with the
   * session id to activate it from your side (idempotent).
   *
   * Errors: 422 (ValidationException) for an unknown or contact-only plan or a
   * plan that is already active; 502 (HttpException) on a Stripe error.
   */
  async createCheckout(country: string, plan: string): Promise<ComplianceCheckoutSession> {
    if (!COUNTRY_REGEX.test(country)) {
      throw new TaxoraException('country must be a 2-character ISO 3166-1 alpha-2 code.');
    }
    if (plan.trim() === '' || plan.length > 30) {
      throw new TaxoraException('plan must be a non-empty plan key of at most 30 characters.');
    }

    const response = await this.sendRequest('POST', `${this.baseUrl}/compliance/checkout`, {
      country: country.toUpperCase(),
      plan,
    });
    const data = await this.parseJsonResponse(response);
    return { id: String(data['id'] ?? ''), url: String(data['url'] ?? '') };
  }

  /** Confirm a finished Stripe Checkout and activate its plan. Idempotent. */
  async confirmCheckout(sessionId: string): Promise<ComplianceCheckoutConfirmation> {
    if (sessionId.trim() === '' || sessionId.length > 255) {
      throw new TaxoraException('sessionId must be a non-empty string of at most 255 characters.');
    }

    const response = await this.sendRequest('POST', `${this.baseUrl}/compliance/checkout/confirm`, {
      session_id: sessionId,
    });
    const data = await this.parseJsonResponse(response);
    const str = (value: unknown): string | null => (typeof value === 'string' ? value : null);

    return {
      active: data['active'] === true,
      country: str(data['country']),
      service: str(data['service']),
      plan: str(data['plan']),
      status: str(data['status']),
    };
  }

  /**
   * URL of the Stripe billing portal for the company's compliance plans
   * (invoices, payment method, cancellation). The portal returns to the Taxora
   * portal. 404 (HttpException) when no plan was bought via Stripe.
   */
  async createBillingPortalSession(): Promise<string> {
    const response = await this.sendRequest('POST', `${this.baseUrl}/compliance/billing-portal`);
    const data = await this.parseJsonResponse(response);
    return String(data['url'] ?? '');
  }

  // ---------------------------------------------------------------------
  // Notification emails
  // ---------------------------------------------------------------------

  /**
   * The company's opt-in e-reporting / e-invoicing emails: recipients, language,
   * the "buyer not on Peppol" email and the digest. Readable by every member.
   */
  async getNotificationSettings(): Promise<ComplianceNotificationSettings> {
    const response = await this.sendRequest('GET', `${this.baseUrl}/compliance/notification-settings`);
    return this.toNotificationSettings(await this.parseJsonResponse(response));
  }

  /**
   * Change the company's e-reporting / e-invoicing emails; only the provided
   * fields change. `notOnPeppol` only reports invoices held back after it was
   * switched on.
   *
   * Errors: 422 (ValidationException) when an email is switched on without any
   * recipient; 403 (HttpException, body code `admin_only` or `read_only_role`)
   * for users who are not company admins.
   */
  async updateNotificationSettings(
    input: UpdateComplianceNotificationSettingsInput,
  ): Promise<ComplianceNotificationSettings> {
    const body: Record<string, unknown> = {};

    if (input.recipients !== undefined) {
      if (!Array.isArray(input.recipients)) {
        throw new TaxoraException('recipients must be an array of email addresses.');
      }
      if (input.recipients.length > NOTIFICATION_MAX_RECIPIENTS) {
        throw new TaxoraException(`recipients must not contain more than ${NOTIFICATION_MAX_RECIPIENTS} entries.`);
      }
      body['recipients'] = input.recipients.map((recipient, index) => {
        const email = typeof recipient === 'string' ? recipient.trim() : recipient;
        this.validateEmail(email, `recipients[${index}]`);
        if (email.length > 191) {
          throw new TaxoraException(`recipients[${index}] must not exceed 191 characters.`);
        }
        return email;
      });
    }
    if (input.language !== undefined) {
      if (!NOTIFICATION_LANGUAGES.includes(input.language)) {
        throw new TaxoraException(
          `Invalid language "${String(input.language)}". Expected one of: ${NOTIFICATION_LANGUAGES.join(', ')}.`,
        );
      }
      body['language'] = input.language;
    }
    if (input.notOnPeppol !== undefined) {
      if (typeof input.notOnPeppol !== 'boolean') {
        throw new TaxoraException('notOnPeppol must be a boolean.');
      }
      body['not_on_peppol'] = input.notOnPeppol;
    }
    if (input.digest !== undefined) {
      if (!NOTIFICATION_DIGESTS.includes(input.digest)) {
        throw new TaxoraException(
          `Invalid digest "${String(input.digest)}". Expected one of: ${NOTIFICATION_DIGESTS.join(', ')}.`,
        );
      }
      body['digest'] = input.digest;
    }

    if (Object.keys(body).length === 0) {
      throw new TaxoraException('updateNotificationSettings requires at least one field to update.');
    }

    const response = await this.sendRequest('PUT', `${this.baseUrl}/compliance/notification-settings`, body);
    return this.toNotificationSettings(await this.parseJsonResponse(response));
  }

  private toNotificationSettings(data: Record<string, unknown>): ComplianceNotificationSettings {
    const recipients = Array.isArray(data['recipients'])
      ? data['recipients'].filter((r): r is string => typeof r === 'string' && r !== '')
      : [];
    const digest = data['digest'];

    return {
      recipients,
      language: data['language'] === 'en' ? 'en' : 'de',
      notOnPeppol: data['not_on_peppol'] === true,
      digest: digest === 'daily' || digest === 'weekly' ? digest : 'off',
      digestSentAt: typeof data['digest_sent_at'] === 'string' ? data['digest_sent_at'] : null,
    };
  }

  // ---------------------------------------------------------------------
  // Input validation (fail fast, before any request is sent)
  // ---------------------------------------------------------------------

  /** Validated transaction-list filters as query params (shared by listTransactions and exportTransactionsCsv). */
  private buildTransactionFilterParams(filters: ComplianceTransactionExportFilters): URLSearchParams {
    if (filters.complianceEnrollmentId !== undefined) {
      this.validateId(filters.complianceEnrollmentId, 'complianceEnrollmentId');
    }
    if (filters.country !== undefined && !COUNTRY_REGEX.test(filters.country)) {
      throw new TaxoraException('country must be a 2-character ISO 3166-1 alpha-2 code.');
    }
    if (filters.search !== undefined && filters.search.length > 100) {
      throw new TaxoraException('search must not exceed 100 characters.');
    }
    this.validateInternalReference(filters.internalReference);
    if (filters.providerState !== undefined && !/^[a-z_]{1,30}$/.test(filters.providerState)) {
      throw new TaxoraException('providerState must be 1-30 lowercase letters or underscores (e.g. "refused").');
    }

    const params = new URLSearchParams();
    if (filters.dateFrom !== undefined) params.set('date_from', this.formatDate(filters.dateFrom));
    if (filters.dateTo !== undefined) params.set('date_to', this.formatDate(filters.dateTo));
    if (filters.state !== undefined) params.set('state', filters.state);
    if (filters.transactionType !== undefined) params.set('transaction_type', filters.transactionType);
    if (filters.complianceEnrollmentId !== undefined) {
      params.set('compliance_enrollment_id', String(filters.complianceEnrollmentId));
    }
    if (filters.country !== undefined) params.set('country', filters.country.toUpperCase());
    if (filters.search !== undefined) params.set('search', filters.search);
    if (filters.internalReference !== undefined) params.set('internal_reference', filters.internalReference);
    if (filters.providerState !== undefined) params.set('provider_state', filters.providerState);
    return params;
  }

  private validateEnrollmentInput(input: CreateComplianceEnrollmentInput): void {
    if (input.siret === undefined && input.siren === undefined) {
      throw new TaxoraException('Either siret or siren is required.');
    }
    if (input.siret !== undefined && input.siret.length !== 14) {
      throw new TaxoraException('siret must be exactly 14 characters.');
    }
    if (input.siren !== undefined && input.siren.length !== 9) {
      throw new TaxoraException('siren must be exactly 9 characters.');
    }
    if (input.email.trim() === '' || !input.email.includes('@')) {
      throw new TaxoraException('email must be a valid email address.');
    }
    if (!NAF_CODE_REGEX.test(input.nafCode)) {
      throw new TaxoraException('nafCode must be exactly 2 digits, e.g. "47".');
    }
    if (!ENTERPRISE_SIZES.includes(input.enterpriseSize)) {
      throw new TaxoraException(
        `Invalid enterpriseSize "${String(input.enterpriseSize)}". Expected one of: ${ENTERPRISE_SIZES.join(', ')}.`,
      );
    }
    if (!TYPE_OPERATIONS.includes(input.typeOperation)) {
      throw new TaxoraException(
        `Invalid typeOperation "${String(input.typeOperation)}". Expected one of: ${TYPE_OPERATIONS.join(', ')}.`,
      );
    }
    if (input.vatRegime !== undefined && !COMPLIANCE_VAT_REGIMES.includes(input.vatRegime)) {
      throw new TaxoraException(
        `Invalid vatRegime "${String(input.vatRegime)}". Expected one of: ${COMPLIANCE_VAT_REGIMES.join(', ')}.`,
      );
    }
    if (input.migrationCode !== undefined && input.migrationCode.trim() === '') {
      throw new TaxoraException(
        'migrationCode must not be empty; leave it out when the company is not switching from another platform.',
      );
    }
    if (input.country !== undefined && input.country.length !== 2) {
      throw new TaxoraException('country must be a 2-character ISO 3166-1 alpha-2 code.');
    }
    if (input.service !== undefined) this.validateService(input.service);
  }

  private isNorwayEnrollmentInput(input: AnyComplianceEnrollmentInput): input is CreateNorwayEnrollmentInput {
    return typeof input.country === 'string' && input.country.trim().toUpperCase() === 'NO';
  }

  private isGermanyEnrollmentInput(input: AnyComplianceEnrollmentInput): input is CreateGermanyEnrollmentInput {
    return typeof input.country === 'string' && input.country.trim().toUpperCase() === 'DE';
  }

  private isPeppolEnrollmentInput(input: AnyComplianceEnrollmentInput): input is CreatePeppolEnrollmentInput {
    return (
      typeof input.country === 'string' &&
      (PEPPOL_EINVOICING_COUNTRIES as readonly string[]).includes(input.country.trim().toUpperCase())
    );
  }

  /** Checks the address fields every e-invoicing enrollment needs. */
  private validateEnrollmentAddress(
    input: { companyName: string; address: string; city: string; postalcode: string; email: string },
    label: string,
  ): void {
    for (const field of ['companyName', 'address', 'city', 'postalcode'] as const) {
      if (typeof input[field] !== 'string' || input[field].trim() === '') {
        throw new TaxoraException(`${field} is required for a ${label} enrollment.`);
      }
    }
    this.validateEmail(input.email, 'email');
  }

  /** Optional fields shared by the Germany and Peppol enrollment bodies. */
  private applyOptionalEnrollmentFields(
    body: Record<string, unknown>,
    input: CreateGermanyEnrollmentInput | CreatePeppolEnrollmentInput,
  ): void {
    if (input.service !== undefined) body['service'] = input.service;
    if (input.regime !== undefined) body['regime'] = input.regime;
    if (input.province !== undefined) body['province'] = input.province;
    if (input.reportingStartDate !== undefined) {
      body['reporting_start_date'] = this.formatDate(input.reportingStartDate);
    }
    if (input.autoActivate !== undefined) body['auto_activate'] = input.autoActivate;
  }

  /** Validates the Germany input and builds its wire body (VAT number without spaces, upper-case). */
  private buildGermanyEnrollmentBody(input: CreateGermanyEnrollmentInput): Record<string, unknown> {
    const vatNumber = typeof input.vatNumber === 'string' ? input.vatNumber.replace(/\s+/g, '').toUpperCase() : '';
    if (!/^DE\d{9}$/.test(vatNumber)) {
      throw new TaxoraException('vatNumber must be a German VAT number: DE + 9 digits (e.g. DE123456789).');
    }
    this.validateEnrollmentAddress(input, 'Germany');
    if (input.service !== undefined) this.validateService(input.service);

    const body: Record<string, unknown> = {
      country: 'DE',
      vat_number: vatNumber,
      company_name: input.companyName,
      address: input.address,
      city: input.city,
      postalcode: input.postalcode,
      email: input.email,
    };
    this.applyOptionalEnrollmentFields(body, input);

    const contactPerson = input.contactPerson?.trim();
    if (contactPerson) body['contact_person'] = contactPerson;
    const phone = input.phone?.trim();
    if (phone) body['phone'] = phone;
    if (input.iban !== undefined && input.iban.trim() !== '') {
      const iban = input.iban.replace(/\s+/g, '').toUpperCase();
      if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) {
        throw new TaxoraException('iban must be a valid IBAN, e.g. DE89370400440532013000.');
      }
      body['iban'] = iban;
    }
    if (input.bic !== undefined && input.bic.trim() !== '') body['bic'] = input.bic.replace(/\s+/g, '').toUpperCase();

    return body;
  }

  /** Validates the Peppol-country input and builds its wire body (country upper-case, VAT number without spaces). */
  private buildPeppolEnrollmentBody(input: CreatePeppolEnrollmentInput): Record<string, unknown> {
    const country = input.country.trim().toUpperCase();
    const vatNumber = typeof input.vatNumber === 'string' ? input.vatNumber.replace(/\s+/g, '').toUpperCase() : '';
    if (!new RegExp(`^${country}[0-9A-Z]{2,13}$`).test(vatNumber)) {
      throw new TaxoraException(`vatNumber must be a ${country} VAT number starting with "${country}".`);
    }
    const peppolId = typeof input.peppolId === 'string' ? input.peppolId.trim() : '';
    if (peppolId === '') {
      throw new TaxoraException(
        `peppolId is required for a Peppol enrollment ("scheme:value" or the value under scheme ${
          PEPPOL_PARTICIPANT_SCHEMES[country as PeppolEInvoicingCountry]
        }).`,
      );
    }
    if (peppolId.length > 60) {
      throw new TaxoraException('peppolId must not exceed 60 characters.');
    }
    this.validateEnrollmentAddress(input, 'Peppol');
    if (input.service !== undefined) this.validateService(input.service);

    const body: Record<string, unknown> = {
      country,
      vat_number: vatNumber,
      peppol_id: peppolId,
      company_name: input.companyName,
      address: input.address,
      city: input.city,
      postalcode: input.postalcode,
      email: input.email,
    };
    if (input.reception !== undefined) body['reception'] = input.reception;
    this.applyOptionalEnrollmentFields(body, input);

    return body;
  }

  /** Validates the Norway input and builds its wire body (org number normalized to 9 digits). */
  private buildNorwayEnrollmentBody(input: CreateNorwayEnrollmentInput): Record<string, unknown> {
    if (typeof input.orgNumber !== 'string' || !NorwegianOrgNumber.isValid(input.orgNumber)) {
      throw new TaxoraException(
        'orgNumber must be a valid 9-digit Norwegian organisation number (mod-11 check digit).',
      );
    }
    for (const field of ['companyName', 'address', 'city', 'postalcode'] as const) {
      if (typeof input[field] !== 'string' || input[field].trim() === '') {
        throw new TaxoraException(`${field} is required for a Norway enrollment.`);
      }
    }
    this.validateEmail(input.email, 'email');
    if (input.service !== undefined) this.validateService(input.service);
    if (input.legalCountry !== undefined && !COUNTRY_REGEX.test(input.legalCountry)) {
      throw new TaxoraException('legalCountry must be a 2-character ISO 3166-1 alpha-2 code.');
    }

    const body: Record<string, unknown> = {
      country: 'NO',
      org_number: NorwegianOrgNumber.normalize(input.orgNumber),
      company_name: input.companyName,
      address: input.address,
      city: input.city,
      postalcode: input.postalcode,
      email: input.email,
    };
    if (input.service !== undefined) body['service'] = input.service;
    if (input.regime !== undefined) body['regime'] = input.regime;
    if (input.vatNumber !== undefined) body['vat_number'] = input.vatNumber;
    if (input.province !== undefined) body['province'] = input.province;
    if (input.vatRegistered !== undefined) body['vat_registered'] = input.vatRegistered;
    if (input.enterpriseRegister !== undefined) body['enterprise_register'] = input.enterpriseRegister;
    if (input.reception !== undefined) body['reception'] = input.reception;
    if (input.legalCountry !== undefined) body['legal_country'] = input.legalCountry.toUpperCase();
    if (input.reportingStartDate !== undefined) {
      body['reporting_start_date'] = this.formatDate(input.reportingStartDate);
    }
    if (input.autoActivate !== undefined) body['auto_activate'] = input.autoActivate;

    return body;
  }

  private async createEnrollmentFromBody(body: Record<string, unknown>): Promise<ComplianceEnrollment> {
    const response = await this.sendRequest('POST', `${this.baseUrl}/compliance/enrollments`, body);
    const data = await this.parseJsonResponse(response);
    return ComplianceEnrollment.fromArray(data);
  }

  private validateService(service: ComplianceRequestService): void {
    if (!SERVICES.includes(service)) {
      throw new TaxoraException(`Invalid service "${String(service)}". Expected one of: ${SERVICES.join(', ')}.`);
    }
  }

  private validateEmail(email: string | undefined, name: string): void {
    if (typeof email !== 'string' || email.trim() === '' || !email.includes('@')) {
      throw new TaxoraException(`${name} must be a valid email address.`);
    }
  }

  /** Lookup routes take a 2-letter country; the API expects it upper-case. */
  private normalizeLookupCountry(country: string): string {
    const normalized = country.trim().toUpperCase();
    if (!COUNTRY_REGEX.test(normalized)) {
      throw new TaxoraException('country must be a 2-character ISO 3166-1 alpha-2 code.');
    }
    return normalized;
  }

  private validateId(id: number, name: string): void {
    if (!Number.isInteger(id) || id <= 0) {
      throw new TaxoraException(`${name} must be a positive integer.`);
    }
  }

  private validateTransactionType(type: ComplianceTransactionRequestType): void {
    if (!TRANSACTION_TYPES.includes(type)) {
      throw new TaxoraException(
        `Invalid transactionType "${String(type)}". Expected one of: ${TRANSACTION_TYPES.join(', ')}.`,
      );
    }
  }

  private validateInvoiceNumber(invoiceNumber: string): void {
    if (invoiceNumber.trim() === '') {
      throw new TaxoraException('invoiceNumber must not be empty.');
    }
    if (invoiceNumber.length > 50) {
      throw new TaxoraException('invoiceNumber must not exceed 50 characters.');
    }
  }

  private validateInvoiceLines(lines: ComplianceInvoiceLineInput[]): void {
    if (lines.length === 0) {
      throw new TaxoraException('invoiceLines must contain at least one line.');
    }
    lines.forEach((line, index) => {
      if (line.taxes.length === 0) {
        throw new TaxoraException(`invoiceLines[${index}].taxes must contain at least one tax.`);
      }
      line.taxes.forEach((tax, taxIndex) => {
        const where = `invoiceLines[${index}].taxes[${taxIndex}]`;
        const category = parseComplianceTaxCategory(tax.category);
        if (category === null) {
          throw new TaxoraException(
            `${where}.category "${String(tax.category)}" is unknown. Valid: ${COMPLIANCE_TAX_CATEGORY_CODES.join(', ')}.`,
          );
        }
        if (!Number.isFinite(tax.percent) || tax.percent < 0 || tax.percent > 100) {
          throw new TaxoraException(`${where}.percent must be between 0 and 100.`);
        }
        if (category === 'E' && (tax.comment === undefined || tax.comment.trim() === '')) {
          throw new TaxoraException(
            `${where}: an exempt (category E) tax needs the exemption code (VATEX) as comment.`,
          );
        }
        if (tax.comment !== undefined && tax.comment.length > 255) {
          throw new TaxoraException(`${where}.comment must not exceed 255 characters.`);
        }
      });
      if (line.discount !== undefined) this.validateDiscount(line.discount, `invoiceLines[${index}].discount`);
    });
  }

  private validateDiscount(discount: ComplianceLineDiscountInput, where: string): void {
    const hasPercent = discount.percent !== undefined;
    if (hasPercent === (discount.amount !== undefined)) {
      throw new TaxoraException(`${where}: give either percent or amount.`);
    }
    if (hasPercent && !(Number.isFinite(discount.percent) && discount.percent! > 0 && discount.percent! <= 100)) {
      throw new TaxoraException(`${where}.percent must be above 0 and at most 100.`);
    }
    if (!hasPercent && !(Number.isFinite(discount.amount) && discount.amount! > 0)) {
      throw new TaxoraException(`${where}.amount must be above 0.`);
    }
    if (discount.reason !== undefined && discount.reason.length > 255) {
      throw new TaxoraException(`${where}.reason must not exceed 255 characters.`);
    }
  }

  /** Rounding amount (BT-114): at most ±0.99 with at most two decimals. */
  private validateRoundingAmount(roundingAmount: number): void {
    if (typeof roundingAmount !== 'number' || !Number.isFinite(roundingAmount)) {
      throw new TaxoraException('roundingAmount must be a number.');
    }
    if (Math.abs(Math.round(roundingAmount * 100) - roundingAmount * 100) > 1e-6) {
      throw new TaxoraException('roundingAmount takes at most two decimals.');
    }
    if (Math.abs(roundingAmount) > 0.99) {
      throw new TaxoraException('roundingAmount must be between -0.99 and 0.99.');
    }
  }

  private validateDiscounts(discounts: ComplianceInvoiceDiscountInput[]): void {
    if (discounts.length > 10) {
      throw new TaxoraException('An invoice takes at most 10 discounts.');
    }
    discounts.forEach((discount, index) => {
      this.validateDiscount(discount, `discounts[${index}]`);
      if (
        discount.taxPercent !== undefined &&
        !(Number.isFinite(discount.taxPercent) && discount.taxPercent >= 0 && discount.taxPercent <= 100)
      ) {
        throw new TaxoraException(`discounts[${index}].taxPercent must be between 0 and 100.`);
      }
    });
  }

  private validateInvoicePdfFilename(input: ComplianceInvoicePdfFields): void {
    if (input.invoicePdfFilename === undefined) return;
    if (input.invoicePdfFilename.length > 120) {
      throw new TaxoraException('invoicePdfFilename must not exceed 120 characters.');
    }
    if (input.invoicePdf === undefined) {
      throw new TaxoraException('invoicePdfFilename requires invoicePdf.');
    }
  }

  private validateInternalReference(internalReference: string | undefined): void {
    if (internalReference !== undefined && internalReference.length > 100) {
      throw new TaxoraException('internalReference must not exceed 100 characters.');
    }
  }

  /**
   * Relations that cannot be right: a due date before the invoice date, a credit note without (or an
   * invoice with) a corrected invoice, a credit note that reuses the number it corrects, a corrected
   * invoice dated after the credit note.
   */
  private validateDocument(input: CreateComplianceTransactionInput): void {
    for (const [field, value] of [
      ['subtotal', input.subtotal],
      ['taxAmount', input.taxAmount],
      ['total', input.total],
    ] as const) {
      if (value !== undefined && !Number.isFinite(Number(value))) {
        throw new TaxoraException(`${field} must be a finite number.`);
      }
    }
    for (const line of input.invoiceLines ?? []) {
      if (!Number.isFinite(line.quantity) || !Number.isFinite(line.price)) {
        throw new TaxoraException('Every invoice line needs a numeric quantity and price.');
      }
    }
    const invoiceDate = this.formatDate(input.invoiceDate);
    if (input.dueDate !== undefined && this.formatDate(input.dueDate) < invoiceDate) {
      throw new TaxoraException('dueDate must not be before invoiceDate.');
    }
    if (input.counterpartyVatNumber !== undefined && input.counterpartyVatNumber.length > 50) {
      throw new TaxoraException('counterpartyVatNumber must not exceed 50 characters.');
    }

    const amended = input.amendedNumber?.trim() ?? '';
    if (input.isCreditNote === true && amended === '') {
      throw new TaxoraException('A credit note needs amendedNumber, the number of the invoice it corrects.');
    }
    if (input.isCreditNote !== true && amended !== '') {
      throw new TaxoraException('amendedNumber is only for credit notes; set isCreditNote to issue one.');
    }
    if (amended !== '' && amended === input.invoiceNumber.trim()) {
      throw new TaxoraException(
        'A credit note needs its own number; it cannot reuse the number of the invoice it corrects.',
      );
    }
    if (input.amendedDate !== undefined && this.formatDate(input.amendedDate) > invoiceDate) {
      throw new TaxoraException('amendedDate (the corrected invoice) must not be after the credit note date.');
    }
  }

  /** A category read back from a stored invoice; one that is not a known code cannot be re-sent. */
  private storedTaxCategory(category: string | null): ComplianceTaxCategory {
    const parsed = parseComplianceTaxCategory(category);
    if (parsed === null) {
      throw new TaxoraException(
        `The original invoice has an unknown tax category "${String(category)}"; pass invoiceLines and the amounts explicitly.`,
      );
    }
    return parsed;
  }

  private validateOptionalCodes(input: { currency?: string; counterpartyCountry?: string }): void {
    if (input.currency !== undefined && !/^[A-Za-z]{3}$/.test(input.currency)) {
      throw new TaxoraException('currency must be an ISO 4217 code, three letters (e.g. NOK, EUR).');
    }
    if (input.counterpartyCountry !== undefined && !/^[A-Za-z]{2}$/.test(input.counterpartyCountry)) {
      throw new TaxoraException('counterpartyCountry must be an ISO 3166-1 alpha-2 code, two letters (e.g. NO).');
    }
  }

  /**
   * Format checks for the buyer/document fields. Country rules (e.g. the Norway
   * org number being required) depend on the enrollment and stay server-side;
   * a register id is only check-digit validated when the buyer is Norwegian.
   */
  private validateBuyerFields(input: ComplianceTransactionBuyerInput & { counterpartyCountry?: string }): void {
    if (input.counterpartyRegisterId !== undefined) {
      if (input.counterpartyRegisterId.length > 30) {
        throw new TaxoraException('counterpartyRegisterId must not exceed 30 characters.');
      }
      if (
        input.counterpartyCountry?.toUpperCase() === 'NO' &&
        !NorwegianOrgNumber.isValid(input.counterpartyRegisterId)
      ) {
        throw new TaxoraException(
          'counterpartyRegisterId must be a valid 9-digit Norwegian organisation number (mod-11 check digit).',
        );
      }
    }
    if (input.counterpartyEmail !== undefined) this.validateEmail(input.counterpartyEmail, 'counterpartyEmail');
    if (input.buyerReference !== undefined && input.buyerReference.length > 100) {
      throw new TaxoraException('buyerReference must not exceed 100 characters.');
    }
    if (input.eInvoiceFormat !== undefined && !E_INVOICE_FORMATS.includes(input.eInvoiceFormat)) {
      throw new TaxoraException(
        `Invalid eInvoiceFormat "${String(input.eInvoiceFormat)}". Expected one of: ${E_INVOICE_FORMATS.join(', ')}.`,
      );
    }
    if (input.delivery !== undefined && !INVOICE_DELIVERIES.includes(input.delivery)) {
      throw new TaxoraException(
        `Invalid delivery "${String(input.delivery)}". Expected one of: ${INVOICE_DELIVERIES.join(', ')}.`,
      );
    }
    if (input.amendedNumber !== undefined && input.amendedNumber.length > 50) {
      throw new TaxoraException('amendedNumber must not exceed 50 characters.');
    }
    if (input.extraInfo !== undefined && input.extraInfo.length > 1000) {
      throw new TaxoraException('extraInfo must not exceed 1000 characters.');
    }
  }

  // ---------------------------------------------------------------------
  // Body building (camelCase input → snake_case wire format)
  // ---------------------------------------------------------------------

  private buildInvoiceLines(lines: ComplianceInvoiceLineInput[]): Record<string, unknown>[] {
    return lines.map((line) => {
      const built: Record<string, unknown> = {
        description: line.description,
        quantity: line.quantity,
        price: line.price,
        taxes_attributes: line.taxes.map((tax) => {
          const taxBuilt: Record<string, unknown> = {
            name: tax.name,
            percent: tax.percent,
            category: parseComplianceTaxCategory(tax.category) ?? tax.category,
          };
          if (tax.comment !== undefined) taxBuilt['comment'] = tax.comment;
          return taxBuilt;
        }),
      };
      if (line.unit !== undefined) built['unit'] = line.unit;
      if (line.discount !== undefined) built['discount'] = this.buildDiscount(line.discount);
      return built;
    });
  }

  private buildDiscount(discount: ComplianceLineDiscountInput): Record<string, unknown> {
    const built: Record<string, unknown> = {};
    if (discount.percent !== undefined) built['percent'] = discount.percent;
    if (discount.amount !== undefined) built['amount'] = discount.amount;
    if (discount.reason !== undefined) built['reason'] = discount.reason;
    return built;
  }

  private buildDiscounts(discounts: ComplianceInvoiceDiscountInput[]): Record<string, unknown>[] {
    return discounts.map((discount) => {
      const built = this.buildDiscount(discount);
      if (discount.taxPercent !== undefined) built['tax_percent'] = discount.taxPercent;
      if (discount.taxCategory !== undefined) built['tax_category'] = discount.taxCategory.trim().toUpperCase();
      return built;
    });
  }

  private storedDiscount(discount: ComplianceTransactionDiscount): ComplianceLineDiscountInput {
    return {
      ...(discount.percent !== null ? { percent: discount.percent } : {}),
      ...(discount.amount !== null ? { amount: discount.amount } : {}),
      ...(discount.reason !== null ? { reason: discount.reason } : {}),
    };
  }

  private storedInvoiceDiscount(discount: ComplianceTransactionDiscount): ComplianceInvoiceDiscountInput {
    return {
      ...this.storedDiscount(discount),
      ...(discount.taxPercent !== null ? { taxPercent: discount.taxPercent } : {}),
      ...(discount.taxCategory !== null ? { taxCategory: discount.taxCategory } : {}),
    };
  }

  /** Applies the optional scalar fields shared by create and update. */
  private applyOptionalTransactionFields(
    body: Record<string, unknown>,
    input: CreateComplianceTransactionInput | UpdateComplianceTransactionInput,
  ): void {
    if (input.dueDate !== undefined) body['due_date'] = this.formatDate(input.dueDate);
    if (input.currency !== undefined) body['currency'] = input.currency.toUpperCase();
    if (input.taxAmount !== undefined) body['tax_amount'] = input.taxAmount;
    if (input.counterpartyName !== undefined) body['counterparty_name'] = input.counterpartyName;
    if (input.counterpartyCountry !== undefined) body['counterparty_country'] = input.counterpartyCountry.toUpperCase();
    if (input.counterpartyVatNumber !== undefined) body['counterparty_vat_number'] = input.counterpartyVatNumber;
    if (input.providerContactId !== undefined) body['provider_contact_id'] = input.providerContactId;
    if (input.paymentMethod !== undefined) {
      const method = String(input.paymentMethod).trim().toLowerCase();
      if (method === '') {
        throw new TaxoraException(
          `Invalid paymentMethod "${String(input.paymentMethod)}". Expected one of: ${COMPLIANCE_PAYMENT_MEANS.join(', ')}, or the name of a payment service.`,
        );
      }
      if ((method === 'online_payment' || method === 'other') && (input.paymentMethodText ?? '').trim() === '') {
        throw new TaxoraException(
          `paymentMethod "${input.paymentMethod}" needs paymentMethodText, e.g. "PayPal" or "Klarna".`,
        );
      }
      body['payment_method'] = input.paymentMethod;
    }
    if (input.paidAmount !== undefined) {
      if (!Number.isFinite(input.paidAmount) || input.paidAmount < 0) {
        throw new TaxoraException('paidAmount must be a non-negative number.');
      }
      if (input.total !== undefined && input.paidAmount > input.total + 0.005) {
        throw new TaxoraException('paidAmount cannot be higher than total.');
      }
      body['paid_amount'] = input.paidAmount;
    }
    if (input.taxAmountInTaxCurrency !== undefined) {
      if (!Number.isFinite(input.taxAmountInTaxCurrency)) {
        throw new TaxoraException('taxAmountInTaxCurrency must be a number.');
      }
      body['tax_amount_in_tax_currency'] = input.taxAmountInTaxCurrency;
    }
    if (input.remittanceInformation !== undefined) body['remittance_information'] = input.remittanceInformation;
    if (input.paymentMethodText !== undefined) body['payment_method_text'] = input.paymentMethodText;
    if (input.paymentTerms !== undefined) body['payment_terms'] = input.paymentTerms;
    if (input.counterpartyRegisterId !== undefined) body['counterparty_register_id'] = input.counterpartyRegisterId;
    if (input.counterpartyAddress !== undefined) body['counterparty_address'] = input.counterpartyAddress;
    if (input.counterpartyCity !== undefined) body['counterparty_city'] = input.counterpartyCity;
    if (input.counterpartyPostalcode !== undefined) body['counterparty_postalcode'] = input.counterpartyPostalcode;
    if (input.counterpartyEmail !== undefined) body['counterparty_email'] = input.counterpartyEmail;
    if (input.buyerReference !== undefined) body['buyer_reference'] = input.buyerReference;
    if (input.eInvoiceFormat !== undefined) body['e_invoice_format'] = input.eInvoiceFormat;
    if (input.delivery !== undefined) body['delivery'] = input.delivery;
    if (input.isCreditNote !== undefined) body['is_credit_note'] = input.isCreditNote;
    if (input.amendedNumber !== undefined) body['amended_number'] = input.amendedNumber;
    if (input.amendedDate !== undefined) body['amended_date'] = this.formatDate(input.amendedDate);
    if (input.extraInfo !== undefined) body['extra_info'] = input.extraInfo;
    if (input.internalReference !== undefined) body['internal_reference'] = input.internalReference;
    if (input.invoicePdf !== undefined) body['invoice_pdf'] = this.encodeInvoicePdf(input.invoicePdf);
    if (input.invoicePdfFilename !== undefined) body['invoice_pdf_filename'] = input.invoicePdfFilename;
  }

  /** Bytes → base64 (validated as a PDF of at most 10 MB); strings are taken as already base64. */
  private encodeInvoicePdf(pdf: ComplianceInvoicePdfInput): string {
    if (typeof pdf === 'string') {
      if (pdf.trim() === '') {
        throw new TaxoraException('invoicePdf must not be empty.');
      }
      return pdf;
    }

    const bytes = pdf instanceof Uint8Array ? pdf : new Uint8Array(pdf);
    if (bytes.byteLength === 0) {
      throw new TaxoraException('invoicePdf must not be empty.');
    }
    if (bytes.byteLength > INVOICE_PDF_MAX_BYTES) {
      throw new TaxoraException('invoicePdf must not exceed 10 MB.');
    }
    if (!INVOICE_PDF_MAGIC.every((byte, index) => bytes[index] === byte)) {
      throw new TaxoraException('invoicePdf must be a PDF file (content must start with "%PDF-").');
    }

    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  }

  // ---------------------------------------------------------------------
  // HTTP plumbing (kept in sync with SmartEnrichmentEndpoint)
  // ---------------------------------------------------------------------

  private buildHeaders(withJsonContentType = true): Record<string, string> {
    const headers: Record<string, string> = {
      'x-api-key': this.apiKey,
    };
    if (withJsonContentType) {
      headers['Content-Type'] = 'application/json';
    }
    const token = this.tokenStorage.get();
    if (token) {
      headers['Authorization'] = `Bearer ${token.accessToken}`;
    }
    return headers;
  }

  private async sendRequest(method: string, url: string, body?: Record<string, unknown>): Promise<Response> {
    const options: RequestInit = { headers: this.buildHeaders() };
    if (body) options.body = JSON.stringify(body);

    const send = (): Promise<Response> => this.httpClient.request(method, url, options);

    // GETs are safe to repeat, so transient gateway failures are retried (see
    // RetryPolicy). Writes are not: a gateway timeout does not tell us whether
    // the API already processed them.
    return method === 'GET' ? withResponseRetries(this.retryPolicy, 'e-reporting request', send) : send();
  }

  /** GET for a non-JSON download (CSV / document): no JSON Content-Type, retried like other GETs. */
  private async sendDownloadRequest(url: string, accept: string): Promise<Response> {
    const headers = this.buildHeaders(false);
    headers['Accept'] = accept;
    return withResponseRetries(this.retryPolicy, 'e-reporting download', () =>
      this.httpClient.request('GET', url, { headers }),
    );
  }

  /** `attachment; filename="x.xml"` (or RFC 5987 `filename*=UTF-8''x.xml`) → "x.xml". */
  private filenameFromDisposition(header: string | null): string | null {
    if (header === null) return null;
    const extended = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/.exec(header);
    if (extended?.[1] !== undefined) {
      try {
        return decodeURIComponent(extended[1].trim());
      } catch {
        // fall through to the plain parameter
      }
    }
    const plain = /filename\s*=\s*"([^"]*)"|filename\s*=\s*([^;]+)/.exec(header);
    const name = (plain?.[1] ?? plain?.[2])?.trim();
    return name !== undefined && name !== '' ? name : null;
  }

  /** Multipart upload: Content-Type is left to fetch so the boundary is set correctly. */
  private async sendMultipartRequest(method: string, url: string, form: FormData): Promise<Response> {
    return this.httpClient.request(method, url, { headers: this.buildHeaders(false), body: form });
  }

  /** Accepts any 2xx response (e.g. 201 on create, 200 on idempotent replay). */
  private async parseJsonResponse(response: Response): Promise<Record<string, unknown>> {
    const responseText = await response.text();

    if (response.status === 422) {
      throw this.buildValidationException(responseText);
    }

    if (!response.ok) {
      throw new HttpException(
        describeApiError(responseText, response.status),
        response.status,
        responseText,
        {},
        response.headers.get('retry-after'),
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(responseText);
    } catch {
      throw new HttpException('Invalid JSON response', response.status, responseText);
    }

    if (typeof parsed !== 'object' || parsed === null) {
      throw new HttpException('Unexpected response format', response.status, responseText);
    }

    const obj = parsed as Record<string, unknown>;
    if (obj['data'] !== undefined && typeof obj['data'] === 'object' && obj['data'] !== null) {
      return obj['data'] as Record<string, unknown>;
    }

    return obj;
  }

  /** For the 204 delete: keeps the shared 422/HTTP error mapping but never parses a body. */
  private async assertNoContentResponse(response: Response): Promise<void> {
    if (response.status === 204) {
      return;
    }

    const responseText = await response.text();

    if (response.status === 422) {
      throw this.buildValidationException(responseText);
    }

    if (!response.ok) {
      throw new HttpException(
        describeApiError(responseText, response.status),
        response.status,
        responseText,
        {},
        response.headers.get('retry-after'),
      );
    }
  }

  /**
   * The backend emits two 422 shapes: Laravel FormRequest failures as
   * `{message, errors: {field: [...]}}` and state-guard errors via returnError()
   * as `{error: "reason"}`. Preserve the reason in both cases.
   */
  private buildValidationException(responseText: string): ValidationException {
    let message = 'Validation failed';
    let errors: Record<string, string[]> = {};

    try {
      const parsed = JSON.parse(responseText) as Record<string, unknown>;
      if (parsed['errors'] !== null && typeof parsed['errors'] === 'object' && !Array.isArray(parsed['errors'])) {
        errors = parsed['errors'] as Record<string, string[]>;
      }
      if (typeof parsed['message'] === 'string' && parsed['message'] !== '') {
        message = parsed['message'];
      } else if (typeof parsed['error'] === 'string' && parsed['error'] !== '') {
        message = parsed['error'];
      }
    } catch {
      // ignore parse errors
    }

    return new ValidationException(message, errors, { responseBody: responseText });
  }

  /**
   * Date objects are serialized from their LOCAL date parts — construct them as
   * `new Date('2026-09-01T00:00:00')` (local midnight); a bare `new Date('2026-09-01')`
   * is UTC midnight and shifts a day back in UTC-negative timezones.
   */
  private formatDate(date: Date | string): string {
    if (date instanceof Date) {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }

    if (!DATE_REGEX.test(date)) {
      throw new TaxoraException(`Invalid date format: "${date}". Expected YYYY-MM-DD.`);
    }

    return date;
  }
}
