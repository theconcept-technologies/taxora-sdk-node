import { describe, it, expect } from 'vitest';
import {
  EReportingEndpoint,
  type ComplianceInvoiceLineInput,
  type CreateComplianceTransactionInput,
} from '../../src/endpoints/EReportingEndpoint.js';
import { calculateInvoiceTotals } from '../../src/support/calculateInvoiceTotals.js';
import { ComplianceTransaction } from '../../src/dto/ComplianceTransaction.js';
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
        invoice_number: 'NO-2',
        currency: 'NOK',
      },
    },
    status,
  );

function lines(secondPrice: number): ComplianceInvoiceLineInput[] {
  return [
    {
      description: 'Kalender',
      quantity: 10,
      price: 15,
      taxes: [{ name: 'MVA', percent: 25, category: 'S' }],
      discount: { percent: 10 },
    },
    { description: 'Bok', quantity: 4, price: secondPrice, taxes: [{ name: 'MVA', percent: 15, category: 'S' }] },
  ];
}

function input(overrides: Partial<CreateComplianceTransactionInput> = {}): CreateComplianceTransactionInput {
  return {
    complianceEnrollmentId: 21,
    transactionType: 'b2b_domestic_outbound',
    invoiceNumber: 'NO-DISC-1',
    invoiceDate: '2027-01-04',
    currency: 'NOK',
    subtotal: 204.25,
    taxAmount: 43.46,
    total: 247.71,
    counterpartyName: 'Kunde AS',
    counterpartyRegisterId: '923609016',
    invoiceLines: lines(20),
    ...overrides,
  };
}

describe('discounts on e-invoices', () => {
  it('computes the totals of the sent e-invoice', () => {
    // 10 × 15 at 25 % less 10 % = 135.00; 4 × 20 at 15 % = 80.00; 5 % on everything = 10.75 → 6.75 / 4.00.
    const totals = calculateInvoiceTotals(lines(20), { discounts: [{ percent: 5, reason: 'Treuerabatt' }] });

    expect(totals).toMatchObject({ subtotal: 204.25, taxAmount: 43.46, total: 247.71 });
  });

  it('applies invoice discounts in the order given', () => {
    const totals = calculateInvoiceTotals(lines(25), {
      discounts: [{ amount: 20, taxPercent: 25, taxCategory: 's' }, { percent: 5 }],
    });

    expect(totals).toMatchObject({ subtotal: 203.25, taxAmount: 41.36, total: 244.61 });
  });

  it('leaves the totals without discounts unchanged', () => {
    const totals = calculateInvoiceTotals([
      { description: 'Chair', quantity: 3, price: 111.11, taxes: [{ name: 'MVA', percent: 25, category: 'S' }] },
      { description: 'Book', quantity: 2, price: 10, taxes: [{ name: 'MVA', percent: 12, category: 'S' }] },
    ]);

    expect(totals).toMatchObject({ subtotal: 353.33, taxAmount: 85.73 });
  });

  it('sends line and invoice discounts', async () => {
    const { endpoint, client } = makeEndpoint([created()]);

    await endpoint.createTransaction(input({ discounts: [{ percent: 5, reason: 'Treuerabatt' }] }));

    const body = JSON.parse(client.requests[0]!.options?.body as string);
    expect(body.invoice_lines_attributes[0].discount).toEqual({ percent: 10 });
    expect(body.invoice_lines_attributes[1].discount).toBeUndefined();
    expect(body.discounts).toEqual([{ percent: 5, reason: 'Treuerabatt' }]);
  });

  it('sends no discount fields without discounts', async () => {
    const { endpoint, client } = makeEndpoint([created()]);

    await endpoint.createTransaction(
      input({
        subtotal: 1000,
        taxAmount: 250,
        total: 1250,
        invoiceLines: [
          { description: 'Vare', quantity: 1, price: 1000, taxes: [{ name: 'MVA', percent: 25, category: 'S' }] },
        ],
      }),
    );

    const body = JSON.parse(client.requests[0]!.options?.body as string);
    expect(body).not.toHaveProperty('discounts');
    expect(body.invoice_lines_attributes[0]).not.toHaveProperty('discount');
  });

  it('removes the invoice discounts on update with an empty list', async () => {
    const { endpoint, client } = makeEndpoint([created(200), created(200)]);

    await endpoint.updateTransaction(1, { discounts: [] });
    await endpoint.updateTransaction(1, { internalReference: 'PO-1' });

    expect(JSON.parse(client.requests[0]!.options?.body as string)).toEqual({ discounts: [] });
    expect(JSON.parse(client.requests[1]!.options?.body as string)).not.toHaveProperty('discounts');
  });

  it.each([
    ['both percent and amount', { discount: { percent: 5, amount: 1 } }],
    ['a percent above 100', { discount: { percent: 101 } }],
    ['a negative amount', { discount: { amount: -1 } }],
  ])('refuses a line discount with %s before a request', async (_label, extra) => {
    const { endpoint, client } = makeEndpoint([]);
    const [first, second] = lines(20);

    await expect(
      endpoint.createTransaction(input({ invoiceLines: [{ ...first!, ...extra }, second!] })),
    ).rejects.toThrow(/discount/);
    expect(client.requests).toHaveLength(0);
  });

  it('refuses more than 10 invoice discounts before a request', async () => {
    const { endpoint, client } = makeEndpoint([]);

    await expect(
      endpoint.createTransaction(input({ discounts: Array.from({ length: 11 }, () => ({ percent: 1 })) })),
    ).rejects.toThrow(/at most 10/);
    expect(client.requests).toHaveLength(0);
  });

  it('reads the discounts of a transaction and keeps them on a full credit note', async () => {
    const original = ComplianceTransaction.fromArray({
      id: 7,
      compliance_enrollment_id: 21,
      country: 'no',
      transaction_type: 'b2b_domestic_outbound',
      state: 'submitted',
      document_type: 'invoice',
      invoice_number: 'NO-DISC-1',
      invoice_date: '2027-01-04',
      currency: 'NOK',
      subtotal: '204.25',
      tax_amount: '43.46',
      total: '247.71',
      counterparty_name: 'Kunde AS',
      counterparty_register_id: '923609016',
      discounts: [{ percent: 5, reason: 'Treuerabatt' }],
      provider_payload: {
        invoice: {
          invoice_lines_attributes: [
            {
              description: 'Kalender',
              quantity: 10,
              price: 15,
              discount: { percent: 10 },
              taxes_attributes: [{ name: 'MVA', percent: 25, category: 'S' }],
            },
            {
              description: 'Bok',
              quantity: 4,
              price: 20,
              taxes_attributes: [{ name: 'MVA', percent: 15, category: 'S' }],
            },
          ],
        },
      },
    });
    expect(original.discounts).toEqual([
      { percent: 5, amount: null, reason: 'Treuerabatt', taxPercent: null, taxCategory: null },
    ]);
    expect(original.invoiceLines[0]!.discount?.percent).toBe(10);
    expect(original.invoiceLines[1]!.discount).toBeNull();

    const { endpoint, client } = makeEndpoint([created()]);
    await endpoint.createCreditNote(original, { creditNoteNumber: 'GS-1', invoiceDate: '2027-01-10' });

    const body = JSON.parse(client.requests[0]!.options?.body as string);
    expect(body.discounts).toEqual([{ percent: 5, reason: 'Treuerabatt' }]);
    expect(body.invoice_lines_attributes[0].discount).toEqual({ percent: 10 });
    expect(body.total).toBe(247.71);
  });
});
