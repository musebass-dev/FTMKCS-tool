import { handleAiStatus } from '../../server/apiCore.js';

export default function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    res.status(405).json({ code: 'METHOD_NOT_ALLOWED', message: 'Method Not Allowed' });
    return;
  }
  res.status(200).json(handleAiStatus());
}
