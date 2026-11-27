/**
 * Quotation Calculation Engine — Gully Bowser & Wastewater Management System
 * Computes loads, volumes, unit charges, discounts, taxes and grand totals.
 */

function calculateQuotation(input) {
  if (!input || !Array.isArray(input.lineItems) || input.lineItems.length === 0) {
    throw new Error('Quotation must contain at least one line item.');
  }

  let totalLoads = 0;
  let totalLiters = 0;
  let grossSubtotalLkr = 0;
  let itemDiscountsTotalLkr = 0;

  const processedLineItems = input.lineItems.map((item, index) => {
    const loads = Number(item.loadsCount ?? item.numberOfLoads) || 0;
    const litersPerLoad = Number(item.litersPerLoad ?? item.estimatedLitersPerLoad) || 0;
    const unitPrice = Number(item.unitPriceLkr ?? item.unitPrice) || 0;

    if (loads <= 0) {
      throw new Error(`Line item ${index + 1}: loads count must be greater than zero.`);
    }
    if (unitPrice < 0) {
      throw new Error(`Line item ${index + 1}: unit price cannot be negative.`);
    }

    const calculatedTotalLiters = Number(item.totalLiters) || (loads * litersPerLoad);
    const lineGross = loads * unitPrice;

    let discountAmount = 0;
    if (item.discountPercentage && item.discountPercentage > 0) {
      discountAmount = (lineGross * Number(item.discountPercentage)) / 100;
    } else if ((item.discountAmountLkr ?? item.discountAmount) && Number(item.discountAmountLkr ?? item.discountAmount) > 0) {
      discountAmount = Number(item.discountAmountLkr ?? item.discountAmount);
    }

    if (discountAmount > lineGross) {
      discountAmount = lineGross;
    }

    const lineTotal = lineGross - discountAmount;

    totalLoads += loads;
    totalLiters += calculatedTotalLiters;
    grossSubtotalLkr += lineGross;
    itemDiscountsTotalLkr += discountAmount;

    return {
      ...item,
      loadsCount: loads,
      litersPerLoad,
      unitPriceLkr: unitPrice,
      totalLiters: Math.round(calculatedTotalLiters * 100) / 100,
      discountAmountLkr: Math.round(discountAmount * 100) / 100,
      lineTotalLkr: Math.round(lineTotal * 100) / 100
    };
  });

  const subtotalAfterItemDiscounts = grossSubtotalLkr - itemDiscountsTotalLkr;

  let specialDiscount = 0;
  const specDiscountPct = input.specialDiscountPercentage ?? input.discountPercentage;
  const specDiscountAmt = input.specialDiscountAmountLkr ?? input.overallDiscount;

  if (specDiscountPct && specDiscountPct > 0) {
    specialDiscount = (subtotalAfterItemDiscounts * Number(specDiscountPct)) / 100;
  } else if (specDiscountAmt && Number(specDiscountAmt) > 0) {
    specialDiscount = Number(specDiscountAmt);
  }

  if (specialDiscount > subtotalAfterItemDiscounts) {
    specialDiscount = subtotalAfterItemDiscounts;
  }

  const totalDiscount = itemDiscountsTotalLkr + specialDiscount;
  const netTaxableSubtotal = Math.max(0, grossSubtotalLkr - totalDiscount);

  // Compute additional charges (can be number or array of objects)
  let additionalCharges = 0;
  if (Array.isArray(input.additionalCharges)) {
    additionalCharges = input.additionalCharges.reduce((acc, c) => acc + (Number(c.amount) || 0), 0);
  } else if (input.additionalChargesLkr !== undefined) {
    additionalCharges = Number(input.additionalChargesLkr) || 0;
  }

  const baseForTax = netTaxableSubtotal + additionalCharges;
  let vatAmount = 0;

  const rawRate = input.vatRatePercentage !== undefined
    ? Number(input.vatRatePercentage) / 100
    : (input.vatRate !== undefined ? Number(input.vatRate) : 0);

  if (rawRate > 0) {
    if (input.isVatInclusive) {
      // VAT is already included in the base
      const taxableValue = baseForTax / (1 + rawRate);
      vatAmount = baseForTax - taxableValue;
    } else {
      // VAT is added onto the base
      vatAmount = baseForTax * rawRate;
    }
  }

  const grandTotal = input.isVatInclusive
    ? baseForTax
    : (baseForTax + vatAmount);

  return {
    processedLineItems,
    totalLoads,
    totalEstimatedLiters: Math.round(totalLiters * 100) / 100,
    totalLiters: Math.round(totalLiters * 100) / 100,
    grossSubtotalLkr: Math.round(grossSubtotalLkr * 100) / 100,
    subtotal: Math.round(subtotalAfterItemDiscounts * 100) / 100,
    itemDiscountsTotalLkr: Math.round(itemDiscountsTotalLkr * 100) / 100,
    specialDiscountTotalLkr: Math.round(specialDiscount * 100) / 100,
    totalDiscountLkr: Math.round(totalDiscount * 100) / 100,
    netTaxableSubtotalLkr: Math.round(netTaxableSubtotal * 100) / 100,
    taxableAmount: Math.round((input.isVatInclusive ? (baseForTax - vatAmount) : baseForTax) * 100) / 100,
    additionalChargesLkr: Math.round(additionalCharges * 100) / 100,
    additionalChargesTotal: Math.round(additionalCharges * 100) / 100,
    vatAmountLkr: Math.round(vatAmount * 100) / 100,
    vatAmount: Math.round(vatAmount * 100) / 100,
    grandTotalLkr: Math.round(grandTotal * 100) / 100,
    grandTotal: Math.round(grandTotal * 100) / 100
  };
}

module.exports = {
  calculateQuotation,
  calculateQuotationTotals: calculateQuotation
};
