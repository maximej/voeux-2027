import { geoMercatorRaw } from "d3-geo";
import { geoEckert4Raw } from "d3-geo-projection";

const MAX_MERCATOR_LATITUDE = 85.05112878 * Math.PI / 180;

export const safeMercatorRaw = (lambda, phi) =>
  geoMercatorRaw(lambda, Math.max(-MAX_MERCATOR_LATITUDE,
    Math.min(MAX_MERCATOR_LATITUDE, phi)));

export function interpolateRaw(a, b, t) {
  const clamped = Math.max(0, Math.min(1, t));
  // At either end, only one projection is needed
  if (clamped === 0) return a;
  if (clamped === 1) return b;
  return (lambda, phi) => {
    const p0 = a(lambda, phi), p1 = b(lambda, phi);
    return [p0[0] + (p1[0] - p0[0]) * clamped,
            p0[1] + (p1[1] - p0[1]) * clamped];
  };
}

/**
 * Eckert IV from a table: d3 solves an equation by Newton's method for every point and every frame.
 * x is proportional to the longitude, so a table of eckert4Raw(1, phi) over the latitudes, read by
 * linear interpolation, gives the same map (error far below a pixel) for a fraction of the cost.
 */
const ECKERT_STEPS = 8192;
const ECKERT_TABLE = new Float64Array(2 * (ECKERT_STEPS + 1));
for (let i = 0; i <= ECKERT_STEPS; i++) {
  const [x, y] = geoEckert4Raw(1, -Math.PI / 2 + Math.PI * i / ECKERT_STEPS);
  ECKERT_TABLE[2 * i] = x;
  ECKERT_TABLE[2 * i + 1] = y;
}

export function eckert4Raw(lambda, phi) {
  const position = Math.max(0, Math.min(ECKERT_STEPS, (phi + Math.PI / 2) / Math.PI * ECKERT_STEPS));
  const i = Math.min(ECKERT_STEPS - 1, Math.floor(position)), f = position - i;
  const x = ECKERT_TABLE[2 * i] + (ECKERT_TABLE[2 * i + 2] - ECKERT_TABLE[2 * i]) * f;
  const y = ECKERT_TABLE[2 * i + 1] + (ECKERT_TABLE[2 * i + 3] - ECKERT_TABLE[2 * i + 1]) * f;
  return [lambda * x, y];
}

export function planarRaw(t) {
  return interpolateRaw(safeMercatorRaw, eckert4Raw, t);
}
