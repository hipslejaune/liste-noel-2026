// Liste de Noël : état partagé (KV). Accès réservé aux personnes qui ont le lien secret (jeton dans l'adresse).
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store" } });
export async function onRequest({ request, env }) {
  const key = request.headers.get("x-key") || "";
  if (!/^[A-Za-z0-9]{16,64}$/.test(key)) return J({ error: "lien invalide" }, 401);
  if (!(await env.LISTE.get("tok:" + key))) return J({ error: "lien invalide" }, 401);
  const cur = JSON.parse((await env.LISTE.get("state:" + key)) || '{"rev":0,"data":null}');
  if (request.method === "GET") { cur.famille = (await env.LISTE.get("fmap:" + key)) || ""; return J(cur); }
  if (request.method === "PUT") {
    let body; try { body = await request.json(); } catch { return J({ error: "json" }, 400); }
    if (!body || typeof body.data !== "object") return J({ error: "data" }, 400);
    // Protection contre l'écrasement : un écran pas à jour (base différente) ne peut pas remplacer la liste.
    if (cur.data && body.base !== cur.rev) return J({ conflict: true, rev: cur.rev, data: cur.data }, 409);
    // Réservations faites par la famille entre-temps : on les garde si l'écran de l'éditeur n'était pas à jour.
    let merged = false;
    if (typeof body.base === "number" && body.base !== cur.rev && cur.data && cur.data.kids && body.data.kids) {
      const inc = {}; body.data.kids.forEach((k) => (k.items || []).forEach((it) => (inc[it.id] = it)));
      cur.data.kids.forEach((k) => (k.items || []).forEach((it) => {
        const x = inc[it.id];
        if (it.claimTok && x && !x.buyer && !x.claimTok) { x.buyer = it.buyer; x.claimTok = it.claimTok; merged = true; }
      }));
      if (merged) (cur.data.members || []).forEach((m) => { if (!(body.data.members || []).some((y) => y.id === m.id)) body.data.members.push(m); });
    }
    const txt = JSON.stringify({ rev: cur.rev + 1, data: body.data });
    if (txt.length > 900000) return J({ error: "trop gros" }, 413);
    await env.LISTE.put("state:" + key, txt);
    return J(merged ? { rev: cur.rev + 1, data: body.data } : { rev: cur.rev + 1 });
  }
  return J({ error: "méthode" }, 405);
}
