function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function isValidTabularMatrix(matrix) {
  if (!Array.isArray(matrix) || matrix.length < 2) return false;

  const columnCount = matrix[0]?.length || 0;
  if (columnCount < 2) return false;

  return matrix.every((row) => {
    if (!Array.isArray(row) || row.length !== columnCount) return false;
    return row.some((cell) => String(cell || "").trim() !== "");
  });
}

export function parseTabularText(text) {
  if (!text) return [];

  const rows = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((row, index, rows) => row !== "" || index < rows.length - 1);

  if (rows.length < 2 || !rows.every((row) => row.includes("\t"))) {
    return [];
  }

  const matrix = rows
    .map((row) => row.split("\t"));

  return isValidTabularMatrix(matrix) ? matrix : [];
}

export function generateTabularHTML(matrix) {
  if (!isValidTabularMatrix(matrix)) return "";
  const rows = matrix.map((row) => {
    const cells = row.map((val) => `<td>${escapeHtml(val)}</td>`).join("");
    return `<tr>${cells}</tr>`;
  }).join("");
  return `<table><tbody>${rows}</tbody></table>`;
}
