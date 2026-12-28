import { describe, it, expect } from 'vitest';
import {
  EReportingEndpoint,
  type ComplianceTransactionRequestType,
  type ComplianceEnterpriseSize,
  type CreateComplianceEnrollmentInput,
  type CreateComplianceTransactionInput,
  type NorwayEnrollmentInput,
  type GermanyEnrollmentInput,
  type CreatePeppolEnrollmentInput,
  type ComplianceEInvoiceFormat,
  type ComplianceInvoiceDelivery,
  PEPPOL_PARTICIPANT_SCHEMES,
  type ComplianceRequestService,
  type EReportingInterval,
} from '../../src/endpoints/EReportingEndpoint.js';
import { PaymentMeans } from '../../src/endpoints/EReportingEndpoint.js';
import { InMemoryTokenStorage } from '../../src/http/InMemoryTokenStorage.js';
import { RetryPolicy } from '../../src/http/RetryPolicy.js';
import { Token } from '../../src/dto/Token.js';
import { SequenceHttpClient } from '../fixtures/SequenceHttpClient.js';
import { ComplianceEnrollment } from '../../src/dto/ComplianceEnrollment.js';
import { ComplianceEnrollmentPage } from '../../src/dto/ComplianceEnrollmentPage.js';
import { ComplianceOfferings } from '../../src/dto/ComplianceOfferings.js';
import { ComplianceTaxReport } from '../../src/dto/ComplianceTaxReport.js';
import { ComplianceTaxReportPage } from '../../src/dto/ComplianceTaxReportPage.js';
import { ComplianceTransaction } from '../../src/dto/ComplianceTransaction.js';
import { ComplianceTransactionPage } from '../../src/dto/ComplianceTransactionPage.js';
import { ImportResult } from '../../src/dto/ImportResult.js';
import { RevenueStatistics } from '../../src/dto/RevenueStatistics.js';
import { SireneLookupResult } from '../../src/dto/SireneLookupResult.js';
import { VatRates } from '../../src/dto/VatRates.js';
import { PeppolLookupResult } from '../../src/dto/PeppolLookupResult.js';
import { RegistryCompany } from '../../src/dto/RegistryCompany.js';
import { ComplianceDocumentType } from '../../src/enums/ComplianceDocumentType.js';
import { ComplianceService } from '../../src/enums/ComplianceService.js';
import { PeppolLookupStatus } from '../../src/enums/PeppolLookupStatus.js';
import { ComplianceEnrollmentStatus } from '../../src/enums/ComplianceEnrollmentStatus.js';
import { ComplianceTaxReportState } from '../../src/enums/ComplianceTaxReportState.js';
import { ComplianceTransactionState } from '../../src/enums/ComplianceTransactionState.js';
import { ComplianceTransactionType } from '../../src/enums/ComplianceTransactionType.js';
import { HttpException } from '../../src/exceptions/HttpException.js';
import { TaxoraException } from '../../src/exceptions/TaxoraException.js';
import { ValidationException } from '../../src/exceptions/ValidationException.js';

const BASE_URL = 'https://sandbox.taxora.io/v1';
const API_KEY = 'test-api-key';

const STATS_PAYLOAD = {
  success: true,
  data: {
    range: { date_from: '2026-01-01', date_to: '2026-06-30', interval: 'month' },
    primary_currency: 'EUR',
    is_multi_currency: false,
    totals: { count: 3, subtotal: '350.0000', tax_amount: '60.0000', total: '410.0000' },
    time_series: [
      { bucket: '2026-01', count: 2, subtotal: '300.0000', tax_amount: '60.0000', total: '360.0000' },
      { bucket: '2026-02', count: 1, subtotal: '50.0000', tax_amount: '0.0000', total: '50.0000' },
    ],
    by_type: [{ type: 'b2c_outbound', type_label: 'B2C outbound', count: 2, total: '360.0000' }],
    by_country: [{ country: 'de', count: 2, total: '360.0000' }],
    by_state: [{ state: 'submitted', state_label: 'Submitted', count: 2, total: '360.0000' }],
    by_currency: [{ currency: 'EUR', count: 3, subtotal: '350.0000', tax_amount: '60.0000', total: '410.0000' }],
  },
};

const ENROLLMENT_PAYLOAD = {
  id: 12,
  company_id: 42,
  country: 'fr',
  regime: 'dgfip_flux10',
  provider: 'b2brouter',
  status: 'regime_activated',
  status_label: 'Regime activated',
  status_error: null,
  provider_account_id: '83428',
  tax_id: 'FR32123456789',
  company_register_id: '12345678900012',
  company_register_scheme: '0009',
  regime_config: { naf_code: '47', enterprise_size: 'pme', type_operation: 'mixed' },
  reporting_start_date: '2026-09-01',
  notification_email: 'tax@acme.fr',
  auto_send: true,
  created_at: '2026-07-01T10:00:00+00:00',
  updated_at: '2026-07-01T10:00:05+00:00',
};

const TAX_REPORT_PAYLOAD = {
  id: 7,
  company_id: 42,
  compliance_transaction_id: 99,
  ledger_id: 3,
  country: 'fr',
  regime: 'dgfip_flux10',
  state: 'registered',
  state_label: 'Registered',
  is_terminal: true,
  provider_tax_report_id: 'tr-555',
  provider_ledger_id: 'lg-777',
  base_amount: '100.00',
  tax_amount: '20.00',
  total_amount: '120.00',
  refusal_reason: null,
  registered_at: '2026-07-03T04:00:00+00:00',
  refused_at: null,
  created_at: '2026-07-02T10:00:00+00:00',
  updated_at: '2026-07-03T04:00:00+00:00',
};

const TRANSACTION_PAYLOAD = {
  id: 99,
  company_id: 42,
  compliance_enrollment_id: 12,
  country: 'fr',
  regime: 'dgfip_flux10',
  transaction_type: 'b2c_outbound',
  transaction_type_label: 'B2C outbound',
  state: 'submitted',
  state_label: 'Submitted',
  invoice_number: 'TKT-2026-00001',
  invoice_date: '2026-07-01',
  due_date: null,
  currency: 'EUR',
  subtotal: '100.00',
  tax_amount: '20.00',
  total: '120.00',
  counterparty_name: null,
  counterparty_country: 'de',
  counterparty_vat_number: null,
  is_paid: false,
  paid_at: null,
  provider_invoice_id: 'inv-123',
  submission_error: null,
  reported_at: '2026-07-02T00:00:00+00:00',
  tax_report: TAX_REPORT_PAYLOAD,
  created_at: '2026-07-01T10:00:00+00:00',
  updated_at: '2026-07-02T00:00:00+00:00',
};

function envelope(data: unknown, status = 200): Response {
  return SequenceHttpClient.jsonResponse({ success: true, data }, status);
}

function pageEnvelope(rows: unknown[], meta: Record<string, unknown>, status = 200): Response {
  return envelope({ data: rows, meta }, status);
}

function validEnrollmentInput(): CreateComplianceEnrollmentInput {
  return {
    siret: '12345678900012',
    email: 'tax@acme.fr',
    nafCode: '47',
    enterpriseSize: 'pme',
    typeOperation: 'mixed',
    reportingStartDate: '2026-09-01',
  };
}

function validTransactionInput(): CreateComplianceTransactionInput {
  return {
    complianceEnrollmentId: 12,
    transactionType: 'b2c_outbound',
    invoiceNumber: 'TKT-2026-00001',
    invoiceDate: '2026-07-01',
    subtotal: 100,
    total: 120,
    invoiceLines: [
      {
        description: 'Ticket',
        quantity: 1,
        price: 100,
        taxes: [{ name: 'TVA', percent: 20, category: 'S' }],
      },
    ],
  };
}

function makeEndpoint(responses: Response[]) {
  const storage = new InMemoryTokenStorage();
  storage.set(new Token('test-token', 'Bearer', new Date(Date.now() + 3600_000)));
  const client = new SequenceHttpClient(responses);
  const endpoint = new EReportingEndpoint(BASE_URL, API_KEY, storage, client);
  return { endpoint, client };
}

describe('EReportingEndpoint.getRevenueStatistics', () => {
  it('sends GET to /compliance/revenue-statistics with query params and returns a RevenueStatistics', async () => {
    const { endpoint, client } = makeEndpoint([SequenceHttpClient.jsonResponse(STATS_PAYLOAD)]);

    const result = await endpoint.getRevenueStatistics({
      dateFrom: new Date('2026-01-01T00:00:00'),
      dateTo: '2026-06-30',
      interval: 'month',
      transactionType: 'b2c_outbound',
      state: 'submitted',
    });

    const req = client.requests[0]!;
    expect(req.method).toBe('GET');

    const url = new URL(req.url);
    expect(url.pathname).toBe('/v1/compliance/revenue-statistics');
    expect(url.searchParams.get('date_from')).toBe('2026-01-01');
    expect(url.searchParams.get('date_to')).toBe('2026-06-30');
    expect(url.searchParams.get('interval')).toBe('month');
    expect(url.searchParams.get('transaction_type')).toBe('b2c_outbound');
    expect(url.searchParams.get('state')).toBe('submitted');

    expect(result).toBeInstanceOf(RevenueStatistics);
    expect(result.primaryCurrency).toBe('EUR');
    expect(result.isMultiCurrency).toBe(false);
    expect(result.dateFrom).toBe('2026-01-01');
    expect(result.interval).toBe('month');

    expect(result.totals.count).toBe(3);
    expect(result.totals.total).toBe('410.0000');

    expect(result.timeSeries).toHaveLength(2);
    expect(result.timeSeries[0]!.bucket).toBe('2026-01');
    expect(result.timeSeries[0]!.total).toBe('360.0000');

    expect(result.byType[0]!.type).toBe('b2c_outbound');
    expect(result.byType[0]!.typeLabel).toBe('B2C outbound');
    expect(result.byCountry[0]!.country).toBe('de');
    expect(result.byState[0]!.state).toBe('submitted');
    expect(result.byCurrency[0]!.currency).toBe('EUR');
  });

  it('omits unset query parameters', async () => {
    const { endpoint, client } = makeEndpoint([SequenceHttpClient.jsonResponse(STATS_PAYLOAD)]);

    await endpoint.getRevenueStatistics();

    const url = new URL(client.requests[0]!.url);
    expect(url.search).toBe('');
  });

  it('throws ValidationException on a 422 response', async () => {
    const { endpoint } = makeEndpoint([
      SequenceHttpClient.jsonResponse({ message: 'Validation failed', errors: { interval: ['invalid'] } }, 422),
    ]);

    await expect(endpoint.getRevenueStatistics({ interval: 'month' })).rejects.toBeInstanceOf(ValidationException);
  });

  it('throws TaxoraException without a request on an invalid interval', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.getRevenueStatistics({ interval: 'year' as EReportingInterval })).rejects.toThrow(
      TaxoraException,
    );
    await expect(endpoint.getRevenueStatistics({ interval: 'year' as EReportingInterval })).rejects.toThrow(
      'Invalid statistics interval "year". Expected one of: day, week, month.',
    );
    expect(client.requests).toHaveLength(0);
  });

  it('throws TaxoraException without a request on an invalid string date', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.getRevenueStatistics({ dateFrom: '01.06.2026' })).rejects.toThrow(
      'Invalid date format: "01.06.2026". Expected YYYY-MM-DD.',
    );
    expect(client.requests).toHaveLength(0);
  });
});

describe('EReportingEndpoint.createEnrollment', () => {
  it('sends vat_regime and, with a migration code, migrating + the trimmed code', async () => {
    const { endpoint, client } = makeEndpoint([envelope(ENROLLMENT_PAYLOAD, 201)]);

    await endpoint.createEnrollment({
      ...validEnrollmentInput(),
      vatRegime: 'reel_normal_trimestriel',
      migrationCode: '  MIG-123  ',
    });

    const body = JSON.parse(client.requests[0]!.options?.body as string);
    expect(body.vat_regime).toBe('reel_normal_trimestriel');
    expect(body.migrating).toBe(true);
    expect(body.migration_code).toBe('MIG-123');
  });

  it('rejects an unknown vatRegime and an empty migrationCode before any request', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(
      endpoint.createEnrollment({ ...validEnrollmentInput(), vatRegime: 'monthly' as never }),
    ).rejects.toThrow(/vatRegime/);
    await expect(endpoint.createEnrollment({ ...validEnrollmentInput(), migrationCode: '   ' })).rejects.toThrow(
      /migrationCode/,
    );
    expect(client.requests).toHaveLength(0);
  });

  it('POSTs the snake_case body and returns a ComplianceEnrollment on 201', async () => {
    const { endpoint, client } = makeEndpoint([envelope(ENROLLMENT_PAYLOAD, 201)]);

    const enrollment = await endpoint.createEnrollment({
      country: 'FR',
      siret: '12345678900012',
      vatNumber: 'FR32123456789',
      companyName: 'Acme SARL',
      address: '10 Rue de la Paix',
      city: 'Paris',
      postalcode: '75001',
      province: 'Île-de-France',
      email: 'tax@acme.fr',
      nafCode: '47',
      enterpriseSize: 'pme',
      typeOperation: 'mixed',
      reportingStartDate: new Date('2026-09-01T00:00:00'),
      autoActivate: false,
    });

    const req = client.requests[0]!;
    expect(req.method).toBe('POST');
    expect(req.url).toBe(`${BASE_URL}/compliance/enrollments`);
    const body = JSON.parse(req.options?.body as string);
    expect(body).toEqual({
      email: 'tax@acme.fr',
      naf_code: '47',
      enterprise_size: 'pme',
      type_operation: 'mixed',
      reporting_start_date: '2026-09-01',
      country: 'FR',
      siret: '12345678900012',
      vat_number: 'FR32123456789',
      company_name: 'Acme SARL',
      address: '10 Rue de la Paix',
      city: 'Paris',
      postalcode: '75001',
      province: 'Île-de-France',
      auto_activate: false,
    });

    expect(enrollment).toBeInstanceOf(ComplianceEnrollment);
    expect(enrollment.id).toBe(12);
    expect(enrollment.companyId).toBe(42);
    expect(enrollment.status).toBe(ComplianceEnrollmentStatus.REGIME_ACTIVATED);
    expect(enrollment.statusLabel).toBe('Regime activated');
    expect(enrollment.statusError).toBeNull();
    expect(enrollment.providerAccountId).toBe('83428');
    expect(enrollment.regimeConfig).toEqual({ naf_code: '47', enterprise_size: 'pme', type_operation: 'mixed' });
    expect(enrollment.reportingStartDate).toBe('2026-09-01');
    expect(enrollment.autoSend).toBe(true);
  });

  it('accepts siren instead of siret and omits undefined optionals', async () => {
    const { endpoint, client } = makeEndpoint([envelope(ENROLLMENT_PAYLOAD, 201)]);

    await endpoint.createEnrollment({ ...validEnrollmentInput(), siret: undefined, siren: '123456789' });

    const body = JSON.parse(client.requests[0]!.options?.body as string);
    expect(body.siren).toBe('123456789');
    expect(body).not.toHaveProperty('siret');
    expect(body).not.toHaveProperty('country');
    expect(body).not.toHaveProperty('auto_activate');
  });

  it('throws TaxoraException without a request when both siret and siren are missing', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(
      endpoint.createEnrollment({ ...validEnrollmentInput(), siret: undefined, siren: undefined }),
    ).rejects.toThrow('Either siret or siren is required.');
    expect(client.requests).toHaveLength(0);
  });

  it('throws TaxoraException without a request on wrong siret/siren lengths', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.createEnrollment({ ...validEnrollmentInput(), siret: '123' })).rejects.toThrow(
      'siret must be exactly 14 characters.',
    );
    await expect(
      endpoint.createEnrollment({ ...validEnrollmentInput(), siret: undefined, siren: '1234' }),
    ).rejects.toThrow('siren must be exactly 9 characters.');
    expect(client.requests).toHaveLength(0);
  });

  it('throws TaxoraException without a request on an invalid email', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.createEnrollment({ ...validEnrollmentInput(), email: '   ' })).rejects.toThrow(
      'email must be a valid email address.',
    );
    await expect(endpoint.createEnrollment({ ...validEnrollmentInput(), email: 'not-an-email' })).rejects.toThrow(
      'email must be a valid email address.',
    );
    expect(client.requests).toHaveLength(0);
  });

  it('throws TaxoraException without a request on an invalid nafCode', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.createEnrollment({ ...validEnrollmentInput(), nafCode: '4' })).rejects.toThrow(
      'nafCode must be exactly 2 digits, e.g. "47".',
    );
    await expect(endpoint.createEnrollment({ ...validEnrollmentInput(), nafCode: '47.11D' })).rejects.toThrow(
      TaxoraException,
    );
    expect(client.requests).toHaveLength(0);
  });

  it('throws TaxoraException without a request on invalid enterpriseSize / typeOperation / country / date', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(
      endpoint.createEnrollment({ ...validEnrollmentInput(), enterpriseSize: 'huge' as ComplianceEnterpriseSize }),
    ).rejects.toThrow('Invalid enterpriseSize "huge". Expected one of: micro, pme, eti, ge.');
    await expect(
      endpoint.createEnrollment({
        ...validEnrollmentInput(),
        typeOperation: 'stuff' as CreateComplianceEnrollmentInput['typeOperation'],
      }),
    ).rejects.toThrow('Invalid typeOperation "stuff". Expected one of: services, goods, mixed.');
    await expect(endpoint.createEnrollment({ ...validEnrollmentInput(), country: 'FRA' })).rejects.toThrow(
      'country must be a 2-character ISO 3166-1 alpha-2 code.',
    );
    await expect(
      endpoint.createEnrollment({ ...validEnrollmentInput(), reportingStartDate: '01.09.2026' }),
    ).rejects.toThrow('Invalid date format: "01.09.2026". Expected YYYY-MM-DD.');
    expect(client.requests).toHaveLength(0);
  });

  it('throws ValidationException with mapped errors on 422', async () => {
    const { endpoint } = makeEndpoint([
      SequenceHttpClient.jsonResponse(
        { message: 'Validation failed', errors: { siret: ['The siret field must be 14 characters.'] } },
        422,
      ),
    ]);

    const error = await endpoint.createEnrollment(validEnrollmentInput()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValidationException);
    expect((error as ValidationException).getErrors()).toEqual({ siret: ['The siret field must be 14 characters.'] });
  });

  it('throws HttpException on a 502 provider error', async () => {
    const { endpoint } = makeEndpoint([
      SequenceHttpClient.jsonResponse({ error: 'Provider error: account creation failed' }, 502),
    ]);

    const error = await endpoint.createEnrollment(validEnrollmentInput()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatusCode()).toBe(502);
    expect((error as HttpException).getResponseBody()).toContain('account creation failed');
  });
});

