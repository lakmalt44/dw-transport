/**
 * Word-Like Dynamic Table Engine
 * Supports row/column manipulation, auto-width balancing, cell formatting,
 * and numeric column summarization for business documents and letters.
 */

function normalizeColumnWidths(widths) {
  if (!widths || widths.length === 0) return [];
  const sum = widths.reduce((acc, w) => acc + (Number(w) || 0), 0);
  if (sum === 0) {
    const equalWidth = 100 / widths.length;
    return widths.map(() => Number(equalWidth.toFixed(2)));
  }
  return widths.map(w => Number(((Number(w) / sum) * 100).toFixed(2)));
}

function createTable(rowCount = 2, colCount = 3, options = {}) {
  const safeRowCount = Math.max(1, parseInt(rowCount, 10) || 1);
  const safeColCount = Math.max(1, parseInt(colCount, 10) || 1);
  const equalWidth = Number((100 / safeColCount).toFixed(2));
  const columnWidths = Array(safeColCount).fill(equalWidth);

  const headers = options.headers && options.headers.length === safeColCount
    ? [...options.headers]
    : Array.from({ length: safeColCount }, (_, i) => `Column ${i + 1}`);

  const rows = [];
  for (let r = 0; r < safeRowCount; r++) {
    const cells = Array.from({ length: safeColCount }, () => ({
      text: '',
      align: options.align || 'left',
      bold: false,
      italic: false,
      backgroundColor: null
    }));
    rows.push(cells);
  }

  return {
    headers,
    columnWidths,
    rows,
    borderStyle: options.borderStyle || 'single', // 'single', 'none', 'striped'
    hasHeaderRow: options.hasHeaderRow !== false,
    repeatHeaderOnNewPage: options.repeatHeaderOnNewPage !== false
  };
}

function insertRow(table, atIndex = -1, defaultCellValues = null) {
  if (!table || !Array.isArray(table.rows)) {
    throw new Error('Invalid table structure provided to insertRow.');
  }

  const colCount = table.headers?.length || (table.rows[0] ? table.rows[0].length : 1);
  const newRow = Array.from({ length: colCount }, (_, i) => {
    const val = defaultCellValues && defaultCellValues[i] !== undefined ? defaultCellValues[i] : '';
    return {
      text: typeof val === 'object' && val !== null ? (val.text || '') : String(val),
      align: typeof val === 'object' && val?.align ? val.align : 'left',
      bold: Boolean(val?.bold),
      italic: Boolean(val?.italic),
      backgroundColor: val?.backgroundColor || null
    };
  });

  const targetIndex = atIndex < 0 || atIndex >= table.rows.length ? table.rows.length : atIndex;
  table.rows.splice(targetIndex, 0, newRow);
  return table;
}

function deleteRow(table, atIndex) {
  if (!table || !Array.isArray(table.rows)) {
    throw new Error('Invalid table structure provided to deleteRow.');
  }
  if (table.rows.length <= 1) {
    throw new Error('Cannot delete row: Table must contain at least one row.');
  }
  if (atIndex < 0 || atIndex >= table.rows.length) {
    throw new Error(`Row index ${atIndex} is out of bounds (0-${table.rows.length - 1}).`);
  }
  table.rows.splice(atIndex, 1);
  return table;
}

function insertColumn(table, atIndex = -1, headerTitle = 'New Column', defaultVal = '') {
  if (!table || !Array.isArray(table.headers) || !Array.isArray(table.rows)) {
    throw new Error('Invalid table structure provided to insertColumn.');
  }

  const targetIndex = atIndex < 0 || atIndex >= table.headers.length ? table.headers.length : atIndex;
  table.headers.splice(targetIndex, 0, headerTitle);

  // Rebalance column widths
  const newColCount = table.headers.length;
  const equalWidth = Number((100 / newColCount).toFixed(2));
  table.columnWidths = Array(newColCount).fill(equalWidth);

  // Insert cell into each row
  for (const row of table.rows) {
    row.splice(targetIndex, 0, {
      text: String(defaultVal),
      align: 'left',
      bold: false,
      italic: false,
      backgroundColor: null
    });
  }

  return table;
}

function deleteColumn(table, atIndex) {
  if (!table || !Array.isArray(table.headers) || !Array.isArray(table.rows)) {
    throw new Error('Invalid table structure provided to deleteColumn.');
  }
  if (table.headers.length <= 1) {
    throw new Error('Cannot delete column: Table must contain at least one column.');
  }
  if (atIndex < 0 || atIndex >= table.headers.length) {
    throw new Error(`Column index ${atIndex} is out of bounds (0-${table.headers.length - 1}).`);
  }

  table.headers.splice(atIndex, 1);
  table.columnWidths = normalizeColumnWidths(
    table.columnWidths.filter((_, i) => i !== atIndex)
  );

  for (const row of table.rows) {
    row.splice(atIndex, 1);
  }

  return table;
}

function setColumnWidths(table, newWidths) {
  if (!table || !Array.isArray(table.headers)) {
    throw new Error('Invalid table structure.');
  }
  if (!Array.isArray(newWidths) || newWidths.length !== table.headers.length) {
    throw new Error(`Widths array length (${newWidths?.length}) must match columns count (${table.headers.length}).`);
  }
  table.columnWidths = normalizeColumnWidths(newWidths);
  return table;
}

function updateCell(table, rowIndex, colIndex, cellUpdates) {
  if (!table || !table.rows[rowIndex] || !table.rows[rowIndex][colIndex]) {
    throw new Error(`Cell [${rowIndex}, ${colIndex}] not found in table.`);
  }
  const current = table.rows[rowIndex][colIndex];
  table.rows[rowIndex][colIndex] = {
    ...current,
    ...cellUpdates
  };
  return table;
}

function calculateTableSummary(table, colIndex) {
  if (!table || !Array.isArray(table.rows)) {
    throw new Error('Invalid table structure.');
  }
  let sum = 0;
  let count = 0;

  for (const row of table.rows) {
    const cell = row[colIndex];
    if (cell && cell.text !== undefined && cell.text !== '') {
      // Remove commas, currency symbols, and spaces
      const cleaned = String(cell.text).replace(/[^0-9.-]+/g, '');
      const num = parseFloat(cleaned);
      if (!isNaN(num)) {
        sum += num;
        count++;
      }
    }
  }

  return {
    columnIndex: colIndex,
    numericRowCount: count,
    totalSum: Number(sum.toFixed(2)),
    average: count > 0 ? Number((sum / count).toFixed(2)) : 0
  };
}

module.exports = {
  createTable,
  insertRow,
  deleteRow,
  insertColumn,
  deleteColumn,
  setColumnWidths,
  updateCell,
  calculateTableSummary,
  normalizeColumnWidths
};
