package com.orvanta.erp.sales;

import com.orvanta.erp.sales.SalesDtos.InvoiceView;
import com.orvanta.erp.sales.SalesDtos.LineView;
import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.text.DecimalFormat;
import org.openpdf.text.*;
import org.openpdf.text.pdf.PdfPCell;
import org.openpdf.text.pdf.PdfPTable;
import org.openpdf.text.pdf.PdfWriter;
import com.orvanta.erp.settings.CompanySettings;
import com.orvanta.erp.settings.SettingsService;
import org.springframework.stereotype.Service;

/** Renders a clean, printable A4 invoice PDF. */
@Service
public class InvoicePdfService {
    private static final Color INK = new Color(15, 23, 42);
    private static final Color MUTED = new Color(100, 116, 139);
    private static final Color ACCENT = new Color(13, 148, 136);
    private static final Color STRIPE = new Color(241, 245, 249);
    private static final DecimalFormat MONEY = new DecimalFormat("#,##0.00");

    private final SettingsService settings;

    public InvoicePdfService(SettingsService settings) {
        this.settings = settings;
    }

    public byte[] render(InvoiceView v) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Document doc = new Document(PageSize.A4, 42, 42, 48, 48);
        PdfWriter.getInstance(doc, out);
        doc.open();
        Font brand = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 22, Font.BOLD, ACCENT);
        Font h = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10, Font.BOLD, INK);
        Font body = FontFactory.getFont(FontFactory.HELVETICA, 9.5f, Font.NORMAL, INK);
        Font muted = FontFactory.getFont(FontFactory.HELVETICA, 8.5f, Font.NORMAL, MUTED);
        Font title = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 26, Font.BOLD, INK);

        CompanySettings company = settings.company();
        String currency = company.getBaseCurrency();
        String companyAddress = company.getAddress() + (company.getTaxId() == null ? "" : "  ·  " + company.getTaxId());
        String companyName = company.getName();
        PdfPTable header = new PdfPTable(new float[]{1.2f, 1f});
        header.setWidthPercentage(100);
        PdfPCell left = cell(null);
        left.addElement(new Paragraph(companyName, brand));
        left.addElement(new Paragraph(companyAddress, muted));
        header.addCell(left);
        PdfPCell right = cell(null);
        Paragraph t = new Paragraph("INVOICE", title);
        t.setAlignment(Element.ALIGN_RIGHT);
        right.addElement(t);
        Paragraph num = new Paragraph(v.invoice().number(), h);
        num.setAlignment(Element.ALIGN_RIGHT);
        right.addElement(num);
        header.addCell(right);
        doc.add(header);
        doc.add(new Paragraph(" "));

        PdfPTable meta = new PdfPTable(new float[]{1.4f, 1f, 1f, 1f});
        meta.setWidthPercentage(100);
        meta.addCell(block("BILL TO", v.invoice().customerName() + "\n" + nz(v.customerAddress()) + "\n" + nz(v.customerEmail()), h, body));
        meta.addCell(block("ISSUE DATE", String.valueOf(v.invoice().issueDate()), h, body));
        meta.addCell(block("DUE DATE", String.valueOf(v.invoice().dueDate()), h, body));
        meta.addCell(block("ORDER", nz(v.invoice().salesOrderNumber()), h, body));
        doc.add(meta);
        doc.add(new Paragraph(" "));

        PdfPTable lines = new PdfPTable(new float[]{1.1f, 3f, 0.8f, 1.1f, 0.8f, 0.8f, 1.3f});
        lines.setWidthPercentage(100);
        for (String col : new String[]{"SKU", "Description", "Qty", "Unit price", "Disc %", "Tax %", "Amount"}) {
            PdfPCell c = new PdfPCell(new Phrase(col, FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8.5f, Font.BOLD, Color.WHITE)));
            c.setBackgroundColor(INK);
            c.setBorder(Rectangle.NO_BORDER);
            c.setPadding(6);
            c.setHorizontalAlignment(col.equals("SKU") || col.equals("Description") ? Element.ALIGN_LEFT : Element.ALIGN_RIGHT);
            lines.addCell(c);
        }
        int i = 0;
        for (LineView l : v.lines()) {
            Color bg = i++ % 2 == 0 ? Color.WHITE : STRIPE;
            lines.addCell(row(l.sku(), body, bg, Element.ALIGN_LEFT));
            lines.addCell(row(l.productName(), body, bg, Element.ALIGN_LEFT));
            lines.addCell(row(l.quantity() + " " + l.unit(), body, bg, Element.ALIGN_RIGHT));
            lines.addCell(row(money(l.unitPrice()), body, bg, Element.ALIGN_RIGHT));
            lines.addCell(row(l.discountPct().stripTrailingZeros().toPlainString(), body, bg, Element.ALIGN_RIGHT));
            lines.addCell(row(l.taxRate().stripTrailingZeros().toPlainString(), body, bg, Element.ALIGN_RIGHT));
            lines.addCell(row(money(l.lineTotal()), body, bg, Element.ALIGN_RIGHT));
        }
        doc.add(lines);

        PdfPTable totals = new PdfPTable(new float[]{3f, 1.2f});
        totals.setWidthPercentage(45);
        totals.setHorizontalAlignment(Element.ALIGN_RIGHT);
        totals.setSpacingBefore(10);
        total(totals, "Net amount", v.subtotal(), body);
        total(totals, "Tax", v.tax(), body);
        total(totals, "Total (" + currency + ")", v.invoice().total(), h);
        total(totals, "Paid", v.invoice().amountPaid(), body);
        if (v.invoice().amountCredited().signum() > 0) {
            total(totals, "Credited (returns)", v.invoice().amountCredited(), body);
        }
        total(totals, "Balance due", v.invoice().balance(), FontFactory.getFont(FontFactory.HELVETICA_BOLD, 11, Font.BOLD, ACCENT));
        doc.add(totals);

        doc.add(new Paragraph(" "));
        doc.add(new Paragraph("Status: " + v.invoice().status() + (v.invoice().overdue() ? " (overdue " + v.invoice().daysOverdue() + " days)" : ""), muted));
        doc.add(new Paragraph("Thank you for your business. Please quote " + v.invoice().number() + " with your payment.", muted));
        doc.close();
        return out.toByteArray();
    }

    private static String nz(String s) {
        return s == null ? "" : s;
    }

    private String money(BigDecimal b) {
        return MONEY.format(b);
    }

    private static PdfPCell cell(Phrase p) {
        PdfPCell c = p == null ? new PdfPCell() : new PdfPCell(p);
        c.setBorder(Rectangle.NO_BORDER);
        return c;
    }

    private static PdfPCell block(String label, String value, Font h, Font body) {
        PdfPCell c = cell(null);
        c.addElement(new Paragraph(label, FontFactory.getFont(FontFactory.HELVETICA_BOLD, 7.5f, Font.BOLD, MUTED)));
        c.addElement(new Paragraph(value, body));
        return c;
    }

    private static PdfPCell row(String text, Font f, Color bg, int align) {
        PdfPCell c = new PdfPCell(new Phrase(text, f));
        c.setBorder(Rectangle.NO_BORDER);
        c.setBackgroundColor(bg);
        c.setPadding(6);
        c.setHorizontalAlignment(align);
        return c;
    }

    private void total(PdfPTable t, String label, BigDecimal value, Font f) {
        PdfPCell l = cell(new Phrase(label, f));
        l.setPadding(4);
        t.addCell(l);
        PdfPCell r = cell(new Phrase(money(value), f));
        r.setHorizontalAlignment(Element.ALIGN_RIGHT);
        r.setPadding(4);
        t.addCell(r);
    }
}