describe('EReportingEndpoint.listEnrollments', () => {
  it('GETs the default pagination and unwraps the double envelope', async () => {
    const { endpoint, client } = makeEndpoint([
      pageEnvelope([ENROLLMENT_PAYLOAD], { current_page: 1, per_page: 25, total: 3, last_page: 1 }),
    ]);

    const page = await endpoint.listEnrollments();

    expect(client.requests[0]!.method).toBe('GET');
    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/enrollments?page=1&per_page=25`);

    expect(page).toBeInstanceOf(ComplianceEnrollmentPage);
    expect(page.length).toBe(1);
    expect(page.currentPage).toBe(1);
    expect(page.perPage).toBe(25);
    expect(page.total).toBe(3);
    expect(page.lastPage).toBe(1);
    expect(page.rows[0]!.status).toBe(ComplianceEnrollmentStatus.REGIME_ACTIVATED);
    expect([...page]).toHaveLength(1);
  });

  it('includes non-default pagination in the query string', async () => {
    const { endpoint, client } = makeEndpoint([pageEnvelope([], {})]);

    await endpoint.listEnrollments(3, 50);

    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/enrollments?page=3&per_page=50`);
  });

  it('falls back to defaults on an empty page without meta', async () => {
    const { endpoint } = makeEndpoint([pageEnvelope([], {})]);

    const page = await endpoint.listEnrollments();

    expect(page.length).toBe(0);
    expect(page.currentPage).toBe(1);
    expect(page.perPage).toBe(0);
    expect(page.total).toBe(0);
    expect(page.lastPage).toBe(1);
  });
});

describe('EReportingEndpoint enrollments by country', () => {
  it('filters the list by country and service', async () => {
    const { endpoint, client } = makeEndpoint([pageEnvelope([], {})]);

    await endpoint.listEnrollments(1, 25, { country: 'no', service: 'e_invoicing' });

    expect(client.requests[0]!.url).toBe(
      `${BASE_URL}/compliance/enrollments?page=1&per_page=25&country=NO&service=e_invoicing`,
    );
  });

  it('GETs the enrollment for a country', async () => {
    const { endpoint, client } = makeEndpoint([envelope({ ...ENROLLMENT_PAYLOAD, id: 4711 })]);

    const enrollment = await endpoint.getEnrollmentForCountry('no', 'e_invoicing');

    expect(client.requests[0]!.method).toBe('GET');
    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/enrollments/country/NO?service=e_invoicing`);
    expect(enrollment).toBeInstanceOf(ComplianceEnrollment);
    expect(enrollment!.id).toBe(4711);
  });

  it('resolves to null when the country has no enrollment in this environment', async () => {
    const { endpoint, client } = makeEndpoint([
      SequenceHttpClient.jsonResponse({ error: 'No enrollment for NO', code: 'no_enrollment_for_country' }, 404),
    ]);

    await expect(endpoint.getEnrollmentForCountry('NO')).resolves.toBeNull();
    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/enrollments/country/NO`);
  });

  it('throws HttpException 409 when the service is ambiguous', async () => {
    const { endpoint } = makeEndpoint([
      SequenceHttpClient.jsonResponse({ error: 'FR has more than one service', code: 'service_required' }, 409),
    ]);

    const error = await endpoint.getEnrollmentForCountry('FR').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatusCode()).toBe(409);
    expect((error as HttpException).getResponseBody()).toContain('service_required');
  });

  it('validates country and service before any request', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.getEnrollmentForCountry('Norway')).rejects.toThrow('ISO 3166-1 alpha-2');
    await expect(endpoint.getEnrollmentForCountry('NO', 'unknown' as unknown as 'e_invoicing')).rejects.toThrow(
      TaxoraException,
    );
    expect(client.requests).toHaveLength(0);
  });
});

describe('EReportingEndpoint.getEnrollment', () => {
  it('GETs a single enrollment and coerces an unrecognized status to unknown', async () => {
    const { endpoint, client } = makeEndpoint([envelope({ ...ENROLLMENT_PAYLOAD, status: 'brand-new-status' })]);

    const enrollment = await endpoint.getEnrollment(12);

    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/enrollments/12`);
    expect(enrollment.status).toBe(ComplianceEnrollmentStatus.UNKNOWN);
  });

  it('throws TaxoraException without a request on a non-positive id', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.getEnrollment(0)).rejects.toThrow('id must be a positive integer.');
    await expect(endpoint.getEnrollment(-3)).rejects.toThrow(TaxoraException);
    expect(client.requests).toHaveLength(0);
  });

  it('throws HttpException on 404', async () => {
    const { endpoint } = makeEndpoint([SequenceHttpClient.jsonResponse({ error: 'Enrollment not found' }, 404)]);

    const error = await endpoint.getEnrollment(999).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatusCode()).toBe(404);
  });
});

describe('EReportingEndpoint.sireneLookup', () => {
  it('GETs /compliance/sirene-lookup with the URL-encoded query and returns a SireneLookupResult', async () => {
    const { endpoint, client } = makeEndpoint([
      envelope({
        company_name: 'Acme SARL',
        siren: '123456789',
        siret: '12345678900012',
        naf_code: '47',
        naf_full: '47.11D',
        enterprise_size: 'pme',
        address: '10 Rue de la Paix',
        city: 'Paris',
        postalcode: '75001',
      }),
    ]);

    const result = await endpoint.sireneLookup('123 456 789');

    expect(client.requests[0]!.method).toBe('GET');
    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/sirene-lookup?q=123+456+789`);

    expect(result).toBeInstanceOf(SireneLookupResult);
    expect(result.companyName).toBe('Acme SARL');
    expect(result.siren).toBe('123456789');
    expect(result.siret).toBe('12345678900012');
    expect(result.nafCode).toBe('47');
    expect(result.nafFull).toBe('47.11D');
    expect(result.enterpriseSize).toBe('pme');
    expect(result.postalcode).toBe('75001');
  });

  it('maps missing optional fields to null', async () => {
    const { endpoint } = makeEndpoint([envelope({ company_name: 'Acme SARL', siren: '123456789' })]);

    const result = await endpoint.sireneLookup('FR32123456789');

    expect(result.siret).toBeNull();
    expect(result.nafCode).toBeNull();
    expect(result.enterpriseSize).toBeNull();
    expect(result.address).toBeNull();
  });

  it('throws TaxoraException without a request when q is empty', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.sireneLookup('   ')).rejects.toThrow('q must not be empty.');
    expect(client.requests).toHaveLength(0);
  });

  it('throws ValidationException on a 422 (unextractable SIREN)', async () => {
    const { endpoint } = makeEndpoint([
      SequenceHttpClient.jsonResponse({ error: 'Could not extract a valid 9-digit SIREN from the input.' }, 422),
    ]);

    const error = await endpoint.sireneLookup('nonsense').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValidationException);
    expect((error as ValidationException).message).toBe('Could not extract a valid 9-digit SIREN from the input.');
  });

  it('throws HttpException on a 429 rate limit', async () => {
    const { endpoint } = makeEndpoint([SequenceHttpClient.jsonResponse({ message: 'Too Many Attempts.' }, 429)]);

    const error = await endpoint.sireneLookup('123456789').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatusCode()).toBe(429);
  });
});

describe('EReportingEndpoint.createTransaction', () => {
  it('sends payment means by name and the already paid amount', async () => {
    const { endpoint, client } = makeEndpoint([envelope(TRANSACTION_PAYLOAD, 201)]);
    const input = validTransactionInput();

    await endpoint.createTransaction({
      ...input,
      paymentMethod: PaymentMeans.ONLINE_PAYMENT,
      paymentMethodText: 'PayPal',
      paidAmount: input.total,
    });

    const body = JSON.parse(client.requests[0]!.options?.body as string);
    expect(body.payment_method).toBe('online_payment');
    expect(body.payment_method_text).toBe('PayPal');
    expect(body.paid_amount).toBe(input.total);
  });

  it('takes payment services by name without a text and leaves the other values as they were', async () => {
    const { endpoint, client } = makeEndpoint(Array.from({ length: 6 }, () => envelope(TRANSACTION_PAYLOAD, 201)));
    const input = validTransactionInput();

    await endpoint.createTransaction({ ...input, paymentMethod: 'klarna' });
    await endpoint.createTransaction({ ...input, paymentMethod: 'bankTransfer_IBAN' });
    await endpoint.createTransaction({ ...input, paymentMethod: 'klarna', paymentMethodText: 'Klarna Rechnung' });
    await endpoint.updateTransaction(5, { paymentMethod: 'paypal' });
    await endpoint.createTransaction({ ...input, paymentMethod: PaymentMeans.CASH });
    await endpoint.createTransaction({ ...input, paymentMethod: 58 });

    const sent = client.requests.map((r) => {
      const body = JSON.parse(r.options?.body as string);
      return [body.payment_method, body.payment_method_text];
    });
    expect(sent).toEqual([
      ['klarna', undefined],
      ['bankTransfer_IBAN', undefined],
      ['klarna', 'Klarna Rechnung'],
      ['paypal', undefined],
      ['cash', undefined],
      [58, undefined],
    ]);
  });

  it('sends the own NOK VAT amount only when given and refuses a non-finite one', async () => {
    const { endpoint, client } = makeEndpoint([envelope(TRANSACTION_PAYLOAD, 201), envelope(TRANSACTION_PAYLOAD, 201)]);
    const input = validTransactionInput();

    await endpoint.createTransaction({ ...input, currency: 'EUR', taxAmountInTaxCurrency: 293.13 });
    await endpoint.createTransaction(input);

    expect(JSON.parse(client.requests[0]!.options?.body as string).tax_amount_in_tax_currency).toBe(293.13);
    expect(JSON.parse(client.requests[1]!.options?.body as string)).not.toHaveProperty('tax_amount_in_tax_currency');

    await expect(endpoint.createTransaction({ ...input, taxAmountInTaxCurrency: Number.NaN })).rejects.toThrow(
      'taxAmountInTaxCurrency must be a number.',
    );
    expect(client.requests).toHaveLength(2);
  });

  it('refuses blank payment means, a missing service name and overpayment before any request', async () => {
    const { endpoint, client } = makeEndpoint([]);
    const input = validTransactionInput();

    await expect(endpoint.createTransaction({ ...input, paymentMethod: ' ' })).rejects.toThrow(/Invalid paymentMethod/);
    await expect(endpoint.createTransaction({ ...input, paymentMethod: 'Online_Payment' })).rejects.toThrow(
      /paymentMethodText/,
    );
    await expect(endpoint.createTransaction({ ...input, paymentMethod: PaymentMeans.OTHER })).rejects.toThrow(
      /paymentMethodText/,
    );
    await expect(endpoint.createTransaction({ ...input, paidAmount: input.total + 1 })).rejects.toThrow(/paidAmount/);
    expect(client.requests).toHaveLength(0);
  });

  it('POSTs the snake_case body with nested invoice_lines_attributes/taxes_attributes and returns the DTO on 201', async () => {
    const { endpoint, client } = makeEndpoint([envelope(TRANSACTION_PAYLOAD, 201)]);

    const tx = await endpoint.createTransaction({
      complianceEnrollmentId: 12,
      transactionType: 'crossborder_outbound',
      invoiceNumber: 'TKT-2026-00001',
      invoiceDate: new Date('2026-07-01T00:00:00'),
      dueDate: '2026-07-31',
      currency: 'EUR',
      subtotal: 100,
      taxAmount: 20,
      total: 120,
      counterpartyName: 'Kunde GmbH',
      counterpartyCountry: 'de',
      counterpartyVatNumber: 'DE123456789',
      providerContactId: 'contact-1',
      invoiceLines: [
        {
          description: 'Ticket',
          quantity: 2,
          price: 50,
          unit: 9,
          taxes: [{ name: 'TVA', percent: 0, category: 'E', comment: 'VATEX-EU-O' }],
        },
      ],
      paymentMethod: 1,
      remittanceInformation: 'RF18 5390 0754 7034',
      paymentMethodText: 'Bank transfer',
      paymentTerms: '30 days net',
      submitNow: false,
    });

    const req = client.requests[0]!;
    expect(req.method).toBe('POST');
    expect(req.url).toBe(`${BASE_URL}/compliance/transactions`);
    const body = JSON.parse(req.options?.body as string);
    expect(body).toEqual({
      compliance_enrollment_id: 12,
      transaction_type: 'crossborder_outbound',
      invoice_number: 'TKT-2026-00001',
      invoice_date: '2026-07-01',
      due_date: '2026-07-31',
      currency: 'EUR',
      subtotal: 100,
      tax_amount: 20,
      total: 120,
      counterparty_name: 'Kunde GmbH',
      counterparty_country: 'DE',
      counterparty_vat_number: 'DE123456789',
      provider_contact_id: 'contact-1',
      invoice_lines_attributes: [
        {
          description: 'Ticket',
          quantity: 2,
          price: 50,
          unit: 9,
          taxes_attributes: [{ name: 'TVA', percent: 0, category: 'E', comment: 'VATEX-EU-O' }],
        },
      ],
      payment_method: 1,
      remittance_information: 'RF18 5390 0754 7034',
      payment_method_text: 'Bank transfer',
      payment_terms: '30 days net',
      submit_now: false,
    });

    expect(tx).toBeInstanceOf(ComplianceTransaction);
    expect(tx.id).toBe(99);
    expect(tx.transactionType).toBe(ComplianceTransactionType.B2C_OUTBOUND);
    expect(tx.state).toBe(ComplianceTransactionState.SUBMITTED);
    expect(tx.subtotal).toBe('100.00');
    expect(tx.taxAmount).toBe('20.00');
    expect(tx.total).toBe('120.00');
    expect(tx.taxReport).toBeInstanceOf(ComplianceTaxReport);
    expect(tx.taxReport!.state).toBe(ComplianceTaxReportState.REGISTERED);
  });

  it('accepts a 200 idempotent replay of an already-recorded invoice', async () => {
    const { endpoint } = makeEndpoint([envelope(TRANSACTION_PAYLOAD, 200)]);

    const tx = await endpoint.createTransaction(validTransactionInput());

    expect(tx.id).toBe(99);
    expect(tx.invoiceNumber).toBe('TKT-2026-00001');
  });

  it('omits undefined optional fields from the body', async () => {
    const { endpoint, client } = makeEndpoint([envelope(TRANSACTION_PAYLOAD, 201)]);

    await endpoint.createTransaction(validTransactionInput());

    const body = JSON.parse(client.requests[0]!.options?.body as string);
    expect(Object.keys(body).sort()).toEqual([
      'compliance_enrollment_id',
      'invoice_date',
      'invoice_lines_attributes',
      'invoice_number',
      'subtotal',
      'total',
      'transaction_type',
    ]);
    expect(body.invoice_lines_attributes[0]).not.toHaveProperty('unit');
    expect(body.invoice_lines_attributes[0].taxes_attributes[0]).not.toHaveProperty('comment');
  });

  it('throws TaxoraException without a request on an invalid transactionType', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(
      endpoint.createTransaction({
        ...validTransactionInput(),
        transactionType: 'b2x_sideways' as ComplianceTransactionRequestType,
      }),
    ).rejects.toThrow(
      'Invalid transactionType "b2x_sideways". Expected one of: b2c_outbound, b2b_domestic_outbound, ' +
        'b2b_domestic_inbound, crossborder_outbound, crossborder_inbound.',
    );
    expect(client.requests).toHaveLength(0);
  });

  it('throws TaxoraException without a request on an invalid invoiceNumber', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.createTransaction({ ...validTransactionInput(), invoiceNumber: '  ' })).rejects.toThrow(
      'invoiceNumber must not be empty.',
    );
    await expect(
      endpoint.createTransaction({ ...validTransactionInput(), invoiceNumber: 'X'.repeat(51) }),
    ).rejects.toThrow('invoiceNumber must not exceed 50 characters.');
    expect(client.requests).toHaveLength(0);
  });

  it('throws TaxoraException without a request on empty lines or taxes (with the failing index)', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.createTransaction({ ...validTransactionInput(), invoiceLines: [] })).rejects.toThrow(
      'invoiceLines must contain at least one line.',
    );
    await expect(
      endpoint.createTransaction({
        ...validTransactionInput(),
        invoiceLines: [
          { description: 'A', quantity: 1, price: 10, taxes: [{ name: 'TVA', percent: 20, category: 'S' }] },
          { description: 'B', quantity: 1, price: 10, taxes: [] },
        ],
      }),
    ).rejects.toThrow('invoiceLines[1].taxes must contain at least one tax.');
    expect(client.requests).toHaveLength(0);
  });

  it('throws TaxoraException without a request on invalid currency / counterpartyCountry / enrollment id', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.createTransaction({ ...validTransactionInput(), currency: 'EURO' })).rejects.toThrow(
      'currency must be an ISO 4217 code, three letters',
    );
    await expect(
      endpoint.createTransaction({ ...validTransactionInput(), counterpartyCountry: 'DEU' }),
    ).rejects.toThrow('counterpartyCountry must be an ISO 3166-1 alpha-2 code, two letters');
    await expect(endpoint.createTransaction({ ...validTransactionInput(), complianceEnrollmentId: 0 })).rejects.toThrow(
      'complianceEnrollmentId must be a positive integer.',
    );
    expect(client.requests).toHaveLength(0);
  });

  it('throws ValidationException with the error bag on 422', async () => {
    const { endpoint } = makeEndpoint([
      SequenceHttpClient.jsonResponse(
        {
          message: 'Validation failed',
          errors: { 'invoice_lines_attributes.0.taxes_attributes.0.comment': ['A VATEX code is required.'] },
        },
        422,
      ),
    ]);

    const error = await endpoint.createTransaction(validTransactionInput()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValidationException);
    expect((error as ValidationException).getErrors()).toEqual({
      'invoice_lines_attributes.0.taxes_attributes.0.comment': ['A VATEX code is required.'],
    });
  });

  it('throws HttpException on a 502 provider error', async () => {
    const { endpoint } = makeEndpoint([
      SequenceHttpClient.jsonResponse({ error: 'Provider error: invoice rejected' }, 502),
    ]);

    const error = await endpoint.createTransaction(validTransactionInput()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatusCode()).toBe(502);
  });
});

