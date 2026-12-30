// Manda la secuencia de avisos de Tokin a cada celular suscripto.
// Corre en GitHub Actions cada 5 minutos (y a mano con "Run workflow").
const webpush = require('web-push');
const { DB, DB_SECRET, VAPID_PUBLIC, VAPID_PRIVATE, MODE = 'cron', TEST_STEP = 'a2', LOOP_MIN = '0' } = process.env;
const BASE = 'https://gastonromano1998.github.io/tokin-app/';
const HOME = 'https://tokintienda.com.ar/store/home';
const MIN = 60 * 1000;

const STEPS = [
  { k: 'a2', at: 10 * MIN, title: '🔁 Repetí tu último pedido en un toque', body: 'Entrá, tocá Repetir pedido y listo.', art: 't2', image: BASE + 'img/push-repetir.jpg' },
  { k: 'a3', at: 90 * MIN, title: '🔥 Ofertas de la semana', body: 'Jugos en polvo Arcor con 12% OFF por display.', url: HOME, image: BASE + 'img/push-jugos.jpg' },
  { k: 'a4', at: 180 * MIN, title: '🍦 Helados Águila: cómo exhibirlos', body: 'Canasto superior y frentes en bloque para vender más.', art: 'e5', image: BASE + 'img/push-helados.jpg' },
  { k: 'a6', at: 300 * MIN, title: '🌿 Top Line: ordená tu exhibidor', body: 'Por línea de lanzamiento, así tus clientes encuentran rápido lo nuevo.', art: 'e6', image: BASE + 'img/push-topline.jpg' },
  { k: 'a7', at: 390 * MIN, title: '🧀 Mac & Cheese: cómo exhibirlo', body: '+4 frentes, en el punto caliente y al lado de pastas y arroces.', art: 'e7', image: BASE + 'img/push-maccheese.jpg' },
  { k: 'a5', at: 480 * MIN, title: '🎟️ Tenés un cupón esperándote', body: 'Usalo en tu próximo pedido en Tokin.', url: HOME, image: BASE + 'img/push-cupon.jpg' },
];

if (!DB_SECRET || !VAPID_PRIVATE) { console.log('Faltan las claves: todavía no se configuró el envío.'); process.exit(0); }
webpush.setVapidDetails(BASE, VAPID_PUBLIC, VAPID_PRIVATE);
const api = (path, opt = {}) => fetch(`${DB}/${path}.json?auth=${DB_SECRET}`, opt).then(r => r.json());

async function tick() {
  const subs = (await api('subs').catch(() => null)) || {};
  if (subs.error) { console.log('Firebase: ' + subs.error); return; }
  const now = Date.now();
  let sent = 0;
  for (const [id, s] of Object.entries(subs)) {
    if (!s || !s.sub) continue;
    const done = s.sent || {};
    let step;
    if (MODE === 'test') step = STEPS.find(x => x.k === TEST_STEP) || STEPS[0];
    else {
      // El último aviso que ya le tocaba y todavía no recibió (si se atrasó, no le manda varios juntos)
      const due = STEPS.filter(x => now - s.t0 >= x.at && !done[x.k]);
      if (!due.length) continue;
      step = due[due.length - 1];
    }
    const { k, at, ...msg } = step;
    try {
      await webpush.sendNotification(s.sub, JSON.stringify({ ...msg, tag: 'tokin-' + k }), { TTL: 3600 });
      sent++;
      if (MODE !== 'test') {
        const mark = {};
        STEPS.filter(x => x.at <= at).forEach(x => { mark[x.k] = true; });
        await api(`subs/${id}/sent`, { method: 'PATCH', body: JSON.stringify(mark) });
      }
      console.log(`✓ ${k} → ${id}`);
    } catch (e) {
      console.log(`✗ ${k} → ${id}: ${e.statusCode || e.message}`);
      if (e.statusCode === 404 || e.statusCode === 410) await api(`subs/${id}`, { method: 'DELETE' });
    }
  }
  console.log(`${new Date().toISOString()} · Avisos enviados: ${sent} · Celulares suscriptos: ${Object.keys(subs).length}`);
}

// Modo continuo: revisa cada minuto durante LOOP_MIN minutos (así los horarios se cumplen al minuto)
(async () => {
  const end = Date.now() + (+LOOP_MIN) * MIN;
  do {
    try { await tick(); } catch (e) { console.log('Error: ' + e.message); }
    if (MODE === 'test' || Date.now() >= end) break;
    await new Promise(r => setTimeout(r, MIN));
  } while (Date.now() < end);
})();
