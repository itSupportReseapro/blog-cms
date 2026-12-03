import { createTable, createTableCell, createTableRow } from "./createTable";
import { normalizeTable } from "./normalizeTable";
import { buildTableGrid, getGridDimensions } from "./tableGrid";

export function findTableById(doc, tableId) {
  if (!doc || !Array.isArray(doc.content)) return { table: null, index: -1 };
  for (let i = 0; i < doc.content.length; i++) {
    const blk = doc.content[i];
    if (blk.type === "table" && (blk.id === tableId || !tableId)) {
      return { table: blk, index: i };
    }
  }
  return { table: null, index: -1 };
}

export function insertTableCommand(doc, selection, { rows = 2, cols = 2, headerRow = true } = {}) {
  const newTable = createTable({ rows, columns: cols, headerRow });
  return newTable;
}

function updateHeaderCells(table, headerRows) {
  table.attrs = { ...(table.attrs || {}), headerRows };
  table.rows.forEach((row, rowIndex) => {
    row.cells.forEach((cell) => {
      cell.type = rowIndex < headerRows ? "tableHeader" : "tableCell";
    });
  });
}

function originFor(gridRow, cell) {
  return gridRow?.find((slot) => slot?.isOrigin && slot.cellObj === cell);
}

function insertCellAtColumn(row, cell, gridRow, columnIndex) {
  const insertAt = row.cells.findIndex((existing) => {
    const origin = originFor(gridRow, existing);
    return origin && origin.originColumn > columnIndex;
  });
  row.cells.splice(insertAt < 0 ? row.cells.length : insertAt, 0, cell);
}

function emptyCellLike(cell, header, rowSpan = 1, colSpan = 1) {
  const replacement = createTableCell({ header });
  replacement.attrs = { ...(cell.attrs || {}), rowSpan, colSpan };
  return replacement;
}

export function setTableHeaderRows(doc, { tableId, headerRows }) {
  const { table } = findTableById(doc, tableId);
  if (!table) return doc;

  const count = Math.max(0, Math.min(table.rows.length, Math.floor(Number(headerRows) || 0)));
  updateHeaderCells(table, count);
  return doc;
}

export function insertTableRow(doc, { tableId, rowIndex = 0, position = "below" }) {
  const { table, index } = findTableById(doc, tableId);
  if (!table || index < 0) return doc;

  const grid = buildTableGrid(table);
  const { colCount } = getGridDimensions(grid);
  const insertAt = Math.max(0, Math.min(table.rows.length, position === "above" ? rowIndex : rowIndex + 1));
  const headerRows = Math.max(0, Number(table.attrs?.headerRows) || 0);
  const spanningCells = new Map();
  grid[insertAt]?.forEach((slot) => {
    if (!slot || slot.originRow >= insertAt) return;
    const cell = slot.cellObj;
    const span = Math.max(1, Number(cell.attrs?.rowSpan) || 1);
    if (slot.originRow + span <= insertAt || spanningCells.has(cell.id)) return;
    spanningCells.set(cell.id, cell);
  });
  spanningCells.forEach((cell) => {
    cell.attrs = { ...(cell.attrs || {}), rowSpan: (Number(cell.attrs?.rowSpan) || 1) + 1 };
  });
  const newRow = createTableRow(0, insertAt < headerRows);
  for (let column = 0; column < colCount; column += 1) {
    const slot = grid[insertAt]?.[column];
    if (slot && spanningCells.has(slot.cellId)) continue;
    newRow.cells.push(createTableCell({ header: insertAt < headerRows }));
  }
  table.rows.splice(insertAt, 0, newRow);
  if (insertAt < headerRows) updateHeaderCells(table, headerRows + 1);
  return doc;
}

export function deleteTableRow(doc, { tableId, rowIndex }) {
  const { table, index } = findTableById(doc, tableId);
  if (!table || index < 0 || table.rows.length <= 1) return doc;

  const targetIndex = Math.max(0, Math.min(rowIndex, table.rows.length - 1));
  const grid = buildTableGrid(table);
  const headerRows = Math.max(0, Number(table.attrs?.headerRows) || 0);
  const replacementCells = [];
  const seen = new Set();
  grid[targetIndex]?.forEach((slot) => {
    if (!slot || seen.has(slot.cellId)) return;
    seen.add(slot.cellId);
    const cell = slot.cellObj;
    const rowSpan = Math.max(1, Number(cell.attrs?.rowSpan) || 1);
    if (slot.originRow < targetIndex) {
      cell.attrs = { ...(cell.attrs || {}), rowSpan: Math.max(1, rowSpan - 1) };
    } else if (slot.originRow === targetIndex && rowSpan > 1) {
      replacementCells.push({
        columnIndex: slot.originColumn,
        cell: emptyCellLike(cell, targetIndex < headerRows, rowSpan - 1, Math.max(1, Number(cell.attrs?.colSpan) || 1)),
      });
    }
  });
  table.rows.splice(targetIndex, 1);
  const nextRow = table.rows[targetIndex];
  if (nextRow) {
    replacementCells.forEach(({ columnIndex, cell }) => {
      insertCellAtColumn(nextRow, cell, grid[targetIndex + 1], columnIndex);
    });
  }
  updateHeaderCells(table, Math.max(0, headerRows - (targetIndex < headerRows ? 1 : 0)));
  return doc;
}

