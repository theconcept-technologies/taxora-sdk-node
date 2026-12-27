import { describe, it, expect } from 'vitest';
import { EReportingEndpoint } from '../../src/endpoints/EReportingEndpoint.js';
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

describe('contact on e-invoices (cac:Contact, #926)', () => {
  it('sends only the given fields and reads the contact', async () => {
    const { endpoint, client } = makeEndpoint([
      SequenceHttpClient.jsonResponse({
        success: true,
        data: {
          id: 21,
          country: 'NO',
          status: 'active',
          invoice_contact: { email: 'post@acme.no', phone: null, contact_person: 'Kari Nordmann' },
        },
      }),
    ]);

    const enrollment = await endpoint.updateEnrollmentSettings(21, {
      invoiceContact: { phone: null, contactPerson: 'Kari Nordmann' },
    });

    expect(client.requests[0]!.method).toBe('PATCH');
    expect(client.requests[0]!.url).toBe(`${BASE_URL}/compliance/enrollments/21/settings`);
    expect(JSON.parse(client.requests[0]!.options?.body as string)).toEqual({
      invoice_contact: { phone: null, contact_person: 'Kari Nordmann' },
    });
    expect(enrollment.invoiceContact).toEqual({ email: 'post@acme.no', phone: null, contactPerson: 'Kari Nordmann' });
  });

  it('has no contact when it cannot be changed', () => {
    expect(ComplianceEnrollment.fromArray({ id: 3, status: 'active' }).invoiceContact).toBeNull();
  });

  it('refuses a call without anything to change', async () => {
    const { endpoint, client } = makeEndpoint();
    await expect(endpoint.updateEnrollmentSettings(21, {})).rejects.toThrow('at least one setting');
    await expect(endpoint.updateEnrollmentSettings(21, { invoiceContact: {} })).rejects.toThrow('invoiceContact needs');
    expect(client.requests).toHaveLength(0);
  });
});
