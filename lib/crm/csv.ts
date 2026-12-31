import type { Tab } from "./types";

/** The columns of each CSV file: the record's field and the heading. */
export const CSV_COLUMNS: Record<Tab, { key: string; label: string; optional?: string }[]> = {
  accounts: [
    { key: "name", label: "Company" },
    { key: "region", label: "Region" },
  ],
  contacts: [
    { key: "account", label: "Account" },
    { key: "name", label: "Contact" },
    { key: "email", label: "Email" },
  ],
  deals: [
    { key: "account", label: "Account" },
    { key: "title", label: "Deal" },
    { key: "value", label: "Value (EUR)" },
    { key: "stage", label: "Stage", optional: "Lead" },
    { key: "close", label: "Close date" },
  ],
  activities: [
    { key: "account", label: "Account" },
    { key: "type", label: "Type" },
    { key: "note", label: "Notes" },
    { key: "date", label: "Date", optional: "today" },
  ],
  tasks: [
    { key: "account", label: "Account" },
    { key: "title", label: "Task" },
    { key: "due", label: "Due date" },
    { key: "status", label: "Status", optional: "Open" },
    { key: "priority", label: "Priority", optional: "Medium" },
  ],
};

export const MAX_IMPORT_ROWS = 1000;

export type CsvRow = Record<string, string>;

// A spreadsheet runs a cell that starts like this as a formula, so exports put
// an apostrophe in front, and imports take it off again.
const FORMULA = /^[=+\-@\t\r]/;
const ESCAPED_FORMULA = /^'(?=[=+\-@\t\r])/;

function cell(value: unknown): string {
  const text = String(value ?? "");
  const safe = FORMULA.test(text) ? `'${text}` : text;
  return /[",;\t\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** Starts with a byte order mark, without which Excel misreads letters outside English. */
export function toCsv(tab: Tab, records: object[]): string {
  const columns = CSV_COLUMNS[tab];
  const lines = [
    columns.map(({ label }) => cell(label)),
    ...records.map((record) => columns.map(({ key }) => cell((record as Record<string, unknown>)[key]))),
  ];
  return `\uFEFF${lines.map((line) => line.join(",")).join("\r\n")}\r\n`;
}

/** Splits CSV text into cells. The delimiter is a comma, semicolon or tab, whichever the first line has most. */
export function parseCells(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, "");
  const heading = source.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, "");
  const count = (mark: string) => heading.split(mark).length;
  const delimiter = [",", ";", "\t"].reduce((best, mark) => (count(mark) > count(best) ? mark : best));

  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;
  const endCell = () => {
    row.push(value);
    value = "";
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
  };
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char !== '"') value += char;
      else if (source[i + 1] === '"') value += source[++i];
      else quoted = false;
    } else if (char === '"' && value === "") quoted = true;
    else if (char === delimiter) endCell();
    else if (char === "\n") endRow();
    else if (char === "\r" && source[i + 1] === "\n") continue;
    else value += char;
  }
  if (quoted) throw new Error("The file has a quotation mark that is never closed");
  if (value || row.length) endRow();
  return rows;
}

/**
 * Reads the rows of a file by its headings, in any order. Unknown columns are ignored.
 * Blank rows stay as empty objects, so that a row's position gives its line in a spreadsheet.
 */
export function parseCsv(tab: Tab, text: string): CsvRow[] {
  const [headings = [], ...lines] = parseCells(text);
  const names = headings.map((heading) => heading.trim().toLowerCase());
  const columns = CSV_COLUMNS[tab].map((column) => ({
    ...column,
    index: names.findIndex((name) => name === column.label.toLowerCase() || name === column.key),
  }));
  const missing = columns.filter(({ index, optional }) => index < 0 && !optional);
  if (missing.length) throw new Error(`Missing columns: ${missing.map(({ label }) => label).join(", ")}`);

  const rows = lines.map((line) =>
    Object.fromEntries(
      columns
        .map(({ key, index }) => [key, (line[index] ?? "").trim().replace(ESCAPED_FORMULA, "")])
        .filter(([, value]) => value),
    ),
  );
  while (rows.length && !Object.keys(rows[rows.length - 1]).length) rows.pop();
  if (!rows.length) throw new Error("The file has no rows below its headings");
  if (rows.length > MAX_IMPORT_ROWS) throw new Error(`A file can have at most ${MAX_IMPORT_ROWS} rows`);
  return rows;
}

/** Files are UTF-8, except those Excel saves as plain "CSV" on many computers. */
export function decodeCsv(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}