export function insertTableColumn(doc, { tableId, colIndex = 0, position = "right" }) {
  const { table, index } = findTableById(doc, tableId);
  if (!table || index < 0) return doc;

  const grid = buildTableGrid(table);
  const { colCount } = getGridDimensions(grid);
  const insertAt = Math.max(0, Math.min(colCount, position === "left" ? colIndex : colIndex + 1));
  const crossing = new Map();
  table.rows.forEach((row, rowIndex) => row.cells.forEach((cell) => {
    const origin = originFor(grid[rowIndex], cell);
    if (!origin) return;
    const colSpan = Math.max(1, Number(cell.attrs?.colSpan) || 1);
    if (origin.originColumn < insertAt && origin.originColumn + colSpan > insertAt) crossing.set(cell.id, cell);
  }));
  crossing.forEach((cell) => {
    cell.attrs = { ...(cell.attrs || {}), colSpan: (Number(cell.attrs?.colSpan) || 1) + 1 };
  });
  const headerRows = Math.max(0, Number(table.attrs?.headerRows) || 0);
  table.rows.forEach((row, rowIndex) => {
    const left = grid[rowIndex]?.[insertAt - 1];
    const right = grid[rowIndex]?.[insertAt];
    if (left && right && left.cellId === right.cellId && crossing.has(left.cellId)) return;
    insertCellAtColumn(row, createTableCell({ header: rowIndex < headerRows }), grid[rowIndex], insertAt);
  });

  return doc;
}

export function deleteTableColumn(doc, { tableId, colIndex }) {
  const { table, index } = findTableById(doc, tableId);
  if (!table || index < 0) return doc;

  const grid = buildTableGrid(table);
  const { colCount } = getGridDimensions(grid);
  if (colCount <= 1) return doc;

  const targetColumn = Math.max(0, Math.min(colIndex, colCount - 1));
  const removedCells = new Set();
  table.rows.forEach((row, rowIndex) => row.cells.forEach((cell) => {
    const origin = originFor(grid[rowIndex], cell);
    if (!origin || targetColumn < origin.originColumn || targetColumn >= origin.originColumn + (Number(cell.attrs?.colSpan) || 1)) return;
    const colSpan = Math.max(1, Number(cell.attrs?.colSpan) || 1);
    if (colSpan > 1) {
      cell.attrs = { ...(cell.attrs || {}), colSpan: colSpan - 1 };
    } else {
      removedCells.add(cell.id);
    }
  }));
  table.rows.forEach((row) => {
    row.cells = row.cells.filter((cell) => !removedCells.has(cell.id));
  });

  return doc;
}

export function mergeTableCells(doc, { tableId, startRow, endRow, startCol, endCol }) {
  const { table, index } = findTableById(doc, tableId);
  if (!table || index < 0) return doc;

  const grid = buildTableGrid(table);
  const mainCellInfo = grid[startRow]?.[startCol];
  if (!mainCellInfo) return doc;

  const mainCell = table.rows[mainCellInfo.originRow]?.cells?.find((c) => c.id === mainCellInfo.cellId);
  if (!mainCell) return doc;

  const top = Math.min(startRow, endRow);
  const bottom = Math.max(startRow, endRow);
  const left = Math.min(startCol, endCol);
  const right = Math.max(startCol, endCol);
  if (mainCellInfo.originRow !== top || mainCellInfo.originColumn !== left) return doc;
  const selectedCells = new Map();
  for (let row = top; row <= bottom; row += 1) {
    for (let column = left; column <= right; column += 1) {
      const slot = grid[row]?.[column];
      if (!slot) return doc;
      const cell = slot.cellObj;
      const rowSpan = Math.max(1, Number(cell.attrs?.rowSpan) || 1);
      const colSpan = Math.max(1, Number(cell.attrs?.colSpan) || 1);
      if (slot.originRow < top || slot.originColumn < left
        || slot.originRow + rowSpan - 1 > bottom || slot.originColumn + colSpan - 1 > right
        || (cell.type === "tableHeader") !== (mainCell.type === "tableHeader")) return doc;
      selectedCells.set(cell.id, cell);
    }
  }

  const rowSpan = bottom - top + 1;
  const colSpan = right - left + 1;
  mainCell.attrs = { ...(mainCell.attrs || {}), rowSpan, colSpan };

  const cellIdsToRemove = new Set([...selectedCells.keys()].filter((cellId) => cellId !== mainCell.id));
  selectedCells.forEach((cell, cellId) => {
    if (cellId === mainCell.id) return;
    const content = (cell.content || []).filter((inline) => inline.type !== "text" || inline.text);
    if (!content.length) return;
    const mainContent = mainCell.content || [];
    if (mainContent.some((inline) => inline.type !== "text" || inline.text)) mainContent.push({ type: "text", text: " " });
    mainCell.content = [...mainContent, ...content];
  });

  table.rows.forEach((row) => {
    row.cells = row.cells.filter((c) => !cellIdsToRemove.has(c.id));
  });

  return doc;
}

