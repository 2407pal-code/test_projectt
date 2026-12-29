// Cloudflare Pages Function: POST /api/capi
// Settings needed (Variables and Secrets): META_PIXEL_ID, META_CAPI_TOKEN
// Optional while testing: META_TEST_CODE

async function sha256(value) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return new Response('Forbidden', { status: 403 });
  if (!env.META_PIXEL_ID || !env.META_CAPI_TOKEN) return new Response('Missing settings', { status: 500 });

  let body;
  try { body = await request.json(); } catch { return new Response('Bad request', { status: 400 }); }
  if (!body || !body.event_id) return new Response('Bad request', { status: 400 });

  const user_data = {
    client_ip_address: request.headers.get('CF-Connecting-IP') || undefined,
    client_user_agent: request.headers.get('User-Agent') || undefined,
    fbp: body.fbp || undefined,
    fbc: body.fbc || undefined
  };

  const clean = v => String(v || '').trim().toLowerCase();
  const email = clean(body.email);
  if (email) user_data.em = [await sha256(email)];

  let phone = String(body.phone || '').replace(/\D/g, '').replace(/^0+/, '');
  if (phone.length === 10) phone = '91' + phone; // assumes an Indian number
  if (phone) user_data.ph = [await sha256(phone)];

  const [first, ...rest] = clean(body.name).split(/\s+/);
  if (first) user_data.fn = [await sha256(first)];
  if (rest.length) user_data.ln = [await sha256(rest[rest.length - 1])];

  const payload = {
    data: [{
      event_name: 'Lead',
      event_time: Math.floor(Date.now() / 1000),
      event_id: String(body.event_id),
      action_source: 'website',
      event_source_url: body.event_source_url,
      user_data
    }]
  };
  if (env.META_TEST_CODE) payload.test_event_code = env.META_TEST_CODE;

  const res = await fetch(
    `https://graph.facebook.com/v24.0/${env.META_PIXEL_ID}/events?access_token=${encodeURIComponent(env.META_CAPI_TOKEN)}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }
  );
  if (!res.ok) console.log('Meta CAPI error', res.status, await res.text());
  return new Response(null, { status: res.ok ? 204 : 502 });
}
