import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

// CSV Export utility
export function exportToCSV(filename: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  const header = keys.join(',');
  const body = rows.map((row) =>
    keys.map((k) => {
      const val = String(row[k] ?? '');
      return val.includes(',') || val.includes('"') ? `"${val.replace(/"/g, '""')}"` : val;
    }).join(',')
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

export function exportToPDF(
  title: string,
  columns: string[],
  rows: Array<Array<string | number>>,
  filename: string,
) {
  const doc = new jsPDF();

  doc.setFontSize(18);
  doc.text(title, 14, 18);

  autoTable(doc, {
    startY: 24,
    head: [columns],
    body: rows.map((row) => row.map((cell) => String(cell))),
    styles: { fontSize: 10 },
    headStyles: { fillColor: [30, 64, 175] },
  });

  doc.save(`${filename}.pdf`);
}

export interface InvoiceItem {
  name: string;
  qty: number;
  unit: string;
  rate: number;
  amount: number;
}

export interface InvoiceData {
  invoiceNum: string;
  invoiceDate: string;
  customerName: string;
  paymentMethod: string;
  subtotal: number;
  discount: number;
  discountAmount: number;
  total: number;
  items: InvoiceItem[];
}

export function downloadInvoicePDF(data: InvoiceData) {
  const doc = new jsPDF();

  doc.setFontSize(18);
  doc.setTextColor(30, 64, 175);
  doc.text('Al-Rajput Iron Store', 14, 16);

  doc.setTextColor(80, 80, 80);
  doc.setFontSize(10);
  doc.text('Main Bazar, Near Faisal Town, Lahore, Punjab', 14, 22);
  doc.text('Ph: 0300-0000000 | NTN: 1234567-8', 14, 27);

  doc.setTextColor(30, 64, 175);
  doc.setFontSize(14);
  doc.text(data.invoiceNum, 150, 16);

  doc.setTextColor(80, 80, 80);
  doc.setFontSize(10);
  doc.text(`Date: ${data.invoiceDate}`, 150, 22);
  doc.text(`Payment: ${data.paymentMethod}`, 150, 27);

  doc.setDrawColor(30, 64, 175);
  doc.line(14, 31, 196, 31);

  doc.setFontSize(10);
  doc.setTextColor(120, 120, 120);
  doc.text('BILLED TO', 14, 38);
  doc.setTextColor(30, 30, 30);
  doc.setFontSize(12);
  doc.text(data.customerName || 'Walk-in Customer', 14, 44);

  autoTable(doc, {
    startY: 50,
    head: [['Item', 'Qty', 'Unit', 'Rate', 'Amount']],
    body: data.items.map((item) => [
      item.name,
      String(item.qty),
      item.unit,
      `Rs. ${item.rate.toLocaleString()}`,
      `Rs. ${item.amount.toLocaleString()}`,
    ]),
    headStyles: { fillColor: [30, 64, 175] },
    styles: { fontSize: 10 },
    columnStyles: {
      3: { halign: 'right' },
      4: { halign: 'right' },
    },
  });

  const tableY = (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 90;
  const startX = 130;
  let y = tableY + 10;

  doc.setFontSize(10);
  doc.setTextColor(80, 80, 80);
  doc.text('Subtotal', startX, y);
  doc.setTextColor(20, 20, 20);
  doc.text(`Rs. ${data.subtotal.toLocaleString()}`, 190, y, { align: 'right' });

  if (data.discount > 0) {
    y += 6;
    doc.setTextColor(22, 163, 74);
    doc.text(`Discount (${data.discount}%)`, startX, y);
    doc.text(`- Rs. ${data.discountAmount.toLocaleString()}`, 190, y, { align: 'right' });
  }

  y += 8;
  doc.setDrawColor(30, 64, 175);
  doc.line(startX, y - 3, 190, y - 3);
  doc.setTextColor(30, 64, 175);
  doc.setFontSize(13);
  doc.text('Total', startX, y + 2);
  doc.text(`Rs. ${data.total.toLocaleString()}`, 190, y + 2, { align: 'right' });

  doc.setFontSize(9);
  doc.setTextColor(120, 120, 120);
  doc.text('Thank you for your business! Returns accepted within 7 days.', 14, 285);

  doc.save(`${data.invoiceNum}.pdf`);
}

// Print invoice utility
export function printInvoice(html: string) {
  const win = window.open('', '_blank', 'width=800,height=600');
  if (!win) return;
  win.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Invoice - Al-Rajput Iron Store</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: 'Segoe UI', sans-serif; padding: 32px; color: #111; background: #fff; }
        .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 28px; border-bottom: 2px solid #1e40af; padding-bottom: 16px; }
        .logo h1 { font-size: 22px; font-weight: 800; color: #1e40af; }
        .logo p { font-size: 11px; color: #555; margin-top: 2px; }
        .invoice-info { text-align: right; }
        .invoice-info .inv-num { font-size: 18px; font-weight: 700; color: #1e40af; }
        .invoice-info p { font-size: 11px; color: #555; margin-top: 2px; }
        .bill-to { margin-bottom: 20px; }
        .bill-to h4 { font-size: 10px; text-transform: uppercase; letter-spacing: 0.1em; color: #888; margin-bottom: 4px; }
        .bill-to p { font-size: 13px; font-weight: 600; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
        thead tr { background: #1e40af; color: white; }
        th { padding: 10px 12px; text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; }
        td { padding: 9px 12px; font-size: 12px; border-bottom: 1px solid #e5e7eb; }
        tr:nth-child(even) td { background: #f8fafc; }
        .totals { margin-left: auto; width: 240px; }
        .totals-row { display: flex; justify-content: space-between; padding: 5px 0; font-size: 12px; }
        .totals-row.total { border-top: 2px solid #1e40af; margin-top: 6px; padding-top: 10px; font-size: 15px; font-weight: 800; color: #1e40af; }
        .footer { margin-top: 32px; border-top: 1px solid #e5e7eb; padding-top: 16px; font-size: 11px; color: #888; text-align: center; }
        @media print { body { padding: 20px; } }
      </style>
    </head>
    <body>${html}</body>
    </html>
  `);
  win.document.close();
  win.focus();
  setTimeout(() => { win.print(); win.close(); }, 500);
}
