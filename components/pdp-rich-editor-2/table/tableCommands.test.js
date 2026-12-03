import { describe, expect, it } from "vitest";
import {
  deleteTableColumn,
  deleteTableRow,
  mergeTableCells,
  setTableHeaderRows,
  splitTableCell,
} from "./tableCommands";

const text = (value, marks) => ({ type: "text", text: value, ...(marks ? { marks } : {}) });
const cell = (id, value, type = "tableCell", attrs = {}) => ({
  id,
  type,
  attrs: { rowSpan: 1, colSpan: 1, ...attrs },
  content: value,
});
const tableDocument = (rows, headerRows = 0) => ({
  type: "doc",
  content: [{ type: "table", id: "table", attrs: { headerRows }, rows: rows.map((cells) => ({ cells })) }],
});

describe("table commands", () => {
  it("sets the number of header rows from the top and keeps added header rows marked", () => {
    const doc = tableDocument([
      [cell("a", [text("A")])],
      [cell("b", [text("B")])],
      [cell("c", [text("C")])],
    ]);

    setTableHeaderRows(doc, { tableId: "table", headerRows: 2 });

    expect(doc.content[0].attrs.headerRows).toBe(2);
    expect(doc.content[0].rows.map((row) => row.cells[0].type)).toEqual(["tableHeader", "tableHeader", "tableCell"]);
  });

  it("merges adjacent cells without dropping inline content, then splits the merged cell", () => {
    const citation = text("[1]", [{ type: "a", href: "pdp-citation:ref-1" }]);
    const doc = tableDocument([
      [cell("a", [text("Left"), citation]), cell("b", [text("Right")])],
      [cell("c", [text("Below")]), cell("d", [text("Last")])],
    ]);

    mergeTableCells(doc, { tableId: "table", startRow: 0, endRow: 0, startCol: 0, endCol: 1 });

    expect(doc.content[0].rows[0].cells).toHaveLength(1);
    expect(doc.content[0].rows[0].cells[0].attrs.colSpan).toBe(2);
    expect(doc.content[0].rows[0].cells[0].content).toEqual([
      text("Left"),
      citation,
      text(" "),
      text("Right"),
    ]);

    splitTableCell(doc, { tableId: "table", rowIndex: 0, colIndex: 0 });

    expect(doc.content[0].rows[0].cells).toHaveLength(2);
    expect(doc.content[0].rows[0].cells[0].attrs.colSpan).toBe(1);
    expect(doc.content[0].rows[0].cells[1].content).toEqual([{ text: "" }]);
    expect(doc.content[0].rows[0].cells[0].content).toContainEqual(citation);
  });

  it("drops cell citations when their row or column is deleted", () => {
    const citation = text("[1]", [{ type: "a", href: "pdp-citation:ref-1" }]);
    const rowDoc = tableDocument([
      [cell("a", [text("Header")])],
      [cell("b", [text("Cell"), citation])],
      [cell("c", [text("Other")])],
    ], 1);
    deleteTableRow(rowDoc, { tableId: "table", rowIndex: 1 });
    expect(JSON.stringify(rowDoc)).not.toContain("pdp-citation:");

    const columnDoc = tableDocument([
      [cell("d", [text("Header")]), cell("e", [text("Other")])],
      [cell("f", [text("Cell"), citation]), cell("g", [text("Other")])],
    ], 1);
    deleteTableColumn(columnDoc, { tableId: "table", colIndex: 0 });
    expect(JSON.stringify(columnDoc)).not.toContain("pdp-citation:");
  });

  it("preserves a merged cell when deleting a row or column through its span", () => {
    const rowDoc = tableDocument([
      [cell("a", [text("Merged")], "tableCell", { rowSpan: 2 })],
      [cell("b", [text("Adjacent")])],
      [cell("c", [text("Next")]), cell("d", [text("Next adjacent")])],
    ]);
    deleteTableRow(rowDoc, { tableId: "table", rowIndex: 1 });
    expect(rowDoc.content[0].rows[0].cells[0].attrs.rowSpan).toBe(1);

    const columnDoc = tableDocument([
      [cell("e", [text("Merged")], "tableCell", { colSpan: 2 }), cell("f", [text("Adjacent")])],
      [cell("g", [text("Below")]), cell("h", [text("Next")]), cell("i", [text("Last")])],
    ]);
    deleteTableColumn(columnDoc, { tableId: "table", colIndex: 1 });
    expect(columnDoc.content[0].rows[0].cells[0].attrs.colSpan).toBe(1);
    expect(columnDoc.content[0].rows[0].cells[0].content).toEqual([text("Merged")]);
  });
});
