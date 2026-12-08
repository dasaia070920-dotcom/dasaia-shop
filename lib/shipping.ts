export type ShippingCountry = {
  code: string;
  name: string;
  enabled: boolean;
  shipping_cents: number | null;
  free_from_cents: number | null;
  delivery_min: number | null;
  delivery_max: number | null;
};

export function calculateShipping(
  subtotalCents: number,
  country: ShippingCountry
): number {
  if (
    !Number.isSafeInteger(subtotalCents) ||
    subtotalCents < 0 ||
    !country.enabled ||
    country.shipping_cents === null ||
    !Number.isSafeInteger(country.shipping_cents) ||
    country.shipping_cents < 0
  ) {
    throw new Error("Envio no disponible.");
  }

  if (
    country.free_from_cents !== null &&
    subtotalCents >= country.free_from_cents
  ) {
    return 0;
  }

  return country.shipping_cents;
}