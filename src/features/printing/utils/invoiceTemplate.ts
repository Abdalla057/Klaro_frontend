import type { InvoicePrintPayload, PaperFormat } from "../../../types/printing";

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function money(value: string | number, currency: string): string {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return `0 ${currency}`;
  return `${n.toLocaleString("fr-FR")} ${currency}`;
}

function formatDate(iso: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("fr-FR");
}

function paperCss(format: PaperFormat, widthMm: number, marginMm: number): string {
  if (format === "A4") return `@page { size: A4 portrait; margin: ${marginMm}mm; } body{width:auto;}`;
  if (format === "A5") return `@page { size: A5 portrait; margin: ${marginMm}mm; } body{width:auto;}`;
  const w = widthMm || (format === "THERMAL_58" ? 58 : 80);
  return `@page { size: ${w}mm auto; margin: ${Math.min(marginMm, 4)}mm; } body{width:${Math.max(40, w - Math.min(marginMm,4)*2)}mm;}`;
}

export function renderInvoiceHtml(payload: InvoicePrintPayload): string {
  const r = payload.rendering;
  const isThermal = r.paper_format === "THERMAL_58" || r.paper_format === "THERMAL_80";
  const currency = payload.currency || "XOF";
  const logo = r.show_logo && payload.seller.logo_url
    ? `<img src="${esc(payload.seller.logo_url)}" alt="Logo" style="max-height:${isThermal ? 36 : 56}px;max-width:100%;object-fit:contain;" />`
    : "";
  const tax = r.show_tax_id && payload.seller.tax_id
    ? `<div class="muted">ID fiscal: ${esc(payload.seller.tax_id)}</div>` : "";
  const linesRows = payload.lines.map((l) => {
    const name = esc(l.name);
    const desc = l.description && l.description !== l.name ? `<div class="muted small">${esc(l.description)}</div>` : "";
    if (isThermal) {
      return `<tr>
        <td class="col-name"><div>${name}</div>${desc}<div class="muted small">${esc(l.quantity)} x ${money(l.unit_price, currency)}</div></td>
        <td class="col-total">${money(l.total, currency)}</td>
      </tr>`;
    }
    return `<tr>
      <td class="col-name"><div>${name}</div>${desc}</td>
      <td>${esc(l.unit || "-")}</td>
      <td class="num">${esc(l.quantity)}</td>
      <td class="num">${money(l.unit_price, currency)}</td>
      <td class="num">${money(l.discount || 0, currency)}</td>
      <td class="num">${money(l.total, currency)}</td>
    </tr>`;
  }).join("");
  const headRow = isThermal
    ? `<tr><th>Article</th><th class="num">Total</th></tr>`
    : `<tr><th>Article</th><th>Unité</th><th class="num">Qté</th><th class="num">P.U.</th><th class="num">Remise</th><th class="num">Total</th></tr>`;
  const payments = (payload.totals.payment_modes || []).filter(Boolean).join(", ");
  const title = isThermal ? "TICKET DE VENTE" : "FACTURE";
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Facture ${esc(payload.number)}</title>
<style>
  ${paperCss(r.paper_format, r.paper_width_mm, r.margin_mm)}
  :root { --ink:#0f172a; --muted:#64748b; --line:#e2e8f0; --accent:${esc(r.accent_color || "#16A34A")}; --header:${esc(r.header_color || "#0f172a")}; }
  *{box-sizing:border-box}
  body{margin:0 auto;padding:0;color:var(--ink);font-family:Arial,Helvetica,sans-serif;font-size:${r.font_size || 11}px;line-height:${r.line_spacing || 1.3};-webkit-print-color-adjust:exact;print-color-adjust:exact;}
  .muted{color:var(--muted)} .small{font-size:0.88em}
  .top{display:flex;justify-content:space-between;gap:8px;align-items:flex-start;margin-bottom:${isThermal ? 6 : 10}px}
  .brand{font-weight:700;font-size:${isThermal ? 1.05 : 1.2}em;color:var(--header)}
  .doc-title{font-weight:800;font-size:${isThermal ? 1.1 : 1.35}em;color:var(--header);letter-spacing:.02em}
  .meta{margin-top:2px}
  .block{border:${isThermal ? "0" : "1px solid var(--line)"};border-top:${isThermal ? "1px dashed #94a3b8" : "1px solid var(--line)"};padding:${isThermal ? "6px 0" : "8px"};margin:${isThermal ? "6px 0" : "8px 0"};${isThermal ? "" : "border-radius:6px;background:#fff;"}}
  .grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .label{font-size:.8em;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
  table{width:100%;border-collapse:collapse}
  th,td{padding:${isThermal ? "4px 0" : "6px 4px"};vertical-align:top}
  th{text-align:left;font-size:.78em;color:var(--muted);text-transform:uppercase;border-bottom:1px solid var(--line)}
  td{border-bottom:${isThermal ? "0" : "1px solid #f1f5f9"}}
  .num{text-align:right;white-space:nowrap}
  .col-name{width:${isThermal ? "68%" : "auto"}}
  .col-total{text-align:right;white-space:nowrap;width:32%;font-weight:600}
  .totals{margin-top:8px;margin-left:auto;width:${isThermal ? "100%" : "min(320px,100%)"}}
  .totals-row{display:flex;justify-content:space-between;gap:10px;padding:3px 0}
  .totals-row.grand{font-weight:800;font-size:1.05em;border-top:1px solid var(--line);margin-top:4px;padding-top:6px}
  .footer{margin-top:${isThermal ? 8 : 14}px;padding-top:${isThermal ? 6 : 8}px;border-top:${isThermal ? "1px dashed #94a3b8" : "1px solid var(--line)"};text-align:center;color:var(--muted);font-size:.9em}
  .badge{display:inline-block;padding:2px 6px;border-radius:999px;background:#ecfdf5;color:#166534;font-size:.78em;font-weight:700}
</style></head><body>
  <div class="top">
    <div>
      ${logo}
      <div class="brand">${esc(payload.seller.name || "Commerce")}</div>
      ${payload.seller.address ? `<div class="muted small">${esc(payload.seller.address)}</div>` : ""}
      ${payload.seller.phone ? `<div class="muted small">Tél: ${esc(payload.seller.phone)}</div>` : ""}
      ${payload.seller.email ? `<div class="muted small">${esc(payload.seller.email)}</div>` : ""}
      ${tax}
    </div>
    <div style="text-align:right">
      <div class="doc-title">${title}</div>
      <div class="meta"><strong>${esc(payload.number)}</strong></div>
      <div class="muted small">${esc(formatDate(payload.issued_at))}</div>
    </div>
  </div>
  <div class="block ${isThermal ? "" : "grid2"}">
    <div>
      <div class="label">Client</div>
      <div style="font-weight:600">${esc(payload.customer.name || "Client")}</div>
      ${payload.customer.phone ? `<div class="muted small">${esc(payload.customer.phone)}</div>` : ""}
      ${payload.customer.address ? `<div class="muted small">${esc(payload.customer.address)}</div>` : ""}
    </div>
    ${!isThermal ? `<div style="text-align:right">
      <div class="label">Référence vente</div>
      <div>${esc(payload.meta.sale_reference || "-")}</div>
      <div style="margin-top:4px">${payload.meta.is_paid ? '<span class="badge">PAYÉE</span>' : `<span class="muted small">Statut: ${esc(payload.totals.status || "")}</span>`}</div>
    </div>` : ""}
  </div>
  <table><thead>${headRow}</thead><tbody>${linesRows || `<tr><td colspan="${isThermal ? 2 : 6}" class="muted">Aucune ligne</td></tr>`}</tbody></table>
  <div class="totals">
    <div class="totals-row"><span>Total</span><strong>${money(payload.totals.total, currency)}</strong></div>
    <div class="totals-row"><span>Payé</span><span>${money(payload.totals.paid, currency)}</span></div>
    <div class="totals-row grand"><span>Reste à payer</span><span style="color:${payload.meta.is_paid ? "#166534" : "#b91c1c"}">${money(payload.totals.remaining, currency)}</span></div>
    ${payments ? `<div class="totals-row muted small"><span>Mode(s)</span><span>${esc(payments)}</span></div>` : ""}
  </div>
  ${r.footer_text ? `<div class="footer">${esc(r.footer_text)}</div>` : ""}
  ${isThermal ? `<div class="footer muted small">Ref: ${esc(payload.meta.sale_reference || "-")}</div>` : ""}
</body></html>`;
}

export function openPrintWindow(html: string, autoPrint = true): Window | null {
  const win = window.open("", "_blank", "noopener,noreferrer,width=900,height=800");
  if (!win) return null;
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  if (autoPrint) {
    let printed = false;
    const trigger = () => {
      if (printed) return;
      printed = true;
      try { win.print(); } catch { /* manual */ }
    };
    win.onload = () => setTimeout(trigger, 250);
    setTimeout(trigger, 1000);
  }
  return win;
}

export function printInvoiceInBrowser(payload: InvoicePrintPayload): boolean {
  const html = renderInvoiceHtml(payload);
  return Boolean(openPrintWindow(html, true));
}
