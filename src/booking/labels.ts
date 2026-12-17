/** Rows of ten: A01 to A10, B01 to B10 and so on. */
export const seatLabels = (total: number) =>
  Array.from({ length: total }, (_, i) => `${String.fromCharCode(65 + Math.floor(i / 10))}${String((i % 10) + 1).padStart(2, "0")}`);
