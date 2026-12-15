/**
 * Neat, Excel-safe CSV export utility with RFC 4180 escaping
 * and spreadsheet formula-injection sanitization.
 */

export function sanitizeCsvCell(value) {
  if (value === null || value === undefined) return '';
  let str = String(value).replace(/\r?\n/g, ' ').trim();
  // Prevent Excel/Sheets formula injection
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",]/.test(str)) {
    str = `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsv(filename, rows) {
  const csvLines = rows.map((row) => row.map(sanitizeCsvCell).join(','));
  // Prepend UTF-8 BOM so Microsoft Excel opens Unicode characters cleanly
  const csvContent = '\uFEFF' + csvLines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
