type FixedDecimal = { toFixed(decimalPlaces?: number): string };

/**
 * Keeps currency input as a decimal string so JavaScript floating-point
 * conversion cannot discard cents before Prisma writes DECIMAL(20,2).
 */
export function parseProcessMoney(raw: string | number | null | undefined): string | null {
  const source = String(raw ?? "").trim();
  if (!source) return null;

  const cleaned = source.replace(/[^\d,.-]/g, "");
  if (!cleaned || (cleaned.match(/-/g)?.length ?? 0) > 1 || (cleaned.includes("-") && !cleaned.startsWith("-"))) {
    throw new Error("Valor monetário inválido.");
  }

  const negative = cleaned.startsWith("-");
  const unsigned = negative ? cleaned.slice(1) : cleaned;
  const commaIndex = unsigned.lastIndexOf(",");
  const dotIndex = unsigned.lastIndexOf(".");
  const normalized =
    commaIndex > dotIndex
      ? unsigned.replace(/\./g, "").replace(",", ".")
      : unsigned.replace(/,/g, "");
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(normalized);
  if (!match) {
    throw new Error("Valor monetário inválido: use no máximo duas casas decimais.");
  }
  const significantIntegerDigits = match[1].replace(/^0+/, "").length;
  if (significantIntegerDigits > 18) {
    throw new Error("Valor monetário excede a precisão permitida.");
  }
  return `${negative ? "-" : ""}${normalized}`;
}

/** Explicit JSON/RSC boundary for Prisma Decimal values. */
export function serializeProcessMoney(value: FixedDecimal | null | undefined): string | null {
  return value == null ? null : value.toFixed(2);
}

/** Formats a fixed-scale decimal string without converting it to a JS number. */
export function formatProcessMoneyBRL(value: string): string {
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) throw new Error("Valor monetário decimal inválido.");

  const [, sign, whole, decimals = ""] = match;
  const cents = decimals.padEnd(2, "0");
  const groupedWhole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const minus = sign && (whole !== "0" || cents !== "00") ? "-" : "";
  return `${minus}R$\u00a0${groupedWhole},${cents}`;
}
