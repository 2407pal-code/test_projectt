// Server-side Lead event for Meta Conversions API (Vercel function).
// The access token is read from an environment variable. Never paste it here.
const crypto = require('crypto');

const PIXEL_ID = process.env.META_PIXEL_ID || '2352409155618677';
const hash = v => crypto.createHash('sha256').update(v).digest('hex');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const token = process.env.META_CAPI_TOKEN;
  if (!token) return res.status(500).json({ error: 'META_CAPI_TOKEN is not set' });

  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const user = {
      client_user_agent: req.headers['user-agent'],
      client_ip_address: String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || undefined,
      fbp: b.fbp || undefined,
      fbc: b.fbc || undefined
    };
    const email = String(b.email || '').trim().toLowerCase();
    if (email) user.em = [hash(email)];
    let phone = String(b.phone || '').replace(/\D/g, '').replace(/^0+/, '');
    if (phone.length === 10) phone = '91' + phone; // Indian numbers
    if (phone) user.ph = [hash(phone)];
    const first = String(b.name || '').trim().toLowerCase().split(/\s+/)[0];
    if (first) user.fn = [hash(first)];

    const payload = {
      data: [{
        event_name: 'Lead',
        event_time: Math.floor(Date.now() / 1000),
        event_id: b.event_id, // same ID as the browser event, so it counts once
        event_source_url: b.event_source_url,
        action_source: 'website',
        user_data: user
      }]
    };
    if (process.env.META_TEST_CODE) payload.test_event_code = process.env.META_TEST_CODE;

    const r = await fetch(`https://graph.facebook.com/v26.0/${PIXEL_ID}/events?access_token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const out = await r.json();
    if (!r.ok) console.error('Meta CAPI error', out.error && out.error.message);
    return res.status(r.ok ? 200 : 502).json({ ok: r.ok });
  } catch (err) {
    console.error('CAPI failed', err.message);
    return res.status(500).json({ ok: false });
  }
};
