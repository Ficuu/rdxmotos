/** Celda CSV segura: comillas escapadas y sin fórmulas (evita inyección al abrirlo en una planilla). */
export function csvCell(value: string | null | undefined): string {
  let text = value ?? "";
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r;]/.test(text) || text !== text.trim() ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows: (string | null | undefined)[][]): string {
  // BOM para que Excel reconozca UTF-8 (acentos).
  return "﻿" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
