// Trouve l'image d'une page produit (og:image, etc.). Le navigateur se rabat sur Bing Images si rien n'est trouvé.
const J = (o) => new Response(JSON.stringify(o), { headers: { "content-type": "application/json", "cache-control": "public, max-age=3600" } });
const decode = (s) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
export async function onRequestGet({ request }) {
  const raw = new URL(request.url).searchParams.get("url") || "";
  let u; try { u = new URL(raw); } catch { return J({}); }
  if (!/^https?:$/.test(u.protocol)) return J({});
  const out = {};
  if (/(^|\.)amazon\.[a-z.]+$/.test(u.hostname)) {
    const m = u.pathname.match(/\/(?:dp|gp\/product|d)\/([A-Z0-9]{10})/);
    if (m) out.img = `https://m.media-amazon.com/images/P/${m[1]}.01._SCLZZZZZZZ_.jpg`;
  }
  try {
    const r = await fetch(u.toString(), { redirect: "follow", headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36", "accept-language": "fr-FR,fr;q=0.9", accept: "text/html" } });
    const html = (await r.text()).slice(0, 400000);
    const metas = {};
    for (const t of html.match(/<meta\b[^>]*>/gi) || []) {
      const k = (t.match(/(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i) || [])[1];
      const c = (t.match(/content\s*=\s*["']([^"']*)["']/i) || [])[1];
      if (k && c && !metas[k.toLowerCase()]) metas[k.toLowerCase()] = decode(c);
    }
    let img = metas["og:image"] || metas["og:image:url"] || metas["twitter:image"] || metas["image"];
    if (!img) {
      const ld = html.match(/"image"\s*:\s*(?:\[\s*)?"([^"]+)"/);
      if (ld) img = ld[1].replace(/\\\//g, "/");
    }
    if (img && !out.img && r.ok) { try { out.img = new URL(img, r.url).toString(); } catch {} }
    let pr = metas["product:price:amount"] || metas["og:price:amount"] || metas["price"] || metas["twitter:data1"];
    let cur = metas["product:price:currency"] || metas["og:price:currency"] || metas["pricecurrency"];
    if (!pr) { const m = html.match(/"price"\s*:\s*"?(\d+(?:[.,]\d{1,2})?)"?/); if (m) pr = m[1]; const c = html.match(/"priceCurrency"\s*:\s*"([A-Z]{3})"/); if (c && !cur) cur = c[1]; }
    const pn = pr ? parseFloat(String(pr).replace(/[^\d.,]/g, "").replace(",", ".")) : NaN;
    if (r.ok && isFinite(pn) && pn > 0 && pn < 100000 && (!cur || cur.toUpperCase() === "EUR")) out.price = pn;
    const title = metas["og:title"] || (html.match(/<title[^>]*>([^<]{2,200})/i) || [])[1];
    const t = title ? decode(title).trim().slice(0, 120) : "";
    if (r.ok && t && !/just a moment|access denied|attention required|captcha|robot|forbidden|403|404|not found|are you human|cloudflare/i.test(t)) out.title = t;

  } catch {}
  return J(out);
}