export function splitTableCell(doc, { tableId, rowIndex, colIndex }) {
  const { table, index } = findTableById(doc, tableId);
  if (!table || index < 0) return doc;

  const grid = buildTableGrid(table);
  const cellInfo = grid[rowIndex]?.[colIndex];
  if (!cellInfo) return doc;

  const targetCell = table.rows[cellInfo.originRow]?.cells?.find((c) => c.id === cellInfo.cellId);
  if (!targetCell) return doc;

  const rowSpan = targetCell.attrs?.rowSpan || 1;
  const colSpan = targetCell.attrs?.colSpan || 1;
  if (rowSpan <= 1 && colSpan <= 1) return doc;

  targetCell.attrs = { ...(targetCell.attrs || {}), rowSpan: 1, colSpan: 1 };

  for (let rowIndex = cellInfo.originRow; rowIndex < Math.min(table.rows.length, cellInfo.originRow + rowSpan); rowIndex += 1) {
    for (let columnIndex = cellInfo.originColumn; columnIndex < cellInfo.originColumn + colSpan; columnIndex += 1) {
      if (rowIndex === cellInfo.originRow && columnIndex === cellInfo.originColumn) continue;
      const row = table.rows[rowIndex];
      if (row) {
        insertCellAtColumn(row, emptyCellLike(targetCell, targetCell.type === "tableHeader"), grid[rowIndex], columnIndex);
      }
    }
  }

  return doc;
}

export function deleteTable(doc, { tableId }) {
  if (!doc || !Array.isArray(doc.content)) return doc;
  doc.content = doc.content.filter((b) => !(b.type === "table" && (b.id === tableId || !tableId)));
  return doc;
}

export function setTableTheme(doc, { tableId, theme }) {
  const { table } = findTableById(doc, tableId);
  if (table) {
    table.attrs.theme = theme;
  }
  return doc;
}

export function setTableHeaderColor(doc, { tableId, color }) {
  const { table } = findTableById(doc, tableId);
  if (table && table.rows.length > 0) {
    const headerRows = Math.max(0, Number(table.attrs?.headerRows) || 0);
    table.rows.slice(0, headerRows).forEach((row) => row.cells.forEach((cell) => {
      cell.attrs.backgroundColor = color;
    }));
  }
  return doc;
}

export function setTableCellAlignment(doc, { tableId, rowIndex, colIndex, textAlign, verticalAlign }) {
  const { table } = findTableById(doc, tableId);
  if (!table) return doc;

  const targetRow = table.rows[rowIndex];
  const targetCell = targetRow?.cells[colIndex];
  if (targetCell) {
    if (textAlign !== undefined) targetCell.attrs.textAlign = textAlign;
    if (verticalAlign !== undefined) targetCell.attrs.verticalAlign = verticalAlign;
  }
  return doc;
}

export function setTableColumnAlignment(doc, { tableId, colIndex, textAlign, verticalAlign }) {
  const { table } = findTableById(doc, tableId);
  if (!table) return doc;

  table.rows.forEach((row) => {
    const targetCell = row.cells[colIndex];
    if (targetCell) {
      if (textAlign !== undefined) targetCell.attrs.textAlign = textAlign;
      if (verticalAlign !== undefined) targetCell.attrs.verticalAlign = verticalAlign;
    }
  });
  return doc;
}

export function setTableRowAlignment(doc, { tableId, rowIndex, textAlign, verticalAlign }) {
  const { table } = findTableById(doc, tableId);
  if (!table) return doc;

  const targetRow = table.rows[rowIndex];
  if (targetRow) {
    targetRow.cells.forEach((cell) => {
      if (textAlign !== undefined) cell.attrs.textAlign = textAlign;
      if (verticalAlign !== undefined) cell.attrs.verticalAlign = verticalAlign;
    });
  }
  return doc;
}

export function setEntireTableAlignment(doc, { tableId, textAlign, verticalAlign, tableAlign }) {
  const { table } = findTableById(doc, tableId);
  if (!table) return doc;

  if (tableAlign !== undefined) {
    table.attrs.alignment = tableAlign;
  }

  if (textAlign !== undefined || verticalAlign !== undefined) {
    table.rows.forEach((row) => {
      row.cells.forEach((cell) => {
        if (textAlign !== undefined) cell.attrs.textAlign = textAlign;
        if (verticalAlign !== undefined) cell.attrs.verticalAlign = verticalAlign;
      });
    });
  }
  return doc;
}
