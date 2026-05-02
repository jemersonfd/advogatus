/**
 * Indica se o horário atual de São Paulo está dentro da **janela de
 * silêncio** do cron de sincronização do DataJud (22h–06h, conforme
 * recomendação do CNJ para reduzir carga fora do horário comercial).
 *
 * Quando esta função retorna `true`, o cron NÃO deve consultar o DataJud.
 *
 * Mantido em arquivo separado (NÃO `"use server"`) porque Server Actions
 * só podem exportar funções async, e este helper é síncrono.
 */
export function isInSilenceWindow(date: Date = new Date()): boolean {
  const fmt = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    hour12: false,
    timeZone: "America/Sao_Paulo",
  });
  const hour = Number(fmt.format(date));
  // Silêncio: 22, 23, 0, 1, 2, 3, 4, 5
  return hour >= 22 || hour < 6;
}
