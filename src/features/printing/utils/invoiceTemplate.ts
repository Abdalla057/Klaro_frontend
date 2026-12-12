import type { InvoicePrintPayload, PaperFormat } from "../../../types/printing";

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function formatNumber(value: string | number): string {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return "0";
  return n.toLocaleString("fr-FR").replace(/\u202f/g, "\u00a0");
}

function money(value: string | number, currency: string): string {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return `0 ${currency}`;
  return `${formatNumber(n)} ${currency}`;
}

function formatDateParts(iso: string | null): { date: string; time: string; full: string } {
  if (!iso) return { date: "-", time: "", full: "-" };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: iso, time: "", full: iso };
  return {
    date: d.toLocaleDateString("fr-FR"),
    time: d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
    full: d.toLocaleString("fr-FR"),
  };
}

type ThermalLayout = {
  paperWidth: number;
  printableWidth: number;
  padding: number;
  baseFont: number;
  nameWidth: number;
  amountWidth: number;
};

function thermalLayout(payload: InvoicePrintPayload): ThermalLayout {
  const r = payload.rendering;
  const hint = Number(r.paper_width_mm) || 0;
  const paperWidth = r.paper_format === "THERMAL_58" || hint === 58 ? 58 : 80;
  const printableWidth = paperWidth === 58 ? 46 : 70;
  const padding = clamp(Number(r.margin_mm) || 0, 0, paperWidth === 58 ? 1 : 1.5);
  const contentWidth = printableWidth - padding * 2;
  const requestedFont = Number(r.font_size) || (paperWidth === 58 ? 7.8 : 8.6);
  const baseFont = paperWidth === 58
    ? clamp(requestedFont, 7.2, 8.2)
    : clamp(requestedFont, 7.8, 9);
  const currency = payload.currency || "XOF";
  const maxAmountLength = Math.max(
    10,
    ...payload.lines.map((line) => money(line.total, currency).length),
    money(payload.totals.total, currency).length,
    money(payload.totals.paid, currency).length,
    money(payload.totals.remaining, currency).length,
  );
  const charMm = baseFont * 0.3528 * 0.52;
  const amountWidth = clamp(
    maxAmountLength * charMm + 2.5,
    paperWidth === 58 ? 17 : 20,
    paperWidth === 58 ? 22 : 28,
  );
  const nameWidth = Math.max(10, contentWidth - amountWidth);
  return { paperWidth, printableWidth, padding, baseFont, nameWidth, amountWidth };
}

function estimateThermalHeight(payload: InvoicePrintPayload, layout: ThermalLayout): number {
  const pxToMm = 25.4 / 96;
  const base = layout.baseFont;
  const line = base * 1.22 * pxToMm;
  const small = base * 0.84 * 1.2 * pxToMm;
  const currency = payload.currency || "XOF";
  const charsPerLine = Math.max(8, Math.floor(layout.nameWidth / (base * 0.5 * pxToMm)));
  const sellerLines = [
    payload.seller.address,
    payload.seller.phone,
    payload.seller.email,
    payload.rendering.show_tax_id ? payload.seller.tax_id : "",
  ].filter(Boolean).length;
  let height = 3;
  if (payload.rendering.show_logo && payload.seller.logo_url) height += 14;
  height += line * 1.12 + 1;
  height += sellerLines * small;
  height += 2.4;
  height += line + line + small;
  height += 2.4;
  height += 3 + line + small * 2;
  height += 2.4;
  height += small + 1;
  for (const item of payload.lines) {
    const nameLines = Math.max(1, Math.ceil((item.name || "").length / charsPerLine));
    const descLines = item.description && item.description !== item.name
      ? Math.ceil(item.description.length / charsPerLine)
      : 0;
    const metaLength = `${item.quantity} x ${money(item.unit_price, currency)}`.length;
    const metaLines = Math.max(1, Math.ceil(metaLength / (charsPerLine * 1.1)));
    height += nameLines * line * 1.18 + descLines * small * 1.18 + metaLines * small * 1.18 + 2;
  }
  if (payload.lines.length === 0) height += 4;
  height += 1.5 + 3 * (line * 0.95 + 1);
  if ((payload.totals.payment_modes || []).filter(Boolean).length > 0) height += 2 * small + 1;
  height += 2 + small * 2.2;
  height += 3;
  height += 2;
  return Math.ceil(Math.max(layout.paperWidth === 58 ? 40 : 45, height));
}