describe('EReportingEndpoint.listTransactions', () => {
  it('GETs without a query string when no filters are given', async () => {
    const { endpoint, client } = makeEndpoint([pageEnvelope([], {})]);

    await endpoint.listTransactions();

    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/transactions`);
  });

  it('serializes all filters as snake_case query params (Date objects formatted)', async () => {
    const { endpoint, client } = makeEndpoint([
      pageEnvelope([TRANSACTION_PAYLOAD], { current_page: 2, per_page: 10, total: 21, last_page: 3 }),
    ]);

    const page = await endpoint.listTransactions({
      dateFrom: new Date('2026-01-01T00:00:00'),
      dateTo: '2026-06-30',
      state: 'submitted',
      transactionType: 'b2c_outbound',
      page: 2,
      perPage: 10,
    });

    expect(client.requests[0]!.url).toBe(
      `${BASE_URL}/compliance/transactions` +
        '?date_from=2026-01-01&date_to=2026-06-30&state=submitted&transaction_type=b2c_outbound&page=2&per_page=10',
    );

    expect(page).toBeInstanceOf(ComplianceTransactionPage);
    expect(page.length).toBe(1);
    expect(page.currentPage).toBe(2);
    expect(page.total).toBe(21);
    expect(page.lastPage).toBe(3);
    expect(page.rows[0]!.taxReport?.id).toBe(7);
  });

  it('coerces unrecognized state/type in rows to unknown', async () => {
    const { endpoint } = makeEndpoint([
      pageEnvelope(
        [{ ...TRANSACTION_PAYLOAD, state: 'teleporting', transaction_type: 'b2x_sideways', tax_report: null }],
        {},
      ),
    ]);

    const page = await endpoint.listTransactions();

    expect(page.rows[0]!.state).toBe(ComplianceTransactionState.UNKNOWN);
    expect(page.rows[0]!.transactionType).toBe(ComplianceTransactionType.UNKNOWN);
    expect(page.rows[0]!.taxReport).toBeUndefined();
  });

  it('throws TaxoraException without a request on an invalid string date', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.listTransactions({ dateFrom: '2026/01/01' })).rejects.toThrow(
      'Invalid date format: "2026/01/01". Expected YYYY-MM-DD.',
    );
    expect(client.requests).toHaveLength(0);
  });
});

describe('EReportingEndpoint.getTransaction', () => {
  it('GETs a single transaction by id', async () => {
    const { endpoint, client } = makeEndpoint([envelope(TRANSACTION_PAYLOAD)]);

    const tx = await endpoint.getTransaction(99);

    expect(client.requests[0]!.method).toBe('GET');
    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/transactions/99`);
    expect(tx.invoiceNumber).toBe('TKT-2026-00001');
    expect(tx.reportedAt).toBe('2026-07-02T00:00:00+00:00');
  });

  it('throws TaxoraException without a request on a non-positive id', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.getTransaction(0)).rejects.toThrow('id must be a positive integer.');
    expect(client.requests).toHaveLength(0);
  });

  it('throws HttpException on invalid JSON', async () => {
    const { endpoint } = makeEndpoint([SequenceHttpClient.textResponse('<html>oops</html>')]);

    await expect(endpoint.getTransaction(99)).rejects.toThrow('Invalid JSON response');
  });
});

describe('EReportingEndpoint.updateTransaction', () => {
  it('PUTs only the provided fields', async () => {
    const { endpoint, client } = makeEndpoint([envelope(TRANSACTION_PAYLOAD)]);

    const tx = await endpoint.updateTransaction(99, {
      invoiceNumber: 'TKT-2026-00002',
      total: 130,
      invoiceLines: [
        { description: 'Ticket', quantity: 1, price: 130, taxes: [{ name: 'TVA', percent: 20, category: 'S' }] },
      ],
    });

    const req = client.requests[0]!;
    expect(req.method).toBe('PUT');
    expect(req.url).toBe(`${BASE_URL}/compliance/transactions/99`);
    const body = JSON.parse(req.options?.body as string);
    expect(body).toEqual({
      invoice_number: 'TKT-2026-00002',
      total: 130,
      invoice_lines_attributes: [
        {
          description: 'Ticket',
          quantity: 1,
          price: 130,
          taxes_attributes: [{ name: 'TVA', percent: 20, category: 'S' }],
        },
      ],
    });

    expect(tx).toBeInstanceOf(ComplianceTransaction);
  });

  it('throws TaxoraException without a request on invalid provided fields', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.updateTransaction(99, { invoiceNumber: '' })).rejects.toThrow(
      'invoiceNumber must not be empty.',
    );
    await expect(endpoint.updateTransaction(99, { invoiceLines: [] })).rejects.toThrow(
      'invoiceLines must contain at least one line.',
    );
    await expect(endpoint.updateTransaction(0, {})).rejects.toThrow('id must be a positive integer.');
    expect(client.requests).toHaveLength(0);
  });

  it('PUTs the own NOK VAT amount so a pending transaction can be submitted again', async () => {
    const { endpoint, client } = makeEndpoint([envelope(TRANSACTION_PAYLOAD)]);

    await endpoint.updateTransaction(99, { taxAmountInTaxCurrency: 300.5 });

    expect(JSON.parse(client.requests[0]!.options?.body as string)).toEqual({ tax_amount_in_tax_currency: 300.5 });
  });

  it('throws ValidationException when the transaction is no longer pending (422)', async () => {
    const { endpoint } = makeEndpoint([
      SequenceHttpClient.jsonResponse({ error: 'Only pending transactions can be edited' }, 422),
    ]);

    const error = await endpoint.updateTransaction(99, { total: 130 }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValidationException);
    expect((error as ValidationException).message).toBe('Only pending transactions can be edited');
  });
});

describe('EReportingEndpoint.deleteTransaction', () => {
  it('DELETEs and resolves void on a body-less 204', async () => {
    const { endpoint, client } = makeEndpoint([new Response(null, { status: 204 })]);

    await expect(endpoint.deleteTransaction(99)).resolves.toBeUndefined();

    const req = client.requests[0]!;
    expect(req.method).toBe('DELETE');
    expect(req.url).toBe(`${BASE_URL}/compliance/transactions/99`);
    expect(req.options?.body).toBeUndefined();
  });

  it('throws TaxoraException without a request on a non-positive id', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.deleteTransaction(-1)).rejects.toThrow('id must be a positive integer.');
    expect(client.requests).toHaveLength(0);
  });

  it('throws ValidationException when the transaction is no longer pending (422)', async () => {
    const { endpoint } = makeEndpoint([
      SequenceHttpClient.jsonResponse({ error: 'Only pending transactions can be deleted' }, 422),
    ]);

    const error = await endpoint.deleteTransaction(99).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValidationException);
    expect((error as ValidationException).message).toBe('Only pending transactions can be deleted');
  });

  it('throws HttpException on 404', async () => {
    const { endpoint } = makeEndpoint([SequenceHttpClient.jsonResponse({ error: 'Transaction not found' }, 404)]);

    const error = await endpoint.deleteTransaction(99).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatusCode()).toBe(404);
  });
});

describe('EReportingEndpoint.submitTransaction', () => {
  it('POSTs to /compliance/transactions/{id}/submit and returns the updated DTO', async () => {
    const { endpoint, client } = makeEndpoint([envelope(TRANSACTION_PAYLOAD)]);

    const tx = await endpoint.submitTransaction(99);

    const req = client.requests[0]!;
    expect(req.method).toBe('POST');
    expect(req.url).toBe(`${BASE_URL}/compliance/transactions/99/submit`);
    expect(req.options?.body).toBeUndefined();
    expect(tx.state).toBe(ComplianceTransactionState.SUBMITTED);
    expect(tx.providerInvoiceId).toBe('inv-123');
  });

  it('throws TaxoraException without a request on a non-positive id', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.submitTransaction(0)).rejects.toThrow('id must be a positive integer.');
    expect(client.requests).toHaveLength(0);
  });

  it('throws ValidationException when the transaction is already submitted (422)', async () => {
    const { endpoint } = makeEndpoint([
      SequenceHttpClient.jsonResponse({ error: 'Transaction is already submitted and cannot be re-submitted' }, 422),
    ]);

    const error = await endpoint.submitTransaction(99).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValidationException);
    expect((error as ValidationException).message).toBe('Transaction is already submitted and cannot be re-submitted');
  });

  it('throws HttpException on a 502 provider error', async () => {
    const { endpoint } = makeEndpoint([SequenceHttpClient.jsonResponse({ error: 'Provider error: timeout' }, 502)]);

    const error = await endpoint.submitTransaction(99).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatusCode()).toBe(502);
  });
});

describe('EReportingEndpoint.importTransactions', () => {
  const CSV_CONTENT =
    'invoice_number;invoice_date;transaction_type;subtotal;total;line_description;line_quantity;line_price;tax_name;tax_percent;tax_category\n' +
    'INV-1;2026-07-01;b2c_outbound;100;120;Ticket;1;100;TVA;20;S\n';

  it('POSTs multipart form data with the enrollment id and CSV file', async () => {
    const { endpoint, client } = makeEndpoint([
      envelope({ created: 1, skipped_duplicates: 2, errors: ['Row 3 (INV-2): column count mismatch'] }),
    ]);

    const result = await endpoint.importTransactions(12, CSV_CONTENT, 'july.csv');

    const req = client.requests[0]!;
    expect(req.method).toBe('POST');
    expect(req.url).toBe(`${BASE_URL}/compliance/transactions/import`);

    const form = req.options?.body as FormData;
    expect(form).toBeInstanceOf(FormData);
    expect(form.get('compliance_enrollment_id')).toBe('12');
    const file = form.get('file') as File;
    expect(file.name).toBe('july.csv');
    expect(await file.text()).toBe(CSV_CONTENT);

    // Content-Type must be left to fetch so the multipart boundary is set.
    const headers = req.options?.headers as Record<string, string>;
    expect(headers['Content-Type']).toBeUndefined();
    expect(headers['x-api-key']).toBe(API_KEY);
    expect(headers['Authorization']).toBe('Bearer test-token');

    expect(result).toBeInstanceOf(ImportResult);
    expect(result.created).toBe(1);
    expect(result.skippedDuplicates).toBe(2);
    expect(result.errors).toEqual(['Row 3 (INV-2): column count mismatch']);
  });

  it('defaults the filename to transactions.csv', async () => {
    const { endpoint, client } = makeEndpoint([envelope({ created: 1, skipped_duplicates: 0, errors: [] })]);

    await endpoint.importTransactions(12, CSV_CONTENT);

    const form = client.requests[0]!.options?.body as FormData;
    expect((form.get('file') as File).name).toBe('transactions.csv');
  });

  it('throws TaxoraException without a request on empty content or a non-positive enrollment id', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.importTransactions(12, '   ')).rejects.toThrow('csvContent must not be empty.');
    await expect(endpoint.importTransactions(0, CSV_CONTENT)).rejects.toThrow(
      'enrollmentId must be a positive integer.',
    );
    expect(client.requests).toHaveLength(0);
  });

  it('throws ValidationException on 422 (missing columns)', async () => {
    const { endpoint } = makeEndpoint([
      SequenceHttpClient.jsonResponse({ error: 'Missing CSV columns: tax_category' }, 422),
    ]);

    const error = await endpoint.importTransactions(12, CSV_CONTENT).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValidationException);
    expect((error as ValidationException).message).toBe('Missing CSV columns: tax_category');
  });
});

