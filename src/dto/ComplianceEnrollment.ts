import { type ComplianceEnrollmentStatus, toComplianceEnrollmentStatus } from '../enums/ComplianceEnrollmentStatus.js';
import { ComplianceService, toComplianceService } from '../enums/ComplianceService.js';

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
 * Contact on your e-invoices (UBL cac:Contact). `email` is null when it was never set separately: the invoices then
 * carry the email address the enrollment was set up with.
 */
export interface ComplianceInvoiceContact {
  readonly email: string | null;
  readonly phone: string | null;
  readonly contactPerson: string | null;
}

function toInvoiceContact(value: unknown): ComplianceInvoiceContact | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  return {
    email: asNullableString(data['email']),
    phone: asNullableString(data['phone']),
    contactPerson: asNullableString(data['contact_person']),
  };
}

/**
 * A compliance enrollment — the merchant's provisioned account for one country
 * and service (GET/POST /compliance/enrollments), e.g. France e-reporting
 * (regime "dgfip_flux10") or Norway e-invoicing (regime "peppol_bis3").
 */
export class ComplianceEnrollment {
  constructor(
    public readonly id: number,
    public readonly companyId: number,
    public readonly country: string,
    public readonly regime: string,
    public readonly provider: string,
    public readonly status: ComplianceEnrollmentStatus,
    public readonly statusLabel: string,
    public readonly statusError: string | null,
    public readonly providerAccountId: string | null,
    public readonly taxId: string | null,
    public readonly companyRegisterId: string | null,
    public readonly companyRegisterScheme: string | null,
    public readonly regimeConfig: Record<string, unknown> | null,
    /** First date transactions are reported for (YYYY-MM-DD). */
    public readonly reportingStartDate: string | null,
    public readonly notificationEmail: string | null,
    public readonly autoSend: boolean,
    public readonly createdAt: string | null,
    public readonly updatedAt: string | null,
    /** Booked service ("e_reporting" / "e_invoicing"); `unknown` when an older server omits it. */
    public readonly service: ComplianceService = ComplianceService.UNKNOWN,
    /** E-invoicing: rounding amounts (BT-114) are enabled for your account. */
    public readonly invoiceRounding: boolean = false,
    /** With `invoiceRounding`: differences up to ±0.99 are balanced automatically (see updateEnrollmentSettings()). */
    public readonly roundingAutoBalance: boolean | null = null,
    /** Contact on your invoices; null when you cannot change it for this enrollment (see updateEnrollmentSettings()). */
    public readonly invoiceContact: ComplianceInvoiceContact | null = null,
  ) {}

  static fromArray(data: Record<string, unknown>): ComplianceEnrollment {
    const regimeConfig =
      typeof data['regime_config'] === 'object' &&
      data['regime_config'] !== null &&
      !Array.isArray(data['regime_config'])
        ? (data['regime_config'] as Record<string, unknown>)
        : null;

    return new ComplianceEnrollment(
      asNumber(data['id']),
      asNumber(data['company_id']),
      asString(data['country']),
      asString(data['regime']),
      asString(data['provider']),
      toComplianceEnrollmentStatus(data['status']),
      asString(data['status_label']),
      asNullableString(data['status_error']),
      asNullableString(data['provider_account_id']),
      asNullableString(data['tax_id']),
      asNullableString(data['company_register_id']),
      asNullableString(data['company_register_scheme']),
      regimeConfig,
      asNullableString(data['reporting_start_date']),
      asNullableString(data['notification_email']),
      data['auto_send'] === true,
      asNullableString(data['created_at']),
      asNullableString(data['updated_at']),
      toComplianceService(data['service']),
      data['invoice_rounding'] === true,
      typeof data['rounding_auto_balance'] === 'boolean' ? data['rounding_auto_balance'] : null,
      toInvoiceContact(data['invoice_contact']),
    );
  }
}
