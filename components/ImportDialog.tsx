"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Field } from "./ui";
import { CSV_COLUMNS, decodeCsv, MAX_IMPORT_ROWS, parseCsv, toCsv, type CsvRow } from "@/lib/crm/csv";
import { importCrm, useCrmState } from "@/lib/crm/store";
import type { Tab } from "@/lib/crm/types";

const MAX_BYTES = 3_000_000;
const PREVIEW_ROWS = 5;

export function download(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  link.click();
  // Some browsers start reading the file only after this function returns.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function ImportDialog({ tab, onClose }: { tab: Tab; onClose: () => void }) {
  const { saving } = useCrmState();
  const dialog = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState<CsvRow[]>([]);
  const [error, setError] = useState("");
  const columns = CSV_COLUMNS[tab];
  const filled = rows.filter((row) => Object.keys(row).length);
  useEffect(() => dialog.current?.showModal(), []);

  async function read(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setRows([]);
    setError("");
    if (!file) return;
    try {
      if (file.size > MAX_BYTES) throw new Error("The file is too large. Split it into smaller ones");
      setRows(parseCsv(tab, decodeCsv(await file.arrayBuffer())));
    } catch (problem) {
      setError((problem as Error).message);
    }
  }

  async function submit() {
    const problem = await importCrm(tab, rows);
    if (problem) setError(problem);
    else onClose();
  }

  return (
    <dialog ref={dialog} className="wide" onClose={onClose} aria-labelledby="import-title">
      <div className="panel-head">
        <h2 id="import-title">Import {tab}</h2>
        <button type="button" className="btn outline sm" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="panel-body form-grid">
        <div className="note">
          The first row must hold these headings: <b>{columns.map(({ label }) => label).join(", ")}</b>.
          {columns.some(({ optional }) => optional) &&
            ` You can leave out ${columns.flatMap(({ label, optional }) => (optional ? [`${label} (${optional})`] : [])).join(", ")}.`}
          {tab !== "accounts" && " Accounts are matched by name and must already exist."} Dates are written YYYY-MM-DD. Up to{" "}
          {MAX_IMPORT_ROWS} rows. Rows you already have are skipped.
        </div>
        <button type="button" className="btn outline sm" onClick={() => download(`crm-${tab}-template.csv`, toCsv(tab, []))}>
          Download empty template
        </button>
        <Field label="CSV file">
          <input type="file" accept=".csv,text/csv" onChange={read} />
        </Field>
        {error && (
          <p className="form-error lines" role="alert">
            {error}
          </p>
        )}
        {filled.length > 0 && (
          <>
            <div className="table-wrap compact">
              <table>
                <thead>
                  <tr>
                    {columns.map(({ key, label }) => (
                      <th key={key}>{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filled.slice(0, PREVIEW_ROWS).map((row, index) => (
                    <tr key={index}>
                      {columns.map(({ key }) => (
                        <td key={key} dir="auto">
                          {row[key]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filled.length > PREVIEW_ROWS && <span className="sub">And {filled.length - PREVIEW_ROWS} more</span>}
            <button type="button" className="btn" disabled={saving} onClick={submit}>
              {saving ? "Importing…" : `Import ${filled.length} ${filled.length === 1 ? "row" : "rows"}`}
            </button>
          </>
        )}
      </div>
    </dialog>
  );
}