function thermalCss(layout: ThermalLayout): string {
  return `
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: #fff;
    color: #000;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  body {
    width: ${layout.printableWidth}mm;
    max-width: ${layout.printableWidth}mm;
    margin: 0 auto;
    padding: ${layout.padding}mm;
    font-family: Arial, "Helvetica Neue", Helvetica, sans-serif;
    font-size: ${layout.baseFont}px;
    line-height: 1.22;
  }
  img { max-width: 100%; height: auto; }
  .muted { color: #000; }
  .small { font-size: 0.84em; }
  .seller { text-align: center; margin: 0 0 1.2mm; }
  .seller .brand { font-size: 1em; font-weight: 700; line-height: 1.15; overflow-wrap: anywhere; word-break: break-word; }
  .seller .line { font-size: 0.84em; line-height: 1.2; overflow-wrap: anywhere; word-break: break-word; }
  .sep { border-top: 1px dashed #000; margin: 1.2mm 0; }
  .doc-head { text-align: center; }
  .doc-title { font-size: 0.95em; font-weight: 700; letter-spacing: .02em; }
  .doc-number { font-size: 0.9em; font-weight: 700; margin-top: 0.4mm; overflow-wrap: anywhere; word-break: break-word; }
  .doc-date { font-size: 0.84em; margin-top: 0.3mm; }
  .client { margin: 1mm 0; }
  .label { font-size: 0.72em; font-weight: 700; text-transform: uppercase; letter-spacing: .03em; }
  .client-name { font-weight: 600; line-height: 1.2; overflow-wrap: anywhere; word-break: break-word; }
  .client-line { font-size: 0.84em; line-height: 1.2; overflow-wrap: anywhere; word-break: break-word; }
  table.items { width: 100%; max-width: 100%; border-collapse: collapse; table-layout: fixed; }
  .items th, .items td { padding: 1mm 0; vertical-align: top; }
  .items th { font-size: 0.7em; font-weight: 700; text-transform: uppercase; text-align: left; border-bottom: 1px dashed #000; white-space: nowrap; }
  .items th.col-total { text-align: right; }
  .items td { border-bottom: 1px dashed #000; }
  .items tr { break-inside: avoid; page-break-inside: avoid; }
  .col-name { width: ${layout.nameWidth}mm; padding-right: 0.8mm !important; }
  .col-total { width: ${layout.amountWidth}mm; text-align: right; padding-left: 0.8mm !important; }
  .name { font-size: 0.94em; font-weight: 600; line-height: 1.18; overflow-wrap: anywhere; word-break: break-word; }
  .line-desc { font-size: 0.8em; line-height: 1.18; overflow-wrap: anywhere; word-break: break-word; }
  .line-meta { font-size: 0.78em; line-height: 1.18; margin-top: 0.3mm; overflow-wrap: anywhere; word-break: break-word; }
  .amt { display: inline-block; max-width: 100%; white-space: nowrap; word-break: keep-all; overflow-wrap: normal; font-variant-numeric: tabular-nums; font-weight: 700; }
  .amt .cur { font-size: 0.74em; font-weight: 400; }
  .totals { margin-top: 1.5mm; }
  .totals-row { display: flex; justify-content: space-between; align-items: baseline; gap: 1mm; padding: 0.5mm 0; }
  .totals-row .t-label { flex: 1 1 auto; min-width: 0; font-size: 0.82em; }
  .totals-row .t-value { flex: 0 1 auto; max-width: 62%; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .totals-row.grand { border-top: 1px dashed #000; margin-top: 1mm; padding-top: 1mm; font-weight: 700; }
  .totals-row.grand .t-label { font-size: 0.9em; }
  .totals-row.payments { display: block; font-size: 0.8em; }
  .totals-row.payments .t-value { display: block; text-align: left; white-space: normal; overflow-wrap: anywhere; word-break: break-word; }
  .footer { margin-top: 2mm; padding-top: 1.5mm; border-top: 1px dashed #000; text-align: center; font-size: 0.8em; line-height: 1.25; overflow-wrap: anywhere; word-break: break-word; }
  .footer .ref { margin-top: 0.6mm; font-size: 0.9em; }
  .tail-space { height: 3mm; }
  @media print {
    html, body { margin: 0; padding: 0; }
    body {
      width: ${layout.printableWidth}mm;
      max-width: ${layout.printableWidth}mm;
      margin: 0 auto;
      padding: ${layout.padding}mm;
    }
    .no-print { display: none !important; }
    .items tr, .totals-row, .footer { break-inside: avoid; page-break-inside: avoid; }
  }
  `;
}