describe('EReportingEndpoint.getVatRates', () => {
  const VAT_RATES_PAYLOAD = {
    country: 'FR',
    currency: 'EUR',
    rates: [
      { percent: 20, category: 'S', label_key: 'fr_standard', tax_name: 'TVA' },
      { percent: 0, category: 'E', label_key: 'exempt', tax_name: 'TVA', requires_vatex: true },
    ],
  };

  it('GETs /compliance/vat-rates without a query when no country is given', async () => {
    const { endpoint, client } = makeEndpoint([envelope(VAT_RATES_PAYLOAD)]);

    const rates = await endpoint.getVatRates();

    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/vat-rates`);

    expect(rates).toBeInstanceOf(VatRates);
    expect(rates.country).toBe('FR');
    expect(rates.currency).toBe('EUR');
    expect(rates.rates).toHaveLength(2);
    expect(rates.rates[0]).toEqual({
      percent: 20,
      category: 'S',
      labelKey: 'fr_standard',
      taxName: 'TVA',
      requiresVatex: false,
    });
    expect(rates.rates[1]!.requiresVatex).toBe(true);
  });

  it('passes the country as a query param', async () => {
    const { endpoint, client } = makeEndpoint([envelope(VAT_RATES_PAYLOAD)]);

    await endpoint.getVatRates('FR');

    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/vat-rates?country=FR`);
  });

  it('throws HttpException on 403 when the feature is not granted', async () => {
    const { endpoint } = makeEndpoint([SequenceHttpClient.jsonResponse({ error: 'Forbidden' }, 403)]);

    const error = await endpoint.getVatRates().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatusCode()).toBe(403);
  });
});

describe('EReportingEndpoint.listTaxReports', () => {
  it('GETs the default pagination and unwraps the double envelope', async () => {
    const { endpoint, client } = makeEndpoint([
      pageEnvelope([TAX_REPORT_PAYLOAD], { current_page: 1, per_page: 25, total: 1, last_page: 1 }),
    ]);

    const page = await endpoint.listTaxReports();

    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/tax-reports?page=1&per_page=25`);

    expect(page).toBeInstanceOf(ComplianceTaxReportPage);
    expect(page.length).toBe(1);
    expect(page.rows[0]!.state).toBe(ComplianceTaxReportState.REGISTERED);
    expect(page.rows[0]!.isTerminal).toBe(true);
    expect(page.rows[0]!.baseAmount).toBe('100.00');
    expect(page.rows[0]!.totalAmount).toBe('120.00');
  });

  it('includes the state filter in the query string', async () => {
    const { endpoint, client } = makeEndpoint([pageEnvelope([], {})]);

    await endpoint.listTaxReports(2, 10, 'refused');

    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/tax-reports?page=2&per_page=10&state=refused`);
  });

  it('falls back to defaults on an empty page without meta', async () => {
    const { endpoint } = makeEndpoint([pageEnvelope([], {})]);

    const page = await endpoint.listTaxReports();

    expect(page.length).toBe(0);
    expect(page.currentPage).toBe(1);
    expect(page.perPage).toBe(0);
    expect(page.total).toBe(0);
    expect(page.lastPage).toBe(1);
  });
});

