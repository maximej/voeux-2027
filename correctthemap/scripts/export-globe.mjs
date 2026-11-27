// Export vectoriel du globe centré sur la France, en calques (Illustrator, Inkscape, Figma) :
//   node scripts/export-globe.mjs  →  exports/globe-france.svg
// Mêmes données, couleurs et pose que l'application (HOME dans src/app.js).
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { geoDistance, geoGraticule10, geoOrthographic, geoPath, geoRotation } from "d3-geo";
import { feature, mesh } from "topojson-client";
import { celestialStars } from "../src/sky.js";

const root = new URL("..", import.meta.url);
const SIZE = 1600;                 // côté du document, en px
const RADIUS = 560;                // rayon du globe
const HOME = [-2.5, -46.5, 0];     // la France au centre
const PAPER = "#f3efe5", LAND = "#4e88b7", INK = "#30394c";
const PIN = {
  ambassade: { height: 22, fill: "#383f52", stroke: "#f4feee", dot: "#f4feee" },
  consulat: { height: 16.5, fill: "#f4feee", stroke: "#383f52", dot: "#6c60a9" }
};

const world = JSON.parse(await readFile(new URL("assets/world-lowres.json", root)));
const postes = JSON.parse(await readFile(new URL("docs/assets/postes.json", root)));
const countries = feature(world, world.objects.countries).features;
const france = countries.find(c => c.properties.name === "France");

const c = SIZE / 2;
const projection = geoOrthographic().clipAngle(90).scale(RADIUS).translate([c, c]).rotate(HOME);
const path = geoPath(projection).digits(1);
const n = v => +v.toFixed(1);
const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const layer = (id, label, body, hidden = false) =>
  `  <g id="${id}" inkscape:groupmode="layer" inkscape:label="${label}"${hidden ? ' style="display:none"' : ""}>\n${body}\n  </g>`;

// Ciel : dégradé de l'application, étoiles de la sphère céleste vues sous la même rotation
const rotate = geoRotation(HOME), rad = Math.PI / 180, sky = Math.SQRT2 * c * 1.15;
const stars = [];
for (const star of celestialStars(420)) {
  const [l, p] = rotate(star.coordinates).map(a => a * rad);
  const facing = Math.cos(p) * Math.cos(l);
  if (facing <= 0) continue;
  const x = c + sky * Math.cos(p) * Math.sin(l), y = c - sky * Math.sin(p);
  if (x < 0 || y < 0 || x > SIZE || y > SIZE) continue;
  const alpha = Math.min(1, facing / .3), core = (.45 + 1.3 * star.m) * 1.1;
  stars.push(`    <circle cx="${n(x)}" cy="${n(y)}" r="${n(core * (2.5 + 3 * star.m))}" fill="url(#halo)" opacity="${n(alpha * (.35 + .65 * star.m))}"/>` +
    `<circle cx="${n(x)}" cy="${n(y)}" r="${n(core)}" fill="#fff" opacity="${n(alpha)}"/>`);
}

// Épingles : pointe sur le lieu, tête ronde ; seulement sur la face visible, rapetissées vers le bord
function pin(poste, style) {
  const center = [-HOME[0], -HOME[1]];
  const distance = geoDistance(poste.coordinates, center);
  if (distance > Math.PI / 2 - .02) return "";
  const k = Math.max(.35, Math.sqrt(Math.cos(distance)));
  const { height, fill, stroke, dot } = PIN[style];
  const h = height * k, r = h * .36, cy = -h + r;
  const [x, y] = projection(poste.coordinates).map(n);
  const d = `M0 0C${n(-r * .35)} ${n(-h * .3)} ${n(-r)} ${n(cy + r * .55)} ${n(-r)} ${n(cy)}A${n(r)} ${n(r)} 0 0 1 ${n(r)} ${n(cy)}C${n(r)} ${n(cy + r * .55)} ${n(r * .35)} ${n(-h * .3)} 0 0Z`;
  return `    <g transform="translate(${x} ${y})"><title>${esc(poste.name)} (${esc(poste.country)})</title>` +
    `<ellipse cy="0" rx="${n(5 * k)}" ry="${n(2 * k)}" fill="${INK}" opacity=".28"/>` +
    `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>` +
    `<circle cy="${n(cy)}" r="${n(r * .42)}" fill="${dot}"/></g>`;
}
const pins = style => postes.filter(p => (p.type === "consulat" ? "consulat" : "ambassade") === style)
  .map(p => pin(p, style)).filter(Boolean).join("\n");

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  <title>Correct the map : globe centré sur la France</title>
  <defs>
    <linearGradient id="ciel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c4384"/><stop offset=".45" stop-color="#172d66"/><stop offset="1" stop-color="#040d30"/></linearGradient>
    <radialGradient id="halo"><stop offset="0" stop-color="#fff"/><stop offset=".25" stop-color="#d6e2ff" stop-opacity=".55"/><stop offset="1" stop-color="#d6e2ff" stop-opacity="0"/></radialGradient>
    <radialGradient id="lueur" cx="${c}" cy="${c}" r="${RADIUS * 1.25}" gradientUnits="userSpaceOnUse"><stop offset=".76" stop-color="#f4feee" stop-opacity=".55"/><stop offset=".86" stop-color="#d58fc6" stop-opacity=".35"/><stop offset="1" stop-color="#6c60a9" stop-opacity="0"/></radialGradient>
  </defs>
${layer("ciel", "Ciel", `    <rect width="${SIZE}" height="${SIZE}" fill="url(#ciel)"/>`)}
${layer("etoiles", "Étoiles", stars.join("\n"))}
${layer("lueur", "Lueur (victoire)", `    <circle cx="${c}" cy="${c}" r="${RADIUS * 1.25}" fill="url(#lueur)"/>`, true)}
${layer("ocean", "Océan", `    <path d="${path({ type: "Sphere" })}" fill="${PAPER}"/>`)}
${layer("graticule", "Graticule 10°", `    <path d="${path(geoGraticule10())}" fill="none" stroke="${INK}" stroke-opacity=".22" stroke-width="1"/>`)}
${layer("terres", "Terres", `    <path d="${path(feature(world, world.objects.land))}" fill="${LAND}"/>`)}
${layer("france", "France (métropole et outre-mer)", `    <path d="${path(france)}" fill="${LAND}"/>`, true)}
${layer("frontieres", "Frontières (non affichées dans l'application)", `    <path d="${path(mesh(world, world.objects.countries, (a, b) => a !== b))}" fill="none" stroke="#f4feee" stroke-width=".8" stroke-opacity=".7"/>`, true)}
${layer("contour", "Contour du globe", `    <path d="${path({ type: "Sphere" })}" fill="none" stroke="${INK}" stroke-width="1.8"/>`)}
${layer("consulats", "Consulats", pins("consulat"))}
${layer("ambassades", "Ambassades", pins("ambassade"))}
</svg>
`;

await mkdir(new URL("exports/", root), { recursive: true });
await writeFile(new URL("exports/globe-france.svg", root), svg);
console.log(`exports/globe-france.svg : ${(svg.length / 1024).toFixed(0)} Ko, ${stars.length} étoiles`);
