import { ComplianceTaxReport } from './ComplianceTaxReport.js';
import { ComplianceDocumentType, toComplianceDocumentType } from '../enums/ComplianceDocumentType.js';
import { type ComplianceTransactionState, toComplianceTransactionState } from '../enums/ComplianceTransactionState.js';
import { type ComplianceTransactionType, toComplianceTransactionType } from '../enums/ComplianceTransactionType.js';

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function asNumber(value: unknown): number {
  return typeof value === 'number' ? value : Number(value ?? 0) || 0;
}

/**
 * Monetary values are kept as the decimal strings returned by the API (no
 * Number conversion) to preserve precision.
 */
function asMoney(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '0.00';
}

function asNullableNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asRecordList(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter((row): row is Record<string, unknown> => asRecord(row) !== null) : [];
}

/** One tax of a stored invoice line (provider shape, as recorded at creation/update). */
export interface ComplianceTransactionInvoiceLineTax {
  name: string;
  percent: number | null;
  category: string | null;
  /** VATEX exemption code for category "E". */
  comment: string | null;
}

/**
 * A stored discount (e-invoicing): on a line (`percent` or `amount`, `reason`) or on the whole invoice (also
 * `taxPercent` / `taxCategory` when it reduces only one tax rate). Unused fields are null.
 */
export interface ComplianceTransactionDiscount {
  percent: number | null;
  amount: number | null;
  reason: string | null;
  taxPercent: number | null;
  taxCategory: string | null;
}

/** One stored invoice line (`provider_payload.invoice.invoice_lines_attributes`). */
export interface ComplianceTransactionInvoiceLine {
  description: string;
  quantity: number | null;
  /** Unit price as a precision-safe decimal string. */
  price: string;
  /** UN/ECE unit code, e.g. 9 (each). */
  unit: number | null;
  taxes: ComplianceTransactionInvoiceLineTax[];
  /** E-invoicing: the discount on this line, or null. */
  discount: ComplianceTransactionDiscount | null;
}

/** The seller's own invoice PDF attached to an e-invoice (`invoice_pdf`). */
export interface ComplianceTransactionInvoicePdf {
  filename: string | null;
  /** Size in bytes. */
  size: number | null;
  /** True once the PDF was uploaded to the provider together with the e-invoice. */
  attached: boolean;
}

/**
 * Non-EUR invoices: the amounts in EUR at the ECB reference rate of the invoice
 * date (or the last published rate before it) — `eur_equivalent`. A reference
 * value for bookkeeping; the invoice itself stays in its own currency. Amounts
 * are decimal strings with two decimals, as returned by the API.
 */
export interface ComplianceTransactionEurEquivalent {
  subtotal: string;
  taxAmount: string;
  total: string;
  /** Units of the invoice currency per 1 EUR (ECB reference rate), as a decimal string. */
  rate: string;
  /** Date (YYYY-MM-DD) the ECB published the rate used. */
  rateDate: string | null;
  /** Where the rate comes from — currently always "ECB". */
  source: string;
}

/**
 * E-invoicing: the Peppol directory answer about the buyer when it held the
 * invoice back (`delivery_check`) — e.g. status `not_reachable` (state
 * `not_required`) or `pending` (retried automatically). Kept as the raw object;
 * its keys may grow.
 */
export type ComplianceTransactionDeliveryCheck = Record<string, unknown>;

function toInvoicePdf(value: unknown): ComplianceTransactionInvoicePdf | null {
  const pdf = asRecord(value);
  if (pdf === null) return null;
  return {
    filename: asNullableString(pdf['filename']),
    size: asNullableNumber(pdf['size']),
    attached: pdf['attached'] === true,
  };
}

function toEurEquivalent(value: unknown): ComplianceTransactionEurEquivalent | null {
  const eur = asRecord(value);
  if (eur === null) return null;
  return {
    subtotal: asMoney(eur['subtotal']),
    taxAmount: asMoney(eur['tax_amount']),
    total: asMoney(eur['total']),
    rate: asString(eur['rate']),
    rateDate: asNullableString(eur['rate_date']),
    source: asString(eur['source'], 'ECB'),
  };
}