describe('EReportingEndpoint.getTaxReport', () => {
  it('GETs a single tax report and coerces an unrecognized state to unknown', async () => {
    const { endpoint, client } = makeEndpoint([envelope({ ...TAX_REPORT_PAYLOAD, state: 'vaporized' })]);

    const report = await endpoint.getTaxReport(7);

    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/tax-reports/7`);
    expect(report).toBeInstanceOf(ComplianceTaxReport);
    expect(report.state).toBe(ComplianceTaxReportState.UNKNOWN);
    expect(report.complianceTransactionId).toBe(99);
    expect(report.refusalReason).toBeNull();
  });

  it('throws TaxoraException without a request on a non-positive id', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.getTaxReport(0)).rejects.toThrow('id must be a positive integer.');
    expect(client.requests).toHaveLength(0);
  });

  it('throws HttpException on a 500 error', async () => {
    const { endpoint } = makeEndpoint([SequenceHttpClient.jsonResponse({ message: 'Internal Server Error' }, 500)]);

    await expect(endpoint.getTaxReport(7)).rejects.toThrow(HttpException);
  });
});

describe('EReportingEndpoint.requestEReportingAccess', () => {
  it('POSTs the provided fields and resolves void', async () => {
    const { endpoint, client } = makeEndpoint([SequenceHttpClient.jsonResponse({ success: true })]);

    await expect(
      endpoint.requestEReportingAccess({
        name: 'Max Mustermann',
        email: 'max@example.com',
        company: 'Example GmbH',
        phone: '+43 660 1234567',
        message: 'Please activate e-reporting.',
        language: 'de',
      }),
    ).resolves.toBeUndefined();

    const req = client.requests[0]!;
    expect(req.method).toBe('POST');
    expect(req.url).toBe(`${BASE_URL}/compliance/e-reporting-request`);
    expect(JSON.parse(req.options?.body as string)).toEqual({
      name: 'Max Mustermann',
      email: 'max@example.com',
      company: 'Example GmbH',
      phone: '+43 660 1234567',
      message: 'Please activate e-reporting.',
      language: 'de',
    });
  });

  it('sends an empty body when called without input', async () => {
    const { endpoint, client } = makeEndpoint([SequenceHttpClient.jsonResponse({ success: true })]);

    await endpoint.requestEReportingAccess();

    expect(JSON.parse(client.requests[0]!.options?.body as string)).toEqual({});
  });

  it('throws HttpException when the API rejects the request (400)', async () => {
    const { endpoint } = makeEndpoint([SequenceHttpClient.jsonResponse({ error: 'Email is required.' }, 400)]);

    const error = await endpoint.requestEReportingAccess().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatusCode()).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// Per-country services / Norway e-invoicing (EHF / Peppol BIS 3.0)
// ---------------------------------------------------------------------------

const NORWAY_ENROLLMENT_PAYLOAD = {
  ...ENROLLMENT_PAYLOAD,
  id: 13,
  country: 'no',
  regime: 'peppol_bis3',
  service: 'e_invoicing',
  tax_id: 'NO923609016MVA',
  company_register_id: '923609016',
  company_register_scheme: '0192',
  regime_config: { vat_registered: true, enterprise_register: true, reception: false },
  reporting_start_date: null,
};

const NORWAY_TRANSACTION_PAYLOAD = {
  ...TRANSACTION_PAYLOAD,
  id: 100,
  compliance_enrollment_id: 13,
  country: 'no',
  regime: 'peppol_bis3',
  transaction_type: 'b2b_domestic_outbound',
  currency: 'NOK',
  counterparty_name: 'EQUINOR ASA',
  counterparty_country: 'NO',
  counterparty_register_id: '923609016',
  counterparty_address: 'Forusbeen 50',
  counterparty_city: 'STAVANGER',
  counterparty_postalcode: '4035',
  counterparty_email: 'ap@equinor.example',
  buyer_reference: 'PO-4711',
  document_type: 'credit_note',
  amended_number: 'NO-2026-0001',
  amended_date: '2026-09-01',
  provider_state: 'accepted',
  provider_payload: {
    invoice: {
      invoice_lines_attributes: [
        {
          description: 'Consulting',
          quantity: 2,
          price: 1000,
          taxes_attributes: [{ name: 'MVA', percent: 25, category: 'S' }],
        },
      ],
    },
  },
  tax_report: null,
};

function validNorwayEnrollmentInput(): NorwayEnrollmentInput {
  return {
    orgNumber: 'NO 923 609 016 MVA',
    companyName: 'Acme AS',
    address: 'Karl Johans gate 1',
    city: 'Oslo',
    postalcode: '0154',
    email: 'faktura@acme.no',
  };
}

function norwayTransactionInput(): CreateComplianceTransactionInput {
  return {
    complianceEnrollmentId: 13,
    transactionType: 'b2b_domestic_outbound',
    invoiceNumber: 'NO-2026-0002',
    invoiceDate: '2026-09-20',
    currency: 'NOK',
    subtotal: 2000,
    taxAmount: 500,
    total: 2500,
    counterpartyName: 'EQUINOR ASA',
    counterpartyCountry: 'NO',
    counterpartyRegisterId: '923609016',
    invoiceLines: [
      { description: 'Consulting', quantity: 2, price: 1000, taxes: [{ name: 'MVA', percent: 25, category: 'S' }] },
    ],
  };
}

describe('EReportingEndpoint Norway enrollment', () => {
  it('createNorwayEnrollment POSTs the Norway body with the org number normalized', async () => {
    const { endpoint, client } = makeEndpoint([envelope(NORWAY_ENROLLMENT_PAYLOAD, 201)]);

    const enrollment = await endpoint.createNorwayEnrollment({
      ...validNorwayEnrollmentInput(),
      service: 'e_invoicing',
      regime: 'peppol_bis3',
      vatNumber: 'NO923609016MVA',
      province: 'Oslo',
      vatRegistered: true,
      enterpriseRegister: true,
      reception: false,
      legalCountry: 'no',
      reportingStartDate: new Date('2026-10-01T00:00:00'),
      autoActivate: false,
    });

    const req = client.requests[0]!;
    expect(req.method).toBe('POST');
    expect(req.url).toBe(`${BASE_URL}/compliance/enrollments`);
    expect(JSON.parse(req.options?.body as string)).toEqual({
      country: 'NO',
      org_number: '923609016',
      company_name: 'Acme AS',
      address: 'Karl Johans gate 1',
      city: 'Oslo',
      postalcode: '0154',
      email: 'faktura@acme.no',
      service: 'e_invoicing',
      regime: 'peppol_bis3',
      vat_number: 'NO923609016MVA',
      province: 'Oslo',
      vat_registered: true,
      enterprise_register: true,
      reception: false,
      legal_country: 'NO',
      reporting_start_date: '2026-10-01',
      auto_activate: false,
    });

    expect(enrollment).toBeInstanceOf(ComplianceEnrollment);
    expect(enrollment.service).toBe(ComplianceService.E_INVOICING);
    expect(enrollment.regime).toBe('peppol_bis3');
    expect(enrollment.companyRegisterScheme).toBe('0192');
  });

  it('createEnrollment routes a country "NO" input to the Norway body and omits unset optionals', async () => {
    const { endpoint, client } = makeEndpoint([envelope(NORWAY_ENROLLMENT_PAYLOAD, 201)]);

    await endpoint.createEnrollment({ ...validNorwayEnrollmentInput(), country: 'NO' });

    const body = JSON.parse(client.requests[0]!.options?.body as string);
    expect(body).toEqual({
      country: 'NO',
      org_number: '923609016',
      company_name: 'Acme AS',
      address: 'Karl Johans gate 1',
      city: 'Oslo',
      postalcode: '0154',
      email: 'faktura@acme.no',
    });
    expect(body).not.toHaveProperty('naf_code');
  });

  it('rejects an invalid org number before sending', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(
      endpoint.createNorwayEnrollment({ ...validNorwayEnrollmentInput(), orgNumber: '923609017' }),
    ).rejects.toThrow('orgNumber must be a valid 9-digit Norwegian organisation number (mod-11 check digit).');
    await expect(
      endpoint.createNorwayEnrollment({ ...validNorwayEnrollmentInput(), orgNumber: undefined as unknown as string }),
    ).rejects.toThrow(TaxoraException);
    expect(client.requests).toHaveLength(0);
  });

  it('rejects missing Norway fields, bad email, service and legalCountry before sending', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(
      endpoint.createNorwayEnrollment({ ...validNorwayEnrollmentInput(), companyName: ' ' }),
    ).rejects.toThrow('companyName is required for a Norway enrollment.');
    await expect(
      endpoint.createNorwayEnrollment({ ...validNorwayEnrollmentInput(), city: undefined as unknown as string }),
    ).rejects.toThrow('city is required for a Norway enrollment.');
    await expect(endpoint.createNorwayEnrollment({ ...validNorwayEnrollmentInput(), email: 'nope' })).rejects.toThrow(
      'email must be a valid email address.',
    );
    await expect(
      endpoint.createNorwayEnrollment({
        ...validNorwayEnrollmentInput(),
        service: 'e_magic' as ComplianceRequestService,
      }),
    ).rejects.toThrow('Invalid service "e_magic". Expected one of: e_reporting, e_invoicing.');
    await expect(
      endpoint.createNorwayEnrollment({ ...validNorwayEnrollmentInput(), legalCountry: 'NOR' }),
    ).rejects.toThrow('legalCountry must be a 2-character ISO 3166-1 alpha-2 code.');
    expect(client.requests).toHaveLength(0);
  });

  it('keeps France enrollments backwards compatible and passes an optional service', async () => {
    const { endpoint, client } = makeEndpoint([envelope(ENROLLMENT_PAYLOAD, 201), envelope(ENROLLMENT_PAYLOAD, 201)]);

    await endpoint.createEnrollment(validEnrollmentInput());
    await endpoint.createEnrollment({ ...validEnrollmentInput(), country: 'FR', service: 'e_reporting' });

    const first = JSON.parse(client.requests[0]!.options?.body as string);
    expect(first).not.toHaveProperty('service');
    expect(first).not.toHaveProperty('org_number');
    const second = JSON.parse(client.requests[1]!.options?.body as string);
    expect(second.service).toBe('e_reporting');
    expect(second.country).toBe('FR');

    await expect(
      endpoint.createEnrollment({ ...validEnrollmentInput(), service: 'x' as ComplianceRequestService }),
    ).rejects.toThrow('Invalid service "x".');
  });

  it('surfaces a 403 service_not_active as HttpException with the code in the body', async () => {
    const { endpoint } = makeEndpoint([
      SequenceHttpClient.jsonResponse(
        {
          success: false,
          message: 'E-invoicing is not active for your account.',
          code: 'service_not_active',
          service: 'e_invoicing',
        },
        403,
      ),
    ]);

    const error = await endpoint.createNorwayEnrollment(validNorwayEnrollmentInput()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatusCode()).toBe(403);
    expect((error as HttpException).message).toBe('E-invoicing is not active for your account.');
    expect(JSON.parse((error as HttpException).getResponseBody()).code).toBe('service_not_active');
  });

  it('parses the service on list and falls back to unknown when missing', async () => {
    const { endpoint } = makeEndpoint([pageEnvelope([NORWAY_ENROLLMENT_PAYLOAD, ENROLLMENT_PAYLOAD], {})]);

    const page = await endpoint.listEnrollments();

    expect(page.rows[0]!.service).toBe(ComplianceService.E_INVOICING);
    expect(page.rows[1]!.service).toBe(ComplianceService.UNKNOWN);
  });
});

describe('EReportingEndpoint.registryLookup', () => {
  const REGISTRY_ROW = {
    org_number: '923609016',
    company_name: 'EQUINOR ASA',
    organisation_form: 'ASA',
    vat_registered: true,
    vat_number: 'NO923609016MVA',
    enterprise_register: true,
    bankrupt: false,
    under_liquidation: false,
    address: 'Forusbeen 50',
    postalcode: '4035',
    city: 'STAVANGER',
    country: 'NO',
  };

  it('GETs /compliance/registry-lookup and maps the results', async () => {
    const { endpoint, client } = makeEndpoint([envelope({ results: [REGISTRY_ROW, 'garbage'] })]);

    const results = await endpoint.registryLookup('no', ' NO923609016MVA ');

    const req = client.requests[0]!;
    expect(req.method).toBe('GET');
    const url = new URL(req.url);
    expect(url.pathname).toBe('/v1/compliance/registry-lookup');
    expect(url.searchParams.get('country')).toBe('NO');
    expect(url.searchParams.get('q')).toBe('NO923609016MVA');

    expect(results).toHaveLength(1);
    expect(results[0]).toBeInstanceOf(RegistryCompany);
    expect(results[0]!.companyName).toBe('EQUINOR ASA');
    expect(results[0]!.vatNumber).toBe('NO923609016MVA');
    expect(results[0]!.enterpriseRegister).toBe(true);
  });

  it('searches by name and tolerates a missing results array', async () => {
    const { endpoint, client } = makeEndpoint([envelope({ other: true })]);

    await expect(endpoint.registryLookup('NO', 'Equinor & Co')).resolves.toEqual([]);
    expect(new URL(client.requests[0]!.url).searchParams.get('q')).toBe('Equinor & Co');
  });

  it('throws TaxoraException without a request on empty q, bad country or invalid org number', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.registryLookup('NO', '  ')).rejects.toThrow('q must not be empty.');
    await expect(endpoint.registryLookup('NOR', 'Equinor')).rejects.toThrow(
      'country must be a 2-character ISO 3166-1 alpha-2 code.',
    );
    await expect(endpoint.registryLookup('NO', '923609017')).rejects.toThrow(
      'Invalid Norwegian organisation number "923609017" (check digit).',
    );
    expect(client.requests).toHaveLength(0);
  });

  it('throws HttpException on 404 / 429 and ValidationException on 422', async () => {
    const { endpoint } = makeEndpoint([
      SequenceHttpClient.jsonResponse({ success: false, message: 'No company found for "x".' }, 404),
      SequenceHttpClient.jsonResponse({ message: 'Too Many Attempts.' }, 429),
      SequenceHttpClient.jsonResponse({ success: false, error: 'Registry lookup is available for: NO.' }, 422),
    ]);

    const notFound = await endpoint.registryLookup('NO', 'x').catch((e: unknown) => e);
    expect((notFound as HttpException).getStatusCode()).toBe(404);
    const limited = await endpoint.registryLookup('NO', 'x').catch((e: unknown) => e);
    expect((limited as HttpException).getStatusCode()).toBe(429);
    const invalid = await endpoint.registryLookup('SE', 'x').catch((e: unknown) => e);
    expect(invalid).toBeInstanceOf(ValidationException);
    expect((invalid as ValidationException).message).toBe('Registry lookup is available for: NO.');
  });
});

describe('EReportingEndpoint.peppolLookup', () => {
  const PEPPOL_PAYLOAD = {
    status: 'reachable',
    reachable: true,
    country: 'NO',
    scheme: '0192',
    id: '923609016',
    document_types: ['xml.ubl.invoice.bis3', 'xml.ubl.credit_note.bis3'],
    transport_type_code: 'peppol',
    checked_at: '2026-09-25T10:00:00+00:00',
  };

  it('GETs /compliance/peppol-lookup with the normalized org number', async () => {
    const { endpoint, client } = makeEndpoint([envelope(PEPPOL_PAYLOAD)]);

    const result = await endpoint.peppolLookup('no', 'NO 923 609 016 MVA');

    const url = new URL(client.requests[0]!.url);
    expect(client.requests[0]!.method).toBe('GET');
    expect(url.pathname).toBe('/v1/compliance/peppol-lookup');
    expect(url.searchParams.get('country')).toBe('NO');
    expect(url.searchParams.get('id')).toBe('923609016');
    expect(url.searchParams.has('scheme')).toBe(false);

    expect(result).toBeInstanceOf(PeppolLookupResult);
    expect(result.status).toBe(PeppolLookupStatus.REACHABLE);
    expect(result.reachable).toBe(true);
    expect(result.documentTypes).toEqual(['xml.ubl.invoice.bis3', 'xml.ubl.credit_note.bis3']);
    expect(result.transportTypeCode).toBe('peppol');
  });

  it('maps a pending result and passes an explicit scheme', async () => {
    const { endpoint, client } = makeEndpoint([
      envelope({
        ...PEPPOL_PAYLOAD,
        status: 'pending',
        reachable: null,
        document_types: [],
        transport_type_code: null,
      }),
    ]);

    const result = await endpoint.peppolLookup('NO', '923609016', '0192');

    expect(new URL(client.requests[0]!.url).searchParams.get('scheme')).toBe('0192');
    expect(result.status).toBe(PeppolLookupStatus.PENDING);
    expect(result.isPending).toBe(true);
    expect(result.reachable).toBeNull();
  });

  it('does not org-number-check ids under another scheme', async () => {
    const { endpoint, client } = makeEndpoint([
      envelope({ ...PEPPOL_PAYLOAD, status: 'not_reachable', reachable: false, scheme: '0088', id: '7300010000001' }),
    ]);

    const result = await endpoint.peppolLookup('NO', '7300010000001', '0088');

    expect(new URL(client.requests[0]!.url).searchParams.get('id')).toBe('7300010000001');
    expect(result.status).toBe(PeppolLookupStatus.NOT_REACHABLE);
    expect(result.reachable).toBe(false);
  });

  it('throws TaxoraException without a request on invalid input', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.peppolLookup('NO', '923609017')).rejects.toThrow(
      'Invalid Norwegian organisation number "923609017".',
    );
    await expect(endpoint.peppolLookup('NO', ' ')).rejects.toThrow('id must not be empty.');
    await expect(endpoint.peppolLookup('NO', '923609016', '192')).rejects.toThrow(
      'scheme must be a 4-digit Peppol identifier scheme, e.g. "0192".',
    );
    await expect(endpoint.peppolLookup('', '923609016')).rejects.toThrow(
      'country must be a 2-character ISO 3166-1 alpha-2 code.',
    );
    expect(client.requests).toHaveLength(0);
  });

  it('retries a 502 provider error (GET) and then throws HttpException', async () => {
    const storage = new InMemoryTokenStorage();
    storage.set(new Token('test-token', 'Bearer', new Date(Date.now() + 3600_000)));
    const failure = () => SequenceHttpClient.jsonResponse({ success: false, error: 'Provider error: timeout' }, 502);
    const client = new SequenceHttpClient([failure(), failure()]);
    const endpoint = new EReportingEndpoint(
      BASE_URL,
      API_KEY,
      storage,
      client,
      new RetryPolicy({ maxAttempts: 2, sleeper: () => undefined }),
    );

    const error = await endpoint.peppolLookup('NO', '923609016').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatusCode()).toBe(502);
    expect(client.requests).toHaveLength(2);
  });
});

describe('EReportingEndpoint Norway transactions', () => {
  it('POSTs the buyer/document fields as snake_case and parses the e-invoicing response fields', async () => {
    const { endpoint, client } = makeEndpoint([envelope(NORWAY_TRANSACTION_PAYLOAD, 201)]);

    const tx = await endpoint.createTransaction({
      ...norwayTransactionInput(),
      counterpartyAddress: 'Forusbeen 50',
      counterpartyCity: 'STAVANGER',
      counterpartyPostalcode: '4035',
      counterpartyEmail: 'ap@equinor.example',
      buyerReference: 'PO-4711',
      isCreditNote: true,
      amendedNumber: 'NO-2026-0001',
      amendedDate: new Date('2026-09-01T00:00:00'),
      extraInfo: 'Credit for returned goods',
    });

    const body = JSON.parse(client.requests[0]!.options?.body as string);
    expect(body).toMatchObject({
      compliance_enrollment_id: 13,
      transaction_type: 'b2b_domestic_outbound',
      currency: 'NOK',
      counterparty_name: 'EQUINOR ASA',
      counterparty_country: 'NO',
      counterparty_register_id: '923609016',
      counterparty_address: 'Forusbeen 50',
      counterparty_city: 'STAVANGER',
      counterparty_postalcode: '4035',
      counterparty_email: 'ap@equinor.example',
      buyer_reference: 'PO-4711',
      is_credit_note: true,
      amended_number: 'NO-2026-0001',
      amended_date: '2026-09-01',
      extra_info: 'Credit for returned goods',
    });

    expect(tx.counterpartyRegisterId).toBe('923609016');
    expect(tx.counterpartyAddress).toBe('Forusbeen 50');
    expect(tx.counterpartyCity).toBe('STAVANGER');
    expect(tx.counterpartyPostalcode).toBe('4035');
    expect(tx.counterpartyEmail).toBe('ap@equinor.example');
    expect(tx.buyerReference).toBe('PO-4711');
    expect(tx.documentType).toBe(ComplianceDocumentType.CREDIT_NOTE);
    expect(tx.isCreditNote).toBe(true);
    expect(tx.amendedNumber).toBe('NO-2026-0001');
    expect(tx.amendedDate).toBe('2026-09-01');
    expect(tx.providerState).toBe('accepted');
    expect(tx.invoiceLines).toHaveLength(1);
    expect(tx.invoiceLines[0]!.price).toBe('1000');
    expect(tx.invoiceLines[0]!.taxes[0]!.name).toBe('MVA');
  });

  it('omits unset buyer fields (France bodies unchanged)', async () => {
    const { endpoint, client } = makeEndpoint([envelope(TRANSACTION_PAYLOAD, 201)]);

    const tx = await endpoint.createTransaction(validTransactionInput());

    const body = JSON.parse(client.requests[0]!.options?.body as string);
    for (const key of ['counterparty_register_id', 'buyer_reference', 'is_credit_note', 'amended_date', 'extra_info']) {
      expect(body).not.toHaveProperty(key);
    }
    expect(tx.documentType).toBe(ComplianceDocumentType.INVOICE);
    expect(tx.providerState).toBeNull();
  });

  it('PUTs the buyer fields on update', async () => {
    const { endpoint, client } = makeEndpoint([envelope(NORWAY_TRANSACTION_PAYLOAD)]);

    await endpoint.updateTransaction(100, { counterpartyRegisterId: '974760673', buyerReference: 'PO-1' });

    expect(client.requests[0]!.method).toBe('PUT');
    expect(JSON.parse(client.requests[0]!.options?.body as string)).toEqual({
      counterparty_register_id: '974760673',
      buyer_reference: 'PO-1',
    });
  });

  it('throws TaxoraException without a request on invalid buyer fields', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(
      endpoint.createTransaction({ ...norwayTransactionInput(), counterpartyRegisterId: '923609017' }),
    ).rejects.toThrow('counterpartyRegisterId must be a valid 9-digit Norwegian organisation number');
    await expect(
      endpoint.createTransaction({ ...norwayTransactionInput(), counterpartyRegisterId: 'x'.repeat(31) }),
    ).rejects.toThrow('counterpartyRegisterId must not exceed 30 characters.');
    await expect(
      endpoint.createTransaction({ ...norwayTransactionInput(), counterpartyEmail: 'nope' }),
    ).rejects.toThrow('counterpartyEmail must be a valid email address.');
    await expect(
      endpoint.createTransaction({ ...norwayTransactionInput(), buyerReference: 'x'.repeat(101) }),
    ).rejects.toThrow('buyerReference must not exceed 100 characters.');
    await expect(
      endpoint.createTransaction({ ...norwayTransactionInput(), amendedNumber: 'x'.repeat(51) }),
    ).rejects.toThrow('amendedNumber must not exceed 50 characters.');
    await expect(
      endpoint.createTransaction({ ...norwayTransactionInput(), extraInfo: 'x'.repeat(1001) }),
    ).rejects.toThrow('extraInfo must not exceed 1000 characters.');
    await expect(
      endpoint.createTransaction({
        ...norwayTransactionInput(),
        isCreditNote: true,
        amendedNumber: 'NO-1',
        amendedDate: '01.09.2026',
      }),
    ).rejects.toThrow('Invalid date format: "01.09.2026". Expected YYYY-MM-DD.');
    await expect(endpoint.updateTransaction(100, { counterpartyEmail: '' })).rejects.toThrow(
      'counterpartyEmail must be a valid email address.',
    );
    expect(client.requests).toHaveLength(0);
  });

  it('does not check-digit validate a register id of a non-Norwegian buyer', async () => {
    const { endpoint, client } = makeEndpoint([envelope(TRANSACTION_PAYLOAD, 201)]);

    await endpoint.createTransaction({ ...validTransactionInput(), counterpartyRegisterId: '12345678900012' });

    expect(JSON.parse(client.requests[0]!.options?.body as string).counterparty_register_id).toBe('12345678900012');
  });

  it('surfaces the backend Norway rules (422) as ValidationException', async () => {
    const { endpoint } = makeEndpoint([
      SequenceHttpClient.jsonResponse(
        {
          message: "The buyer's Norwegian organisation number is required for e-invoicing in Norway.",
          errors: {
            counterparty_register_id: [
              "The buyer's Norwegian organisation number is required for e-invoicing in Norway.",
            ],
          },
        },
        422,
      ),
    ]);

    const error = await endpoint
      .createTransaction({ ...norwayTransactionInput(), counterpartyRegisterId: undefined })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValidationException);
    expect((error as ValidationException).getErrors()).toHaveProperty('counterparty_register_id');
  });

  it('listTransactions serializes the enrollment and country filters', async () => {
    const { endpoint, client } = makeEndpoint([pageEnvelope([NORWAY_TRANSACTION_PAYLOAD], {})]);

    const page = await endpoint.listTransactions({ complianceEnrollmentId: 13, country: 'no', perPage: 50 });

    expect(client.requests[0]!.url).toBe(
      `${BASE_URL}/compliance/transactions?compliance_enrollment_id=13&country=NO&per_page=50`,
    );
    expect(page.rows[0]!.providerState).toBe('accepted');
  });

  it('listTransactions rejects an invalid enrollment id or country without a request', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.listTransactions({ complianceEnrollmentId: 0 })).rejects.toThrow(
      'complianceEnrollmentId must be a positive integer.',
    );
    await expect(endpoint.listTransactions({ country: 'NOR' })).rejects.toThrow(
      'country must be a 2-character ISO 3166-1 alpha-2 code.',
    );
    expect(client.requests).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Germany (ZUGFeRD / XRechnung) and Peppol countries (BE, NL, AT, IE, DK, SE, FI, EE, GB)
// ---------------------------------------------------------------------------

function validGermanyEnrollmentInput(): GermanyEnrollmentInput {
  return {
    vatNumber: 'de 123 456 789',
    companyName: 'Acme GmbH',
    address: 'Hauptstraße 1',
    city: 'Berlin',
    postalcode: '10115',
    email: 'rechnung@acme.de',
  };
}

function validPeppolEnrollmentInput(): CreatePeppolEnrollmentInput {
  return {
    country: 'BE',
    vatNumber: 'BE 0123456789',
    peppolId: '0208:0123456789',
    companyName: 'Acme BV',
    address: 'Rue de la Loi 1',
    city: 'Brussels',
    postalcode: '1000',
    email: 'invoice@acme.be',
  };
}

function germanyTransactionInput(): CreateComplianceTransactionInput {
  return {
    complianceEnrollmentId: 21,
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
    invoiceLines: [
      { description: 'Beratung', quantity: 1, price: 1000, taxes: [{ name: 'USt', percent: 19, category: 'S' }] },
    ],
  };
}

describe('EReportingEndpoint Germany and Peppol enrollments', () => {
  it('createGermanyEnrollment sends the seller contact and the compacted IBAN', async () => {
    const { endpoint, client } = makeEndpoint([envelope(ENROLLMENT_PAYLOAD, 201)]);

    await endpoint.createGermanyEnrollment({
      ...validGermanyEnrollmentInput(),
      contactPerson: ' Erika Muster ',
      phone: '+49 30 123456',
      iban: 'de89 3704 0044 0532 0130 00',
      bic: 'cobadeffxxx',
    });

    const body = JSON.parse(client.requests[0]!.options?.body as string);
    expect(body.contact_person).toBe('Erika Muster');
    expect(body.phone).toBe('+49 30 123456');
    expect(body.iban).toBe('DE89370400440532013000');
    expect(body.bic).toBe('COBADEFFXXX');
  });

  it('createGermanyEnrollment rejects an invalid IBAN before any request', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(
      endpoint.createGermanyEnrollment({ ...validGermanyEnrollmentInput(), iban: 'not-an-iban' }),
    ).rejects.toThrow(/iban/);
    expect(client.requests).toHaveLength(0);
  });

  it('createGermanyEnrollment POSTs the Germany body with the VAT number compacted', async () => {
    const { endpoint, client } = makeEndpoint([envelope({ ...ENROLLMENT_PAYLOAD, country: 'de' }, 201)]);

    const enrollment = await endpoint.createGermanyEnrollment({
      ...validGermanyEnrollmentInput(),
      service: 'e_invoicing',
      province: 'Berlin',
      reportingStartDate: new Date('2026-12-01T00:00:00'),
      autoActivate: false,
    });

    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/enrollments`);
    expect(JSON.parse(client.requests[0]!.options?.body as string)).toEqual({
      country: 'DE',
      vat_number: 'DE123456789',
      company_name: 'Acme GmbH',
      address: 'Hauptstraße 1',
      city: 'Berlin',
      postalcode: '10115',
      email: 'rechnung@acme.de',
      service: 'e_invoicing',
      province: 'Berlin',
      reporting_start_date: '2026-12-01',
      auto_activate: false,
    });
    expect(enrollment).toBeInstanceOf(ComplianceEnrollment);
  });

  it('createEnrollment routes "de" to the Germany body without France fields', async () => {
    const { endpoint, client } = makeEndpoint([envelope(ENROLLMENT_PAYLOAD, 201)]);

    await endpoint.createEnrollment({ ...validGermanyEnrollmentInput(), country: 'de' as 'DE' });

    const body = JSON.parse(client.requests[0]!.options?.body as string);
    expect(body.country).toBe('DE');
    expect(body).not.toHaveProperty('naf_code');
    expect(body).not.toHaveProperty('peppol_id');
  });

  it('rejects an invalid German VAT number and missing fields before sending', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(
      endpoint.createGermanyEnrollment({ ...validGermanyEnrollmentInput(), vatNumber: 'DE12345678' }),
    ).rejects.toThrow('vatNumber must be a German VAT number: DE + 9 digits (e.g. DE123456789).');
    await expect(
      endpoint.createGermanyEnrollment({ ...validGermanyEnrollmentInput(), vatNumber: 'AT123456789' }),
    ).rejects.toThrow(TaxoraException);
    await expect(
      endpoint.createGermanyEnrollment({ ...validGermanyEnrollmentInput(), postalcode: ' ' }),
    ).rejects.toThrow('postalcode is required for a Germany enrollment.');
    await expect(endpoint.createGermanyEnrollment({ ...validGermanyEnrollmentInput(), email: 'nope' })).rejects.toThrow(
      'email must be a valid email address.',
    );
    expect(client.requests).toHaveLength(0);
  });

  it('createEnrollment POSTs the Peppol body for a Peppol country', async () => {
    const { endpoint, client } = makeEndpoint([envelope({ ...ENROLLMENT_PAYLOAD, country: 'be' }, 201)]);

    await endpoint.createEnrollment({ ...validPeppolEnrollmentInput(), reception: true, regime: 'peppol_bis3' });

    expect(JSON.parse(client.requests[0]!.options?.body as string)).toEqual({
      country: 'BE',
      vat_number: 'BE0123456789',
      peppol_id: '0208:0123456789',
      company_name: 'Acme BV',
      address: 'Rue de la Loi 1',
      city: 'Brussels',
      postalcode: '1000',
      email: 'invoice@acme.be',
      reception: true,
      regime: 'peppol_bis3',
    });
  });

  it('accepts a bare Peppol id and a GB VAT number', async () => {
    const { endpoint, client } = makeEndpoint([envelope(ENROLLMENT_PAYLOAD, 201)]);

    await endpoint.createEnrollment({
      ...validPeppolEnrollmentInput(),
      country: 'GB',
      vatNumber: 'GB123456789',
      peppolId: '123456789',
    });

    const body = JSON.parse(client.requests[0]!.options?.body as string);
    expect(body.country).toBe('GB');
    expect(body.peppol_id).toBe('123456789');
    expect(PEPPOL_PARTICIPANT_SCHEMES.GB).toBe('9932');
  });

  it('rejects a foreign VAT number, a missing or too long Peppol id before sending', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(
      endpoint.createEnrollment({ ...validPeppolEnrollmentInput(), country: 'NL', vatNumber: 'BE0123456789' }),
    ).rejects.toThrow('vatNumber must be a NL VAT number starting with "NL".');
    await expect(endpoint.createEnrollment({ ...validPeppolEnrollmentInput(), peppolId: ' ' })).rejects.toThrow(
      'peppolId is required for a Peppol enrollment ("scheme:value" or the value under scheme 0208).',
    );
    await expect(
      endpoint.createEnrollment({ ...validPeppolEnrollmentInput(), peppolId: 'x'.repeat(61) }),
    ).rejects.toThrow('peppolId must not exceed 60 characters.');
    await expect(endpoint.createEnrollment({ ...validPeppolEnrollmentInput(), city: '' })).rejects.toThrow(
      'city is required for a Peppol enrollment.',
    );
    expect(client.requests).toHaveLength(0);
  });
});

