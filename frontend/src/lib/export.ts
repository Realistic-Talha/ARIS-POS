import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const INVOICE_SEQUENCE_CACHE_KEY = 'alrajput-invoice-sequence';

export const BUSINESS_PROFILE = {
  name: 'Al-Rajput Iron Store & Cement Stockist',
  tagline: 'Quality That Builds Trust.',
  address: 'Zia Shaheed Road, Rajanpur',
  phone: '+92-333-6442326',
  logoPath: '/brand-logo.png',
  invoicePrefix: 'INV',
  currency: 'PKR',
  footerNote: 'Thank you for your business!',
  footerNoteUrdu: 'شکریہ - آپ کے اعتماد کا بہت شکریہ۔',
} as const;

const INDUSTRIAL_COLORS = {
  steel: [37, 99, 235] as [number, number, number],
  slate: [30, 41, 59] as [number, number, number],
  accent: [20, 184, 166] as [number, number, number],
  neutral: [100, 116, 139] as [number, number, number],
};

type PdfTheme = {
  primary: [number, number, number];
  secondary: [number, number, number];
  accent: [number, number, number];
  neutral: [number, number, number];
};

const PDF_THEMES: Record<'default' | 'sales' | 'inventory' | 'credit', PdfTheme> = {
  default: {
    primary: INDUSTRIAL_COLORS.slate,
    secondary: INDUSTRIAL_COLORS.steel,
    accent: INDUSTRIAL_COLORS.accent,
    neutral: INDUSTRIAL_COLORS.neutral,
  },
  sales: {
    primary: [17, 24, 39],
    secondary: [37, 99, 235],
    accent: [16, 185, 129],
    neutral: [100, 116, 139],
  },
  inventory: {
    primary: [22, 101, 52],
    secondary: [34, 197, 94],
    accent: [5, 150, 105],
    neutral: [100, 116, 139],
  },
  credit: {
    primary: [49, 46, 129],
    secondary: [79, 70, 229],
    accent: [14, 165, 233],
    neutral: [100, 116, 139],
  },
};

let cachedLogoDataUrl: string | null = null;
let logoLoadPromise: Promise<string | null> | null = null;

const CURRENCY_FIELD_HINTS = [
  'amount',
  'total',
  'price',
  'cost',
  'rate',
  'balance',
  'charge',
  'credit',
  'debit',
  'refund',
  'discount',
];

function getDateToken(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}

export function createInvoiceNumber() {
  const today = getDateToken();

  let sequenceByDate: Record<string, number> = {};
  try {
    const cached = localStorage.getItem(INVOICE_SEQUENCE_CACHE_KEY);
    if (cached) {
      sequenceByDate = JSON.parse(cached) as Record<string, number>;
    }
  } catch {
    sequenceByDate = {};
  }

  const nextSequence = (sequenceByDate[today] ?? 0) + 1;
  sequenceByDate[today] = nextSequence;
  localStorage.setItem(INVOICE_SEQUENCE_CACHE_KEY, JSON.stringify(sequenceByDate));

  return `${BUSINESS_PROFILE.invoicePrefix}-${today}-${String(nextSequence).padStart(3, '0')}`;
}

function normalizeValue(value: unknown) {
  if (value === null || value === undefined) {
    return '-';
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '-';
    return Number.isInteger(value)
      ? value.toLocaleString()
      : value.toLocaleString(undefined, { maximumFractionDigits: 2 });
  }

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  return String(value);
}

