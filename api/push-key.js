// GET /api/push-key — chave pública VAPID (o navegador precisa dela para se inscrever).
import { route, fail } from './_lib/http.js';
export default route(['GET', 'POST'], async (req, res) => {
  if (!process.env.VAPID_PUBLIC) throw fail(503, 'push não configurado');
  res.json({ key: process.env.VAPID_PUBLIC });
});
