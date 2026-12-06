import express from 'express';
import cors from 'cors';
import qrcode from 'qrcode-terminal';
import pkg from 'whatsapp-web.js';

const { Client, LocalAuth } = pkg;

const app = express();
app.use(cors());
app.use(express.json());

let isReady = false;
let latestQr = '';

const client = new Client({
  authStrategy: new LocalAuth({ dataPath: './auth_info' }),
  puppeteer: {
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  },
});

client.on('qr', (qr) => {
  latestQr = qr;
  console.log('\nScan this QR code at /qr or in logs:');
  qrcode.generate(qr, { small: true });
});

client.on('ready', () => {
  isReady = true;
  latestQr = '';
  console.log('WhatsApp SOS Backend connected and ready!');
});

client.on('disconnected', (reason) => {
  isReady = false;
  console.log('WhatsApp disconnected:', reason);
  client.initialize();
});

app.get('/health', (_req, res) => {
  res.json({ ok: true, whatsappConnected: isReady });
});

app.get('/qr', (_req, res) => {
  if (isReady) {
    return res.send('<h2>WhatsApp SOS Backend is already connected!</h2>');
  }
  if (!latestQr) {
    return res.send('<h2>Waiting for QR code... Refresh in 3 seconds.</h2><script>setTimeout(()=>location.reload(),3000)</script>');
  }
  const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(latestQr)}`;
  res.send(`<html><body style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;font-family:sans-serif;"><h2>Scan with WhatsApp (Linked Devices)</h2><img src="${qrImgUrl}" width="300" height="300" /><p>Auto-refreshes every 15s</p><script>setTimeout(()=>location.reload(),15000)</script></body></html>`);
});

app.post('/api/send-sos', async (req, res) => {
  try {
    const { phone, message } = req.body || {};
    if (!phone || !message) {
      return res.status(400).json({ error: 'phone and message are required' });
    }
    if (!isReady) {
      return res.status(503).json({ error: 'WhatsApp not connected yet' });
    }
    const digits = String(phone).replace(/\D/g, '');
    const normalized = digits.length === 10 ? `91${digits}` : digits;
    const chatId = `${normalized}@c.us`;
    await client.sendMessage(chatId, String(message));
    res.json({ ok: true, to: chatId });
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Failed to send WhatsApp message' });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Anvaya WhatsApp SOS Backend listening on port ${PORT}`);
  client.initialize();
});