function toTitleCase(input: string) {
  return input
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function getCurrencyPrefix() {
  return BUSINESS_PROFILE.currency === 'PKR' ? 'Rs.' : `${BUSINESS_PROFILE.currency} `;
}

function resolveTheme(title: string, filename?: string): PdfTheme {
  const token = `${title} ${filename ?? ''}`.toLowerCase();
  if (token.includes('sale') || token.includes('invoice') || token.includes('pos')) return PDF_THEMES.sales;
  if (token.includes('inventory') || token.includes('stock') || token.includes('purchase') || token.includes('supplier')) return PDF_THEMES.inventory;
  if (token.includes('credit') || token.includes('ledger') || token.includes('customer payment') || token.includes('payment')) return PDF_THEMES.credit;
  return PDF_THEMES.default;
}

async function getLogoDataUrl() {
  if (cachedLogoDataUrl) return cachedLogoDataUrl;
  if (logoLoadPromise) return logoLoadPromise;

  logoLoadPromise = (async () => {
    try {
      const url = BUSINESS_PROFILE.logoPath.startsWith('http')
        ? BUSINESS_PROFILE.logoPath
        : `${window.location.origin}${BUSINESS_PROFILE.logoPath}`;
      const response = await fetch(url);
      if (!response.ok) return null;
      const blob = await response.blob();
      const dataUrl = await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
      cachedLogoDataUrl = dataUrl;
      return dataUrl;
    } catch {
      return null;
    } finally {
      logoLoadPromise = null;
    }
  })();

  return logoLoadPromise;
}

function looksLikeCurrencyField(key: string) {
  const normalized = key.toLowerCase();
  return CURRENCY_FIELD_HINTS.some((hint) => normalized.includes(hint));
}

function formatValueByKey(key: string, value: unknown) {
  if (looksLikeCurrencyField(key) && typeof value === 'number' && Number.isFinite(value)) {
    return `${getCurrencyPrefix()} ${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  }
  return normalizeValue(value);
}

// CSV Export utility
export function exportToCSV(filename: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  const header = keys.join(',');
  const body = rows.map((row) =>
    keys
      .map((k) => {
        const val = String(row[k] ?? '');
        return val.includes(',') || val.includes('"') ? `"${val.replace(/"/g, '""')}"` : val;
      })
      .join(','),
  );
  const csv = [header, ...body].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

async function drawPdfHeader(doc: jsPDF, title: string, subtitle: string | undefined, theme: PdfTheme) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const headerHeight = 48;
  const leftX = 14;
  const rightX = pageWidth - 14;
  const leftColumnWidth = 72;
  const rightColumnWidth = 72;

  doc.setFillColor(...theme.primary);
  doc.rect(0, 0, pageWidth, headerHeight, 'F');

  doc.setFillColor(...theme.secondary);
  doc.rect(0, headerHeight - 7, pageWidth, 7, 'F');

  const logoDataUrl = await getLogoDataUrl();
  if (logoDataUrl) {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(leftX, 8, 20, 20, 3, 3, 'F');
    doc.addImage(logoDataUrl, 'PNG', leftX + 1.5, 9.5, 17, 17, undefined, 'FAST');
  }

  const businessNameLines = doc.splitTextToSize(BUSINESS_PROFILE.name, leftColumnWidth);
  const titleLines = doc.splitTextToSize(title.toUpperCase(), rightColumnWidth);
  const nameLineHeight = 5.2;
  const titleLineHeight = 4.8;

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(businessNameLines, leftX + 24, 12);

  const brandBlockBottom = 12 + (businessNameLines.length - 1) * nameLineHeight;

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(BUSINESS_PROFILE.tagline, leftX + 24, brandBlockBottom + 5);
  doc.text(BUSINESS_PROFILE.address, leftX + 24, brandBlockBottom + 10);
  doc.text(`Contact: ${BUSINESS_PROFILE.phone}`, leftX + 24, brandBlockBottom + 15);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(titleLines.length > 1 ? 12 : 14);
  doc.text(titleLines, rightX, 13, { align: 'right' });

  const titleBlockBottom = 13 + (titleLines.length - 1) * titleLineHeight;

  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(subtitle, rightX, titleBlockBottom + 6, { align: 'right' });
  }

  doc.setFontSize(8);
  doc.text(`Generated: ${new Date().toLocaleString('en-GB')}`, rightX, headerHeight - 11, { align: 'right' });

  return headerHeight;
}

function drawPdfFooter(doc: jsPDF, pageNumber?: number) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  doc.setDrawColor(...INDUSTRIAL_COLORS.neutral);
  doc.line(14, pageHeight - 16, pageWidth - 14, pageHeight - 16);

  doc.setTextColor(...INDUSTRIAL_COLORS.neutral);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(BUSINESS_PROFILE.footerNote, 14, pageHeight - 10);
  doc.text('Shukriya - Thank you for your trust.', pageWidth - 14, pageHeight - 10, { align: 'right' });

  if (pageNumber) {
    doc.setFontSize(7.5);
    doc.text(`Page ${pageNumber}`, pageWidth / 2, pageHeight - 10, { align: 'center' });
  }
}