function toDiscount(value: unknown): ComplianceTransactionDiscount | null {
  const discount = asRecord(value);
  if (discount === null) return null;
  const percent = asNullableNumber(discount['percent']);
  const amount = asNullableNumber(discount['amount']);
  if (percent === null && amount === null) return null;
  return {
    percent,
    amount,
    reason: asNullableString(discount['reason']),
    taxPercent: asNullableNumber(discount['tax_percent']),
    taxCategory: asNullableString(discount['tax_category']),
  };
}

function toInvoiceLines(providerPayload: unknown): ComplianceTransactionInvoiceLine[] {
  const invoice = asRecord(asRecord(providerPayload)?.['invoice']);

  return asRecordList(invoice?.['invoice_lines_attributes']).map((line) => ({
    description: asString(line['description']),
    quantity: asNullableNumber(line['quantity']),
    price: asMoney(line['price']),
    unit: asNullableNumber(line['unit']),
    taxes: asRecordList(line['taxes_attributes']).map((tax) => ({
      name: asString(tax['name']),
      percent: asNullableNumber(tax['percent']),
      category: asNullableString(tax['category']),
      comment: asNullableString(tax['comment']),
    })),
    discount: toDiscount(line['discount']),
  }));
}

/**
 * A recorded compliance transaction (GET/POST /compliance/transactions) — an
 * e-reported transaction (France) or an e-invoice / credit note (Norway).
 *
 * The e-invoicing fields at the end of the constructor are optional so DTOs
 * built from older servers (or by hand) stay valid.
 */
export class ComplianceTransaction {
  constructor(
    public readonly id: number,
    public readonly companyId: number,
    public readonly complianceEnrollmentId: number,
    public readonly country: string,
    public readonly regime: string,
    public readonly transactionType: ComplianceTransactionType,
    public readonly transactionTypeLabel: string,
    public readonly state: ComplianceTransactionState,
    public readonly stateLabel: string,
    public readonly invoiceNumber: string,
    /** Invoice date (YYYY-MM-DD). */
    public readonly invoiceDate: string | null,
    public readonly dueDate: string | null,
    public readonly currency: string,
    public readonly subtotal: string,
    public readonly taxAmount: string,
    public readonly total: string,
    public readonly counterpartyName: string | null,
    public readonly counterpartyCountry: string | null,
    public readonly counterpartyVatNumber: string | null,
    public readonly isPaid: boolean,
    public readonly paidAt: string | null,
    public readonly providerInvoiceId: string | null,
    public readonly submissionError: string | null,
    public readonly reportedAt: string | null,
    /** Associated DGFiP tax report; undefined when the API did not include it. */
    public readonly taxReport: ComplianceTaxReport | undefined,
    public readonly createdAt: string | null,
    public readonly updatedAt: string | null,
    /** Buyer's company register id (Norway: 9-digit organisation number). */
    public readonly counterpartyRegisterId: string | null = null,
    public readonly counterpartyAddress: string | null = null,
    public readonly counterpartyCity: string | null = null,
    public readonly counterpartyPostalcode: string | null = null,
    public readonly counterpartyEmail: string | null = null,
    public readonly buyerReference: string | null = null,
    /** "invoice" or "credit_note" (older servers without the field → "invoice"). */
    public readonly documentType: ComplianceDocumentType = ComplianceDocumentType.INVOICE,
    /** Number of the invoice a credit note corrects. */
    public readonly amendedNumber: string | null = null,
    /** Date of the invoice a credit note corrects (YYYY-MM-DD). */
    public readonly amendedDate: string | null = null,
    /**
     * Latest provider-side delivery state (e.g. "sent", "accepted", "refused",
     * "paid") — richer than `state` for e-invoicing, where delivery continues
     * after submission. Free-form string; null until the provider reports one.
     */
    public readonly providerState: string | null = null,
    /** The stored invoice lines (empty when the server does not include them). */
    public readonly invoiceLines: ComplianceTransactionInvoiceLine[] = [],
    /**
     * E-invoicing: URL of the legal e-invoice document once it was sent; null
     * until then. Download it with `eReporting.getTransactionDocument(id)`.
     */
    public readonly documentUrl: string | null = null,
    /** E-invoicing: Peppol directory answer when the buyer check held the invoice back; null otherwise. */
    public readonly deliveryCheck: ComplianceTransactionDeliveryCheck | null = null,
    /** E-invoicing: the attached seller PDF, or null when none is attached. */
    public readonly invoicePdf: ComplianceTransactionInvoicePdf | null = null,
    /**
     * The customer's own reference (order number, ERP id) for searching; never
     * sent to the buyer or the tax authority. Null when not set.
     */
    public readonly internalReference: string | null = null,
    /**
     * URL of the invoice as a readable PDF (the attached seller PDF or the
     * provider's rendering of the e-invoice); null when no PDF is available.
     * Download it with `eReporting.getTransactionPdf(id)`.
     */
    public readonly pdfUrl: string | null = null,
    /** E-invoicing: the buyer refused the invoice (provider state `refused`) — correct it with a credit note. */
    public readonly buyerRejected: boolean = false,
    /** E-invoicing: the buyer's reason for the rejection, when given. */
    public readonly rejectionReason: string | null = null,
    /**
     * Non-EUR invoices: the amounts in EUR at the ECB reference rate of the
     * invoice date. Null for EUR invoices or when no rate is known.
     */
    public readonly eurEquivalent: ComplianceTransactionEurEquivalent | null = null,
    /** E-invoicing: the discounts on the whole invoice, in the order applied (line discounts are on `invoiceLines`). */
    public readonly discounts: ComplianceTransactionDiscount[] = [],
    /** E-invoicing: the rounding amount on the e-invoice (BT-114, e.g. "0.48"), included in `total`; null without one. */
    public readonly roundingAmount: string | null = null,
    /** "request" (you sent it) or "auto" (balanced automatically for the enrollment); null without a rounding amount. */
    public readonly roundingAmountSource: 'request' | 'auto' | null = null,
  ) {}

