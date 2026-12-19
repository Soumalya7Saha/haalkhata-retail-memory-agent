import fs from 'node:fs';
import PDFDocument from 'pdfkit';
import type { CustomerLedgerView, ShopRecord } from './ledger.ts';

const NOTO_REGULAR = '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf';
const NOTO_BOLD = '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf';
const NOTO_BN_REGULAR = '/usr/share/fonts/truetype/noto/NotoSansBengali-Regular.ttf';

export function safeFilenamePart(value: string): string {
  return (
    value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '') || 'customer'
  );
}

/**
 * Escapes a CSV cell and neutralizes spreadsheet formula injection for text cells.
 */
export function escapeCsvCell(
  value: string | number | null | undefined,
  options: { numeric?: boolean } = {}
): string {
  if (value === null || value === undefined) return '';
  if (options.numeric && typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  let text = String(value);
  if (!options.numeric && /^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildLedgerCsv(params: {
  shop: ShopRecord;
  ledger: CustomerLedgerView;
  generatedDateIso: string;
}): string {
  const { shop, ledger, generatedDateIso } = params;
  const { customer } = ledger;
  // Chronological order (oldest first) so running balances read top-to-bottom
  const rows = [...ledger.timeline].reverse();

  const lines: string[] = [];
  lines.push(
    [
      'Date',
      'Type',
      'Description',
      'Change_INR',
      'Balance_After_INR',
      'Status',
      'Customer',
      'Shop',
      'Generated_On',
    ].join(',')
  );

  for (const entry of rows) {
    lines.push(
      [
        escapeCsvCell(entry.dateLabel),
        escapeCsvCell(entry.kind),
        escapeCsvCell(entry.description),
        escapeCsvCell(entry.deltaAmount ?? '', { numeric: typeof entry.deltaAmount === 'number' }),
        escapeCsvCell(entry.balanceAfter, { numeric: true }),
        escapeCsvCell(entry.status ?? ''),
        escapeCsvCell(customer.name),
        escapeCsvCell(shop.name),
        escapeCsvCell(generatedDateIso),
      ].join(',')
    );
  }

  // Blank separator + authoritative summary totals
  lines.push('');
  lines.push(['Summary', 'Total Credit (INR)', '', '', escapeCsvCell(customer.totalCredit, { numeric: true }), '', '', '', ''].join(','));
  lines.push(['Summary', 'Total Paid (INR)', '', '', escapeCsvCell(customer.totalPaid, { numeric: true }), '', '', '', ''].join(','));
  lines.push(['Summary', 'Current Due (INR)', '', '', escapeCsvCell(customer.due, { numeric: true }), '', '', '', ''].join(','));

  // UTF-8 BOM ensures Excel opens Bengali script and Rupee symbols cleanly
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

function hasBengali(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

function formatMoney(amount: number, useRupeeGlyph: boolean): string {
  const abs = Math.abs(Math.round(amount)).toLocaleString('en-IN');
  return useRupeeGlyph ? `₹${abs}` : `Rs. ${abs}`;
}

export async function buildLedgerPdf(params: {
  shop: ShopRecord;
  ledger: CustomerLedgerView;
  generatedDateIso: string;
}): Promise<Buffer> {
  const { shop, ledger, generatedDateIso } = params;
  const { customer } = ledger;
  const rows = [...ledger.timeline].reverse();

  const hasNoto = fs.existsSync(NOTO_REGULAR) && fs.existsSync(NOTO_BOLD);
  const hasNotoBn = fs.existsSync(NOTO_BN_REGULAR);

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 44,
      bufferPages: true,
      info: {
        Title: `${shop.name} - ${customer.name} Khata Statement`,
        Author: shop.name,
        Subject: `Customer ledger statement generated on ${generatedDateIso}`,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const fontRegular = hasNoto ? 'NotoRegular' : 'Helvetica';
    const fontBold = hasNoto ? 'NotoBold' : 'Helvetica-Bold';
    const fontBn = hasNotoBn ? 'NotoBn' : fontRegular;

    if (hasNoto) {
      doc.registerFont('NotoRegular', NOTO_REGULAR);
      doc.registerFont('NotoBold', NOTO_BOLD);
    }
    if (hasNotoBn) {
      doc.registerFont('NotoBn', NOTO_BN_REGULAR);
    }

    const useRupee = hasNoto;
    const pickFont = (text: string, bold = false): string => {
      if (hasBengali(text) && hasNotoBn) return fontBn;
      return bold ? fontBold : fontRegular;
    };

    const pageLeft = doc.page.margins.left;
    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const pageBottom = doc.page.height - doc.page.margins.bottom - 26;

    // Header banner
    doc.save();
    doc.roundedRect(pageLeft, 36, pageWidth, 68, 10).fill('#0f5132');
    doc.fillColor('#ffffff').font(fontBold).fontSize(18).text(shop.name, pageLeft + 18, 50);
    doc
      .fillColor('#d1fae5')
      .font(fontRegular)
      .fontSize(9.5)
      .text(`Digital Khata · Customer Ledger Statement`, pageLeft + 18, 74);
    doc
      .fillColor('#ffffff')
      .font(fontBold)
      .fontSize(9)
      .text(`Statement Date: ${generatedDateIso}`, pageLeft + pageWidth - 180, 52, {
        width: 162,
        align: 'right',
      });
    if (shop.ownerWhatsapp) {
      doc
        .fillColor('#d1fae5')
        .font(fontRegular)
        .fontSize(8.5)
        .text(`WhatsApp: ${shop.ownerWhatsapp}`, pageLeft + pageWidth - 180, 68, {
          width: 162,
          align: 'right',
        });
    }
    doc.restore();

    // Customer block
    let y = 122;
    const displayName = customer.nickname
      ? `${customer.name} (${customer.nickname})`
      : customer.name;
    doc
      .fillColor('#0f172a')
      .font(pickFont(displayName, true))
      .fontSize(14)
      .text(displayName, pageLeft, y);
    y += 19;
    doc
      .fillColor('#475569')
      .font(pickFont(customer.address))
      .fontSize(9.5)
      .text(customer.address || 'Neighbourhood customer', pageLeft, y);
    if (customer.phone) {
      y += 14;
      doc.fillColor('#475569').font(fontRegular).fontSize(9).text(`Phone: ${customer.phone}`, pageLeft, y);
    }

    // 3 Summary cards
    y += 24;
    const gap = 10;
    const cardW = (pageWidth - gap * 2) / 3;
    const cardH = 54;

    const cards = [
      {
        label: 'TOTAL CREDIT',
        value: formatMoney(customer.totalCredit, useRupee),
        bg: '#f8fafc',
        border: '#cbd5e1',
        valColor: '#0f172a',
        lblColor: '#475569',
      },
      {
        label: 'TOTAL PAID',
        value: formatMoney(customer.totalPaid, useRupee),
        bg: '#ecfdf5',
        border: '#6ee7b7',
        valColor: '#065f46',
        lblColor: '#047857',
      },
      {
        label: 'CURRENT DUE',
        value: formatMoney(customer.due, useRupee),
        bg: customer.due > 0 ? '#fff1f2' : '#ecfdf5',
        border: customer.due > 0 ? '#fda4af' : '#6ee7b7',
        valColor: customer.due > 0 ? '#9f1239' : '#065f46',
        lblColor: customer.due > 0 ? '#be123c' : '#047857',
      },
    ];

    cards.forEach((card, i) => {
      const cx = pageLeft + i * (cardW + gap);
      doc.save();
      doc.roundedRect(cx, y, cardW, cardH, 8).fillAndStroke(card.bg, card.border);
      doc
        .fillColor(card.lblColor)
        .font(fontBold)
        .fontSize(7.5)
        .text(card.label, cx + 12, y + 12, { width: cardW - 24 });
      doc
        .fillColor(card.valColor)
        .font(fontBold)
        .fontSize(15)
        .text(card.value, cx + 12, y + 26, { width: cardW - 24 });
      doc.restore();
    });

    y += cardH + 22;

    // Table geometry
    const colDate = { x: pageLeft, w: 74 };
    const colType = { x: pageLeft + 74, w: 66 };
    const colDesc = { x: pageLeft + 140, w: pageWidth - 294 };
    const colAmt = { x: pageLeft + pageWidth - 154, w: 77 };
    const colBal = { x: pageLeft + pageWidth - 77, w: 77 };

    const drawTableHeader = (topY: number): number => {
      doc.save();
      doc.rect(pageLeft, topY, pageWidth, 24).fill('#e2e8f0');
      doc.fillColor('#1e293b').font(fontBold).fontSize(8.2);
      doc.text('DATE', colDate.x + 6, topY + 7, { width: colDate.w - 8 });
      doc.text('TYPE', colType.x + 4, topY + 7, { width: colType.w - 6 });
      doc.text('DESCRIPTION', colDesc.x + 4, topY + 7, { width: colDesc.w - 8 });
      doc.text('CHANGE', colAmt.x, topY + 7, { width: colAmt.w - 6, align: 'right' });
      doc.text('BALANCE', colBal.x, topY + 7, { width: colBal.w - 6, align: 'right' });
      doc.restore();
      return topY + 24;
    };

    doc
      .fillColor('#0f172a')
      .font(fontBold)
      .fontSize(11)
      .text('Ledger Transactions', pageLeft, y);
    y += 18;
    y = drawTableHeader(y);

    if (rows.length === 0) {
      doc
        .fillColor('#64748b')
        .font(fontRegular)
        .fontSize(10)
        .text('No ledger transactions recorded yet.', pageLeft + 8, y + 14);
      y += 40;
    } else {
      rows.forEach((entry, idx) => {
        const descFont = pickFont(entry.description);
        doc.font(descFont).fontSize(8.5);
        const descHeight = doc.heightOfString(entry.description || '-', {
          width: colDesc.w - 8,
          lineGap: 1.5,
        });
        const rowH = Math.max(24, Math.ceil(descHeight) + 12);

        if (y + rowH > pageBottom) {
          doc.addPage();
          y = 44;
          y = drawTableHeader(y);
        }

        if (idx % 2 === 1) {
          doc.save();
          doc.rect(pageLeft, y, pageWidth, rowH).fill('#f8fafc');
          doc.restore();
        }

        doc
          .fillColor('#334155')
          .font(fontRegular)
          .fontSize(8.2)
          .text(entry.dateLabel, colDate.x + 6, y + 7, { width: colDate.w - 8 });

        const typeColor =
          entry.kind === 'Correction'
            ? '#b45309'
            : entry.kind === 'Payment'
              ? '#047857'
              : entry.kind === 'Promise'
                ? '#475569'
                : '#1e293b';
        doc
          .fillColor(typeColor)
          .font(fontBold)
          .fontSize(8.2)
          .text(entry.kind, colType.x + 4, y + 7, { width: colType.w - 6 });

        doc
          .fillColor('#0f172a')
          .font(descFont)
          .fontSize(8.5)
          .text(entry.description || '-', colDesc.x + 4, y + 6.5, {
            width: colDesc.w - 8,
            lineGap: 1.5,
          });

        const amtText =
          entry.deltaAmount === undefined
            ? '-'
            : entry.deltaAmount < 0
              ? `-${formatMoney(entry.deltaAmount, useRupee)}`
              : `+${formatMoney(entry.deltaAmount, useRupee)}`;
        const amtColor =
          entry.deltaAmount === undefined
            ? '#64748b'
            : entry.deltaAmount < 0
              ? '#047857'
              : '#be123c';

        doc
          .fillColor(amtColor)
          .font(fontBold)
          .fontSize(8.5)
          .text(amtText, colAmt.x, y + 7, { width: colAmt.w - 6, align: 'right' });

        doc
          .fillColor('#0f172a')
          .font(fontRegular)
          .fontSize(8.5)
          .text(formatMoney(entry.balanceAfter, useRupee), colBal.x, y + 7, {
            width: colBal.w - 6,
            align: 'right',
          });

        doc.save();
        doc
          .strokeColor('#e2e8f0')
          .lineWidth(0.5)
          .moveTo(pageLeft, y + rowH)
          .lineTo(pageLeft + pageWidth, y + rowH)
          .stroke();
        doc.restore();

        y += rowH;
      });
    }

    // Add page footers to every page
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const footerY = doc.page.height - 34;
      doc
        .fillColor('#64748b')
        .font(fontRegular)
        .fontSize(7.5)
        .text('Test data only · Digital Khata', pageLeft, footerY, {
          width: pageWidth / 2,
          align: 'left',
        });
      doc
        .fillColor('#64748b')
        .font(fontRegular)
        .fontSize(7.5)
        .text(`Page ${i + 1} of ${range.count}`, pageLeft + pageWidth / 2, footerY, {
          width: pageWidth / 2,
          align: 'right',
        });
    }

    doc.end();
  });
}
