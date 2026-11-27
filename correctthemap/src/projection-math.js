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

/**
 * Inverse of planarRaw(t): screen coordinates of the flat map (raw, before scale) back to
 * [lambda, phi] in radians, or null outside the map. y only depends on the latitude and is
 * monotonic, so the latitude is found by bisection; x is then proportional to the longitude.
 */
export function planarInvert(t) {
  const raw = planarRaw(t);
  return (x, y) => {
    let low = -Math.PI / 2, high = Math.PI / 2;
    if (y < raw(0, low)[1] || y > raw(0, high)[1]) return null;
    for (let i = 0; i < 50; i++) {
      const middle = (low + high) / 2;
      if (raw(0, middle)[1] < y) low = middle; else high = middle;
    }
    const phi = (low + high) / 2;
    const lambda = x / raw(1, phi)[0];
    return Math.abs(lambda) <= Math.PI ? [lambda, phi] : null;
  };
}

/*
 * Globe tracé sans d3 à chaque image : d3 projette chaque point avec de la trigonométrie (atan2, asin),
 * rééchantillonne les tracés et découpe les polygones à l'horizon avec des tests d'inclusion en haute
 * précision. Ici les points sont convertis une fois en coordonnées cartésiennes ; à chaque image, une
 * matrice de rotation (9 multiplications par point) donne directement la projection orthographique.
 */
const RADIANS = Math.PI / 180;

/** [[longitude, latitude], …] en degrés → Float64Array [x, y, z, …] sur la sphère unité. */
export function toCartesian(coordinates) {
  const xyz = new Float64Array(coordinates.length * 3);
  coordinates.forEach(([lon, lat], k) => {
    const lambda = lon * RADIANS, phi = lat * RADIANS, c = Math.cos(phi);
    xyz[3 * k] = c * Math.cos(lambda);
    xyz[3 * k + 1] = c * Math.sin(lambda);
    xyz[3 * k + 2] = Math.sin(phi);
  });
  return xyz;
}

/**
 * Pose du globe, identique à d3.geoOrthographic().rotate(rotate).scale(scale).translate(translate) :
 * X > 0 sur la face visible ; le point s'affiche en (tx + scale·Y, ty − scale·Z).
 */
export function globeFrame(rotate, scale, [tx, ty]) {
  const [l, p, g] = rotate.map(angle => angle * RADIANS);
  const cl = Math.cos(l), sl = Math.sin(l), cp = Math.cos(p), sp = Math.sin(p), cg = Math.cos(g), sg = Math.sin(g);
  return {
    scale, tx, ty,
    m: [
      cl * cp, -sl * cp, -sp,
      cg * sl - sg * cl * sp, cg * cl + sg * sl * sp, -sg * cp,
      cg * cl * sp + sg * sl, sg * cl - cg * sl * sp, cg * cp
    ]
  };
}

/** Point [longitude, latitude] → [x, y] à l'écran, ou null sur la face cachée. */
export function globePoint(frame, lon, lat) {
  const [x, y, z] = toCartesian([[lon, lat]]);
  const m = frame.m;
  if (m[0] * x + m[1] * y + m[2] * z <= 0) return null;
  return [frame.tx + frame.scale * (m[3] * x + m[4] * y + m[5] * z), frame.ty - frame.scale * (m[6] * x + m[7] * y + m[8] * z)];
}

let scratch = new Float64Array(0);

/**
 * Ajoute au tracé courant les anneaux (terres) vus sur le globe, à remplir en « evenodd ».
 * Sur la face cachée, le contour suit l'horizon (le bord du globe) : chaque point caché y est ramené
 * dans sa direction, et deux points cachés successifs sont reliés par l'arc le plus court ; au passage
 * de l'horizon, le point exact est inséré. Un anneau qui entoure le point opposé au centre de la vue
 * (l'Afrique vue du Pacifique) tourne alors à l'envers autour du centre : son tracé délimite la
 * partie cachée, et le cercle de l'horizon ajouté par-dessus retourne le remplissage. Les anneaux
 * entièrement cachés sont ignorés.
 */
