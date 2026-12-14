import {
  type ComplianceInvoiceDiscountInput,
  type ComplianceInvoiceLineInput,
} from '../endpoints/EReportingEndpoint.js';

export interface InvoiceTotals {
  /** Sum of the line net amounts, 2 decimals. */
  subtotal: number;
  /** Sum of the line VAT amounts, 2 decimals. */
  taxAmount: number;
  /** subtotal + taxAmount, 2 decimals. */
  total: number;
  /** Expected total minus computed total (0 when no expected total was given). */
  roundingDifference: number;
}

export interface InvoiceTotalsOptions {
  /**
   * The total your own system shows the buyer. The totals always follow the lines (the e-invoice is built
   * from them); this only checks that your total is within rounding distance and reports the difference.
   */
  expectedTotal?: number;
  /** Largest accepted difference to the expected total (default 0.05). */
  tolerance?: number;
  /** Discounts on the whole invoice, in the order you send them (line discounts are on the lines). */
  discounts?: ComplianceInvoiceDiscountInput[];
}

/** Half away from zero on the decimal value (a pre-rounding step absorbs float noise like 53641.534999999996). */
function round2(value: number): number {
  const magnitude = Math.round(Number((Math.abs(value) * 100).toPrecision(15)));
  return (value < 0 ? -magnitude : magnitude) / 100;
}

/**
 * Subtotal, VAT and total of invoice lines, computed the way the e-invoice is built: every line is
 * quantity × price rounded to cents, VAT per line at the rates of its taxes. Use it so the header
 * amounts of createTransaction() always match the lines (the API refuses an e-invoice whose amounts
 * disagree with its lines).
 *
 * With discounts (line discounts on the lines, invoice discounts in `options.discounts`) the amounts are
 * computed as Taxora sends them: the net after all discounts, VAT per tax rate on the reduced base,
 * rounded once per rate.
 */
export function calculateInvoiceTotals(
  lines: ComplianceInvoiceLineInput[],
  options: InvoiceTotalsOptions = {},
): InvoiceTotals {
  const discounts = options.discounts ?? [];
  const withDiscounts = discounts.length > 0 || lines.some((line) => line.discount !== undefined);

  let subtotal: number;
  let taxAmount: number;
  if (withDiscounts) {
    ({ subtotal, taxAmount } = discountedTotals(lines, discounts));
  } else {
    let net = 0;
    let tax = 0;
    for (const line of lines) {
      const lineNet = round2(line.quantity * line.price);
      const percent = line.taxes.reduce((sum, t) => sum + t.percent, 0);
      net += lineNet;
      tax += round2((lineNet * percent) / 100);
    }
    subtotal = round2(net);
    taxAmount = round2(tax);
  }
  const total = round2(subtotal + taxAmount);

  let roundingDifference = 0;
  if (options.expectedTotal !== undefined) {
    if (!Number.isFinite(options.expectedTotal)) {
      throw new Error('The expected total must be numeric.');
    }
    const tolerance = options.tolerance ?? 0.05;
    roundingDifference = round2(options.expectedTotal - total);
    if (Math.abs(roundingDifference) > tolerance) {
      throw new Error(
        `The expected total ${options.expectedTotal.toFixed(2)} differs from the invoice lines (${total.toFixed(2)}) by ${roundingDifference.toFixed(2)}, more than the rounding tolerance of ${tolerance.toFixed(2)}. Check quantities, prices and tax rates.`,
      );
    }
  }

  return { subtotal, taxAmount, total, roundingDifference };
}

/** Whole cents, half away from zero. */
function cents(value: number): number {
  return Math.round(round2(value) * 100);
}

/** Half away from zero for a non-negative cent count times a ratio. */
function roundCents(value: number): number {
  const magnitude = Math.round(Number(Math.abs(value).toPrecision(15)));
  return value < 0 ? -magnitude : magnitude;
}

/** Net and VAT with discounts, in whole cents, exactly as the API computes them. */
function discountedTotals(
  lines: ComplianceInvoiceLineInput[],
  discounts: ComplianceInvoiceDiscountInput[],
): { subtotal: number; taxAmount: number } {
  const groups = new Map<string, { base: number; percent: number; category: string }>();
  let net = 0;
  lines.forEach((line, index) => {
    const gross = cents(line.quantity * line.price);
    let lineNet = gross;
    if (line.discount !== undefined) {
      if (gross <= 0) {
        throw new Error(`Line ${index + 1}: a discount needs a line with a positive amount (quantity × price).`);
      }
      const off =
        line.discount.percent !== undefined
          ? roundCents((gross * line.discount.percent) / 100)
          : cents(line.discount.amount ?? 0);
      if (off > gross) throw new Error(`Line ${index + 1}: the discount is higher than the line amount.`);
      lineNet = gross - off;
    }
    net += lineNet;
    for (const tax of line.taxes) {
      const category = String(tax.category).toUpperCase();
      const key = `${category}|${tax.percent}`;
      const group = groups.get(key) ?? { base: 0, percent: tax.percent, category };
      group.base += lineNet;
      groups.set(key, group);
    }
  });

  let off = 0;
  discounts.forEach((discount, d) => {
    const amount =
      discount.percent !== undefined ? roundCents((net * discount.percent) / 100) : cents(discount.amount ?? 0);

    if (discount.taxPercent !== undefined) {
      const category = discount.taxCategory?.trim().toUpperCase();
      const matches = [...groups.values()].filter(
        (g) => g.percent === discount.taxPercent && (category === undefined || g.category === category),
      );
      if (matches.length !== 1)
        throw new Error(`discounts[${d}]: no invoice line has the tax rate ${discount.taxPercent} %.`);
      if (amount > matches[0]!.base) throw new Error(`discounts[${d}] is higher than what is left at this tax rate.`);
      matches[0]!.base -= amount;
      off += amount;
      return;
    }

    const positive = [...groups.values()].filter((g) => g.base > 0);
    const splitBase = positive.reduce((sum, g) => sum + g.base, 0);
    if (splitBase <= 0 || amount > splitBase) throw new Error(`discounts[${d}] is higher than the invoice net left.`);
    let largest = positive[0]!;
    const shares = positive.map((g) => {
      if (g.base > largest.base) largest = g;
      return { group: g, cents: roundCents((amount * g.base) / splitBase) };
    });
    const sum = shares.reduce((total, share) => total + share.cents, 0);
    shares.find((share) => share.group === largest)!.cents += amount - sum;
    for (const share of shares) share.group.base -= share.cents;
    off += amount;
  });

  let tax = 0;
  for (const group of groups.values()) tax += roundCents((group.base * group.percent) / 100);

  return { subtotal: (net - off) / 100, taxAmount: tax / 100 };
}
