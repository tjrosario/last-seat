/** Every seat costs the same for now. */
export const SEAT_PRICE_CENTS = 1200;

/** "$24.00" for two seats. */
export const formatPrice = (seats: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format((seats * SEAT_PRICE_CENTS) / 100);