describe('EReportingEndpoint Germany and Peppol transactions', () => {
  it('POSTs eInvoiceFormat and delivery for Germany', async () => {
    const { endpoint, client } = makeEndpoint([envelope(TRANSACTION_PAYLOAD, 201)]);

    await endpoint.createTransaction({
      ...germanyTransactionInput(),
      eInvoiceFormat: 'xrechnung',
      delivery: 'download',
      buyerReference: '04011000-1234512345-06',
    });

    expect(JSON.parse(client.requests[0]!.options?.body as string)).toMatchObject({
      counterparty_name: 'Beispiel GmbH',
      counterparty_country: 'DE',
      counterparty_address: 'Musterweg 5',
      counterparty_city: 'München',
      counterparty_postalcode: '80331',
      buyer_reference: '04011000-1234512345-06',
      e_invoice_format: 'xrechnung',
      delivery: 'download',
    });
  });

  it('omits eInvoiceFormat and delivery when unset and PUTs them on update', async () => {
    const { endpoint, client } = makeEndpoint([envelope(TRANSACTION_PAYLOAD, 201), envelope(TRANSACTION_PAYLOAD)]);

    await endpoint.createTransaction({ ...germanyTransactionInput(), counterpartyEmail: 'ap@beispiel.de' });
    await endpoint.updateTransaction(100, { eInvoiceFormat: 'zugferd', delivery: 'email' });

    const created = JSON.parse(client.requests[0]!.options?.body as string);
    expect(created).not.toHaveProperty('e_invoice_format');
    expect(created).not.toHaveProperty('delivery');
    expect(JSON.parse(client.requests[1]!.options?.body as string)).toEqual({
      e_invoice_format: 'zugferd',
      delivery: 'email',
    });
  });

  it('rejects an unknown eInvoiceFormat or delivery without a request', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(
      endpoint.createTransaction({
        ...germanyTransactionInput(),
        eInvoiceFormat: 'pdf' as ComplianceEInvoiceFormat,
      }),
    ).rejects.toThrow('Invalid eInvoiceFormat "pdf". Expected one of: zugferd, xrechnung.');
    await expect(endpoint.updateTransaction(100, { delivery: 'post' as ComplianceInvoiceDelivery })).rejects.toThrow(
      'Invalid delivery "post". Expected one of: email, download.',
    );
    expect(client.requests).toHaveLength(0);
  });

  it('sends the buyer Peppol id as counterparty_register_id for a Peppol country', async () => {
    const { endpoint, client } = makeEndpoint([envelope(TRANSACTION_PAYLOAD, 201)]);

    await endpoint.createTransaction({
      ...germanyTransactionInput(),
      complianceEnrollmentId: 22,
      invoiceNumber: 'BE-2026-0001',
      subtotal: 1000,
      taxAmount: 0,
      total: 1000,
      counterpartyName: 'Buyer NV',
      counterpartyCountry: 'BE',
      counterpartyVatNumber: 'BE0987654321',
      counterpartyRegisterId: '0208:0987654321',
      invoiceLines: [
        { description: 'Service', quantity: 1, price: 1000, taxes: [{ name: 'VAT', percent: 0, category: 'AE' }] },
      ],
    });

    const body = JSON.parse(client.requests[0]!.options?.body as string);
    expect(body.counterparty_register_id).toBe('0208:0987654321');
    expect(body.counterparty_vat_number).toBe('BE0987654321');
  });

  it('surfaces the backend Germany rules (422) as ValidationException', async () => {
    const { endpoint } = makeEndpoint([
      SequenceHttpClient.jsonResponse(
        {
          message: 'The buyer email is required to send the e-invoice.',
          errors: { counterparty_email: ['The buyer email is required to send the e-invoice.'] },
        },
        422,
      ),
    ]);

    const error = await endpoint.createTransaction(germanyTransactionInput()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValidationException);
    expect((error as ValidationException).getErrors()).toHaveProperty('counterparty_email');
  });

  it('createCreditNote passes eInvoiceFormat and delivery through', async () => {
    const { endpoint, client } = makeEndpoint([envelope(NORWAY_TRANSACTION_PAYLOAD, 201)]);
    const original = ComplianceTransaction.fromArray({
      ...NORWAY_TRANSACTION_PAYLOAD,
      state: 'submitted',
      document_type: 'invoice',
      invoice_number: 'DE-2026-0001',
      amended_number: null,
      amended_date: null,
    });

    await endpoint.createCreditNote(original, {
      creditNoteNumber: 'DE-CN-1',
      invoiceDate: '2026-11-20',
      eInvoiceFormat: 'xrechnung',
      delivery: 'download',
    });

    const body = JSON.parse(client.requests[0]!.options?.body as string);
    expect(body.e_invoice_format).toBe('xrechnung');
    expect(body.delivery).toBe('download');
  });
});

describe('EReportingEndpoint internal reference', () => {
  it('sends internal_reference on create and parses it from the response', async () => {
    const { endpoint, client } = makeEndpoint([
      envelope({ ...TRANSACTION_PAYLOAD, internal_reference: 'ERP-4711' }, 201),
    ]);

    const tx = await endpoint.createTransaction({ ...validTransactionInput(), internalReference: 'ERP-4711' });

    expect(JSON.parse(client.requests[0]!.options?.body as string).internal_reference).toBe('ERP-4711');
    expect(tx.internalReference).toBe('ERP-4711');
  });

  it('omits internal_reference when unset and parses a missing field as null', async () => {
    const { endpoint, client } = makeEndpoint([envelope(TRANSACTION_PAYLOAD, 201)]);

    const tx = await endpoint.createTransaction(validTransactionInput());

    expect(JSON.parse(client.requests[0]!.options?.body as string)).not.toHaveProperty('internal_reference');
    expect(tx.internalReference).toBeNull();
  });

  it('PUTs internal_reference on update (empty string clears it)', async () => {
    const { endpoint, client } = makeEndpoint([envelope(TRANSACTION_PAYLOAD), envelope(TRANSACTION_PAYLOAD)]);

    await endpoint.updateTransaction(42, { internalReference: 'ERP-1' });
    await endpoint.updateTransaction(42, { internalReference: '' });

    expect(JSON.parse(client.requests[0]!.options?.body as string)).toEqual({ internal_reference: 'ERP-1' });
    expect(JSON.parse(client.requests[1]!.options?.body as string)).toEqual({ internal_reference: '' });
  });

  it('listTransactions serializes search and internal reference', async () => {
    const { endpoint, client } = makeEndpoint([pageEnvelope([TRANSACTION_PAYLOAD], {})]);

    await endpoint.listTransactions({ search: 'ACME 2026', internalReference: 'ERP-4711' });

    expect(client.requests[0]!.url).toBe(
      `${BASE_URL}/compliance/transactions?search=ACME+2026&internal_reference=ERP-4711`,
    );
  });

  it('rejects an internal reference or search over 100 characters without a request', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(
      endpoint.createTransaction({ ...validTransactionInput(), internalReference: 'x'.repeat(101) }),
    ).rejects.toThrow('internalReference must not exceed 100 characters.');
    await expect(endpoint.updateTransaction(42, { internalReference: 'x'.repeat(101) })).rejects.toThrow(
      'internalReference must not exceed 100 characters.',
    );
    await expect(endpoint.listTransactions({ internalReference: 'x'.repeat(101) })).rejects.toThrow(
      'internalReference must not exceed 100 characters.',
    );
    await expect(endpoint.listTransactions({ search: 'x'.repeat(101) })).rejects.toThrow(
      'search must not exceed 100 characters.',
    );
    expect(client.requests).toHaveLength(0);
  });
});

