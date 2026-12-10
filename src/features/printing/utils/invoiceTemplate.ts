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
  if (format === "A4") return `@page { size: A4 portrait; margin: ${Math.max(marginMm, 8)}mm; } html,body{width:auto;max-width:100%;}`;
  if (format === "A5") return `@page { size: A5 portrait; margin: ${Math.max(marginMm, 6)}mm; } html,body{width:auto;max-width:100%;}`;
  const w = widthMm || (format === "THERMAL_58" ? 58 : 80);
  // Thermal printers have non-printable side margins (80mm roll -> ~72mm printable, 58mm -> ~48mm).
  // Use a conservative printable width so the amount column is never physically clipped.
  const printable = format === "THERMAL_58" ? 46 : 68;
  const m = Math.min(Math.max(marginMm, 0), format === "THERMAL_58" ? 1 : 1.5);
  return `@page { size: ${w}mm auto; margin: 0; }
    html,body{margin:0;padding:0;width:100%;max-width:100%;overflow-x:hidden;}
    body{margin:0 auto;padding:${m}mm;width:${printable}mm;max-width:100%;box-sizing:border-box;overflow-x:hidden;}`;
}

export function renderInvoiceHtml(payload: InvoicePrintPayload): string {
  const r = payload.rendering;
  const isThermal = r.paper_format === "THERMAL_58" || r.paper_format === "THERMAL_80";
  const currency = payload.currency || "XOF";
  const logo = r.show_logo && payload.seller.logo_url
    ? `<img src="${esc(payload.seller.logo_url)}" alt="Logo" style="max-height:${isThermal ? 30 : 56}px;max-width:100%;object-fit:contain;" />`
    : "";
  const tax = r.show_tax_id && payload.seller.tax_id
    ? `<div class="muted">ID fiscal: ${esc(payload.seller.tax_id)}</div>` : "";
  const linesRows = payload.lines.map((l) => {
    const name = esc(l.name);
    const desc = l.description && l.description !== l.name ? `<div class="muted small line-desc">${esc(l.description)}</div>` : "";
    if (isThermal) {
      return `<tr>
        <td class="col-name"><div class="name">${name}</div>${desc}<div class="muted small line-meta">${esc(l.quantity)} x ${money(l.unit_price, currency)}</div></td>
        <td class="col-total">${money(l.total, currency)}</td>
      </tr>`;
    }
    return `<tr>
      <td class="col-name"><div class="name">${name}</div>${desc}</td>
      <td class="col-unit">${esc(l.unit || "-")}</td>
      <td class="num col-qty">${esc(l.quantity)}</td>
      <td class="num col-price">${money(l.unit_price, currency)}</td>
      <td class="num col-discount">${money(l.discount || 0, currency)}</td>
      <td class="num col-total-std">${money(l.total, currency)}</td>
    </tr>`;
  }).join("");
  const headRow = isThermal
    ? `<tr><th class="col-name">Article</th><th class="col-total num">Montant</th></tr>`
    : `<tr><th>Article</th><th>Unit?</th><th class="num">Qt?</th><th class="num">P.U.</th><th class="num">Remise</th><th class="num">Total</th></tr>`;
  const payments = (payload.totals.payment_modes || []).filter(Boolean).join(", ");
  const title = isThermal ? "TICKET DE VENTE" : "FACTURE";
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Facture ${esc(payload.number)}</title>
<style>
  ${paperCss(r.paper_format, r.paper_width_mm, r.margin_mm)}
  :root { --ink:#0f172a; --muted:#475569; --line:#cbd5e1; --accent:${esc(r.accent_color || "#16A34A")}; --header:${esc(r.header_color || "#0f172a")}; }
  *{box-sizing:border-box}
  html,body{margin:0;color:var(--ink);font-family:Arial,Helvetica,sans-serif;font-size:${isThermal ? Math.min(Math.max(r.font_size || 8.5, 8), 9.5) : Math.min(Math.max(r.font_size || 11, 9), 14)}px;line-height:${isThermal ? Math.min(Math.max(Number(r.line_spacing || 1.15), 1.05), 1.3) : Math.min(Math.max(Number(r.line_spacing || 1.35), 1.1), 1.8)};-webkit-print-color-adjust:exact;print-color-adjust:exact;}
  body{overflow-wrap:break-word;word-break:break-word;}
  img{max-width:100%;height:auto;}
  .muted{color:var(--muted)} .small{font-size:0.86em}
  .top{display:flex;justify-content:space-between;gap:${isThermal ? 4 : 8}px;align-items:flex-start;margin-bottom:${isThermal ? 4 : 10}px;${isThermal ? "flex-direction:column;" : ""}}
  .brand{font-weight:700;font-size:${isThermal ? 1.0 : 1.2}em;color:var(--header);line-height:1.2}
  .doc-title{font-weight:700;font-size:${isThermal ? 1.0 : 1.35}em;color:var(--header);letter-spacing:.01em}
  .meta{margin-top:2px}
  .doc-meta{${isThermal ? "text-align:left;width:100%;" : "text-align:right;"}}
  .block{border:${isThermal ? "0" : "1px solid var(--line)"};border-top:${isThermal ? "1px dashed #94a3b8" : "1px solid var(--line)"};padding:${isThermal ? "4px 0" : "8px"};margin:${isThermal ? "4px 0" : "8px 0"};${isThermal ? "" : "border-radius:6px;background:#fff;"}}
  .grid2{display:grid;grid-template-columns:${isThermal ? "1fr" : "1fr 1fr"};gap:8px}
  .label{font-size:.78em;color:var(--muted);text-transform:uppercase;letter-spacing:.03em}
  table.items{width:100%;max-width:100%;border-collapse:collapse;table-layout:fixed}
  .items th,.items td{padding:${isThermal ? "2px 0" : "6px 4px"};vertical-align:top}
  .items th{text-align:left;font-size:${isThermal ? ".72em" : ".76em"};color:var(--muted);text-transform:uppercase;border-bottom:1px solid var(--line);font-weight:700;white-space:${isThermal ? "normal" : "nowrap"}}
  .items td{border-bottom:${isThermal ? "1px dashed #e2e8f0" : "1px solid #f1f5f9"}}
  .num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
  .col-name{width:${isThermal ? "54%" : "auto"};overflow-wrap:anywhere;word-break:break-word;padding-right:${isThermal ? "1mm" : "6px"};}
  .col-total{width:${isThermal ? "46%" : "auto"};text-align:right;white-space:nowrap;font-weight:600;font-variant-numeric:tabular-nums;padding-left:0;letter-spacing:-0.2px;font-size:${isThermal ? "0.95em" : "1em"};}
  .col-unit{width:${isThermal ? "auto" : "10%"};white-space:nowrap}
  .col-qty{width:${isThermal ? "auto" : "8%"}}
  .col-price{width:${isThermal ? "auto" : "16%"}}
  .col-discount{width:${isThermal ? "auto" : "14%"}}
  .col-total-std{width:${isThermal ? "auto" : "16%"};font-weight:600}
  .name{font-weight:400;line-height:1.15;font-size:${isThermal ? "0.95em" : "1em"}}
  .line-meta{margin-top:1px;line-height:1.15;font-size:${isThermal ? "0.84em" : "0.86em"}}
  .line-desc{margin-top:1px}
  .totals{margin-top:${isThermal ? 4 : 8}px;margin-left:auto;width:100%;max-width:100%;}
  .totals-row{display:flex;justify-content:space-between;gap:8px;padding:2px 0;align-items:baseline}
  .totals-row > span:first-child{flex:1 1 auto;min-width:0;padding-right:4px}
  .totals-row > span:last-child,.totals-row > strong:last-child{flex:0 0 auto;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
  .totals-row.grand{font-weight:700;font-size:1.02em;border-top:1px solid var(--line);margin-top:3px;padding-top:4px}
  .footer{margin-top:${isThermal ? 6 : 14}px;padding-top:${isThermal ? 5 : 8}px;border-top:${isThermal ? "1px dashed #94a3b8" : "1px solid var(--line)"};text-align:center;color:var(--muted);font-size:.86em}
  .badge{display:inline-block;padding:2px 6px;border-radius:999px;background:#ecfdf5;color:#166534;font-size:.78em;font-weight:700}
  @media print {
    html,body{margin:0;}
    .no-print{display:none !important;}
    tr, .totals-row, .block { break-inside: avoid; }
  }
</style></head><body>
  <div class="top">
    <div>
      ${logo}
      <div class="brand">${esc(payload.seller.name || "Commerce")}</div>
      ${payload.seller.address ? `<div class="muted small">${esc(payload.seller.address)}</div>` : ""}
      ${payload.seller.phone ? `<div class="muted small">T?l: ${esc(payload.seller.phone)}</div>` : ""}
      ${payload.seller.email ? `<div class="muted small">${esc(payload.seller.email)}</div>` : ""}
      ${tax}
    </div>
    <div class="doc-meta">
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
      <div class="label">R?f?rence vente</div>
      <div>${esc(payload.meta.sale_reference || "-")}</div>
      <div style="margin-top:4px">${payload.meta.is_paid ? '<span class="badge">PAY?E</span>' : `<span class="muted small">Statut: ${esc(payload.totals.status || "")}</span>`}</div>
    </div>` : ""}
  </div>
  <table class="items"><thead>${headRow}</thead><tbody>${linesRows || `<tr><td colspan="${isThermal ? 2 : 6}" class="muted">Aucune ligne</td></tr>`}</tbody></table>
  <div class="totals">
    <div class="totals-row"><span>Total</span><strong>${money(payload.totals.total, currency)}</strong></div>
    <div class="totals-row"><span>Pay?</span><span>${money(payload.totals.paid, currency)}</span></div>
    <div class="totals-row grand"><span>Reste ? payer</span><span style="color:${payload.meta.is_paid ? "#166534" : "#b91c1c"}">${money(payload.totals.remaining, currency)}</span></div>
    ${payments ? `<div class="totals-row muted small"><span>Mode(s)</span><span>${esc(payments)}</span></div>` : ""}
  </div>
  ${r.footer_text ? `<div class="footer">${esc(r.footer_text)}</div>` : ""}
  ${isThermal ? `<div class="footer muted small">R?f: ${esc(payload.meta.sale_reference || "-")}</div>` : ""}
</body></html>`;
}


export type PrintResult =
  | { ok: true; method: "iframe" | "popup" | "qz-tray" }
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
    // Create iframe synchronously (caller should be in click handler).
    const iframe = document.createElement("iframe");
    iframe.setAttribute("aria-hidden", "true");
    iframe.setAttribute("title", "print-frame");
    // Keep it renderable (0x0 can produce blank prints in some browsers).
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
      finish({ ok: false, code: "PRINT_FAILED", message: "Le chargement du document d'impression a expir?." });
    }, 8000);

    try {
      document.body.appendChild(iframe);
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      const win = iframe.contentWindow;
      if (!doc || !win) {
        window.clearTimeout(failSafe);
        finish({ ok: false, code: "PRINT_FAILED", message: "Impossible de cr?er le document d'impression." });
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
          const msg = err instanceof Error ? err.message : "?chec du d?clenchement de l'impression.";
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
      finish({ ok: false, code: "INTERNAL_ERROR", message: err instanceof Error ? err.message : "Impossible de pr?parer le document d'impression." });
    }
  });
}

