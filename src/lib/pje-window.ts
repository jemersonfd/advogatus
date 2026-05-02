/**
 * Indica se o horário de São Paulo está dentro da janela 22h–06h, usada
 * pelo cron de sincronização do DataJud para evitar consumir cota fora
 * do horário recomendado pelo CNJ.
 *
 * Mantido em arquivo separado (NÃO `"use server"`) porque Server Actions
 * só podem exportar funções async, e este helper é síncrono.
 */
export function isInSyncWindow(date: Date = new Date()): boolean {
  const fmt = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    hour12: false,
    timeZone: "America/Sao_Paulo",
  });
  const hour = Number(fmt.format(date));
  return hour >= 22 || hour < 6;
}
