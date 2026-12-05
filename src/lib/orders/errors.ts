/** Error con un mensaje apto para mostrar al comprador o al admin. */
export class OrderError extends Error {
  constructor(
    message: string,
    readonly code:
      | "UNAVAILABLE"
      | "INSUFFICIENT_STOCK"
      | "DELIVERY_NOT_AVAILABLE"
      | "PAYMENT_NOT_AVAILABLE"
      | "AGENCY_NOT_FOUND"
      | "NOT_FOUND"
      | "CONCURRENT_UPDATE"
      | "INVALID_INPUT",
    readonly details: string[] = [],
  ) {
    super(message);
    this.name = "OrderError";
  }
}
