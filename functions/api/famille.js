// Lien « Famille » : voit seulement les jouets des enfants sans acheteur, et peut en réserver un (prénom) ou annuler sa réservation.
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(12))).map((b) => b.toString(16).padStart(2, "0")).join("");
const pub = (it) => ({ id: it.id, desc: it.desc, img: it.img || "", price: it.price || "", link: /^https?:\/\/\S+$/i.test(it.link || "") ? it.link : "" });
const libre = (it) => it.desc && it.desc.trim() && !it.buyer && !it.bought;
export async function onRequest({ request, env }) {
  const ft = request.headers.get("x-key") || "";
  if (!/^[A-Za-z0-9]{16,64}$/.test(ft)) return J({ error: "lien invalide" }, 401);
  const main = await env.LISTE.get("ftok:" + ft);
  if (!main) return J({ error: "lien invalide" }, 401);
  const raw = await env.LISTE.get("state:" + main);
  const st = raw ? JSON.parse(raw) : { rev: 0, data: null };
  const d = st.data;
  if (!d) return J({ error: "vide" }, 404);
  if (request.method === "GET") {
    const claims = (request.headers.get("x-claims") || "").split(",").filter(Boolean).slice(0, 200);
    const nom = (id) => (d.members.find((m) => m.id === id) || {}).name || "";
    const kids = d.kids.map((k) => ({ id: k.id, name: k.name, items: k.items.filter(libre).map(pub) }));
    const mine = [];
    d.kids.forEach((k) => k.items.forEach((it) => { if (it.claimTok && claims.includes(it.claimTok)) mine.push(Object.assign({ kid: k.name, by: nom(it.buyer), bought: !!it.bought, tok: it.claimTok }, pub(it))); }));
    return J({ rev: st.rev, kids, mine });
  }
  if (request.method !== "POST") return J({ error: "méthode" }, 405);
  let b; try { b = await request.json(); } catch { return J({ error: "json" }, 400); }
  let item = null; d.kids.forEach((k) => k.items.forEach((it) => { if (it.id === b.itemId) item = it; }));
  if (!item) return J({ error: "introuvable" }, 404);
  if (b.action === "claim") {
    if (item.buyer) return J({ error: "déjà pris" }, 409);
    const nm = String(b.name || "").replace(/\s+/g, " ").trim().slice(0, 40);
    if (nm.length < 2) return J({ error: "prénom" }, 400);
    let m = d.members.find((x) => (x.name || "").trim().toLowerCase() === nm.toLowerCase());
    if (!m) { m = { id: rnd().slice(0, 8), name: nm, desc: "", img: "", imgFor: "", viaFamille: true }; d.members.push(m); }
    const tok = rnd();
    item.buyer = m.id; item.claimTok = tok;
    await env.LISTE.put("state:" + main, JSON.stringify({ rev: st.rev + 1, data: d }));
    return J({ ok: true, tok });
  }
  if (b.action === "cancel") {
    if (!item.claimTok || item.claimTok !== b.claimTok) return J({ error: "refusé" }, 403);
    const bid = item.buyer; item.buyer = ""; delete item.claimTok;
    const used = d.kids.some((k) => k.items.some((it) => it.buyer === bid));
    const m = d.members.find((x) => x.id === bid);
    if (m && m.viaFamille && !used && !m.desc && !m.price) d.members = d.members.filter((x) => x.id !== bid);
    await env.LISTE.put("state:" + main, JSON.stringify({ rev: st.rev + 1, data: d }));
    return J({ ok: true });
  }
  return J({ error: "action" }, 400);
}
