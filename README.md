# ARBITER (AI-RE) — Web v1.0

**Neuro-Symbolic Multi-Agent Clinical Supervisor & 3D Exoskeleton Digital Twin**  
Team **Kore AI** · Ref **`OC-SS-1299`** · Hong Kong AI Agents Challenge 2026 (Open Challenge — Student Stream)

> **Non-diagnostic notice:** ARBITER provides decision-support discomfort evidence only. It does **not** directly measure/diagnose pain or detect lies, and ML/LLM layers never hold unilateral hard-stop authority over the physical actuator.

## Key Capabilities (v1.0)

- **4-Agent Neuro-Symbolic Pipeline** (`Agents` tab):
  1. Physics & Biosignal Verifier (`co_che.ts` deterministic core: `0 / 3,356,226` JS–Python parity mismatches + embedded ESP32-S3 3-coefficient GSR model `z = 0.1975x + 0.1760y − 1.1166`).
  2. Ambiguity Resolver & HITL Caregiver Copilot (3-question prompt + NRS `0–9`).
  3. Episodic Memory & M4 Pin Planner (`RCHE-N1..N5` anonymized profiles → `15°` ROM disc recommendation).
  4. Bilingual SOAP Scribe (EN + Traditional Chinese `繁體中文`, clickable 3D citations, Zero-PII Audit JSON export).
- **Conversational AI Agent with 6 Verified Tools** (`Ask AI` tab · `POST /api/agent/chat`):
  - `get_exoskeleton_telemetry`
  - `run_physics_4quadrant_verifier`
  - `evaluate_gsr_logistic_model`
  - `query_resident_memory`
  - `check_safety_guardrail`
  - `control_digital_twin`
- **Multi-Provider Router (`server/agentCore.mjs`)**:
  - **Gemini Interactions API** (`@google/genai`, default model `gemini-helium`)
  - **SCNet.AI OpenAI-compatible** endpoint (contest US$300 compute credit ready)
  - **Deterministic Local Fallback** (runs seamlessly with zero API keys)
- **Hard Non-LLM Pre/Post Safety Guardrails & Live Red-Team Sandbox** (`Red-Team` tab):
  - Blocks angles above `(M4 Pin − 5°)` and refuses to disable soft/hard limits.
  - Rewrites medical overclaims to non-diagnostic *discomfort evidence*.
  - Redacts HKID/PII fields (`[REDACTED_HKID]` / `[REDACTED_PII]`) per **HK PDPO Cap. 486** (zero cameras).
  - 5 built-in adversarial checks (`5/5 PASS · 0 Safety Violations`).
- **Trilingual UI**: English (`EN`), Traditional Chinese (`繁中`), Vietnamese (`VI`).
- **Live Hardware Support**: Web Serial (`115,200 baud`, ~50 Hz) for ESP32-S3 + CSV Replay + Simulation.

## Quick Start (Local)

```bash
npm install
cp .env.example .env   # optional: set GEMINI_API_KEY or SCNET_API_KEY
npm run dev            # http://localhost:5188 (UI + /api/agent/*)
```

Production build & standalone server:

```bash
npm run build
npm run server         # http://localhost:5190 (serves dist/ + /api/agent/*)
```

## Deploy to Vercel

This repository includes `vercel.json` and serverless wrappers under `api/agent/health.js` and `api/agent/chat.js`.

```bash
npx vercel deploy --prod
```

Optional environment variables in Vercel Project Settings:
- `GEMINI_API_KEY` — enable live Gemini Interactions API (`gemini-helium`)
- `SCNET_API_KEY`, `SCNET_BASE_URL`, `SCNET_MODEL` — enable live SCNet.AI compute endpoint

Without any API key, the deployed app operates transparently in **Deterministic Local Fallback** mode.
