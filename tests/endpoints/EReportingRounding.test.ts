import { describe, it, expect } from 'vitest';
import {
  EReportingEndpoint,
  type ComplianceInvoiceLineInput,
  type CreateComplianceTransactionInput,
} from '../../src/endpoints/EReportingEndpoint.js';
import { calculateInvoiceTotals } from '../../src/support/calculateInvoiceTotals.js';
import { ComplianceTransaction } from '../../src/dto/ComplianceTransaction.js';
import { ComplianceEnrollment } from '../../src/dto/ComplianceEnrollment.js';
import { InMemoryTokenStorage } from '../../src/http/InMemoryTokenStorage.js';
import { Token } from '../../src/dto/Token.js';
import { SequenceHttpClient } from '../fixtures/SequenceHttpClient.js';

const BASE_URL = 'https://sandbox.taxora.io/v1';

function makeEndpoint(responses: Response[] = []) {
  const storage = new InMemoryTokenStorage();
  storage.set(new Token('test-token', 'Bearer', new Date(Date.now() + 3600_000)));
  const client = new SequenceHttpClient(responses);
  return { endpoint: new EReportingEndpoint(BASE_URL, 'test-api-key', storage, client), client };
}

const created = (status = 201) =>
  SequenceHttpClient.jsonResponse(
    {
      success: true,
      data: {
        id: 1,
        compliance_enrollment_id: 21,
        country: 'no',
        regime: 'peppol_bis3',
        transaction_type: 'b2b_domestic_outbound',
        state: 'submitted',
        invoice_number: 'NO-R-1',
        currency: 'NOK',
      },
    },
    status,
  );

// 5 × 70.4832 at 25 %: lines 352.42 + VAT 88.11 = 440.53; the invoicing software shows 441.
const lines: ComplianceInvoiceLineInput[] = [
  { description: 'Vare', quantity: 5, price: 70.4832, taxes: [{ name: 'MVA', percent: 25, category: 'S' }] },
];

function input(overrides: Partial<CreateComplianceTransactionInput> = {}): CreateComplianceTransactionInput {
  return {
    complianceEnrollmentId: 21,
    transactionType: 'b2b_domestic_outbound',
    invoiceNumber: 'NO-R-1',
    invoiceDate: '2027-01-04',
    currency: 'NOK',
    subtotal: 352.42,
    taxAmount: 88.11,
    total: 441,
    counterpartyRegisterId: '923609016',
    invoiceLines: lines,
    ...overrides,
  };
}

describe('rounding amount on e-invoices (BT-114)', () => {
  it('sends the rounding difference of the expected total', async () => {
    const totals = calculateInvoiceTotals(lines, { expectedTotal: 441, tolerance: 0.99 });
    expect(totals.roundingDifference).toBe(0.47);

    const { endpoint, client } = makeEndpoint([created()]);
    await endpoint.createTransaction(input({ roundingAmount: totals.roundingDifference }));

    const body = JSON.parse(client.requests[0]!.options?.body as string);
    expect(body.rounding_amount).toBe('0.47');
    expect(body.total).toBe(441);
  });

  it('sends no rounding field without one or with 0', async () => {
    const { endpoint, client } = makeEndpoint([created(), created()]);

    await endpoint.createTransaction(input());
    await endpoint.createTransaction(input({ roundingAmount: 0 }));

    for (const request of client.requests) {
      expect(JSON.parse(request.options?.body as string)).not.toHaveProperty('rounding_amount');
    }
  });

  it.each([[1], [-1], [0.995], [0.123], [Number.NaN]])(
    'refuses the rounding amount %s before a request',
    async (rounding) => {
      const { endpoint, client } = makeEndpoint([]);

      await expect(endpoint.updateTransaction(1, { roundingAmount: rounding })).rejects.toThrow(/roundingAmount/);
      expect(client.requests).toHaveLength(0);
    },
  );

  it('sends 0 on update to remove the rounding amount', async () => {
    const { endpoint, client } = makeEndpoint([created(200), created(200)]);

    await endpoint.updateTransaction(1, { roundingAmount: 0 });
    await endpoint.updateTransaction(1, { roundingAmount: -0.39 });

    expect(JSON.parse(client.requests[0]!.options?.body as string)).toEqual({ rounding_amount: '0.00' });
    expect(JSON.parse(client.requests[1]!.options?.body as string)).toEqual({ rounding_amount: '-0.39' });
  });

  it('reads the rounding amount of a transaction and keeps it on a full credit note', async () => {
    const original = ComplianceTransaction.fromArray({
      id: 7,
      compliance_enrollment_id: 21,
      country: 'no',
      transaction_type: 'b2b_domestic_outbound',
      state: 'submitted',
      document_type: 'invoice',
      invoice_number: 'NO-R-1',
      invoice_date: '2027-01-04',
      currency: 'NOK',
      subtotal: '352.42',
      tax_amount: '88.11',
      total: '441.00',
      rounding_amount: '0.47',
      rounding_amount_source: 'auto',
      counterparty_name: 'Kunde AS',
      counterparty_register_id: '923609016',
      provider_payload: {
        invoice: {
          invoice_lines_attributes: [
            {
              description: 'Vare',
              quantity: 5,
              price: 70.4832,
              taxes_attributes: [{ name: 'MVA', percent: 25, category: 'S' }],
            },
          ],
        },
      },
    });
    expect(original.roundingAmount).toBe('0.47');
    expect(original.roundingAmountSource).toBe('auto');

    const { endpoint, client } = makeEndpoint([created()]);
    await endpoint.createCreditNote(original, { creditNoteNumber: 'GS-1', invoiceDate: '2027-01-10' });

    const body = JSON.parse(client.requests[0]!.options?.body as string);
    expect(body.rounding_amount).toBe('0.47');
    expect(body.total).toBe(441);
  });

  it('sends and reads the enrollment settings', async () => {
    const { endpoint, client } = makeEndpoint([
      SequenceHttpClient.jsonResponse({
        success: true,
        data: { id: 21, country: 'NO', status: 'active', invoice_rounding: true, rounding_auto_balance: true },
      }),
    ]);

    const enrollment = await endpoint.updateEnrollmentSettings(21, { roundingAutoBalance: true });

    expect(client.requests[0]!.method).toBe('PATCH');
    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/enrollments/21/settings`);
    expect(JSON.parse(client.requests[0]!.options?.body as string)).toEqual({ rounding_auto_balance: true });
    expect(enrollment.invoiceRounding).toBe(true);
    expect(enrollment.roundingAutoBalance).toBe(true);

    const plain = ComplianceEnrollment.fromArray({ id: 3, status: 'active' });
    expect(plain.invoiceRounding).toBe(false);
    expect(plain.roundingAutoBalance).toBeNull();
  });
});
