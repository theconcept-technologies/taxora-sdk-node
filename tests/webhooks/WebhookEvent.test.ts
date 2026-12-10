import { describe, it, expect } from 'vitest';
import {
  constructWebhookEvent,
  generateWebhookSignatureHeader,
  isTransactionBuyerRejected,
  type ComplianceTransactionWebhookObject,
  type ComplianceTransactionPaymentWebhookObject,
} from '../../src/index.js';

const SECRET = 'whsec_test';
const NOW = 1700000000;

function signedTransactionEvent(object: Record<string, unknown>) {
  const body = JSON.stringify({
    id: 'evt_tx',
    event: 'compliance.transaction.state_changed',
    timestamp: NOW,
    data: { object },
  });
  return constructWebhookEvent(body, generateWebhookSignatureHeader(body, SECRET, NOW), SECRET, { now: NOW });
}

describe('compliance.transaction.state_changed payload', () => {
  it('carries the full status-signal payload', () => {
    const event = signedTransactionEvent({
      id: 88,
      invoice_number: 'NO-2026-0001',
      internal_reference: 'ERP-4711',
      country: 'no',
      state: 'submitted',
      previous_state: 'submitted',
      provider_state: 'refused',
      previous_provider_state: 'accepted',
      buyer_rejected: true,
      rejection_reason: 'Wrong order number',
      submission_error: null,
      delivery_check: null,
    });

    expect(event.event).toBe('compliance.transaction.state_changed');
    if (event.event !== 'compliance.transaction.state_changed') return;
    const tx = event.data.object;
    expect(tx.internal_reference).toBe('ERP-4711');
    expect(tx.previous_state).toBe('submitted');
    expect(tx.provider_state).toBe('refused');
    expect(tx.previous_provider_state).toBe('accepted');
    expect(tx.rejection_reason).toBe('Wrong order number');
    expect(isTransactionBuyerRejected(tx)).toBe(true);
  });

  it('exposes not_required with the delivery check and errors with the submission error', () => {
    const notRequired: ComplianceTransactionWebhookObject = {
      id: 89,
      state: 'not_required',
      provider_state: null,
      country: 'no',
      invoice_number: 'NO-2026-0002',
      previous_state: 'pending',
      delivery_check: 'not_reachable',
    };
    expect(notRequired.delivery_check).toBe('not_reachable');
    expect(isTransactionBuyerRejected(notRequired)).toBe(false);

    const event = signedTransactionEvent({
      id: 90,
      state: 'error',
      submission_error: 'Provider rejected the document',
    });
    if (event.event !== 'compliance.transaction.state_changed') throw new Error('unexpected event');
    expect(event.data.object.submission_error).toBe('Provider rejected the document');
  });

  it('tolerates older deliveries without the new fields', () => {
    const older: ComplianceTransactionWebhookObject = {
      id: 88,
      state: 'submitted',
      provider_state: 'sent',
      country: 'no',
      invoice_number: 'NO-1',
    };
    expect(isTransactionBuyerRejected(older)).toBe(false);
    expect(older.previous_state).toBeUndefined();
  });
});

describe('compliance.transaction.payment_changed payload', () => {
  it('narrows to the payment object', () => {
    const body = JSON.stringify({
      id: 'evt_paid',
      event: 'compliance.transaction.payment_changed',
      timestamp: NOW,
      data: {
        object: {
          id: 88,
          is_paid: true,
          paid_at: '2026-12-10',
          paid_source: 'buyer',
          state: 'submitted',
          provider_state: 'paid',
          country: 'no',
          invoice_number: 'NO-2026-0001',
          internal_reference: 'ERP-4711',
        },
      },
    });
    const event = constructWebhookEvent(body, generateWebhookSignatureHeader(body, SECRET, NOW), SECRET, { now: NOW });
    if (event.event !== 'compliance.transaction.payment_changed') throw new Error('wrong event');
    const payment: ComplianceTransactionPaymentWebhookObject = event.data.object;
    expect(payment.is_paid).toBe(true);
    expect(payment.paid_at).toBe('2026-12-10');
    expect(payment.paid_source).toBe('buyer');
    expect(payment.internal_reference).toBe('ERP-4711');
  });
});