type StandardLayout = {
  paper: Extract<PaperFormat, "A4" | "A5">;
  orientation: "portrait" | "landscape";
  className: "document-a4" | "document-a5";
  pageWidth: number;
  pageHeight: number;
  margin: number;
  contentWidth: number;
  contentHeight: number;
  baseFont: number;
  lineHeight: number;
};

/**
 * Géométrie du document A4.
 *
 * La feuille A4 mesure 210 mm (côté court) par 297 mm (côté long).
 * Pour KLARO, l'axe de 210 mm porte l'en-tête (haut) et le pied de page (bas),
 * tandis que les articles utilisent toute la longueur de 297 mm (axe horizontal).
 * La page logique est donc toujours rendue en 297 x 210 mm ("paysage"), quelle
 * que soit la façon dont la feuille est physiquement entraînée dans l'imprimante.
 * Le format A5 conserve, lui, l'orientation explicitement demandée.
 */
function standardLayout(r: InvoicePrintPayload["rendering"]): StandardLayout {
  const paper = r.paper_format === "A5" ? "A5" : "A4";
  const shortSide = paper === "A5" ? 148 : 210;
  const longSide = paper === "A5" ? 210 : 297;
  const requestedLandscape = String(r.orientation).toUpperCase() === "LANDSCAPE";
  const orientation: "portrait" | "landscape" =
    paper === "A4" || requestedLandscape ? "landscape" : "portrait";
  const pageWidth = orientation === "landscape" ? longSide : shortSide;
  const pageHeight = orientation === "landscape" ? shortSide : longSide;
  const requested = Number(r.margin_mm);
  const margin = clamp(
    Number.isFinite(requested) && requested > 0 ? requested : (paper === "A5" ? 10 : 12),
    8,
    20,
  );
  return {
    paper,
    orientation,
    className: paper === "A5" ? "document-a5" : "document-a4",
    pageWidth,
    pageHeight,
    margin,
    contentWidth: pageWidth - margin * 2,
    contentHeight: pageHeight - margin * 2,
    baseFont: clamp(Number(r.font_size) || 11, 10, 13),
    lineHeight: clamp(Number(r.line_spacing) || 1.3, 1.1, 1.6),
  };
}

