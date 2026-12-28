import { handleProductsSync } from '../../server/apiCore.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    res.status(405).json({ code: 'METHOD_NOT_ALLOWED', message: 'Method Not Allowed' });
    return;
  }

  const result = await handleProductsSync();
  res.status(result.status).json(result.payload);
}