function openPrintPopup(html: string): PrintResult {
  // IMPORTANT: no "noopener,noreferrer" feature string here because some browsers return null
  // even when the popup opens (which falsely looks like a blocker). We null opener manually.
  const win = window.open("", "_blank", "width=980,height=820");
  if (!win) {
    return { ok: false, code: "POPUP_BLOCKED", message: "La fen?tre d'impression a ?t? bloqu?e par le navigateur. Autorisez les pop-ups pour ce site puis r?essayez." };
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
    // Fallback if load doesn't fire (some browsers with blob URL navigation).
    window.setTimeout(() => {
      try { win.focus(); win.print(); } catch { /* manual */ }
    }, 1200);
    return { ok: true, method: "popup" };
  } catch (err) {
    try { win.close(); } catch { /* ignore */ }
    return { ok: false, code: "INTERNAL_ERROR", message: err instanceof Error ? err.message : "Impossible d'ouvrir la fen?tre d'impression." };
  }
}

export async function printInvoiceInBrowser(payload: InvoicePrintPayload): Promise<PrintResult> {
  // IMPORTANT: open the window synchronously (before any await) to preserve user gesture.
  // The caller must not await anything before calling this.
  let win: Window | null = null;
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
      // Do not auto-close: some browsers cancel print if closed too early.
      return { ok: true, method: "popup" };
    } catch (err) {
      console.error("[PrintEngine] popup print failed:", err);
      try { win.close(); } catch { /* ignore */ }
      return { ok: false, code: "PRINT_FAILED", message: err instanceof Error ? err.message : "?chec de l'impression via fen?tre." };
    }
  }

  // Popup was actually blocked (win is null). Try iframe as fallback (no popup permission needed).
  try {
    const html = renderInvoiceHtml(payload);
    const iframeResult = await printWithIframe(html);
    if (iframeResult.ok) return iframeResult;
    // Both failed: report real popup block only now.
    return { ok: false, code: "POPUP_BLOCKED", message: "La fen?tre d'impression a ?t? bloqu?e par le navigateur. Autorisez les pop-ups pour ce site puis r?essayez, ou utilisez le bouton PDF." };
  } catch (err) {
    console.error("[PrintEngine] print failed:", err);
    return { ok: false, code: "INTERNAL_ERROR", message: err instanceof Error ? err.message : "Erreur interne lors de l'impression." };
  }
}

export function openInvoicePrintWindow(payload: InvoicePrintPayload): PrintResult {
  // Manual fallback: must be called directly from a user click handler (sync).
  try {
    const html = renderInvoiceHtml(payload);
    return openPrintPopup(html);
  } catch (err) {
    return { ok: false, code: "INTERNAL_ERROR", message: err instanceof Error ? err.message : "Erreur interne lors de l'ouverture de la fen?tre d'impression." };
  }
}
