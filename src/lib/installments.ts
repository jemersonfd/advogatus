/**
 * Gera uma lista de parcelas a partir do valor total, entrada, número de
 * parcelas e data da 1ª parcela. A última parcela absorve a diferença de
 * arredondamento.
 */
export function generateInstallments(
  totalValue: number,
  downPayment: number,
  count: number,
  firstDate: Date,
): { sequence: number; dueDate: Date; amount: number }[] {
  if (count <= 0) return [];
  const remaining = totalValue - downPayment;
  const perInstallment = remaining > 0 ? Math.round((remaining / count) * 100) / 100 : 0;
  return Array.from({ length: count }, (_, i) => ({
    sequence: i + 1,
    dueDate: addMonths(firstDate, i),
    amount:
      i === count - 1
        ? Math.round((remaining - perInstallment * (count - 1)) * 100) / 100
        : perInstallment,
  }));
}

export function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

export function toDateInputValue(d: Date): string {
  const dt = new Date(d);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatCurrency(val: number): string {
  return val.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function formatDate(d: Date): string {
  return new Date(d).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}
