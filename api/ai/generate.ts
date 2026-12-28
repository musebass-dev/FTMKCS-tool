import { handleAiGenerate } from '../../server/apiCore.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ code: 'METHOD_NOT_ALLOWED', message: 'Method Not Allowed' });
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      res.status(400).json({ code: 'INVALID_JSON', message: '無效的 JSON 請求內容。' });
      return;
    }
  }

  const result = await handleAiGenerate(body);
  res.status(result.status).json(result.payload);
}
