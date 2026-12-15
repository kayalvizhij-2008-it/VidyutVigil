/** IEC 60076-7 / IEEE C57.91 thermal proxies — mirrors backend/app/ml/physics_thermal.py. */

export function hotSpotTemp(loadFactorK: number, ambientC: number): number {
  const k = Math.max(0, Math.min(2, loadFactorK));
  return ambientC + 23 * Math.pow(k, 0.9) + 23 * Math.pow(k, 0.8);
}

export function agingAcceleration(thetaHC: number): number {
  return Math.pow(2, (thetaHC - 98) / 6);
}

export function thermalStressIndex(loadFactorK: number, ambientC: number): number {
  const v = agingAcceleration(hotSpotTemp(loadFactorK, ambientC));
  const idx = 100 * (Math.log2(Math.max(v, 1e-6)) / Math.log2(64));
  return Math.max(0, Math.min(100, idx));
}

export function healthFromStress(stress0to100: number, baseRiskPct: number): number {
  return Math.max(0, Math.min(100, Math.round(100 - baseRiskPct * 0.6 - stress0to100 * 0.4)));
}
