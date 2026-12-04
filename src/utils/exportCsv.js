function isValidNegativeNumber(value) {
  return (
    /^-(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value) &&
    Number.isFinite(Number(value)) &&
    Number(value) < 0
  )
}

function escapeCsvCell(value) {
  let text = String(value ?? '')
  if (/^[=+\-@]/.test(text) && !(text.startsWith('-') && isValidNegativeNumber(text))) {
    text = `'${text}`
  }
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function createCsvContent({ headers, rows, footerRows = [] }) {
  const csvRows = [headers, ...rows]
  if (footerRows.length) {
    csvRows.push([], ...footerRows)
  }

  return `\uFEFF${csvRows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n')}`
}

export function downloadCsvContent({ filename, csvContent }) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
}

export function downloadCsv({ filename, headers, rows, footerRows = [] }) {
  const csvContent = createCsvContent({ headers, rows, footerRows })
  downloadCsvContent({ filename, csvContent })
}

export function sanitizeFilenamePart(value) {
  const part = String(value ?? '')
    .trim()
    .replace(/\s+standards?$/i, '')
    .replace(/[^a-z\d_-]+/gi, '_')
    .replace(/^_+|_+$/g, '')
  return part || 'All'
}
