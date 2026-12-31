import { describe, expect, it } from "vitest";
import { decodeCsv, parseCells, parseCsv, toCsv } from "./csv";

describe("parseCells", () => {
  it("handles quotes, line breaks in cells and Windows line ends", () => {
    expect(parseCells('a,b\r\n"x, ""y""","1\n2"\r\n')).toEqual([["a", "b"], ['x, "y"', "1\n2"]]);
  });

  it("finds the delimiter in the headings", () => {
    expect(parseCells("a;b\n1,5;2")).toEqual([["a", "b"], ["1,5", "2"]]);
    expect(parseCells("a\tb\n1\t2")[1]).toEqual(["1", "2"]);
  });

  it("rejects an open quotation mark", () => {
    expect(() => parseCells('a,b\n"x,y')).toThrow("never closed");
  });
});

describe("parseCsv", () => {
  it("matches headings in any order and keeps the place of blank rows", () => {
    expect(parseCsv("accounts", "REGION,Extra,Company\nSpain,x, Acme \n,,\nItaly,,Studio\n,,\n")).toEqual([
      { name: "Acme", region: "Spain" },
      {},
      { name: "Studio", region: "Italy" },
    ]);
  });

  it("names missing columns, except optional ones", () => {
    expect(() => parseCsv("tasks", "Task\nCall")).toThrow("Missing columns: Account, Due date");
    expect(() => parseCsv("accounts", "Company,Region\n")).toThrow("no rows");
  });
});

it("reads back what it wrote, and never writes a formula", () => {
  const rows = [
    { name: '=HYPERLINK("x")', region: "+1" },
    { name: "شرکت الف, «ب»", region: 'He said "hi"\nbye' },
  ];
  const csv = toCsv("accounts", rows);
  expect(csv).toContain(`"'=HYPERLINK(`);
  expect(parseCsv("accounts", csv)).toEqual(rows);
});

it("reads files that are not UTF-8", () => {
  expect(decodeCsv(new Uint8Array([0x43, 0x61, 0x66, 0xe9]).buffer)).toBe("Café");
});