function drawReportMetaStrip(doc: jsPDF, startY: number, subtitle: string | undefined, recordCount: number) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const left = 14;
  const right = pageWidth - 14;
  const stripHeight = 17;

  doc.setFillColor(243, 247, 255);
  doc.roundedRect(left, startY, right - left, stripHeight, 2.5, 2.5, 'F');
  doc.setDrawColor(208, 218, 235);
  doc.roundedRect(left, startY, right - left, stripHeight, 2.5, 2.5, 'S');

  doc.setTextColor(...INDUSTRIAL_COLORS.slate);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('REPORT INFO', left + 4, startY + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Generated: ${new Date().toLocaleString('en-GB')}`, left + 4, startY + 11.8);
  doc.text(`Records: ${recordCount.toLocaleString()}`, right - 4, startY + 11.8, { align: 'right' });

  if (subtitle) {
    doc.setFontSize(8);
    doc.setTextColor(...INDUSTRIAL_COLORS.neutral);
    const subtitleText = doc.splitTextToSize(subtitle, right - left - 8);
    doc.text(subtitleText.slice(0, 1), left + 4, startY + 15.4);
  }
}

export async function exportToPDF(
  title: string,
  columns: string[],
  rows: Array<Array<string | number>>,
  filename: string,
  subtitle?: string,
) {
  const theme = resolveTheme(title, filename);
  const isWideTable = columns.length >= 8;
  const doc = new jsPDF({
    unit: 'mm',
    format: 'a4',
    orientation: isWideTable ? 'landscape' : 'portrait',
  });

  const headerBottomY = await drawPdfHeader(doc, title, subtitle, theme);
  const metaY = headerBottomY + 6;
  drawReportMetaStrip(doc, metaY, subtitle, rows.length);

  const tableBody = rows.map((row) => row.map((cell) => normalizeValue(cell)));
  if (tableBody.length === 0) {
    tableBody.push(['No records found', ...new Array(Math.max(columns.length - 1, 0)).fill('')]);
  }

  const columnStyles = columns.reduce<Record<number, { halign?: 'left' | 'right' | 'center' }>>((acc, column, index) => {
    const normalized = column.toLowerCase();
    if (
      normalized.includes('amount')
      || normalized.includes('price')
      || normalized.includes('rate')
      || normalized.includes('total')
      || normalized.includes('balance')
      || normalized.includes('qty')
      || normalized.includes('quantity')
      || normalized.includes('stock')
    ) {
      acc[index] = { halign: 'right' };
    }
    return acc;
  }, {});

  autoTable(doc, {
    startY: metaY + 21,
    head: [columns],
    body: tableBody,
    theme: 'grid',
    styles: {
      fontSize: 9,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.1,
      cellPadding: 2.8,
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      fillColor: theme.secondary,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'left',
    },
    columnStyles,
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 14, right: 14 },
    didDrawPage: (hookData) => {
      drawPdfFooter(doc, hookData.pageNumber);
    },
  });

  doc.save(`${filename}.pdf`);
}

export async function exportRecordsToPDF(
  title: string,
  rows: Record<string, unknown>[],
  filename: string,
  subtitle?: string,
) {
  if (!rows.length) {
    await exportToPDF(title, ['Info'], [['No records available']], filename, subtitle);
    return;
  }

  const keys = Object.keys(rows[0]);
  const columns = keys.map((key) => toTitleCase(key));
  const tableRows = rows.map((row) => keys.map((key) => formatValueByKey(key, row[key])));

  await exportToPDF(title, columns, tableRows, filename, subtitle);
}

export interface InvoiceItem {
  name: string;
  sku?: string;
  qty: number;
  unit: string;
  rate: number;
  amount: number;
}

export interface InvoiceData {
  invoiceNum: string;
  invoiceDate: string;
  customerName: string;
  customerPhone?: string;
  paymentMethod: string;
  subtotal: number;
  discount: number;
  discountAmount: number;
  total: number;
  items: InvoiceItem[];
}

export interface CustomerLedgerRecord {
  date: string;
  type: 'Sale' | 'Payment';
  reference: string;
  narration: string;
  debit: number;
  credit: number;
  balance: number;
}

export interface CustomerLedgerPDFData {
  customerName: string;
  customerPhone?: string;
  generatedAt: string;
  openingBalance: number;
  closingBalance: number;
  records: CustomerLedgerRecord[];
}

export async function downloadInvoicePDF(data: InvoiceData) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const headerBottomY = await drawPdfHeader(doc, 'Tax Invoice', `Invoice #: ${data.invoiceNum}`, PDF_THEMES.sales);
  const contentTop = headerBottomY + 4;
  const contentHeight = pageHeight - contentTop - 21;

  // Subtle structural backdrop for a more premium document feel.
  doc.setFillColor(247, 250, 252);
  doc.roundedRect(10, contentTop, pageWidth - 20, contentHeight, 3, 3, 'F');

  doc.setDrawColor(208, 218, 231);
  doc.roundedRect(10, contentTop, pageWidth - 20, contentHeight, 3, 3, 'S');

  doc.setTextColor(...INDUSTRIAL_COLORS.slate);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('BILL TO', 16, contentTop + 9);
  doc.text('INVOICE META', 127, contentTop + 9);

  doc.setFillColor(255, 255, 255);
  doc.roundedRect(14, contentTop + 11, 104, 18, 2, 2, 'F');
  doc.roundedRect(124, contentTop + 11, 72, 18, 2, 2, 'F');
  doc.setDrawColor(223, 232, 244);
  doc.roundedRect(14, contentTop + 11, 104, 18, 2, 2, 'S');
  doc.roundedRect(124, contentTop + 11, 72, 18, 2, 2, 'S');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Customer: ${data.customerName || 'Walk-in Customer'}`, 17, contentTop + 17);
  doc.text(`Phone: ${data.customerPhone || '-'}`, 17, contentTop + 23);

  doc.text(`Invoice Date: ${data.invoiceDate}`, 127, contentTop + 17);
  doc.text(`Payment: ${data.paymentMethod}`, 127, contentTop + 23);
  doc.text(`Currency: ${BUSINESS_PROFILE.currency}`, 127, contentTop + 29);

  const currencyPrefix = getCurrencyPrefix();

  autoTable(doc, {
    startY: contentTop + 35,
    head: [['#', 'Item', 'SKU', 'Qty', 'Unit', 'Rate', 'Amount']],
    body: data.items.map((item, index) => [
      String(index + 1),
      item.name,
      item.sku ?? '-',
      String(item.qty),
      item.unit,
      `${currencyPrefix} ${item.rate.toLocaleString()}`,
      `${currencyPrefix} ${item.amount.toLocaleString()}`,
    ]),
    theme: 'grid',
    styles: {
      fontSize: 8.8,
      textColor: [17, 24, 39],
      lineColor: [214, 223, 236],
      lineWidth: 0.1,
      cellPadding: 2.3,
    },
    headStyles: {
      fillColor: [17, 24, 39],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'left',
    },
    columnStyles: {
      0: { cellWidth: 9 },
      1: { cellWidth: 60 },
      2: { cellWidth: 20 },
      3: { halign: 'right', cellWidth: 12 },
      4: { cellWidth: 14 },
      5: { halign: 'right', cellWidth: 28 },
      6: { halign: 'right', cellWidth: 32 },
    },
    alternateRowStyles: {
      fillColor: [243, 247, 253],
    },
    margin: { left: 14, right: 14 },
    didDrawPage: () => {
      drawPdfFooter(doc);
    },
  });

  const tableY = (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 120;
  const summaryBlockHeight = 76;
  const needsNewPage = tableY + summaryBlockHeight > pageHeight - 18;

  if (needsNewPage) {
    doc.addPage();
    drawPdfHeader(doc, 'Tax Invoice', `Invoice #: ${data.invoiceNum}`);
    drawPdfFooter(doc);
  }

  const summaryStartY = needsNewPage ? headerBottomY + 16 : tableY + 10;
  const rightLabelX = 132;
  const rightValueX = pageWidth - 14;

  doc.setDrawColor(189, 204, 224);
  doc.setFillColor(250, 251, 255);
  doc.roundedRect(122, summaryStartY - 4, 74, 43, 3, 3, 'FD');

  doc.setFillColor(237, 244, 255);
  doc.roundedRect(126, summaryStartY, 66, 8, 4, 4, 'F');
  doc.setTextColor(...INDUSTRIAL_COLORS.steel);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('PAYMENT SUMMARY', 159, summaryStartY + 5.2, { align: 'center' });

  doc.setTextColor(...INDUSTRIAL_COLORS.slate);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('Subtotal', rightLabelX, summaryStartY + 15);
  doc.text(`${currencyPrefix} ${data.subtotal.toLocaleString()}`, rightValueX, summaryStartY + 15, { align: 'right' });

  doc.text('Discount', rightLabelX, summaryStartY + 22);
  doc.text(`- ${currencyPrefix} ${data.discountAmount.toLocaleString()}`, rightValueX, summaryStartY + 22, { align: 'right' });

  doc.setDrawColor(...INDUSTRIAL_COLORS.steel);
  doc.line(rightLabelX, summaryStartY + 26, rightValueX, summaryStartY + 26);

  doc.setFillColor(...INDUSTRIAL_COLORS.steel);
  doc.roundedRect(126, summaryStartY + 28, 66, 10, 3, 3, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text('Grand Total', 130, summaryStartY + 34.5);
  doc.text(`${currencyPrefix} ${data.total.toLocaleString()}`, 189, summaryStartY + 34.5, { align: 'right' });

  const signatureY = Math.min(pageHeight - 24, summaryStartY + 58);
  doc.setDrawColor(148, 163, 184);
  doc.line(20, signatureY, 80, signatureY);
  doc.line(112, signatureY, 172, signatureY);

  doc.setTextColor(...INDUSTRIAL_COLORS.neutral);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text('Customer Signature', 50, signatureY + 5, { align: 'center' });
  doc.text('Authorized Signature / Stamp', 142, signatureY + 5, { align: 'center' });

  doc.save(`${data.invoiceNum}.pdf`);
}

