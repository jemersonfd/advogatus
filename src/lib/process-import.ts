export type CsvRecord = {
  rowNumber: number;
  fields: string[];
};

export function parseSemicolonCsv(text: string): string[][] {
  text = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"' && field.length === 0) {
      quoted = true;
    } else if (char === ";") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field.replace(/\r$/, ""));
      field = "";
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
    } else {
      field += char;
    }
  }

  if (quoted) throw new Error("O CSV contém um campo com aspas não fechadas.");
  row.push(field.replace(/\r$/, ""));
  if (row.some((value) => value.trim() !== "")) rows.push(row);
  return rows;
}

export function normalizeCsvHeader(value: string): string {
  return value
    .replace(/^\uFEFF/, "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLocaleLowerCase("pt-BR");
}

/**
 * Aceita datas do CSV em dd/MM/yyyy, dd/MM/yyyy HH:mm e ISO yyyy-MM-dd.
 * Os horários do arquivo são tratados como horário local do tribunal (sem
 * conversão de fuso), e datas sem hora como meio-dia UTC para evitar mudança
 * de dia ao exibir o campo date no navegador.
 */
export function parseCsvDate(value: string, allowTime = false): Date | null {
  const input = value.trim();
  if (!input) return null;

  const br = input.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}))?$/);
  const iso = input.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  let year: number;
  let month: number;
  let day: number;
  let hour = 12;
  let minute = 0;

  if (br) {
    if (!allowTime && br[4]) throw new Error("use apenas a data, sem horário");
    day = Number(br[1]);
    month = Number(br[2]);
    year = Number(br[3]);
    if (br[4]) {
      hour = Number(br[4]);
      minute = Number(br[5]);
    }
  } else if (iso && !allowTime) {
    year = Number(iso[1]);
    month = Number(iso[2]);
    day = Number(iso[3]);
  } else {
    throw new Error("formato de data inválido");
  }

  if (
    month < 1 || month > 12 || day < 1 || day > 31 ||
    hour < 0 || hour > 23 || minute < 0 || minute > 59
  ) {
    throw new Error("data inválida");
  }
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error("data inválida");
  }
  return date;
}

export function splitTitleIntoParties(title: string): { author: string; defendant: string } | null {
  const match = title.match(/^(.+?)\s+x\s+(.+)$/i);
  if (!match) return null;
  const author = match[1].trim();
  const defendant = match[2].trim();
  return author && defendant ? { author, defendant } : null;
}

export function isDefinitivelyArchived(status: string): boolean {
  return status
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLocaleLowerCase("pt-BR") === "arquivado definitivamente";
}

export function normalizeProcessNumber(value: string): string {
  return value.replace(/\D/g, "");
}