describe('EReportingEndpoint buyer rejection', () => {
  it('listTransactions serializes providerState and parses buyerRejected / rejectionReason', async () => {
    const { endpoint, client } = makeEndpoint([
      pageEnvelope(
        [
          {
            ...NORWAY_TRANSACTION_PAYLOAD,
            provider_state: 'refused',
            buyer_rejected: true,
            rejection_reason: 'Wrong order number',
          },
        ],
        {},
      ),
    ]);

    const page = await endpoint.listTransactions({ providerState: 'refused' });

    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/transactions?provider_state=refused`);
    expect(page.rows[0]!.buyerRejected).toBe(true);
    expect(page.rows[0]!.rejectionReason).toBe('Wrong order number');
  });

  it('defaults buyerRejected to false and rejectionReason to null when absent', () => {
    const tx = ComplianceTransaction.fromArray(TRANSACTION_PAYLOAD);
    expect(tx.buyerRejected).toBe(false);
    expect(tx.rejectionReason).toBeNull();
  });

  it('rejects a malformed providerState without a request', async () => {
    const { endpoint, client } = makeEndpoint([]);

    for (const providerState of ['Refused', 'not-ok', '', 'a'.repeat(31)]) {
      await expect(endpoint.listTransactions({ providerState })).rejects.toThrow('providerState must be');
    }
    expect(client.requests).toHaveLength(0);
  });
});

describe('EReportingEndpoint.requestEReportingAccess (per-country services)', () => {
  it('sends service and upper-cased countries', async () => {
    const { endpoint, client } = makeEndpoint([SequenceHttpClient.jsonResponse({ success: true })]);

    await endpoint.requestEReportingAccess({ service: 'e_invoicing', countries: ['no', 'FR'] });

    expect(JSON.parse(client.requests[0]!.options?.body as string)).toEqual({
      service: 'e_invoicing',
      countries: ['NO', 'FR'],
    });
  });

  it('rejects an invalid service or country without a request', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.requestEReportingAccess({ service: 'e_magic' as ComplianceRequestService })).rejects.toThrow(
      'Invalid service "e_magic".',
    );
    await expect(endpoint.requestEReportingAccess({ countries: ['NO', 'NOR'] })).rejects.toThrow(
      'countries[1] must be a 2-character ISO 3166-1 alpha-2 code.',
    );
    expect(client.requests).toHaveLength(0);
  });
});

describe('EReportingEndpoint e-invoicing transaction fields', () => {
  const PDF_BYTES = new TextEncoder().encode('%PDF-1.7\nfake invoice');

  it('maps documentUrl, deliveryCheck and invoicePdf from the response', () => {
    const tx = ComplianceTransaction.fromArray({
      ...TRANSACTION_PAYLOAD,
      state: 'not_required',
      document_url: 'https://api.taxora.io/v1/compliance/transactions/99/document',
      delivery_check: { status: 'not_reachable', checked_at: '2027-01-02T10:00:00+00:00' },
      invoice_pdf: { filename: 'RE-2027-0001.pdf', size: 1234, attached: true },
    });

    expect(tx.state).toBe(ComplianceTransactionState.NOT_REQUIRED);
    expect(tx.documentUrl).toBe('https://api.taxora.io/v1/compliance/transactions/99/document');
    expect(tx.deliveryCheck).toEqual({ status: 'not_reachable', checked_at: '2027-01-02T10:00:00+00:00' });
    expect(tx.invoicePdf).toEqual({ filename: 'RE-2027-0001.pdf', size: 1234, attached: true });
  });

  it('defaults the e-invoicing fields to null when the server omits them', () => {
    const tx = ComplianceTransaction.fromArray(TRANSACTION_PAYLOAD);

    expect(tx.documentUrl).toBeNull();
    expect(tx.deliveryCheck).toBeNull();
    expect(tx.invoicePdf).toBeNull();
  });

  it('base64-encodes invoicePdf bytes on create', async () => {
    const { endpoint, client } = makeEndpoint([envelope(TRANSACTION_PAYLOAD, 201)]);

    await endpoint.createTransaction({
      ...validTransactionInput(),
      invoicePdf: Buffer.from(PDF_BYTES),
      invoicePdfFilename: 'RE-2027-0001.pdf',
    });

    const body = JSON.parse(client.requests[0]!.options?.body as string);
    expect(body['invoice_pdf']).toBe(Buffer.from(PDF_BYTES).toString('base64'));
    expect(body['invoice_pdf_filename']).toBe('RE-2027-0001.pdf');
  });

  it('accepts an ArrayBuffer or an already base64 string on update', async () => {
    const { endpoint, client } = makeEndpoint([envelope(TRANSACTION_PAYLOAD), envelope(TRANSACTION_PAYLOAD)]);
    const base64 = Buffer.from(PDF_BYTES).toString('base64');
    const arrayBuffer = PDF_BYTES.slice().buffer;

    await endpoint.updateTransaction(99, { invoicePdf: arrayBuffer });
    await endpoint.updateTransaction(99, { invoicePdf: `data:application/pdf;base64,${base64}` });

    expect(JSON.parse(client.requests[0]!.options?.body as string)).toEqual({ invoice_pdf: base64 });
    expect(JSON.parse(client.requests[1]!.options?.body as string)).toEqual({
      invoice_pdf: `data:application/pdf;base64,${base64}`,
    });
  });

  it('rejects non-PDF bytes, empty input and a too long filename without a request', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(
      endpoint.createTransaction({ ...validTransactionInput(), invoicePdf: new TextEncoder().encode('hello') }),
    ).rejects.toThrow('invoicePdf must be a PDF file');
    await expect(endpoint.updateTransaction(99, { invoicePdf: new Uint8Array() })).rejects.toThrow(
      'invoicePdf must not be empty.',
    );
    await expect(endpoint.updateTransaction(99, { invoicePdfFilename: 'x'.repeat(121) })).rejects.toThrow(
      'invoicePdfFilename must not exceed 120 characters.',
    );
    await expect(endpoint.updateTransaction(99, { invoicePdfFilename: 'RE-2027-0001.pdf' })).rejects.toThrow(
      'invoicePdfFilename requires invoicePdf.',
    );
    await expect(
      endpoint.createTransaction({ ...validTransactionInput(), invoicePdfFilename: 'RE-2027-0001.pdf' }),
    ).rejects.toThrow('invoicePdfFilename requires invoicePdf.');
    expect(client.requests).toHaveLength(0);
  });
});

describe('EReportingEndpoint.getTransactionDocument', () => {
  it('GETs the document and returns bytes, content type and filename', async () => {
    const xml = new TextEncoder().encode('<?xml version="1.0"?><Invoice/>');
    const { endpoint, client } = makeEndpoint([
      new Response(xml, {
        status: 200,
        headers: {
          'Content-Type': 'application/xml',
          'Content-Disposition': 'attachment; filename="RE-2027-0001.xml"',
        },
      }),
    ]);

    const doc = await endpoint.getTransactionDocument(99);

    const req = client.requests[0]!;
    expect(req.method).toBe('GET');
    expect(req.url).toBe(`${BASE_URL}/compliance/transactions/99/document`);
    expect((req.options?.headers as Record<string, string>)['Content-Type']).toBeUndefined();
    expect(doc.content).toBeInstanceOf(Uint8Array);
    expect(new TextDecoder().decode(doc.content)).toBe('<?xml version="1.0"?><Invoice/>');
    expect(doc.contentType).toBe('application/xml');
    expect(doc.filename).toBe('RE-2027-0001.xml');
  });

  it('returns a null filename without Content-Disposition', async () => {
    const { endpoint } = makeEndpoint([SequenceHttpClient.binaryResponse(new Uint8Array([1, 2, 3]))]);

    const doc = await endpoint.getTransactionDocument(99);

    expect(doc.filename).toBeNull();
    expect(doc.contentType).toBe('application/octet-stream');
    expect(Array.from(doc.content)).toEqual([1, 2, 3]);
  });

  it('throws HttpException 409 when the document is not available yet', async () => {
    const { endpoint } = makeEndpoint([
      SequenceHttpClient.jsonResponse(
        { success: false, error: 'The e-invoice document is not available yet. Please try again in a few minutes.' },
        409,
      ),
    ]);

    const error = await endpoint.getTransactionDocument(99).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).statusCode).toBe(409);
  });

  it('rejects an invalid id without a request', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.getTransactionDocument(0)).rejects.toThrow('id must be a positive integer.');
    expect(client.requests).toHaveLength(0);
  });
});

describe('EReportingEndpoint.getTransactionPdf', () => {
  it('GETs the PDF and returns bytes, content type and filename', async () => {
    const pdf = new TextEncoder().encode('%PDF-1.7\nfake invoice');
    const { endpoint, client } = makeEndpoint([
      new Response(pdf, {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': 'inline; filename="RE-2026-0201.pdf"',
        },
      }),
    ]);

    const doc = await endpoint.getTransactionPdf(99);

    const req = client.requests[0]!;
    expect(req.method).toBe('GET');
    expect(req.url).toBe(`${BASE_URL}/compliance/transactions/99/pdf`);
    expect(new TextDecoder().decode(doc.content)).toBe('%PDF-1.7\nfake invoice');
    expect(doc.contentType).toBe('application/pdf');
    expect(doc.filename).toBe('RE-2026-0201.pdf');
  });

  it('throws HttpException 409 when no PDF is available yet', async () => {
    const { endpoint } = makeEndpoint([
      SequenceHttpClient.jsonResponse({ success: false, error: 'No PDF is available for this transaction yet.' }, 409),
    ]);

    const error = await endpoint.getTransactionPdf(99).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).statusCode).toBe(409);
  });

  it('throws HttpException 404 for an unknown transaction', async () => {
    const { endpoint } = makeEndpoint([SequenceHttpClient.jsonResponse({ success: false, error: 'Not found.' }, 404)]);

    const error = await endpoint.getTransactionPdf(99).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).statusCode).toBe(404);
  });

  it('rejects an invalid id without a request', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.getTransactionPdf(0)).rejects.toThrow('id must be a positive integer.');
    expect(client.requests).toHaveLength(0);
  });

  it('maps pdfUrl from the response, null when absent', () => {
    const tx = ComplianceTransaction.fromArray({
      ...TRANSACTION_PAYLOAD,
      pdf_url: 'https://api.taxora.io/v1/compliance/transactions/99/pdf',
    });
    expect(tx.pdfUrl).toBe('https://api.taxora.io/v1/compliance/transactions/99/pdf');
    expect(ComplianceTransaction.fromArray(TRANSACTION_PAYLOAD).pdfUrl).toBeNull();
    expect(ComplianceTransaction.fromArray({ ...TRANSACTION_PAYLOAD, pdf_url: null }).pdfUrl).toBeNull();
  });
});

describe('EReportingEndpoint.exportRevenueTaxRatesCsv', () => {
  const CSV = 'month;currency;tax_rate;net;vat;gross;lines\r\n2026-07;EUR;20.00;100.00;20.00;120.00;1\r\n';

  it('GETs tax-rates.csv with the filters and keeps the BOM', async () => {
    const { endpoint, client } = makeEndpoint([
      SequenceHttpClient.textResponse('﻿' + CSV, 200, 'text/csv; charset=UTF-8'),
    ]);

    const csv = await endpoint.exportRevenueTaxRatesCsv({
      dateFrom: '2026-01-01',
      dateTo: '2026-12-31',
      transactionType: 'b2c_outbound',
      state: 'submitted',
    });

    expect(csv).toBe('﻿' + CSV);
    const req = client.requests[0]!;
    expect(req.method).toBe('GET');
    expect(req.url).toBe(
      `${BASE_URL}/compliance/revenue-statistics/tax-rates.csv?date_from=2026-01-01&date_to=2026-12-31&transaction_type=b2c_outbound&state=submitted`,
    );
  });

  it('sends no query string without filters', async () => {
    const { endpoint, client } = makeEndpoint([SequenceHttpClient.textResponse(CSV, 200, 'text/csv')]);

    expect(await endpoint.exportRevenueTaxRatesCsv()).toBe(CSV);
    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/revenue-statistics/tax-rates.csv`);
  });

  it('maps a 422 to ValidationException', async () => {
    const { endpoint } = makeEndpoint([
      SequenceHttpClient.jsonResponse(
        { message: 'The date to field must be a date after or equal to date from.', errors: { date_to: ['x'] } },
        422,
      ),
    ]);

    const error = await endpoint
      .exportRevenueTaxRatesCsv({ dateFrom: '2026-12-31', dateTo: '2026-01-01' })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValidationException);
    expect((error as ValidationException).errors).toEqual({ date_to: ['x'] });
  });
});

describe('EReportingEndpoint.exportTransactionsCsv', () => {
  const CSV =
    'invoice_number;internal_reference;invoice_date;currency;total;eur_rate;eur_total\r\nINV-1;ERP-1;2026-09-15;NOK;1150.00;11.6250;98.92\r\n';

  it('GETs export.csv with the list filters (no pagination) and keeps the BOM', async () => {
    const { endpoint, client } = makeEndpoint([
      SequenceHttpClient.textResponse('﻿' + CSV, 200, 'text/csv; charset=UTF-8'),
    ]);

    const csv = await endpoint.exportTransactionsCsv({
      dateFrom: '2026-01-01',
      dateTo: '2026-09-30',
      state: 'submitted',
      transactionType: 'crossborder_outbound',
      complianceEnrollmentId: 12,
      country: 'no',
      search: 'ACME',
      internalReference: 'ERP-1',
      providerState: 'refused',
    });

    expect(csv).toBe('﻿' + CSV);
    const req = client.requests[0]!;
    expect(req.method).toBe('GET');
    expect(req.url).toBe(
      `${BASE_URL}/compliance/transactions/export.csv?date_from=2026-01-01&date_to=2026-09-30&state=submitted&transaction_type=crossborder_outbound&compliance_enrollment_id=12&country=NO&search=ACME&internal_reference=ERP-1&provider_state=refused`,
    );
  });

  it('sends no query string without filters', async () => {
    const { endpoint, client } = makeEndpoint([SequenceHttpClient.textResponse(CSV, 200, 'text/csv')]);

    expect(await endpoint.exportTransactionsCsv()).toBe(CSV);
    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/transactions/export.csv`);
  });

  it('validates the filters without a request', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.exportTransactionsCsv({ providerState: 'Refused' })).rejects.toThrow('providerState must be');
    await expect(endpoint.exportTransactionsCsv({ country: 'NOR' })).rejects.toThrow('country must be');
    await expect(endpoint.exportTransactionsCsv({ search: 'x'.repeat(101) })).rejects.toThrow(
      'search must not exceed 100 characters.',
    );
    await expect(endpoint.exportTransactionsCsv({ complianceEnrollmentId: 0 })).rejects.toThrow(
      'complianceEnrollmentId must be a positive integer.',
    );
    expect(client.requests).toHaveLength(0);
  });

  it('maps a 422 to ValidationException', async () => {
    const { endpoint } = makeEndpoint([
      SequenceHttpClient.jsonResponse({ message: 'The given data was invalid.', errors: { date_to: ['x'] } }, 422),
    ]);

    const error = await endpoint.exportTransactionsCsv({ dateTo: '2026-01-01' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValidationException);
    expect((error as ValidationException).errors).toEqual({ date_to: ['x'] });
  });
});

describe('ComplianceTransaction.eurEquivalent', () => {
  it('parses the ECB EUR equivalent of a non-EUR invoice', () => {
    const tx = ComplianceTransaction.fromArray({
      ...TRANSACTION_PAYLOAD,
      currency: 'NOK',
      eur_equivalent: {
        subtotal: '79.14',
        tax_amount: '19.78',
        total: '98.92',
        rate: '11.6250',
        rate_date: '2026-09-15',
        source: 'ECB',
      },
    });

    expect(tx.eurEquivalent).toEqual({
      subtotal: '79.14',
      taxAmount: '19.78',
      total: '98.92',
      rate: '11.6250',
      rateDate: '2026-09-15',
      source: 'ECB',
    });
  });

  it('is null for EUR invoices or when absent', () => {
    expect(ComplianceTransaction.fromArray(TRANSACTION_PAYLOAD).eurEquivalent).toBeNull();
    expect(ComplianceTransaction.fromArray({ ...TRANSACTION_PAYLOAD, eur_equivalent: null }).eurEquivalent).toBeNull();
  });
});

describe('EReportingEndpoint self-service plans', () => {
  const OFFERINGS_PAYLOAD = {
    data: [
      {
        country: 'NO',
        service: 'e_invoicing',
        currency: 'EUR',
        active: false,
        via_stripe: false,
        plan: null,
        status: null,
        enrolled: false,
        plans: [
          {
            key: 'standard',
            monthly_fee: 99,
            setup_fee: 0,
            usage_tiers: [{ up_to: 100, price: 0 }],
            volume_limit: null,
            contact_only: false,
            checkout_available: true,
            requires: { country: 'FR', service: 'e_reporting' },
            eligible: true,
          },
        ],
      },
    ],
    coverage: [
      {
        country: 'NO',
        availability: 'bookable',
        services: ['e_invoicing'],
        network: 'peppol',
        format: 'ehf',
        mandate: null,
      },
      {
        country: 'HR',
        availability: 'on_request',
        services: ['e_invoicing'],
        network: 'fiscalization',
        format: null,
        mandate: '2026-01-01',
        support: 'coming_soon',
      },
    ],
    access: { e_reporting: true, e_invoicing: false },
    access_by_country: { FR: { e_reporting: true }, NO: { e_invoicing: false } },
  };

  it('parses a missing requires as null', () => {
    const offerings = ComplianceOfferings.fromArray({
      data: [{ country: 'FR', service: 'e_reporting', plans: [{ key: 'basic', requires: null }] }],
    });
    expect(offerings.offerings[0]!.plans[0]!.requires).toBeNull();
  });

  it('getOfferings() maps plans, coverage and access', async () => {
    const { endpoint, client } = makeEndpoint([envelope(OFFERINGS_PAYLOAD)]);

    const offerings = await endpoint.getOfferings();

    expect(client.requests[0]!.method).toBe('GET');
    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/offerings`);
    expect(offerings).toBeInstanceOf(ComplianceOfferings);
    expect(offerings.offerings[0]).toMatchObject({ country: 'NO', service: 'e_invoicing', viaStripe: false });
    expect(offerings.offerings[0]!.plans[0]).toEqual({
      key: 'standard',
      monthlyFee: 99,
      setupFee: 0,
      usageTiers: [{ up_to: 100, price: 0 }],
      volumeLimit: null,
      contactOnly: false,
      checkoutAvailable: true,
      requires: { country: 'FR', service: 'e_reporting' },
      eligible: true,
    });
    expect(offerings.coverage[0]).toEqual({
      country: 'NO',
      availability: 'bookable',
      services: ['e_invoicing'],
      network: 'peppol',
      format: 'ehf',
      mandate: null,
      support: 'yes',
    });
    expect(offerings.coverage[1]!.support).toBe('coming_soon');
    expect(offerings.access).toEqual({ eReporting: true, eInvoicing: false });
    expect(offerings.accessByCountry).toEqual({ FR: { e_reporting: true }, NO: { e_invoicing: false } });
  });

  it('createCheckout() POSTs country (upper-cased) and plan', async () => {
    const { endpoint, client } = makeEndpoint([
      envelope({ id: 'cs_test_123', url: 'https://checkout.stripe.com/c/pay/cs_test_123' }),
    ]);

    const session = await endpoint.createCheckout('no', 'standard');

    const req = client.requests[0]!;
    expect(req.method).toBe('POST');
    expect(req.url).toBe(`${BASE_URL}/compliance/checkout`);
    expect(JSON.parse(req.options?.body as string)).toEqual({ country: 'NO', plan: 'standard' });
    expect(session).toEqual({ id: 'cs_test_123', url: 'https://checkout.stripe.com/c/pay/cs_test_123' });
  });

  it('createCheckout() rejects invalid input without a request and maps a 422', async () => {
    const { endpoint, client } = makeEndpoint([
      SequenceHttpClient.jsonResponse({ success: false, error: 'This plan is already active.' }, 422),
    ]);

    await expect(endpoint.createCheckout('NOR', 'standard')).rejects.toThrow('country must be a 2-character');
    await expect(endpoint.createCheckout('NO', '')).rejects.toThrow('plan must be a non-empty plan key');
    expect(client.requests).toHaveLength(0);

    const error = await endpoint.createCheckout('NO', 'standard').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValidationException);
    expect((error as ValidationException).message).toBe('This plan is already active.');
  });

  it('confirmCheckout() POSTs the session id and returns the plan state', async () => {
    const { endpoint, client } = makeEndpoint([
      envelope({ active: true, country: 'NO', service: 'e_invoicing', plan: 'standard', status: 'active' }),
    ]);

    const result = await endpoint.confirmCheckout('cs_test_123');

    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/checkout/confirm`);
    expect(JSON.parse(client.requests[0]!.options?.body as string)).toEqual({ session_id: 'cs_test_123' });
    expect(result).toEqual({ active: true, country: 'NO', service: 'e_invoicing', plan: 'standard', status: 'active' });
  });

  it('confirmCheckout() tolerates an unknown session (nulls)', async () => {
    const { endpoint } = makeEndpoint([
      envelope({ active: false, country: null, service: null, plan: null, status: null }),
    ]);

    expect(await endpoint.confirmCheckout('cs_unknown')).toEqual({
      active: false,
      country: null,
      service: null,
      plan: null,
      status: null,
    });
    await expect(endpoint.confirmCheckout(' ')).rejects.toThrow('sessionId must be a non-empty string');
  });

  it('createBillingPortalSession() POSTs and returns the portal URL; 404 without a Stripe plan', async () => {
    const { endpoint, client } = makeEndpoint([
      envelope({ url: 'https://billing.stripe.com/p/session/abc' }),
      SequenceHttpClient.jsonResponse({ success: false, error: 'No plan was bought via Stripe.' }, 404),
    ]);

    expect(await endpoint.createBillingPortalSession()).toBe('https://billing.stripe.com/p/session/abc');
    expect(client.requests[0]!.method).toBe('POST');
    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/billing-portal`);

    const error = await endpoint.createBillingPortalSession().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).statusCode).toBe(404);
  });
});

