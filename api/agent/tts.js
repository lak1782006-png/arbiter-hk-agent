// API/AGENT/TTS.JS — Vercel Serverless Function for ARBITER Gemini Live-Style Voice TTS.
import { handleAgentTts } from '../../server/agentCore.mjs';

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const result = await handleAgentTts(body);
    res.status(200).json(result);
  } catch (err) {
    res.status(200).json({ ok: false, fallback: 'browser_speech', reason: err?.message ?? 'TTS error' });
  }
}