function standardCss(layout: StandardLayout): string {
  const { className, pageWidth, pageHeight, margin, contentWidth, contentHeight, baseFont, lineHeight } = layout;
  return `
  @page { size: ${pageWidth}mm ${pageHeight}mm; margin: ${margin}mm; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    width: auto;
    min-height: 0;
    color: #0f172a;
    background: #fff;
    font-family: Arial, "Helvetica Neue", Helvetica, sans-serif;
    font-size: ${baseFont}px;
    line-height: ${lineHeight};
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  body { overflow-wrap: break-word; }
  .${className} {
    width: ${contentWidth}mm;
    min-height: ${contentHeight}mm;
    margin: 0 auto;
    padding: 0;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    transform: none;
    writing-mode: horizontal-tb;
  }
  .document-body { flex: 1 1 auto; min-width: 0; }
  .document-footer { margin-top: auto; }
  img { max-width: 100%; height: auto; }
  .muted { color: #475569; }
  .small { font-size: 0.86em; }
  .top { display: flex; justify-content: space-between; gap: 10px; align-items: flex-start; margin-bottom: 6px; }
  .brand { font-weight: 700; font-size: 1.25em; color: #0f172a; line-height: 1.15; }
  .doc-title { font-weight: 700; font-size: 1.45em; color: #0f172a; letter-spacing: .02em; }
  .meta { margin-top: 2px; }
  .doc-meta { text-align: right; min-width: 34%; }
  .block { border: 1px solid #cbd5e1; padding: 6px 8px; margin: 6px 0; border-radius: 6px; background: #fff; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .label { font-size: .74em; color: #475569; text-transform: uppercase; letter-spacing: .03em; }
  table.items { width: 100%; max-width: 100%; border-collapse: collapse; table-layout: fixed; }
  .items thead { display: table-header-group; }
  .items tr { break-inside: avoid; page-break-inside: avoid; }
  .items th, .items td { padding: 3.5px 5px; vertical-align: top; }
  .items th { text-align: left; font-size: .74em; color: #475569; text-transform: uppercase; border-bottom: 1px solid #cbd5e1; font-weight: 700; white-space: nowrap; }
  .items td { border-bottom: 1px solid #eef2f7; }
  .items tbody tr:nth-child(even) td { background: #f8fafc; }
  .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .col-name { overflow-wrap: anywhere; word-break: break-word; padding-right: 6px !important; }
  .col-qty { width: 8%; }
  .col-unit { width: 9%; }
  .col-price { width: 17%; }
  .col-discount { width: 13%; }
  .col-total-std { width: 15%; font-weight: 600; }
  .name { font-weight: 600; line-height: 1.22; font-size: 1em; }
  .line-meta { margin-top: 1px; line-height: 1.2; font-size: 0.84em; }
  .line-desc { margin-top: 1px; line-height: 1.2; font-size: 0.84em; }
  .totals { margin-top: 6px; margin-left: auto; width: 52%; min-width: 240px; }
  .totals-row { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; padding: 1.5px 0; }
  .totals-row .t-label { flex: 1 1 auto; min-width: 0; padding-right: 4px; }
  .totals-row .t-value { flex: 0 0 auto; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .totals-row.grand { font-weight: 700; font-size: 1.05em; border-top: 1px solid #cbd5e1; margin-top: 2px; padding-top: 3px; }
  .footer { margin-top: 10px; padding-top: 6px; border-top: 1px solid #cbd5e1; color: #475569; font-size: .84em; break-inside: avoid; page-break-inside: avoid; }
  .footer-meta { display: flex; justify-content: space-between; gap: 10px; align-items: flex-end; }
  .signature { margin-top: 8px; text-align: right; }
  .signature .line { display: inline-block; min-width: 55mm; border-top: 1px solid #94a3b8; padding-top: 2px; }
  .badge { display: inline-block; padding: 1px 6px; border-radius: 999px; background: #ecfdf5; color: #166534; font-size: .76em; font-weight: 700; }
  @media screen {
    html, body { background: #e2e8f0; }
    .${className} {
      width: ${pageWidth}mm;
      min-height: ${pageHeight}mm;
      padding: ${margin}mm;
      background: #fff;
      box-shadow: 0 1px 4px rgba(15, 23, 42, .18);
    }
  }
  @media print {
    html, body { width: auto; min-height: 0; margin: 0; padding: 0; background: #fff; }
    .${className} { width: ${contentWidth}mm; min-height: ${contentHeight}mm; margin: 0; padding: 0; box-shadow: none; }
    .no-print { display: none !important; }
    tr, .totals-row, .totals, .footer, .block { break-inside: avoid; page-break-inside: avoid; }
  }
  `;
}

