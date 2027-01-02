// ADAPTER.TS — Clean typed bridge between the final 9-screen Kho store and ARBITER AI Agent tools.
// Ensures agent previews never accidentally trigger Web Serial writes via kho.datTam().

import type { Kho } from '../nguon/kho.ts';

export interface LimitSnapshot {
  measured: boolean;
  mechanical: [number, number] | null; // k.hetCo when measured
  configured: [number, number] | null; // k.tam when measured
  effective: [number, number] | null;  // k.tamHM when measured
  mechanicalMaxDeg: number | null;
  effectiveMaxDeg: number | null;
}

export function readLimits(k: Kho): LimitSnapshot {
  if (!k.daDo) {
    return {
      measured: false,
      mechanical: null,
      configured: null,
      effective: null,
      mechanicalMaxDeg: null,
      effectiveMaxDeg: null,
    };
  }
  const mechanical = k.hetCo;
  const configured = k.tam;
  const effective = k.tamHM;
  return {
    measured: true,
    mechanical,
    configured,
    effective,
    mechanicalMaxDeg: Math.round(mechanical[1]),
    effectiveMaxDeg: Math.round(effective[1]),
  };
}

export function getDisplayHardLimitDeg(k: Kho, previewPinDeg?: number | null): number {
  if (typeof previewPinDeg === 'number' && Number.isFinite(previewPinDeg)) {
    return previewPinDeg;
  }
  return k.daDo ? Math.round(k.hetCo[1]) : 90;
}

export function getDisplaySoftStopDeg(k: Kho): number {
  return k.daDo ? Math.round(k.tamHM[1]) : Math.round(k.tam[1]);
}

export function isRecordingActive(k: Kho): boolean {
  return k.man === 'record' && (k.ghi.tt === 'chay' || k.ghi.tt === 'nghi');
}

export function isGsrReady(k: Kho): boolean {
  return k.sl.daCo >= 20 && Number.isFinite(k.sl.cuoi?.xs);
}
