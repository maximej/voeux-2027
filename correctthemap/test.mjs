import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { globeFrame, globePoint, planarInvert, planarRaw } from "./src/projection-math.js";
import { geoDistance, geoOrthographic } from "d3-geo";

test("le site expose les deux interactions principales", async () => {
  const html = await readFile(new URL("./src/index.html", import.meta.url), "utf8");
  assert.match(html, /id="morph"/);
  assert.match(html, /id="wrap"/);
  assert.match(html, /Eckert IV/);
  assert.match(html, />Mercator</);
  assert.doesNotMatch(html, /aria-hidden="true">M</);
});

test("le rendu ne dessine aucune frontiere interieure", async () => {
  const source = await readFile(new URL("./src/app.js", import.meta.url), "utf8");
  assert.doesNotMatch(source, /\bmesh\b|\bborders\b/);
  assert.match(source, /startInertia/);
  assert.match(source, /flatOutline = 1 - smoothstep\(0, \.22, wrapT\)/);
  assert.match(source, /shapeT = easeCubicInOut\(smoothstep\(0, \.55, wrapT\)\)/);
  assert.match(source, /poseT = easeCubicInOut\(smoothstep\(0, 1, wrapT\)\)/);
  assert.match(source, /globeReveal = smoothstep\(\.55, \.70, wrapT\)/);
  assert.match(source, /globeOutline = globeReveal/);
  assert.match(source, /drawLayer\(flatContext, currentProjection\(\), 1, flatOutline, flatPaper\)/);
  assert.match(source, /flatPaper = 1 - smoothstep\(\.04, \.3, wrapT\)/);
  assert.match(source, /drawGlobe\(globeContext, globeView, globeOutline\)/);
  assert.match(source, /geoOrthographic\(\)/);
  assert.doesNotMatch(source, /currentProjection\(true\)/);
  assert.doesNotMatch(source, /context\.clip\(\)/);
  assert.match(source, /planarHeight = 2 \* Math\.PI/);
  assert.doesNotMatch(source, /fillStyle = "#f3efe5"/);
  assert.doesNotMatch(source, /Math\.max\(-75/);
  assert.doesNotMatch(source, /revealT/);
});

test("la transition Mercator-Eckert reste finie et monotone jusqu'aux poles", () => {
  for (const t of [0,.1,.25,.5,.75,.9,1]) {
    const raw=planarRaw(t);
    let previous=-Infinity;
    for (let latitude=-90; latitude<=90; latitude+=1) {
      const point=raw(0,latitude*Math.PI/180);
      assert.ok(point.every(Number.isFinite));
      assert.ok(point[1]>=previous, `repli vertical à t=${t}, latitude=${latitude}`);
      previous=point[1];
    }
  }
});

test("les postes publiés sont des ambassades ouvertes et des consulats, sans données superflues", async () => {
  const { readPostes } = await import("./scripts/postes.mjs");
  const postes = await readPostes(new URL("./", import.meta.url));
  assert.ok(postes.length > 200);
  for (const poste of postes) {
    assert.deepEqual(Object.keys(poste).sort(), ["coordinates", "country", "link", "name", "type"]);
    assert.match(poste.link, /^https?:\/\/[^\s]+$/, poste.name);
    assert.ok(["ambassade", "consulat", "ambassade+consulat"].includes(poste.type));
    const [lon, lat] = poste.coordinates;
    assert.ok(Math.abs(lon) <= 180 && Math.abs(lat) <= 90, poste.name);
  }
  // Ambassades fermées et représentations permanentes exclues
  const names = postes.map(p => p.name);
  for (const name of ["Kaboul", "Damas", "Sanaa", "Niamey", "Strasbourg"]) assert.ok(!names.includes(name), name);
  assert.ok(names.includes("Washington") || names.includes("Pékin"));
  // Sites internet de dataSource/postes.json ; le lien générique de l'annuaire seulement en dernier recours
  const { GENERIC_LINK } = await import("./scripts/reseau.mjs");
  assert.ok(postes.filter(p => p.link === GENERIC_LINK).length < 10);
  assert.match(postes.find(p => p.name === "Dublin").link, /^https:\/\/ie\.diplomatie\.gouv\.fr\//);
});

test("la carte plane se retrouve du point touché au lieu", () => {
  for (const t of [0, .4, 1]) {
    const raw = planarRaw(t), invert = planarInvert(t);
    for (const [lon, lat] of [[2.35, 48.86], [149.13, -35.28], [-157.4, 1.87], [-21.94, 64.15]]) {
      const [x, y] = raw(lon * Math.PI / 180, lat * Math.PI / 180);
      const [lambda, phi] = invert(x, y);
      assert.ok(Math.abs(lambda * 180 / Math.PI - lon) < 1e-6 && Math.abs(phi * 180 / Math.PI - lat) < 1e-6, `${lon},${lat} à t=${t}`);
    }
    assert.equal(invert(4 * Math.PI, 0), null);
  }
});

test("le globe tracé sans d3 place chaque point comme geoOrthographic", () => {
  for (const rotate of [[0, 0, 0], [-2.5, -46.5, 0], [160, 30, -12], [17, -80, 40]]) {
    const d3 = geoOrthographic().clipAngle(90).rotate(rotate).scale(300).translate([400, 300]);
    const frame = globeFrame(rotate, 300, [400, 300]);
    for (let lon = -180; lon < 180; lon += 15) for (let lat = -85; lat <= 85; lat += 10) {
      const ours = globePoint(frame, lon, lat), theirs = d3([lon, lat]);
      // Face visible : à moins de 90° du centre de la vue
      const distance = geoDistance([lon, lat], [-rotate[0], -rotate[1]]);
      if (Math.abs(distance - Math.PI / 2) < 1e-9) continue;   // pile sur l'horizon
      const visible = distance < Math.PI / 2;
      assert.equal(Boolean(ours), visible, `${lon},${lat} visible rotate=${rotate}`);
      if (!ours) continue;
      assert.ok(Math.hypot(ours[0] - theirs[0], ours[1] - theirs[1]) < 1e-6, `${lon},${lat} rotate=${rotate}`);
    }
  }
});