export function renderInvoiceHtml(payload: InvoicePrintPayload): string {
  const r = payload.rendering;
  const isThermal = r.paper_format === "THERMAL_58" || r.paper_format === "THERMAL_80";
  const currency = payload.currency || "XOF";
  const date = formatDateParts(payload.issued_at);
  const payments = (payload.totals.payment_modes || []).filter(Boolean).join(", ");
  const title = isThermal ? "TICKET DE VENTE" : "FACTURE";
  const logo = r.show_logo && payload.seller.logo_url
    ? `<img src="${esc(payload.seller.logo_url)}" alt="Logo" style="max-height:${isThermal ? "12mm" : "56px"};max-width:100%;object-fit:contain;" />`
    : "";
  const tax = r.show_tax_id && payload.seller.tax_id
    ? `<div class="${isThermal ? "line" : "muted"}">ID fiscal: ${esc(payload.seller.tax_id)}</div>`
    : "";

  if (isThermal) {
    const layout = thermalLayout(payload);
    const pageHeight = estimateThermalHeight(payload, layout);
    const rows = payload.lines.map((line) => {
      const desc = line.description && line.description !== line.name
        ? `<div class="line-desc">${esc(line.description)}</div>`
        : "";
      return `<tr>
        <td class="col-name">
          <div class="name">${esc(line.name)}</div>
          ${desc}
          <div class="line-meta">${esc(line.quantity)} x ${money(line.unit_price, currency)}</div>
        </td>
        <td class="col-total"><span class="amt">${esc(formatNumber(line.total))}<span class="cur"> ${esc(currency)}</span></span></td>
      </tr>`;
    }).join("");
    const footerText = r.show_footer_message === false ? "" : (r.footer_text || "Merci pour votre confiance.");
    return `<!doctype html><html lang="fr"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Ticket ${esc(payload.number)}</title>
<style id="klaro-page-size">@page { size: ${layout.paperWidth}mm ${pageHeight}mm; margin: 0; }</style>
<style>
  ${thermalCss(layout)}
</style></head><body>
  <div class="seller">
    ${logo}
    <div class="brand">${esc(payload.seller.name || "Commerce")}</div>
    ${payload.seller.address ? `<div class="line">${esc(payload.seller.address)}</div>` : ""}
    ${payload.seller.phone ? `<div class="line">Tél : ${esc(payload.seller.phone)}</div>` : ""}
    ${payload.seller.email ? `<div class="line">${esc(payload.seller.email)}</div>` : ""}
    ${tax}
  </div>
  <div class="doc-head">
    <div class="doc-title">${title}</div>
    <div class="doc-number">${esc(payload.number)}</div>
    <div class="doc-date">${esc(date.date)}${date.time ? ` à ${esc(date.time)}` : ""}</div>
  </div>
  <div class="sep"></div>
  <div class="client">
    <div class="label">Client</div>
    <div class="client-name">${esc(payload.customer.name || "Client")}</div>
    ${payload.customer.phone ? `<div class="client-line">Tél : ${esc(payload.customer.phone)}</div>` : ""}
    ${payload.customer.address ? `<div class="client-line">${esc(payload.customer.address)}</div>` : ""}
  </div>
  <div class="sep"></div>
  <table class="items">
    <colgroup><col style="width:${layout.nameWidth}mm" /><col style="width:${layout.amountWidth}mm" /></colgroup>
    <thead><tr><th class="col-name">Article</th><th class="col-total">Montant</th></tr></thead>
    <tbody>${rows || `<tr><td colspan="2" class="muted">Aucune ligne</td></tr>`}</tbody>
  </table>
  <div class="totals">
    <div class="totals-row"><span class="t-label">TOTAL</span><span class="t-value">${money(payload.totals.total, currency)}</span></div>
    <div class="totals-row"><span class="t-label">PAYÉ</span><span class="t-value">${money(payload.totals.paid, currency)}</span></div>
    <div class="totals-row grand"><span class="t-label">RESTE À PAYER</span><span class="t-value">${money(payload.totals.remaining, currency)}</span></div>
    ${payments ? `<div class="totals-row payments"><span class="t-label">MODE(S) DE PAIEMENT</span><span class="t-value">${esc(payments)}</span></div>` : ""}
  </div>
  <div class="footer">
    <div>${esc(footerText)}</div>
    <div class="ref">Réf : ${esc(payload.meta.sale_reference || "-")}</div>
  </div>
  <div class="tail-space"></div>
  <script>
    (function () {
      var width = ${layout.paperWidth};
      var minHeight = ${layout.paperWidth === 58 ? 40 : 45};
      function updatePageHeight() {
        var height = Math.ceil(document.body.scrollHeight * 25.4 / 96) + 2;
        if (height < minHeight) height = minHeight;
        var style = document.getElementById("klaro-page-size");
        if (style) style.textContent = "@page { size: " + width + "mm " + height + "mm; margin: 0; }";
      }
      updatePageHeight();
      window.setTimeout(updatePageHeight, 0);
      window.addEventListener("load", updatePageHeight);
    })();
  </script>
</body></html>`;
  }

  const rows = payload.lines.map((line) => {
    const desc = line.description && line.description !== line.name
      ? `<div class="muted small line-desc">${esc(line.description)}</div>`
      : "";
    return `<tr>
      <td class="col-name"><div class="name">${esc(line.name)}</div>${desc}</td>
      <td class="col-unit">${esc(line.unit || "-")}</td>
      <td class="num col-qty">${esc(line.quantity)}</td>
      <td class="num col-price">${money(line.unit_price, currency)}</td>
      <td class="num col-discount">${money(line.discount || 0, currency)}</td>
      <td class="num col-total-std">${money(line.total, currency)}</td>
    </tr>`;
  }).join("");

  const layout = standardLayout(r);
  const footerText = r.show_footer_message === false ? "" : (r.footer_text || "Merci pour votre confiance.");
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Facture ${esc(payload.number)}</title>
<style>
  ${standardCss(layout)}
</style></head><body>
  <div class="${layout.className}">
  <div class="document-body">
  <div class="top">
    <div>
      ${logo}
      <div class="brand">${esc(payload.seller.name || "Commerce")}</div>
      ${payload.seller.address ? `<div class="muted small">${esc(payload.seller.address)}</div>` : ""}
      ${payload.seller.phone ? `<div class="muted small">Tél : ${esc(payload.seller.phone)}</div>` : ""}
      ${payload.seller.email ? `<div class="muted small">${esc(payload.seller.email)}</div>` : ""}
      ${tax}
    </div>
    <div class="doc-meta">
      <div class="doc-title">${title}</div>
      <div class="meta"><strong>${esc(payload.number)}</strong></div>
      <div class="muted small">${esc(date.full)}</div>
    </div>
  </div>
  <div class="block grid2">
    <div>
      <div class="label">Client</div>
      <div style="font-weight:600">${esc(payload.customer.name || "Client")}</div>
      ${payload.customer.phone ? `<div class="muted small">Tél : ${esc(payload.customer.phone)}</div>` : ""}
      ${payload.customer.address ? `<div class="muted small">${esc(payload.customer.address)}</div>` : ""}
    </div>
    <div style="text-align:right">
      <div class="label">Référence vente</div>
      <div>${esc(payload.meta.sale_reference || "-")}</div>
      <div style="margin-top:4px">${payload.meta.is_paid ? '<span class="badge">PAYÉE</span>' : `<span class="muted small">Statut : ${esc(payload.totals.status || "")}</span>`}</div>
    </div>
  </div>
  <table class="items">
    <colgroup><col style="width:38%" /><col style="width:9%" /><col style="width:8%" /><col style="width:17%" /><col style="width:13%" /><col style="width:15%" /></colgroup>
    <thead><tr><th>Article</th><th>Unité</th><th class="num col-qty">Qté</th><th class="num col-price">P.U.</th><th class="num col-discount">Remise</th><th class="num col-total-std">Total</th></tr></thead>
    <tbody>${rows || `<tr><td colspan="6" class="muted">Aucune ligne</td></tr>`}</tbody>
  </table>
  <div class="totals">
    <div class="totals-row"><span class="t-label">Total</span><span class="t-value">${money(payload.totals.total, currency)}</span></div>
    <div class="totals-row"><span class="t-label">Payé</span><span class="t-value">${money(payload.totals.paid, currency)}</span></div>
    <div class="totals-row grand"><span class="t-label">Reste à payer</span><span class="t-value">${money(payload.totals.remaining, currency)}</span></div>
    ${payments ? `<div class="totals-row"><span class="t-label">Mode(s) de paiement</span><span class="t-value">${esc(payments)}</span></div>` : ""}
  </div>
  </div>
  <div class="document-footer">
    <div class="footer">
      ${footerText ? `<div>${esc(footerText)}</div>` : ""}
      <div class="footer-meta">
        <span>Réf : ${esc(payload.meta.sale_reference || "-")}</span>
        <span>${r.show_tax_id && payload.seller.tax_id ? `ID fiscal : ${esc(payload.seller.tax_id)}` : ""}</span>
      </div>
      <div class="signature"><span class="line">Signature et cachet</span></div>
    </div>
  </div>
  </div>
</body></html>`;
}

export type PrintResult =
  | { ok: true; method: "iframe" | "popup" | "qz-tray" | "network" }
  | { ok: false; code: "POPUP_BLOCKED" | "PRINT_FAILED" | "INTERNAL_ERROR"; message: string };

function waitForImages(doc: Document, timeoutMs = 2500): Promise<void> {
  const images = Array.from(doc.images || []);
  if (images.length === 0) return Promise.resolve();
  return new Promise((resolve) => {
    let done = false;
    const finish = () => { if (done) return; done = true; resolve(); };
    const timer = window.setTimeout(finish, timeoutMs);
    let pending = 0;
    for (const img of images) {
      if (img.complete) continue;
      pending += 1;
      const onDone = () => {
        pending -= 1;
        if (pending <= 0) { window.clearTimeout(timer); finish(); }
      };
      img.addEventListener("load", onDone, { once: true });
      img.addEventListener("error", onDone, { once: true });
    }
    if (pending === 0) { window.clearTimeout(timer); finish(); }
  });
}

function printWithIframe(html: string): Promise<PrintResult> {
  return new Promise((resolve) => {
    const iframe = document.createElement("iframe");
    iframe.setAttribute("aria-hidden", "true");
    iframe.setAttribute("title", "print-frame");
    iframe.style.position = "fixed";
    iframe.style.left = "-10000px";
    iframe.style.top = "0";
    iframe.style.width = "1px";
    iframe.style.height = "1px";
    iframe.style.border = "0";
    iframe.style.opacity = "0";
    iframe.style.pointerEvents = "none";

    let settled = false;
    const cleanup = () => {
      window.setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 2000);
    };
    const finish = (result: PrintResult) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    const failSafe = window.setTimeout(() => {
      finish({ ok: false, code: "PRINT_FAILED", message: "Le chargement du document d'impression a expiré." });
    }, 8000);

    try {
      document.body.appendChild(iframe);
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      const win = iframe.contentWindow;
      if (!doc || !win) {
        window.clearTimeout(failSafe);
        finish({ ok: false, code: "PRINT_FAILED", message: "Impossible de créer le document d'impression." });
        return;
      }

      const runPrint = async () => {
        try {
          await waitForImages(doc);
          await new Promise((r) => window.setTimeout(r, 250));
          win.focus();
          win.print();
          window.clearTimeout(failSafe);
          finish({ ok: true, method: "iframe" });
        } catch (err) {
          window.clearTimeout(failSafe);
          const msg = err instanceof Error ? err.message : "Échec du déclenchement de l'impression.";
          console.error("[PrintEngine] iframe print failed:", err);
          finish({ ok: false, code: "PRINT_FAILED", message: msg });
        }
      };

      if ("srcdoc" in iframe) {
        iframe.onload = () => { void runPrint(); };
        iframe.srcdoc = html;
      } else {
        doc.open();
        doc.write(html);
        doc.close();
        void runPrint();
      }
    } catch (err) {
      window.clearTimeout(failSafe);
      console.error("[PrintEngine] iframe setup failed:", err);
      finish({ ok: false, code: "INTERNAL_ERROR", message: err instanceof Error ? err.message : "Impossible de préparer le document d'impression." });
    }
  });
}

function openPrintPopup(html: string): PrintResult {
  const win = window.open("", "_blank", "width=980,height=820");
  if (!win) {
    return { ok: false, code: "POPUP_BLOCKED", message: "La fenêtre d'impression a été bloquée par le navigateur. Autorisez les pop-ups pour ce site puis réessayez." };
  }
  try { win.opener = null; } catch { /* ignore */ }
  try {
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    win.location.href = url;
    win.addEventListener("load", () => {
      window.setTimeout(() => {
        try { win.focus(); win.print(); } catch { /* user can print manually */ }
        window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      }, 250);
    });
    window.setTimeout(() => {
      try { win.focus(); win.print(); } catch { /* manual */ }
    }, 1200);
    return { ok: true, method: "popup" };
  } catch (err) {
    try { win.close(); } catch { /* ignore */ }
    return { ok: false, code: "INTERNAL_ERROR", message: err instanceof Error ? err.message : "Impossible d'ouvrir la fenêtre d'impression." };
  }
}

export async function printInvoiceInBrowser(payload: InvoicePrintPayload): Promise<PrintResult> {
  let win: Window | null;
  try {
    win = window.open("", "_blank");
  } catch {
    win = null;
  }

  if (win) {
    try {
      win.opener = null;
      const html = renderInvoiceHtml(payload);
      win.document.open();
      win.document.write(html);
      win.document.close();
      win.document.title = `Facture-${payload.number || payload.document_id}`;
      await waitForImages(win.document);
      await new Promise((r) => window.setTimeout(r, 300));
      win.focus();
      win.print();
      return { ok: true, method: "popup" };
    } catch (err) {
      console.error("[PrintEngine] popup print failed:", err);
      try { win.close(); } catch { /* ignore */ }
      return { ok: false, code: "PRINT_FAILED", message: err instanceof Error ? err.message : "Échec de l'impression via fenêtre." };
    }
  }

  try {
    const html = renderInvoiceHtml(payload);
    const iframeResult = await printWithIframe(html);
    if (iframeResult.ok) return iframeResult;
    return { ok: false, code: "POPUP_BLOCKED", message: "La fenêtre d'impression a été bloquée par le navigateur. Autorisez les pop-ups pour ce site puis réessayez, ou utilisez le bouton PDF." };
  } catch (err) {
    console.error("[PrintEngine] print failed:", err);
    return { ok: false, code: "INTERNAL_ERROR", message: err instanceof Error ? err.message : "Erreur interne lors de l'impression." };
  }
}

export function openInvoicePrintWindow(payload: InvoicePrintPayload): PrintResult {
  try {
    const html = renderInvoiceHtml(payload);
    return openPrintPopup(html);
  } catch (err) {
    return { ok: false, code: "INTERNAL_ERROR", message: err instanceof Error ? err.message : "Erreur interne lors de l'ouverture de la fenêtre d'impression." };
  }
}