  get isCreditNote(): boolean {
    return this.documentType === ComplianceDocumentType.CREDIT_NOTE;
  }

  static fromArray(data: Record<string, unknown>): ComplianceTransaction {
    const taxReport =
      typeof data['tax_report'] === 'object' && data['tax_report'] !== null && !Array.isArray(data['tax_report'])
        ? ComplianceTaxReport.fromArray(data['tax_report'] as Record<string, unknown>)
        : undefined;

    return new ComplianceTransaction(
      asNumber(data['id']),
      asNumber(data['company_id']),
      asNumber(data['compliance_enrollment_id']),
      asString(data['country']),
      asString(data['regime']),
      toComplianceTransactionType(data['transaction_type']),
      asString(data['transaction_type_label']),
      toComplianceTransactionState(data['state']),
      asString(data['state_label']),
      asString(data['invoice_number']),
      asNullableString(data['invoice_date']),
      asNullableString(data['due_date']),
      asString(data['currency'], 'EUR'),
      asMoney(data['subtotal']),
      asMoney(data['tax_amount']),
      asMoney(data['total']),
      asNullableString(data['counterparty_name']),
      asNullableString(data['counterparty_country']),
      asNullableString(data['counterparty_vat_number']),
      data['is_paid'] === true,
      asNullableString(data['paid_at']),
      asNullableString(data['provider_invoice_id']),
      asNullableString(data['submission_error']),
      asNullableString(data['reported_at']),
      taxReport,
      asNullableString(data['created_at']),
      asNullableString(data['updated_at']),
      asNullableString(data['counterparty_register_id']),
      asNullableString(data['counterparty_address']),
      asNullableString(data['counterparty_city']),
      asNullableString(data['counterparty_postalcode']),
      asNullableString(data['counterparty_email']),
      asNullableString(data['buyer_reference']),
      data['document_type'] === undefined || data['document_type'] === null
        ? ComplianceDocumentType.INVOICE
        : toComplianceDocumentType(data['document_type']),
      asNullableString(data['amended_number']),
      asNullableString(data['amended_date']),
      asNullableString(data['provider_state']),
      toInvoiceLines(data['provider_payload']),
      asNullableString(data['document_url']),
      asRecord(data['delivery_check']),
      toInvoicePdf(data['invoice_pdf']),
      asNullableString(data['internal_reference']),
      asNullableString(data['pdf_url']),
      data['buyer_rejected'] === true,
      asNullableString(data['rejection_reason']),
      toEurEquivalent(data['eur_equivalent']),
      (Array.isArray(data['discounts']) ? data['discounts'] : [])
        .map(toDiscount)
        .filter((d): d is ComplianceTransactionDiscount => d !== null),
      data['rounding_amount'] === undefined || data['rounding_amount'] === null
        ? null
        : String(data['rounding_amount']),
      data['rounding_amount_source'] === 'request' || data['rounding_amount_source'] === 'auto'
        ? data['rounding_amount_source']
        : null,
    );
  }
}
