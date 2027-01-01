import { handleAgentChat } from '../../server/agentCore.mjs';

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  try {
    let payload = req.body;
    if (typeof payload === 'string') {
      payload = payload.trim() ? JSON.parse(payload) : {};
    } else if (!payload || typeof payload !== 'object') {
      payload = {};
    }
    const result = await handleAgentChat(payload);
    res.status(200).json(result);
  } catch (err) {
    res.status(400).json({ error: err?.message ?? 'Invalid request' });
  }
}
