// Liste de Noël : état partagé (KV). Accès réservé aux personnes qui ont le lien secret (jeton dans l'adresse).
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store" } });
export async function onRequest({ request, env }) {
  const key = request.headers.get("x-key") || "";
  if (!/^[A-Za-z0-9]{16,64}$/.test(key)) return J({ error: "lien invalide" }, 401);
  if (!(await env.LISTE.get("tok:" + key))) return J({ error: "lien invalide" }, 401);
  const cur = JSON.parse((await env.LISTE.get("state:" + key)) || '{"rev":0,"data":null}');
  if (request.method === "GET") return J(cur);
  if (request.method === "PUT") {
    let body; try { body = await request.json(); } catch { return J({ error: "json" }, 400); }
    if (!body || typeof body.data !== "object") return J({ error: "data" }, 400);
    const txt = JSON.stringify({ rev: cur.rev + 1, data: body.data });
    if (txt.length > 900000) return J({ error: "trop gros" }, 413);
    await env.LISTE.put("state:" + key, txt);
    return J({ rev: cur.rev + 1 });
  }
  return J({ error: "méthode" }, 405);
}