export function downloadThermalReceiptPDF(data: InvoiceData) {
  const estimatedHeight = 98 + data.items.length * 4.6;
  const receiptHeight = Math.max(170, Math.min(480, estimatedHeight));
  const doc = new jsPDF({ unit: 'mm', format: [80, receiptHeight] });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  let y = 8;
  const currencyPrefix = getCurrencyPrefix();

  doc.setFillColor(17, 24, 39);
  doc.rect(0, 0, pageWidth, 18, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.6);
  doc.setTextColor(255, 255, 255);
  doc.text(BUSINESS_PROFILE.name, pageWidth / 2, y, { align: 'center' });
  y += 4;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(255, 255, 255);
  doc.text(BUSINESS_PROFILE.address, pageWidth / 2, y, { align: 'center' });
  y += 3.6;
  doc.text(`Ph: ${BUSINESS_PROFILE.phone}`, pageWidth / 2, y, { align: 'center' });
  y += 6;

  doc.setDrawColor(160, 174, 192);
  doc.line(4, y, pageWidth - 4, y);
  y += 3;

  doc.setTextColor(17, 24, 39);
  doc.setFontSize(8);
  doc.text(`Receipt: ${data.invoiceNum}`, 4, y);
  y += 3.8;
  doc.text(`Date: ${data.invoiceDate}`, 4, y);
  y += 3.8;
  doc.text(`Customer: ${data.customerName}`, 4, y);
  y += 3.8;
  doc.text(`Payment: ${data.paymentMethod}`, 4, y);
  y += 4;

  doc.line(4, y, pageWidth - 4, y);
  y += 3.5;

  doc.setFont('helvetica', 'bold');
  doc.text('Item', 4, y);
  doc.text('Total', pageWidth - 4, y, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  y += 2.6;
  doc.line(4, y, pageWidth - 4, y);
  y += 3;

  data.items.forEach((item) => {
    const lineTotal = `${currencyPrefix} ${item.amount.toLocaleString()}`;
    doc.setFontSize(7.4);
    doc.text(`${item.name} x${item.qty}`, 4, y, { maxWidth: 45 });
    doc.text(lineTotal, pageWidth - 4, y, { align: 'right' });
    y += 3.8;
  });

  y += 1;
  doc.line(4, y, pageWidth - 4, y);
  y += 4;

  doc.setFontSize(8);
  doc.text('Subtotal', 4, y);
  doc.text(`${currencyPrefix} ${data.subtotal.toLocaleString()}`, pageWidth - 4, y, { align: 'right' });
  y += 3.8;

  doc.text(`Discount (${data.discount}%)`, 4, y);
  doc.text(`- ${currencyPrefix} ${data.discountAmount.toLocaleString()}`, pageWidth - 4, y, { align: 'right' });
  y += 4.4;

  doc.setFont('helvetica', 'bold');
  doc.text('Grand Total', 4, y);
  doc.text(`${currencyPrefix} ${data.total.toLocaleString()}`, pageWidth - 4, y, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  y += 5;

  doc.line(4, y, pageWidth - 4, y);
  y = Math.min(pageHeight - 10, y + 4);

  doc.setFontSize(7.3);
  doc.text(BUSINESS_PROFILE.footerNote, pageWidth / 2, y, { align: 'center' });
  y += 3.3;
  if (y < pageHeight - 2) {
    doc.text('Shukriya - Thank you for your trust.', pageWidth / 2, y, { align: 'center' });
  }

  doc.save(`${data.invoiceNum}-receipt.pdf`);
}

export async function exportCustomerLedgerPDF(data: CustomerLedgerPDFData) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const headerBottomY = await drawPdfHeader(doc, 'Customer Ledger Statement', data.customerName, PDF_THEMES.credit);
  const currencyPrefix = getCurrencyPrefix();
  const cardTop = headerBottomY + 8;
  const leftCardX = 14;
  const rightCardX = 110;
  const cardWidth = 86;
  const cardHeight = 29;

  doc.setTextColor(...INDUSTRIAL_COLORS.slate);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setFillColor(242, 246, 255);
  doc.roundedRect(14, cardTop - 4, pageWidth - 28, 8, 3, 3, 'F');
  doc.text('Customer Profile', leftCardX + 4, cardTop + 1.5);
  doc.text('Ledger Summary', rightCardX + 4, cardTop + 1.5);

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(206, 218, 235);
  doc.roundedRect(leftCardX, cardTop + 4, cardWidth, cardHeight, 3, 3, 'FD');
  doc.roundedRect(rightCardX, cardTop + 4, cardWidth, cardHeight, 3, 3, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Name: ${data.customerName}`, leftCardX + 4, cardTop + 13);
  doc.text(`Phone: ${data.customerPhone || '-'}`, leftCardX + 4, cardTop + 19);
  doc.text(`Statement Date: ${data.generatedAt}`, leftCardX + 4, cardTop + 25);

  doc.text(`Opening Balance: ${currencyPrefix} ${data.openingBalance.toLocaleString()}`, rightCardX + 4, cardTop + 13);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...INDUSTRIAL_COLORS.steel);
  doc.text(`Closing Balance: ${currencyPrefix} ${data.closingBalance.toLocaleString()}`, rightCardX + 4, cardTop + 19);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...INDUSTRIAL_COLORS.slate);
  doc.text(`Total Records: ${data.records.length}`, rightCardX + 4, cardTop + 25);

  autoTable(doc, {
    startY: cardTop + 39,
    head: [['Date', 'Type', 'Reference', 'Narration', 'Debit (Rs.)', 'Credit (Rs.)', 'Balance (Rs.)']],
    body: (data.records.length ? data.records : [{
      date: '-',
      type: 'Sale',
      reference: '-',
      narration: 'No ledger records found for this customer.',
      debit: 0,
      credit: 0,
      balance: data.closingBalance,
    }]).map((entry) => [
      entry.date,
      entry.type,
      entry.reference,
      entry.narration,
      entry.debit ? entry.debit.toLocaleString() : '-',
      entry.credit ? entry.credit.toLocaleString() : '-',
      entry.balance.toLocaleString(),
    ]),
    theme: 'grid',
    styles: {
      fontSize: 8.5,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.1,
      cellPadding: 2.3,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: INDUSTRIAL_COLORS.steel,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 24 },
      1: { cellWidth: 16 },
      2: { cellWidth: 26 },
      3: { cellWidth: 52 },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    didParseCell: (hookData) => {
      if (hookData.section !== 'body') return;
      if (hookData.column.index === 4 && hookData.cell.raw !== '-') {
        hookData.cell.styles.textColor = [220, 38, 38];
      }
      if (hookData.column.index === 5 && hookData.cell.raw !== '-') {
        hookData.cell.styles.textColor = [22, 163, 74];
      }
      if (hookData.column.index === 6) {
        hookData.cell.styles.fontStyle = 'bold';
      }
    },
    didDrawPage: (hookData) => {
      drawPdfFooter(doc, hookData.pageNumber);
    },
  });

  const safeFileName = data.customerName.replace(/[^a-zA-Z0-9-_ ]/g, '').trim().replace(/\s+/g, '_') || 'customer';
  doc.save(`ledger_${safeFileName}.pdf`);
}

function renderInvoiceHtml(data: InvoiceData) {
  const currencyPrefix = getCurrencyPrefix();
  const rows = data.items
    .map(
      (item, index) => `
        <tr>
          <td>${index + 1}</td>
          <td>${item.name}</td>
          <td>${item.sku ?? '-'}</td>
          <td class="num">${item.qty}</td>
          <td>${item.unit}</td>
          <td class="num">${currencyPrefix} ${item.rate.toLocaleString()}</td>
          <td class="num total-cell">${currencyPrefix} ${item.amount.toLocaleString()}</td>
        </tr>
      `,
    )
    .join('');

  return `
    <div class="sheet">
      <header class="header">
        <div class="brand-wrap">
          <img class="brand-logo" src="${BUSINESS_PROFILE.logoPath}" alt="Business Logo" />
          <div>
          <h1>${BUSINESS_PROFILE.name}</h1>
          <p class="tagline">${BUSINESS_PROFILE.tagline}</p>
          <p>${BUSINESS_PROFILE.address}</p>
          <p>Contact: ${BUSINESS_PROFILE.phone}</p>
          </div>
        </div>
        <div class="meta">
          <h2>TAX INVOICE</h2>
          <p><strong>No:</strong> ${data.invoiceNum}</p>
          <p><strong>Date:</strong> ${data.invoiceDate}</p>
          <p><strong>Payment:</strong> ${data.paymentMethod}</p>
          <p><strong>Currency:</strong> ${BUSINESS_PROFILE.currency}</p>
        </div>
      </header>

      <section class="headline-band">
        <div class="chip">Premium Invoice Copy</div>
        <div class="chip">Detailed Billing Record</div>
        <div class="chip">Industrial Materials Store</div>
      </section>

      <section class="bill-grid">
        <div class="panel">
          <h4>Bill To</h4>
          <p><strong>${data.customerName || 'Walk-in Customer'}</strong></p>
          <p>Phone: ${data.customerPhone || '-'}</p>
        </div>
        <div class="panel">
          <h4>Business Note</h4>
          <p>${BUSINESS_PROFILE.footerNote}</p>
          <p class="urdu">Shukriya - Thank you for your trust.</p>
        </div>
      </section>

      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Item</th>
            <th>SKU</th>
            <th class="num">Qty</th>
            <th>Unit</th>
            <th class="num">Rate</th>
            <th class="num">Amount</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>

      <section class="totals">
        <div class="totals-head">PAYMENT SUMMARY</div>
        <div class="totals-row"><span>Subtotal</span><strong>${currencyPrefix} ${data.subtotal.toLocaleString()}</strong></div>
        <div class="totals-row"><span>Discount</span><strong>- ${currencyPrefix} ${data.discountAmount.toLocaleString()}</strong></div>
        <div class="totals-row grand"><span>Grand Total</span><strong>${currencyPrefix} ${data.total.toLocaleString()}</strong></div>
      </section>

      <section class="signatures">
        <div>
          <div class="line"></div>
          <p>Customer Signature</p>
        </div>
        <div>
          <div class="line"></div>
          <p>Authorized Signature / Stamp</p>
        </div>
      </section>

      <footer>
        <p>${BUSINESS_PROFILE.footerNote}</p>
        <p class="urdu">Shukriya - Thank you for your trust.</p>
      </footer>
    </div>
  `;
}

export function printInvoiceDocument(data: InvoiceData) {
  const win = window.open('', '_blank', 'width=1024,height=768');
  if (!win) return;

  const html = renderInvoiceHtml(data);

  win.document.write(`
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>${data.invoiceNum} - ${BUSINESS_PROFILE.name}</title>
        <style>
          @page {
            size: A4;
            margin: 10mm;
          }
          * { box-sizing: border-box; }
          body {
            margin: 0;
            padding: 22px;
            font-family: 'Segoe UI', Arial, sans-serif;
            color: #0f172a;
            background: #ffffff;
          }
          .sheet {
            border: 2px solid #0f172a;
            border-radius: 14px;
            overflow: visible;
            box-shadow: 0 18px 42px rgba(15, 23, 42, 0.16);
          }
          .brand-wrap {
            display: flex;
            align-items: center;
            gap: 12px;
            min-width: 0;
          }
          .brand-logo {
            width: 52px;
            height: 52px;
            object-fit: contain;
            border-radius: 8px;
            background: rgba(255, 255, 255, 0.08);
            padding: 4px;
            border: 1px solid rgba(255, 255, 255, 0.18);
          }
          .header {
            display: flex;
            justify-content: space-between;
            gap: 24px;
            background: linear-gradient(135deg, #0f172a, #1e40af);
            color: #fff;
            padding: 18px 20px;
          }
          .header h1 {
            margin: 0;
            font-size: 22px;
            letter-spacing: 0.01em;
          }
          .tagline {
            margin: 4px 0 8px;
            font-size: 12px;
            opacity: 0.95;
          }
          .header p {
            margin: 2px 0;
            font-size: 11px;
            opacity: 0.92;
          }
          .meta {
            text-align: right;
            min-width: 230px;
          }
          .meta h2 {
            margin: 0 0 8px;
            font-size: 15px;
            letter-spacing: 0.08em;
          }
          .headline-band {
            display: flex;
            gap: 8px;
            padding: 10px 14px;
            background: #f1f5f9;
            border-bottom: 1px solid #cbd5e1;
            flex-wrap: wrap;
          }
          .chip {
            background: #fff;
            border: 1px solid #cbd5e1;
            color: #334155;
            font-size: 10px;
            font-weight: 700;
            letter-spacing: 0.06em;
            text-transform: uppercase;
            border-radius: 999px;
            padding: 4px 9px;
          }
          .bill-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 10px;
            padding: 12px 14px;
            background: #f8fafc;
            border-bottom: 1px solid #cbd5e1;
          }
          .panel {
            border: 1px solid #cbd5e1;
            border-radius: 8px;
            background: #fff;
            padding: 10px;
          }
          .panel h4 {
            margin: 0 0 6px;
            text-transform: uppercase;
            letter-spacing: 0.09em;
            font-size: 10px;
            color: #475569;
          }
          .panel p {
            margin: 2px 0;
            font-size: 12px;
          }
          .urdu {
            font-family: 'Noto Nastaliq Urdu', 'Segoe UI', sans-serif;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            page-break-inside: auto;
          }
          thead { display: table-header-group; }
          tfoot { display: table-footer-group; }
          thead tr {
            background: #1e40af;
            color: #fff;
          }
          th, td {
            padding: 9px 8px;
            border: 1px solid #e2e8f0;
            font-size: 11px;
          }
          tr { page-break-inside: avoid; page-break-after: auto; }
          th {
            text-transform: uppercase;
            letter-spacing: 0.05em;
            text-align: left;
          }
          td.num, th.num {
            text-align: right;
            white-space: nowrap;
          }
          tbody tr:nth-child(even) {
            background: #f8fafc;
          }
          .total-cell {
            font-weight: 700;
          }
          .totals {
            width: 320px;
            margin: 14px 14px 0 auto;
            border: 1px solid #cbd5e1;
            border-radius: 10px;
            overflow: hidden;
            background: #fff;
            break-inside: avoid;
          }
          .totals-head {
            background: #0f172a;
            color: #fff;
            font-size: 10px;
            font-weight: 700;
            letter-spacing: 0.08em;
            text-transform: uppercase;
            padding: 7px 12px;
          }
          .totals-row {
            display: flex;
            justify-content: space-between;
            padding: 9px 12px;
            font-size: 12px;
            border-bottom: 1px solid #e2e8f0;
          }
          .totals-row.grand {
            background: #e0e7ff;
            color: #1e3a8a;
            font-size: 14px;
            font-weight: 800;
            border-bottom: 0;
          }
          .signatures {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 26px;
            padding: 28px 20px 10px;
            break-inside: avoid;
          }
          .line {
            border-top: 1px solid #334155;
            margin-bottom: 7px;
          }
          .signatures p {
            margin: 0;
            text-align: center;
            font-size: 11px;
            color: #475569;
          }
          footer {
            border-top: 1px solid #cbd5e1;
            padding: 10px 16px 14px;
            text-align: center;
            font-size: 11px;
            color: #475569;
          }
          footer p {
            margin: 2px 0;
          }
          @media print {
            body { padding: 0; background: #fff; }
            .sheet { box-shadow: none; border-radius: 0; }
            .brand-logo { background: transparent; }
          }
        </style>
      </head>
      <body>${html}</body>
    </html>
  `);

  win.document.close();
  win.focus();
  setTimeout(() => {
    win.print();
    win.close();
  }, 450);
}

// Backward-compatible raw HTML print helper.
export function printInvoice(html: string) {
  const win = window.open('', '_blank', 'width=900,height=700');
  if (!win) return;

  win.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Invoice</title>
        <style>
          body { font-family: Arial, sans-serif; margin: 0; padding: 16px; }
        </style>
      </head>
      <body>${html}</body>
    </html>
  `);

  win.document.close();
  win.focus();
  setTimeout(() => {
    win.print();
    win.close();
  }, 400);
}
