// Vercel serverless function: the page that WhatsApp, Facebook etc. read when a product link is shared.
// vercel.json sends only those preview robots here; people get the normal shop.
// Reads with the public (anon) key, so it can only see published products.

const SITE = 'https://www.minibloxrc.com';

const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

export default async function handler(req: any, res: any) {
  const id = String(req.query?.id || '');
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;

  let title = 'MinibloxRC — Small Things. Big Smiles.';
  let description = 'Mini building-block figures, collectible toys and gifts from Sri Lanka.';
  let image = `${SITE}/brand/favicon.png`;
  let price: number | null = null;
  let page = SITE;
  let found = false;

  if (url && key && /^[0-9a-f-]{36}$/i.test(id)) {
    page = `${SITE}/product/${id}`;
    try {
      const r = await fetch(`${url}/rest/v1/products?id=eq.${id}&status=eq.published&select=name,description,selling_price,discount_price,images:product_images(url,is_primary,sort_order)`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
      });
      const p = r.ok ? (await r.json())[0] : null;
      if (p) {
        found = true;
        price = Number(p.discount_price ?? p.selling_price);
        if (!(price > 0) || price > Number(p.selling_price)) price = Number(p.selling_price);
        const money = `Rs. ${price.toLocaleString('en-LK', { minimumFractionDigits: 2 })}`;
        title = `${p.name} — ${money}`;
        const text = String(p.description || '').replace(/\s+/g, ' ').trim();
        description = text ? text.slice(0, 180) : `${money} at MinibloxRC. Island-wide delivery.`;
        const imgs = [...(p.images || [])].sort((a: any, b: any) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order);
        if (imgs[0]?.url) image = new URL(imgs[0].url, SITE).href;
      }
    } catch { /* fall back to the general shop preview */ }
  }

  const tags: [string, string][] = [
    ['og:type', found ? 'product' : 'website'], ['og:site_name', 'MinibloxRC'], ['og:title', title],
    ['og:description', description], ['og:image', image], ['og:url', page],
    ...(price !== null ? [['product:price:amount', price.toFixed(2)], ['product:price:currency', 'LKR']] as [string, string][] : []),
  ];

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300');
  res.status(200).send(`<!doctype html>
<html lang="en"><head>
<meta charset="UTF-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="twitter:card" content="summary_large_image">
${tags.map(([k, v]) => `<meta property="${k}" content="${esc(v)}">`).join('\n')}
</head><body><p><a href="${esc(page)}">${esc(title)}</a></p></body></html>`);
}