export function traceGlobeRings(context, rings, frame) {
  const { m, scale, tx, ty } = frame;
  const limbAngle = (u, v) => Math.atan2(-v, u);
  const arc = (from, to) => {
    const delta = ((to - from) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
    context.arc(tx, ty, scale, from, from + delta, delta < 0);
  };
  for (const { xyz, hole } of rings) {
    const count = xyz.length / 3;
    if (scratch.length < count * 3) scratch = new Float64Array(count * 3);
    let front = false, winding = 0, previousU = 0, previousV = 0;
    for (let k = 0; k < count; k++) {
      const x = xyz[3 * k], y = xyz[3 * k + 1], z = xyz[3 * k + 2];
      const depth = m[0] * x + m[1] * y + m[2] * z;
      let u = m[3] * x + m[4] * y + m[5] * z, v = m[6] * x + m[7] * y + m[8] * z;
      scratch[3 * k] = u;
      scratch[3 * k + 1] = v;
      scratch[3 * k + 2] = depth;
      if (depth > 0) front = true;
      else {
        const norm = Math.hypot(u, v) || 1;
        u /= norm;
        v /= norm;
      }
      // Nombre de tours autour du centre de la vue (rayon horizontal vers la droite)
      if (k > 0) {
        const cross = previousU * v - previousV * u;
        if (previousV <= 0 && v > 0 && cross > 0) winding++;
        else if (previousV > 0 && v <= 0 && cross < 0) winding--;
      }
      previousU = u;
      previousV = v;
    }
    if (!front) continue;
    for (let k = 0; k < count; k++) {
      const u = scratch[3 * k], v = scratch[3 * k + 1], depth = scratch[3 * k + 2];
      if (k === 0) {
        if (depth > 0) context.moveTo(tx + scale * u, ty - scale * v);
        else {
          const angle = limbAngle(u, v);
          context.moveTo(tx + scale * Math.cos(angle), ty + scale * Math.sin(angle));
        }
        continue;
      }
      const pu = scratch[3 * k - 3], pv = scratch[3 * k - 2], pDepth = scratch[3 * k - 1];
      if (pDepth > 0 && depth > 0) context.lineTo(tx + scale * u, ty - scale * v);
      else if (pDepth <= 0 && depth <= 0) arc(limbAngle(pu, pv), limbAngle(u, v));
      else {
        const t = pDepth / (pDepth - depth);
        const crossing = limbAngle(pu + (u - pu) * t, pv + (v - pv) * t);
        if (pDepth > 0) {
          context.lineTo(tx + scale * Math.cos(crossing), ty + scale * Math.sin(crossing));
          arc(crossing, limbAngle(u, v));
        } else {
          arc(limbAngle(pu, pv), crossing);
          context.lineTo(tx + scale * u, ty - scale * v);
        }
      }
    }
    context.closePath();
    // Les anneaux extérieurs tournent dans le sens horaire (convention de d3) : -1 vus de face
    if (!hole && winding > 0) {
      context.moveTo(tx + scale, ty);
      context.arc(tx, ty, scale, 0, 2 * Math.PI);
      context.closePath();
    }
  }
}

/** Ajoute au tracé courant les lignes (graticule) de la face visible, coupées à l'horizon. */
export function traceGlobeLines(context, lines, frame) {
  const { m, scale, tx, ty } = frame;
  for (const xyz of lines) {
    let drawing = false, previousX = 0, previousU = 0, previousV = 0;
    for (let k = 0; k < xyz.length; k += 3) {
      const x = xyz[k], y = xyz[k + 1], z = xyz[k + 2];
      const depth = m[0] * x + m[1] * y + m[2] * z;
      const u = m[3] * x + m[4] * y + m[5] * z, v = m[6] * x + m[7] * y + m[8] * z;
      if (k > 0 && (depth > 0) !== (previousX > 0)) {
        // Le segment passe l'horizon : on s'arrête (ou on repart) sur le bord du globe
        const t = previousX / (previousX - depth);
        let hu = previousU + (u - previousU) * t, hv = previousV + (v - previousV) * t;
        const norm = Math.hypot(hu, hv) || 1;
        hu /= norm;
        hv /= norm;
        if (drawing) context.lineTo(tx + scale * hu, ty - scale * hv);
        else context.moveTo(tx + scale * hu, ty - scale * hv);
        drawing = !drawing;
      }
      if (depth > 0) {
        if (drawing) context.lineTo(tx + scale * u, ty - scale * v);
        else {
          context.moveTo(tx + scale * u, ty - scale * v);
          drawing = true;
        }
      } else drawing = false;
      previousX = depth;
      previousU = u;
      previousV = v;
    }
  }
}