describe('EReportingEndpoint notification settings', () => {
  const SETTINGS = {
    recipients: ['accounting@example.com', 'cfo@example.com'],
    language: 'en',
    not_on_peppol: true,
    digest: 'weekly',
    digest_sent_at: '2026-10-26T08:00:00+00:00',
  };

  it('getNotificationSettings() GETs and maps to camelCase', async () => {
    const { endpoint, client } = makeEndpoint([
      envelope(SETTINGS),
      envelope({ recipients: [], language: 'de', not_on_peppol: false, digest: 'off', digest_sent_at: null }),
    ]);

    expect(await endpoint.getNotificationSettings()).toEqual({
      recipients: ['accounting@example.com', 'cfo@example.com'],
      language: 'en',
      notOnPeppol: true,
      digest: 'weekly',
      digestSentAt: '2026-10-26T08:00:00+00:00',
    });
    expect(client.requests[0]!.method).toBe('GET');
    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/notification-settings`);

    expect(await endpoint.getNotificationSettings()).toEqual({
      recipients: [],
      language: 'de',
      notOnPeppol: false,
      digest: 'off',
      digestSentAt: null,
    });
  });

  it('updateNotificationSettings() PUTs only the provided fields in snake_case', async () => {
    const { endpoint, client } = makeEndpoint([envelope({ ...SETTINGS, digest: 'daily' }), envelope(SETTINGS)]);

    const result = await endpoint.updateNotificationSettings({
      recipients: [' accounting@example.com ', 'cfo@example.com'],
      language: 'en',
      notOnPeppol: true,
      digest: 'daily',
    });

    expect(client.requests[0]!.method).toBe('PUT');
    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/notification-settings`);
    expect(JSON.parse(client.requests[0]!.options?.body as string)).toEqual({
      recipients: ['accounting@example.com', 'cfo@example.com'],
      language: 'en',
      not_on_peppol: true,
      digest: 'daily',
    });
    expect(result.digest).toBe('daily');
    expect(result.notOnPeppol).toBe(true);

    await endpoint.updateNotificationSettings({ notOnPeppol: false });
    expect(JSON.parse(client.requests[1]!.options?.body as string)).toEqual({ not_on_peppol: false });
  });

  it('updateNotificationSettings() can clear the recipients', async () => {
    const { endpoint, client } = makeEndpoint([
      envelope({ recipients: [], language: 'de', not_on_peppol: false, digest: 'off', digest_sent_at: null }),
    ]);

    await endpoint.updateNotificationSettings({ recipients: [], digest: 'off' });
    expect(JSON.parse(client.requests[0]!.options?.body as string)).toEqual({ recipients: [], digest: 'off' });
  });

  it('rejects invalid input without a request', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.updateNotificationSettings({})).rejects.toThrow('requires at least one field');
    await expect(
      endpoint.updateNotificationSettings({ recipients: ['a@x.io', 'b@x.io', 'c@x.io', 'd@x.io', 'e@x.io', 'f@x.io'] }),
    ).rejects.toThrow('recipients must not contain more than 5 entries.');
    await expect(endpoint.updateNotificationSettings({ recipients: ['not-an-email'] })).rejects.toThrow(
      'recipients[0] must be a valid email address.',
    );
    await expect(endpoint.updateNotificationSettings({ recipients: ['ok@x.io', '  '] })).rejects.toThrow(
      'recipients[1] must be a valid email address.',
    );
    await expect(endpoint.updateNotificationSettings({ language: 'fr' as unknown as 'de' })).rejects.toThrow(
      'Invalid language "fr"',
    );
    await expect(endpoint.updateNotificationSettings({ digest: 'monthly' as unknown as 'daily' })).rejects.toThrow(
      'Invalid digest "monthly"',
    );
    await expect(endpoint.updateNotificationSettings({ notOnPeppol: 'yes' as unknown as boolean })).rejects.toThrow(
      'notOnPeppol must be a boolean.',
    );
    expect(client.requests).toHaveLength(0);
  });

  it('switching an email on without recipients surfaces the 422 as ValidationException', async () => {
    const { endpoint } = makeEndpoint([
      SequenceHttpClient.jsonResponse(
        { success: false, error: 'Add at least one recipient to switch an email on.' },
        422,
      ),
    ]);

    const error = await endpoint.updateNotificationSettings({ digest: 'weekly' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValidationException);
    expect((error as ValidationException).message).toBe('Add at least one recipient to switch an email on.');
  });

  it('surfaces a non-admin 403 as HttpException with the body code', async () => {
    const { endpoint } = makeEndpoint([
      SequenceHttpClient.jsonResponse(
        { success: false, message: 'Only company admins can change this.', code: 'admin_only' },
        403,
      ),
    ]);

    const error = await endpoint.updateNotificationSettings({ digest: 'daily' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).statusCode).toBe(403);
    expect((error as HttpException).responseBody).toContain('admin_only');
  });
});

describe('EReportingEndpoint per-country filters', () => {
  it('sends compliance_enrollment_id on revenue statistics and the tax-rate CSV', async () => {
    const { endpoint, client } = makeEndpoint([
      envelope(STATS_PAYLOAD.data),
      SequenceHttpClient.textResponse('a;b\r\n'),
    ]);

    await endpoint.getRevenueStatistics({ complianceEnrollmentId: 12 });
    await endpoint.exportRevenueTaxRatesCsv({ complianceEnrollmentId: 12 });

    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/revenue-statistics?compliance_enrollment_id=12`);
    expect(client.requests[1]!.url).toBe(
      `${BASE_URL}/compliance/revenue-statistics/tax-rates.csv?compliance_enrollment_id=12`,
    );
  });

  it('rejects an invalid complianceEnrollmentId without a request', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(endpoint.getRevenueStatistics({ complianceEnrollmentId: 0 })).rejects.toThrow(
      'complianceEnrollmentId must be a positive integer.',
    );
    await expect(endpoint.exportRevenueTaxRatesCsv({ complianceEnrollmentId: 1.5 })).rejects.toThrow(
      'complianceEnrollmentId must be a positive integer.',
    );
    expect(client.requests).toHaveLength(0);
  });

  it('listTaxReports() sends an upper-cased country filter', async () => {
    const { endpoint, client } = makeEndpoint([pageEnvelope([], {})]);

    await endpoint.listTaxReports(1, 25, undefined, 'no');

    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/tax-reports?page=1&per_page=25&country=NO`);
    await expect(endpoint.listTaxReports(1, 25, undefined, 'NOR')).rejects.toThrow('country must be a 2-character');
  });

  it('surfaces a read-only role 403 as HttpException with the body code', async () => {
    const { endpoint } = makeEndpoint([
      SequenceHttpClient.jsonResponse(
        { success: false, message: 'Your role is read-only.', code: 'read_only_role' },
        403,
      ),
    ]);

    const error = await endpoint.deleteTransaction(99).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).statusCode).toBe(403);
    expect((error as HttpException).responseBody).toContain('read_only_role');
  });
});

describe('EReportingEndpoint.createCreditNote', () => {
  const originalPayload = {
    ...NORWAY_TRANSACTION_PAYLOAD,
    id: 90,
    state: 'submitted',
    document_type: 'invoice',
    invoice_number: 'NO-2026-0001',
    invoice_date: '2026-09-01',
    amended_number: null,
    amended_date: null,
    subtotal: '2000.0000',
    tax_amount: '500.0000',
    total: '2500.0000',
  };

  it('copies buyer, lines, amounts and references the corrected invoice', async () => {
    const { endpoint, client } = makeEndpoint([envelope(NORWAY_TRANSACTION_PAYLOAD, 201)]);
    const original = ComplianceTransaction.fromArray(originalPayload);

    const creditNote = await endpoint.createCreditNote(original, {
      creditNoteNumber: 'NO-CN-1',
      invoiceDate: '2026-10-01',
      internalReference: 'RMA-5',
    });

    expect(creditNote.isCreditNote).toBe(true);
    const body = JSON.parse(client.requests[0]!.options?.body as string) as Record<string, any>;
    expect(body['compliance_enrollment_id']).toBe(13);
    expect(body['transaction_type']).toBe('b2b_domestic_outbound');
    expect(body['invoice_number']).toBe('NO-CN-1');
    expect(body['invoice_date']).toBe('2026-10-01');
    expect(body['currency']).toBe('NOK');
    expect(body['is_credit_note']).toBe(true);
    expect(body['amended_number']).toBe('NO-2026-0001');
    expect(body['amended_date']).toBe('2026-09-01');
    expect(body['counterparty_register_id']).toBe('923609016');
    expect(body['counterparty_name']).toBe('EQUINOR ASA');
    expect(body['buyer_reference']).toBe('PO-4711');
    expect(body['total']).toBe(2500);
    expect(body['invoice_lines_attributes'][0]['description']).toBe('Consulting');
    expect(body['invoice_lines_attributes'][0]['taxes_attributes'][0]['name']).toBe('MVA');
    expect(body['internal_reference']).toBe('RMA-5');
  });

  it('accepts explicit lines and amounts for a partial credit', async () => {
    const { endpoint, client } = makeEndpoint([envelope(NORWAY_TRANSACTION_PAYLOAD, 201)]);

    await endpoint.createCreditNote(ComplianceTransaction.fromArray(originalPayload), {
      creditNoteNumber: 'NO-CN-2',
      invoiceDate: '2026-10-01',
      invoiceLines: [
        { description: 'Consulting', quantity: 1, price: 1000, taxes: [{ name: 'MVA', percent: 25, category: 'S' }] },
      ],
      subtotal: 1000,
      taxAmount: 250,
      total: 1250,
    });

    const body = JSON.parse(client.requests[0]!.options?.body as string) as Record<string, any>;
    expect(body['total']).toBe(1250);
    expect(body['invoice_lines_attributes']).toHaveLength(1);
  });

  it('rejects partial arguments, unsent invoices and credit notes without a request', async () => {
    const { endpoint, client } = makeEndpoint([]);
    const original = ComplianceTransaction.fromArray(originalPayload);

    await expect(endpoint.createCreditNote(original, { creditNoteNumber: 'X', total: 10 })).rejects.toThrow(
      'invoiceLines, subtotal, taxAmount and total together',
    );
    await expect(
      endpoint.createCreditNote(ComplianceTransaction.fromArray({ ...originalPayload, state: 'not_required' }), {
        creditNoteNumber: 'X',
      }),
    ).rejects.toThrow('never sent as an e-invoice');
    await expect(
      endpoint.createCreditNote(ComplianceTransaction.fromArray({ ...originalPayload, document_type: 'credit_note' }), {
        creditNoteNumber: 'X',
      }),
    ).rejects.toThrow('cannot be credited again');
    expect(client.requests).toHaveLength(0);
  });
});

describe('EReportingEndpoint.decideDelivery', () => {
  it.each([
    ['reachable', true, 'einvoice'],
    ['not_reachable', false, 'regular_invoice'],
    ['pending', null, 'einvoice_pending'],
  ])('maps a %s buyer to %s', async (status, reachable, action) => {
    const { endpoint } = makeEndpoint([
      envelope({ status, reachable, country: 'NO', scheme: '0192', id: '923609016', document_types: [] }),
    ]);

    const decision = await endpoint.decideDelivery('NO', '923609016');

    expect(decision.action).toBe(action);
    expect(decision.lookup.status).toBe(status);
    expect(decision.sendsEInvoice).toBe(action !== 'regular_invoice');
  });
});
