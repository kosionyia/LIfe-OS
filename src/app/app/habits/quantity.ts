const decimalQuantityPattern = /^(?:[0-9]{1,9}(?:\.[0-9]{1,3})?|\.[0-9]{1,3})$/;

export const quantityInputLimits = { min: "0.001", max: "999999999.999", step: "0.001" };

export function parsePositiveQuantity(value: FormDataEntryValue | null) {
  if (typeof value !== "string") return null;

  const quantity = value.trim();
  return decimalQuantityPattern.test(quantity) && Number(quantity) > 0 ? quantity : null;
}

const quantityFormatter = new Intl.NumberFormat("en-NG", { maximumFractionDigits: 3 });

export function formatQuantity(quantity: number) {
  return quantityFormatter.format(quantity);
}
