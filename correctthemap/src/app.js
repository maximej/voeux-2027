import { geoContains, geoDistance, geoGraticule10, geoOrthographic, geoOrthographicRaw, geoPath, geoProjection, geoRotation } from "d3-geo";
import { easeBackOut, easeCubicInOut, easeCubicOut } from "d3-ease";
import { feature } from "topojson-client";
import { globeFrame, interpolateRaw, planarInvert, planarRaw, toCartesian, traceGlobeLines, traceGlobeRings } from "./projection-math.js";
import { celestialStars, STAR_LEVELS, starSprites } from "./sky.js";

const canvas = document.querySelector("#map");
const stage = document.querySelector("#stageShell");
const slider = document.querySelector("#morph");
const value = document.querySelector("#morphValue");
const wrapButton = document.querySelector("#wrap");
const postesButton = document.querySelector("#postes");
const legend = document.querySelector("#legend");
const explainButton = document.querySelector("#explain");
const explainPop = document.querySelector("#explainPop");
const quote = document.querySelector("#quote");
const wonBanner = document.querySelector("#won");
const label = document.querySelector("#posteLabel");
const header = document.querySelector(".greeting");
const controls = document.querySelector(".controls");
const fader = document.querySelector("#fader");
const greetingText = document.querySelector(".greeting-text");
const dock = document.querySelector(".dock");     // commandes et question, en bas
const context = canvas.getContext("2d");
const flatBuffer = document.createElement("canvas");
const globeBuffer = document.createElement("canvas");
const flatContext = flatBuffer.getContext("2d");
const globeContext = globeBuffer.getContext("2d");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const PAPER = "#f3efe5";
// Graticule subdivisée tous les 2,5° (comme les parallèles de d3) : d3 ne donne que 3 points par méridien,
// qu'il courbe lui-même au tracé ; le globe et la carte plane, tracés point par point, en ont besoin
// pour rester courbes (écart à la vraie courbe < 0,1 px)
const densify = line => line.flatMap(([lon, lat], k) => {
  if (!k) return [[lon, lat]];
  const [lon0, lat0] = line[k - 1];
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(lon - lon0), Math.abs(lat - lat0)) / 2.5 - 1e-9));
  return Array.from({ length: steps }, (_, i) => [lon0 + (lon - lon0) * (i + 1) / steps, lat0 + (lat - lat0) * (i + 1) / steps]);
});
const GRATICULE = (({ type, coordinates }) => ({ type, coordinates: coordinates.map(densify) }))(geoGraticule10());
const GRATICULE_XYZ = GRATICULE.coordinates.map(toCartesian);
let landRings = [];                       // anneaux des terres en coordonnées cartésiennes, pour le globe
let flatRings = [];                       // en [λ, φ, …] radians, pour la carte plane : terres d'un seul tenant
let landAcross;                           // terres qui traversent l'antiméridien, laissées à d3
const inRadians = coordinates => Float64Array.from(coordinates.flat(), angle => angle * Math.PI / 180);
const GRATICULE_RADIANS = GRATICULE.coordinates.map(inRadians);
// Contour de la carte plane : bord ouest du sud au nord, bord est du nord au sud
const FLAT_OUTLINE = inRadians([
  ...Array.from({ length: 181 }, (_, i) => [-180, i - 90]),
  ...Array.from({ length: 181 }, (_, i) => [180, 90 - i])
]);
const popIn = easeBackOut.overshoot(2.2);
// Lueur bleutée autour de la carte : dessinée dans le canvas plutôt qu'en filtre CSS, qui floutait
// tout l'écran à chaque image
const GLOW = "rgba(200,214,255,.16)";
const GLOW_BLUR = 28;
const PRECISION = .5;                     // écart maximal toléré entre le tracé et la courbe vraie (px)

// Sphère céleste en fond : même centre et même rotation que le globe, plus large que l'écran
const CELESTIAL = 1.15;                   // rayon de la sphère céleste / demi-diagonale de l'écran
const STARS = celestialStars(420);
const skyCanvas = document.querySelector("#sky");
const skyContext = skyCanvas.getContext("2d");
let starSprite = [];

// Jeu : une question tirée au hasard, affichée dès le début. On gagne en touchant la carte ou le globe
// à moins de ZONE_KM d'un des lieux de la réponse ; ailleurs, le toucher ne fait rien de plus.
// Lieux : [longitude, latitude] en degrés.
const ZONE_KM = 500;
const QUESTIONS = [
  {
    question: "Quelle région du monde accueillera la Coupe du monde de rugby 2027 ?",
    places: { Canberra: [149.13, -35.28] },
    // Toute l'Australie : les terres (île-continent et Tasmanie) qui contiennent ces points
    lands: { Australie: [134, -25], Tasmanie: [146.6, -42] }
  },
  {
    question: "Dans quelle région du monde se déroulera la CAN 2027 ?",
    places: { Nairobi: [36.82, -1.29], Mombasa: [39.67, -4.04], Kisumu: [34.76, -0.09], Kampala: [32.58, 0.35],
      Gulu: [32.3, 2.78], Dodoma: [35.74, -6.16], "Dar es Salaam": [39.28, -6.79], Arusha: [36.68, -3.37],
      Mwanza: [32.9, -2.52], Mbeya: [33.46, -8.9] }
  },
  {
    question: "Quelles régions du monde seront au cœur des enjeux de coopération autour de l'Arctique en 2027 ?",
    // Europe du Nord et Amérique du Nord
    places: { Reykjavik: [-21.94, 64.15], Oslo: [10.75, 59.91], Bergen: [5.32, 60.39], Trondheim: [10.4, 63.43],
      Tromsø: [18.96, 69.65], Stockholm: [18.07, 59.33], Luleå: [22.15, 65.58], Helsinki: [24.94, 60.17],
      Rovaniemi: [25.73, 66.5], Copenhague: [12.57, 55.68], Tórshavn: [-6.77, 62.01], Nuuk: [-51.72, 64.18],
      Ilulissat: [-51.1, 69.22], Qaanaaq: [-69.23, 77.47], Tasiilaq: [-37.64, 65.61], Ittoqqortoormiit: [-21.97, 70.49],
      Iqaluit: [-68.52, 63.75], "Rankin Inlet": [-92.09, 62.81], "Cambridge Bay": [-105.06, 69.12],
      Resolute: [-94.83, 74.7], Yellowknife: [-114.37, 62.45], Inuvik: [-133.72, 68.36], Whitehorse: [-135.06, 60.72],
      Anchorage: [-149.9, 61.22], Fairbanks: [-147.72, 64.84], Utqiaġvik: [-156.79, 71.29], Nome: [-165.41, 64.5],
      Churchill: [-94.17, 58.77], Kuujjuaq: [-68.4, 58.1], Ottawa: [-75.7, 45.42], Québec: [-71.21, 46.81],
      Washington: [-77.04, 38.91], Edmonton: [-113.49, 53.55] }
  },
  {
    question: "Quelle région du monde est particulièrement concernée par la montée du niveau de la mer ?",
    // Tous les océans et mers comptent, ainsi que les îles et archipels du Pacifique
    sea: true,
    places: { Suva: [178.44, -18.14], "Port-Vila": [168.32, -17.73], Nouméa: [166.45, -22.27], Honiara: [159.95, -9.43],
      "Port Moresby": [147.18, -9.44], Funafuti: [179.19, -8.52], Tarawa: [173.0, 1.33], Kiritimati: [-157.4, 1.87],
      Majuro: [171.38, 7.09], Palikir: [158.16, 6.92], Yaren: [166.92, -0.55], Koror: [134.48, 7.34],
      Hagåtña: [144.75, 13.47], Apia: [-171.76, -13.83], "Mata-Utu": [-176.17, -13.28], "Nuku'alofa": [-175.2, -21.14],
      Alofi: [-169.92, -19.06], Avarua: [-159.78, -21.21], Papeete: [-149.57, -17.53], Taiohae: [-140.1, -8.91],
      Rikitea: [-134.97, -23.12], Adamstown: [-130.1, -25.07], Honolulu: [-157.86, 21.31], Fakaofo: [-171.25, -9.38] }
  },
  {
    question: "Quelle région du monde concentre de nombreux enjeux liés à la lutte contre la désertification ?",
    // Le Sahel, de l'Atlantique à la mer Rouge
    places: { Dakar: [-17.45, 14.69], "Saint-Louis": [-16.49, 16.03], Nouakchott: [-15.98, 18.08], Kiffa: [-11.4, 16.62],
      Kayes: [-11.44, 14.45], Bamako: [-8.0, 12.65], Mopti: [-4.2, 14.49], Tombouctou: [-3.0, 16.77],
      Ouagadougou: [-1.52, 12.37], Gao: [0.04, 16.27], Niamey: [2.11, 13.51], Tahoua: [5.27, 14.89],
      Agadez: [7.99, 16.97], Zinder: [8.99, 13.8], Diffa: [12.61, 13.32], "N'Djamena": [15.04, 12.13],
      "Abéché": [20.83, 13.83], "El Fasher": [25.35, 13.63], "El Obeid": [30.22, 13.18], Khartoum: [32.53, 15.5],
      Kassala: [36.4, 15.45], Asmara: [38.93, 15.32] }
  }
];
const quiz = QUESTIONS[Math.floor(Math.random() * QUESTIONS.length)];
const ZONE = ZONE_KM / 6371;              // rayon de la zone, en radians sur la Terre
const PAUSE_SPIN = 4000;                  // après une prise en main, le globe gagné reprend sa rotation (ms)
let freedAt = Infinity;                   // la main revient au joueur 3 s après la victoire
let touchedAt = -Infinity;
const SPIN = .006;                        // rotation du globe gagné (degrés par ms)
const IDLE_SPIN = SPIN * .3;              // rotation lente du globe avant la victoire
const IDLE_PAUSE = 2000;                  // lâché, le globe reprend sa rotation lente après ce délai (ms)
let won = false;

// Épingles des postes (ambassades et consulats), dessinées en pixels écran quelle que soit l'échelle
const PIN = {
  ambassade: { height: 14, fill: "#383f52", stroke: "#f4feee", dot: "#f4feee" },
  consulat: { height: 10.5, fill: "#f4feee", stroke: "#383f52", dot: "#6c60a9" }
};
const PIN_SWEEP = .55;      // part de l'animation pendant laquelle les départs s'échelonnent d'ouest en est
const PIN_DURATION = 1400;  // durée de l'apparition (ms)
const BOUNCE = 900;         // rebond d'échelle des épingles déjà affichées à la victoire (ms), échelonné d'ouest en est
let bounceStart = -Infinity;

let land;
let flatT = 0;
let wrapT = 0;
let globe = false;
let transitionStep;
// Pose du globe à chaque enroulement : la France au centre
const HOME = [-2.5, -46.5, 0];
let rotation = [...HOME];
let zoom = 1;
let dragging = false;
let lastPointer;
let lastPointerTime = 0;
let angularVelocity = [0, 0];
let postes = [];
let showPostes = false;
let pinsT = 0;
let pinsStep;
let selected = null;                     // poste dont le nom est affiché (un seul à la fois)
const pinHits = { flat: [], globe: [] }; // épingles dessinées à la dernière image, pour le clic
let tapStart;
// Carte déjà dessinée dans chaque tampon : on ne la recalcule que si la vue change (pas pour les épingles)
const drawn = { flat: "" };
let pixelRatio = 1;
let viewWidth = 1, viewHeight = 1;        // taille de la scène en pixels CSS, mise à jour au redimensionnement
let band = null;                         // bande libre entre le titre et les commandes

/** La carte plane se centre entre le titre, en haut, et les commandes suivies de la question, en bas. */
function measureBand() {
  const rect = stage.getBoundingClientRect();
  band = {
    top: header.getBoundingClientRect().bottom + Math.min(46, rect.height * .05) - rect.top,
    bottom: dock.getBoundingClientRect().top - rect.top - 12
  };
  // Le curseur géant occupe la bande libre, sur la largeur de la carte en Eckert IV
  fader.style.top = `${band.top}px`;
  fader.style.height = `${band.bottom - band.top}px`;
  fader.style.width = `${FADER_WIDTH * 100}%`;
}
const FADER_WIDTH = .86;                  // largeur du curseur géant / largeur de la scène
const FLAT_FILL = .86;                    // hauteur de la carte plane / bande libre (le curseur géant dépasse)
let faderState = "";

function resize() {
  if (!explainPop.hidden) showExplanation(true);
  // Les commandes font toujours 90 % de la largeur du titre
  stage.style.setProperty("--title-w", `${greetingText.getBoundingClientRect().width}px`);
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const rect = stage.getBoundingClientRect();
  viewWidth = rect.width;
  viewHeight = rect.height;
  measureBand();
  canvas.width = Math.round(rect.width * ratio);
  canvas.height = Math.round(rect.height * ratio);
  drawn.flat = "";
  pixelRatio = ratio;
  flatBuffer.width = globeBuffer.width = 1; // remis à la taille de l'écran au prochain dessin
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  const skyRatio = Math.min(ratio, 1.5);
  skyCanvas.width = Math.round(rect.width * skyRatio);
  skyCanvas.height = Math.round(rect.height * skyRatio);
  skyContext.setTransform(skyRatio, 0, 0, skyRatio, 0, 0);
  starSprite = starSprites(skyRatio, .7);
  // Dégradé du ciel peint une fois : son centre suit celui de la carte, entre le centre de la carte
  // plane et celui de l'écran ; on le peint avec cette marge, puis on le recopie décalé
  skyShift = Math.ceil(Math.abs(rect.height / 2 - flatCenterY(rect.height)));
  skyBackground.width = skyCanvas.width;
  skyBackground.height = Math.round((rect.height + 2 * skyShift) * skyRatio);
  const background = skyBackground.getContext("2d");
  background.setTransform(skyRatio, 0, 0, skyRatio, 0, 0);
  const radius = Math.hypot(rect.width, rect.height) / 2 * CELESTIAL;
  const fill = background.createRadialGradient(rect.width / 2, rect.height / 2 + skyShift, 0, rect.width / 2, rect.height / 2 + skyShift, radius);
  fill.addColorStop(0, "#2c4384");
  fill.addColorStop(.45, "#172d66");
  fill.addColorStop(1, "#040d30");
  background.fillStyle = fill;
  background.fillRect(0, 0, rect.width, rect.height + 2 * skyShift);
  skyKey = "";
  draw();
}

function smoothstep(edge0, edge1, value) {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Hauteur du centre de la carte plane : au milieu de la bande libre, sinon un peu au-dessus du centre. */
function flatCenterY(height) {
  return band ? (band.top + band.bottom) / 2 : height / 2 - Math.min(28, height * .035);
}

const GLOBE_SIZE = .35;                   // rayon du globe / plus petit côté de l'écran (il passe derrière le titre)
function projectionLayout() {
  const width = viewWidth;
  const height = viewHeight;
  const planarWidth = 2 * Math.PI + (5.306001713 - 2 * Math.PI) * flatT;
  const planarHeight = 2 * Math.PI + (2.652999475 - 2 * Math.PI) * flatT;
  const flatHeight = band ? Math.min(height * .70, (band.bottom - band.top) * FLAT_FILL) : height * .70;
  const flatY = flatCenterY(height);
  const planeScale = Math.min(width * .86 / planarWidth, flatHeight / planarHeight);
  const globeScale = Math.min(width, height) * GLOBE_SIZE * zoom;
  const poseT = easeCubicInOut(smoothstep(0, 1, wrapT));
  return {
    scale: planeScale + (globeScale - planeScale) * poseT,
    translate: [width / 2, flatY],          // le globe reste à la hauteur de la carte : aucun décalage vertical
    rotate: rotation.map(component => component * poseT)
  };
}

function currentProjection() {
  // Complete the surface curvature early. From 55% onward, this raw geometry
  // exactly matches the clipped frontal globe while its pose keeps moving.
  const shapeT = easeCubicInOut(smoothstep(0, .55, wrapT));
  const raw = interpolateRaw(planarRaw(flatT), geoOrthographicRaw, shapeT);
  const projection = geoProjection(raw).precision(PRECISION);
  const layout = projectionLayout();

  projection
    .scale(layout.scale)
    .translate(layout.translate)
    .rotate(layout.rotate);

  return projection;
}

function globeProjection() {
  const layout = projectionLayout();
  return geoOrthographic()
    .precision(PRECISION)
    .clipAngle(90)
    .scale(layout.scale)
    .translate(layout.translate)
    .rotate(layout.rotate);
}

/**
 * Carte plane au repos (sans rotation) : les terres et la graticule (échantillonnée tous les 2,5°)
 * sont projetées point par point par la projection brute, sans le découpage et le rééchantillonnage
 * de d3. Seules les quelques terres qui traversent l'antiméridien (Russie, Fidji, Antarctique) passent
 * encore par d3, qui les coupe au bord de la carte. Même interface que geoPath.
 */
function flatPath(target, projection) {
  const raw = planarRaw(flatT);
  const { scale, translate: [tx, ty] } = projectionLayout();
  const trace = (points, close) => {
    for (let k = 0; k < points.length; k += 2) {
      const [x, y] = raw(points[k], points[k + 1]);
      if (k) target.lineTo(tx + scale * x, ty - scale * y);
      else target.moveTo(tx + scale * x, ty - scale * y);
    }
    if (close) target.closePath();
  };
  return object => {
    if (object === land) {
      for (const ring of flatRings) trace(ring, true);
      geoPath(projection, target)(landAcross);
    }
    else if (object === GRATICULE) for (const line of GRATICULE_RADIANS) trace(line, false);
    else trace(FLAT_OUTLINE, true);
  };
}

function drawLayer(target, projection, alpha, outlineAlpha, paperAlpha = 1) {
  if (alpha <= 0) return;
  const path = target === flatContext && wrapT === 0 ? flatPath(target, projection) : geoPath(projection, target);
  target.save();
  target.globalAlpha = alpha;

  // Beige paper inside the map's outline only: the starry sky shows around it.
  // The outline of the interpolated projection folds while the map wraps, so
  // the flat map's paper fades out first and the globe's fades in with it.
  if (paperAlpha > 0) {
    target.globalAlpha = alpha * paperAlpha;
    target.beginPath();
    path({ type: "Sphere" });
    target.fillStyle = PAPER;
    // Lueur autour de la carte plane, peinte avec elle dans son tampon (seulement quand la vue change)
    if (target === flatContext) {
      target.shadowColor = GLOW;
      target.shadowBlur = GLOW_BLUR * pixelRatio;
    }
    target.fill();
    target.shadowColor = "transparent";
    target.shadowBlur = 0;
    target.globalAlpha = alpha;
  }

  target.beginPath();
  path(GRATICULE);
  target.strokeStyle = "rgba(48,57,76,.22)";
  target.lineWidth = .7;
  target.stroke();

  target.beginPath();
  path(land);
  target.fillStyle = "#4e88b7";
  target.fill();

  target.globalAlpha = outlineAlpha;
  target.beginPath();
  path({ type: "Sphere" });
  target.strokeStyle = "#30394c";
  target.lineWidth = 1.25;
  target.stroke();
  target.restore();
}

function currentGlobeFrame() {
  const { scale, translate, rotate } = projectionLayout();
  return globeFrame(rotate, scale, translate);
}

/**
 * Globe : mêmes couches que drawLayer (papier, graticule, terres, contour), tracées par la matrice de
 * rotation de globeFrame plutôt que par d3, qui découpe et rééchantillonne tout à chaque image.
 */
function drawGlobe(target, frame, outlineAlpha) {
  const { scale, tx, ty } = frame;
  target.save();
  target.beginPath();
  target.arc(tx, ty, scale, 0, 2 * Math.PI);
  target.fillStyle = PAPER;
  target.fill();

  target.beginPath();
  traceGlobeLines(target, GRATICULE_XYZ, frame);
  target.strokeStyle = "rgba(48,57,76,.22)";
  target.lineWidth = .7;
  target.stroke();

  target.beginPath();
  traceGlobeRings(target, landRings, frame);
  target.fillStyle = "#4e88b7";
  target.fill("evenodd");

  target.globalAlpha = outlineAlpha;
  target.beginPath();
  target.arc(tx, ty, scale, 0, 2 * Math.PI);
  target.strokeStyle = "#30394c";
  target.lineWidth = 1.25;
  target.stroke();
  target.restore();
}

/** Épingle en goutte : pointe sur le lieu, tête ronde au-dessus. */
function pinPath(target, height) {
  const r = height * .36, cy = -height + r;
  target.beginPath();
  target.moveTo(0, 0);
  target.bezierCurveTo(-r * .35, -height * .3, -r, cy + r * .55, -r, cy);
  target.arc(0, cy, r, Math.PI, 0);
  target.bezierCurveTo(r, cy + r * .55, r * .35, -height * .3, 0, 0);
  target.closePath();
  return { r, cy };
}

// Chaque type d'épingle est dessiné une seule fois dans une petite image, puis recopié
// (drawImage) : beaucoup plus rapide que de tracer 257 formes à chaque image.
const SPRITE_RES = 4; // pixels par pixel CSS : net jusqu'au rebond et sur écran Retina
const sprites = {};
function pinSprite(style) {
  if (sprites[style]) return sprites[style];
  const { height, fill, stroke, dot } = PIN[style];
  const width = height * .8 + 2, full = height + 2;
  const sprite = document.createElement("canvas");
  sprite.width = Math.ceil(width * SPRITE_RES);
  sprite.height = Math.ceil(full * SPRITE_RES);
  const g = sprite.getContext("2d");
  g.scale(SPRITE_RES, SPRITE_RES);
  g.translate(width / 2, height + 1);
  const { r, cy } = pinPath(g, height);
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = 1.1;
  g.strokeStyle = stroke;
  g.stroke();
  g.beginPath();
  g.arc(0, cy, r * .42, 0, 2 * Math.PI);
  g.fillStyle = dot;
  g.fill();
  // Ancre de la pointe dans l'image, en pixels CSS
  return sprites[style] = { image: sprite, width, height: full, anchorX: width / 2, anchorY: height + 1 };
}

const shadowSprite = (() => {
  const sprite = document.createElement("canvas");
  sprite.width = 8 * SPRITE_RES;
  sprite.height = 3 * SPRITE_RES;
  const g = sprite.getContext("2d");
  g.scale(SPRITE_RES, SPRITE_RES);
  g.beginPath();
  g.ellipse(4, 1.5, 3.2, 1.3, 0, 0, 2 * Math.PI);
  g.fillStyle = "rgba(48,57,76,.28)";
  g.fill();
  return sprite;
})();

/** Épingles sur la carte plane (projection d3) ou sur le globe (frame de globeFrame, face visible seulement). */
function drawPins(target, projection, frontOnly) {
  const hits = pinHits[frontOnly ? "globe" : "flat"] = [];
  if (pinsT <= 0 || !postes.length) return;
  const m = frontOnly && projection.m;
  const now = performance.now();
  // Épingles plus petites sur petit écran (téléphone), où la carte l'est aussi
  const size = Math.max(.6, Math.min(1, Math.min(viewWidth, viewHeight) / 700));
  target.save();
  for (const poste of postes) {
    // Apparition échelonnée d'ouest en est ; à la disparition, le même balayage en sens inverse
    const local = Math.max(0, Math.min(1, (pinsT - poste.delay * PIN_SWEEP) / (1 - PIN_SWEEP)));
    if (local <= 0) continue;
    let foreshorten = 1, x, y;
    if (frontOnly) {
      const [px, py, pz] = poste.xyz;
      const depth = m[0] * px + m[1] * py + m[2] * pz;   // cosinus de la distance au centre de la vue
      if (depth < .02) continue;
      // Vers le bord du globe, l'épingle rapetisse comme la surface qu'elle marque
      foreshorten = Math.max(.35, Math.sqrt(depth));
      x = projection.tx + projection.scale * (m[3] * px + m[4] * py + m[5] * pz);
      y = projection.ty - projection.scale * (m[6] * px + m[7] * py + m[8] * pz);
    } else {
      const point = projection(poste.coordinates);
      if (!point || !point.every(Number.isFinite)) continue;
      [x, y] = point;
    }
    const sprite = pinSprite(poste.style);
    let grow = popIn(local) * foreshorten * size;
    const fall = (1 - easeCubicInOut(local)) * 16 * size;
    if (poste === selected) grow *= 1.3;
    const bounce = (now - bounceStart - poste.delay * BOUNCE * .6) / BOUNCE;
    if (bounce > 0 && bounce < 1) grow *= 1 + .55 * Math.sin(bounce * Math.PI * 2.5) * (1 - bounce) ** 2;

    target.globalAlpha = Math.min(1, local * 2.5);
    const shadow = foreshorten * size;
    target.drawImage(shadowSprite, x - 4 * shadow, y - 1.5 * shadow, 8 * shadow, 3 * shadow);
    if (grow > 0) target.drawImage(sprite.image,
      x - sprite.anchorX * grow, y - fall - sprite.anchorY * grow,
      sprite.width * grow, sprite.height * grow);
    hits.push({ poste, x, tip: y - fall, height: sprite.height * grow });
  }
  target.restore();
}

/** Épingles visibles à l'écran : celles du globe dès qu'il domine l'image, sinon celles de la carte plane. */
function visibleHits() {
  return smoothstep(.55, .70, wrapT) >= .5 ? pinHits.globe : pinHits.flat;
}

const TYPE_LABEL = {
  "ambassade": "Ambassade",
  "consulat": "Consulat général",
  "ambassade+consulat": "Ambassade et consulat général"
};

function selectPoste(poste) {
  selected = poste;
  if (poste) {
    // Le lien vers le site du poste n'apparaît qu'après la victoire
    const linkText = label.querySelector(".label-link");
    linkText.hidden = !won;
    if (won) label.href = poste.link;
    else label.removeAttribute("href");
    // Les postes sans site dans reseau_mae.xlsx renvoient à l'annuaire de France Diplomatie
    linkText.textContent =
      poste.link.includes("/annuaire-et-contacts") ? "annuaire France Diplomatie ↗" : "site du poste ↗";
    label.querySelector(".label-name").textContent = poste.name;
    label.querySelector(".label-meta").textContent =
      `${TYPE_LABEL[poste.type]}${poste.country && poste.country !== poste.name ? ` · ${poste.country}` : ""}`;
  }
  requestDraw();
}

/** Place l'étiquette au-dessus de l'épingle choisie ; la masque si l'épingle n'est pas visible (face cachée du globe). */
function placeLabel() {
  const hit = selected && pinsT >= 1 && visibleHits().find(h => h.poste === selected);
  label.hidden = !hit;
  if (!hit) return;
  const margin = 12, half = label.offsetWidth / 2;
  const x = Math.max(margin + half, Math.min(viewWidth - margin - half, hit.x));
  label.style.transform = `translate(${x}px, ${hit.tip - hit.height - 8}px) translate(-50%, -100%)`;
  label.style.setProperty("--arrow", `${hit.x - x}px`);
}

/** Épingle sous le pointeur : la plus proche de la tête, avec une marge plus large au doigt. */
function pinAt(clientX, clientY, pointerType) {
  const rect = canvas.getBoundingClientRect();
  const px = clientX - rect.left, py = clientY - rect.top;
  const reach = pointerType === "touch" ? 22 : 12;
  let best = null, bestDistance = Infinity;
  for (const hit of visibleHits()) {
    const distance = Math.hypot(px - hit.x, py - (hit.tip - hit.height * .6));
    if (distance < Math.max(reach, hit.height * .6) && distance < bestDistance) {
      best = hit.poste;
      bestDistance = distance;
    }
  }
  return best;
}

function animatePins(target) {
  animations.delete(pinsStep);
  const start = pinsT;
  const begin = performance.now();
  const duration = reducedMotion.matches ? 0 : PIN_DURATION * Math.abs(target - start) * (target ? 1 : .6);
  const frame = now => {
    const progress = duration ? Math.max(0, Math.min(1, (now - begin) / duration)) : 1;
    pinsT = start + (target - start) * progress;
    return progress < 1;
  };
  pinsStep = animate(frame);
}

/**
 * Tampon à la taille de l'écran seulement quand il sert : la carte plane, le globe, les deux pendant
 * leur fondu. L'autre est réduit à 1 pixel, ce qui libère sa mémoire (≈ 19 Mo sur un écran Retina).
 */
function sizeBuffer(buffer, target, needed) {
  const width = needed ? canvas.width : 1, height = needed ? canvas.height : 1;
  if (buffer.width === width && buffer.height === height) return;
  buffer.width = width;
  buffer.height = height;
  target.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  if (buffer === flatBuffer) drawn.flat = "";
}

function clearBuffer(target) {
  target.clearRect(0, 0, viewWidth, viewHeight);
}

/**
 * The celestial sphere, on its own canvas behind the map: a big sphere around the Earth, same centre and
 * same rotation as the globe, so the two always turn together as one solid body. The camera sits inside
 * it and sees its far side in perspective, behind the Earth: those stars move the opposite way to the
 * globe's face, and the bigger the sphere, the faster they sweep past (the camera orbits the Earth).
 * On the flat map the rotation is still, so the sky is a still image: it is only redrawn when it moves.
 */
const SKY_SIZE = 3;                       // rayon de la sphère des étoiles / distance caméra–centre de la Terre (> 1)
const SKY_FOCAL = .9;                     // focale de la caméra / demi-diagonale de l'écran (plus court = plus grand angle)
let skyKey = "";
const skyBackground = document.createElement("canvas");
let skyShift = 0;
function drawSky() {
  const layout = projectionLayout();
  const width = viewWidth, height = viewHeight;
  const [x, y] = layout.translate;
  const key = [width, height, x, y, ...layout.rotate].map(n => n.toFixed(2)).join();
  if (key === skyKey) return;
  skyKey = key;
  skyContext.globalCompositeOperation = "source-over";
  skyContext.globalAlpha = 1;
  skyContext.drawImage(skyBackground, 0, y - height / 2 - skyShift, width, height + 2 * skyShift);
  skyContext.globalCompositeOperation = "lighter";
  // Perspective faite à la main : caméra à distance 1 du centre, regard vers le centre, sphère de rayon SKY_SIZE
  const focal = SKY_FOCAL * Math.hypot(width, height) / 2;
  const rotate = geoRotation(layout.rotate);
  const toRadians = Math.PI / 180;
  for (const star of STARS) {
    const [lambda, phi] = rotate(star.coordinates).map(angle => angle * toRadians);
    const depth = 1 - SKY_SIZE * Math.cos(phi) * Math.cos(lambda);
    if (depth < .05) continue;
    const zoomed = focal * SKY_SIZE / depth;
    const sx = x + zoomed * Math.cos(phi) * Math.sin(lambda), sy = y - zoomed * Math.sin(phi);
    if (sx < -20 || sy < -20 || sx > width + 20 || sy > height + 20) continue;
    const { canvas: sprite, box } = starSprite[Math.min(STAR_LEVELS - 1, Math.floor(star.m * STAR_LEVELS))];
    skyContext.globalAlpha = smoothstep(.2, .7, depth / (1 + SKY_SIZE));
    skyContext.drawImage(sprite, sx - box / 2, sy - box / 2, box, box);
  }
}

function draw() {
  if (!land) return;
  drawSky();
  const flatOutline = 1 - smoothstep(0, .22, wrapT);
  const faderNow = `${flatT.toFixed(4)} ${flatOutline.toFixed(3)}`;
  if (faderNow !== faderState) {
    faderState = faderNow;
    fader.style.setProperty("--t", flatT);
    fader.style.opacity = flatOutline;
    fader.style.visibility = flatOutline > 0 ? "" : "hidden";
  }
  const globeReveal = smoothstep(.55, .70, wrapT);
  const globeOutline = globeReveal;
  const flatPaper = 1 - smoothstep(.04, .3, wrapT);

  // Never apply a spherical clip to the interpolated raw projection: Chrome
  // and Firefox disagree on that invalid intermediate geometry. Instead,
  // crossfade two complete frames, opaque inside the same outline, only after
  // their front hemispheres are pixel-aligned. The dissolve then removes the
  // rear hemisphere instead of blending two visibly different maps.
  // Skip the buffer that is fully hidden (the flat map once the globe has
  // arrived, the globe while the map is still flat).
  // The map layers are kept between frames: the pins' cascade, a selected
  // pin or the win glow only redraw the pins on top. While the two buffers
  // crossfade, the globe's pins go inside its buffer to fade with it.
  const flatVisible = globeReveal < 1;
  const crossfade = globeReveal > 0 && globeReveal < 1;
  const view = [canvas.width, canvas.height, flatT, wrapT, zoom, ...rotation].join();
  sizeBuffer(flatBuffer, flatContext, flatVisible);
  // Le tampon du globe ne sert qu'au fondu ; ensuite le globe, peu coûteux à tracer, est dessiné
  // directement à l'écran (une copie plein écran de moins par image pendant qu'il tourne)
  sizeBuffer(globeBuffer, globeContext, crossfade);
  const flatProjection = flatVisible && currentProjection();
  const globeView = globeReveal > 0 && currentGlobeFrame();
  if (flatVisible && drawn.flat !== view) {
    clearBuffer(flatContext);
    drawLayer(flatContext, currentProjection(), 1, flatOutline, flatPaper);
    drawn.flat = view;
  }
  if (crossfade) {
    clearBuffer(globeContext);
    drawGlobe(globeContext, globeView, globeOutline);
    drawPins(globeContext, globeView, true);
  }

  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvas.width, canvas.height);
  if (won) {
    context.restore();
    drawWinGlow();
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
  }
  context.globalAlpha = 1;
  if (flatVisible) {
    context.drawImage(flatBuffer, 0, 0);
    context.restore();
    drawPins(context, flatProjection, false);
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
  }
  context.restore();
  if (globeReveal > 0) drawGlobeHalo(globeReveal);
  if (crossfade) {
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalAlpha = globeReveal;
    context.drawImage(globeBuffer, 0, 0);
    context.restore();
  } else if (globeReveal === 1) {
    drawGlobe(context, globeView, globeOutline);
    drawPins(context, globeView, true);
  }
  placeLabel();
}

/**
 * Une seule boucle d'animation : chaque animation en cours (transition, épingles, inertie, rotation
 * gagnée) avance d'un pas, puis l'image est dessinée une seule fois. Les événements du pointeur et
 * de la molette, qui arrivent parfois plusieurs fois par image, ne demandent qu'un dessin.
 */
const animations = new Set();
let loopFrame = 0;
let drawPending = false;
function wake() {
  if (!loopFrame) loopFrame = requestAnimationFrame(loop);
}
function loop(now) {
  loopFrame = 0;
  if (!animations.size && !drawPending) return;
  for (const step of [...animations]) if (!step(now)) animations.delete(step);
  drawPending = false;
  draw();
  if (animations.size) wake();
}
/** Ajoute une animation : step(now) renvoie false quand elle est finie. */
function animate(step) {
  animations.add(step);
  wake();
  return step;
}
function requestDraw() {
  drawPending = true;
  wake();
}

let inertiaStep;
function stopInertia() {
  animations.delete(inertiaStep);
  inertiaStep = undefined;
}

function startInertia() {
  stopInertia();
  if (reducedMotion.matches || Math.hypot(...angularVelocity) < .005) return;
  let previous = performance.now();
  const tick = now => {
    const elapsed = Math.min(32, now - previous);
    previous = now;
    rotation[0] += angularVelocity[0] * elapsed;
    rotation[1] += angularVelocity[1] * elapsed;
    const damping = Math.exp(-.0048 * elapsed);
    angularVelocity[0] *= damping;
    angularVelocity[1] *= damping;
    const going = globe && Math.hypot(...angularVelocity) > .001;
    if (!going) inertiaStep = undefined;
    return going;
  };
  inertiaStep = animate(tick);
}

/**
 * Rotation lente du globe tant que le jeu n'est pas gagné : elle attend la fin de l'enroulement,
 * s'arrête quand le joueur tient ou lance le globe, puis repart doucement.
 */
let idleSpin;
function startIdleSpin() {
  if (idleSpin || reducedMotion.matches) return;
  let previous = performance.now();
  let heldAt = previous - IDLE_PAUSE;
  idleSpin = animate(now => {
    if (!globe || won) return idleSpin = undefined, false;
    if (dragging || inertiaStep) heldAt = now;
    else if (animations.has(transitionStep)) heldAt = now - IDLE_PAUSE;
    const resume = heldAt + IDLE_PAUSE;
    if (now > resume) rotation[0] += IDLE_SPIN * smoothstep(resume, resume + 1200, now) * Math.min(32, now - previous);
    previous = now;
    return true;
  });
}

function animateWrap(target) {
  animations.delete(transitionStep);
  stopInertia();
  const startWrap = wrapT;
  // En s'enroulant, le globe revient à sa pose de départ par le plus court chemin
  const startRotation = rotation.map((angle, i) => HOME[i] + ((angle - HOME[i]) % 360 + 540) % 360 - 180);
  const startZoom = zoom;
  const begin = performance.now();
  const duration = reducedMotion.matches ? 0 : 1650;

  const frame = now => {
    const progress = duration ? Math.max(0, Math.min(1, (now - begin) / duration)) : 1;
    if (target === 1) {
      // La carte entière se courbe en globe dès le clic (le curseur géant s'efface en même temps, en CSS)
      // Départ rapide : la forme et la pose ont déjà leurs propres lissages, un second ralenti au départ
      // donnait un temps mort visible après le clic
      wrapT = startWrap + (1 - startWrap) * easeCubicOut(progress);
      if (!won) startIdleSpin();
      const home = easeCubicInOut(progress);
      rotation = startRotation.map((angle, i) => angle + (HOME[i] - angle) * home);
      zoom = startZoom + (1 - startZoom) * home;
    } else {
      // Reveal the rear hemisphere while flattening.
      wrapT = startWrap * (1 - easeCubicOut(Math.min(1, progress / .9)));
    }
    return progress < 1;
  };
  transitionStep = animate(frame);
}

slider.addEventListener("input", () => setProjection(Number(slider.value) / 100));

/** Projection de la carte plane (0 Mercator, 1 Eckert IV), depuis le curseur des commandes ou le curseur géant. */
function setProjection(t) {
  flatT = t;
  slider.value = Math.round(t * 100);
  value.value = `${slider.value} %`;
  if (globe) {
    globe = false;
    stage.classList.remove("globe");
    wrapButton.setAttribute("aria-pressed", "false");
    wrapButton.querySelector(".button-label").textContent = "globe";
    animateWrap(0);
  } else requestDraw();
}

wrapButton.addEventListener("click", () => {
  globe = !globe;
  // Le curseur de projection disparaît sur le globe ; la carte se déroule ensuite en Eckert IV
  if (!globe) {
    flatT = 1;
    slider.value = 100;
    value.value = "100 %";
  }
  stage.classList.toggle("globe", globe);
  if (!globe) measureBand(); // le curseur revenu, les commandes ont repris leur hauteur
  wrapButton.setAttribute("aria-pressed", String(globe));
  wrapButton.querySelector(".button-label").textContent = globe ? "carte" : "globe";
  animateWrap(globe ? 1 : 0);
});

postesButton.addEventListener("click", () => {
  showPostes = !showPostes;
  postesButton.setAttribute("aria-pressed", String(showPostes));
  postesButton.querySelector(".button-label").textContent = showPostes ? "cacher le réseau diplomatique" : "découvrez le réseau diplomatique";
  if (!showPostes) selected = null;
  animatePins(showPostes ? 1 : 0);
});

explainButton.addEventListener("click", () => showExplanation(explainPop.hidden));
explainPop.querySelector(".popin-close").addEventListener("click", () => showExplanation(false));
document.addEventListener("keydown", event => { if (event.key === "Escape") showExplanation(false); });
document.addEventListener("pointerdown", event => {
  if (!explainPop.hidden && !explainPop.contains(event.target) && !explainButton.contains(event.target)) showExplanation(false);
});

function showExplanation(open) {
  explainPop.hidden = !open;
  // Sur petit écran, le texte défile plutôt que de passer sous le titre et la question
  if (open) explainPop.style.maxHeight = `${controls.getBoundingClientRect().top - header.parentElement.getBoundingClientRect().bottom - 24}px`;
  explainButton.setAttribute("aria-expanded", String(open));
  explainButton.setAttribute("aria-pressed", String(open));
}

/** Lieu [longitude, latitude] sous le pointeur, sur la carte plane ou le globe ; null ailleurs ou en transition. */
function pointerToGeo(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const px = clientX - rect.left, py = clientY - rect.top;
  const { scale, translate: [x, y] } = projectionLayout();
  if (wrapT === 0) {
    const point = planarInvert(flatT)((px - x) / scale, (y - py) / scale);
    return point && point.map(angle => angle * 180 / Math.PI);
  }
  if (wrapT === 1 && Math.hypot(px - x, py - y) <= scale) return globeProjection().invert([px, py]);
  return null;
}

/** Terres entières d'une réponse (Australie…) : les polygones de la carte qui contiennent ses points repères. */
let answerLands;
function landsOf(question) {
  if (!question.lands || !land) return [];
  const polygons = land.features.flatMap(({ geometry }) => geometry.type === "Polygon" ? [geometry.coordinates]
    : geometry.type === "MultiPolygon" ? geometry.coordinates : [])
    .map(coordinates => ({ type: "Polygon", coordinates }));
  return polygons.filter(polygon => Object.values(question.lands).some(seed => geoContains(polygon, seed)));
}

function inZone(place) {
  if (quiz.sea && land && !geoContains(land, place)) return true;
  if (!answerLands && land) answerLands = landsOf(quiz);
  if (answerLands?.some(polygon => geoContains(polygon, place))) return true;
  return Object.values(quiz.places).some(center => geoDistance(place, center) <= ZONE);
}

/**
 * Bonne réponse : les commandes et la question s'effacent, la carte s'enroule en globe qui tourne
 * lentement dans une lueur, « Gagné ! » s'affiche 2 s. Après 3 s, le joueur reprend la main sur le
 * globe (le faire tourner, zoomer, ouvrir les postes et leur site) ; la rotation reprend s'il le lâche.
 */
function win() {
  won = true;
  selectPoste(null);
  showExplanation(false);
  stopInertia();
  dragging = false;
  stage.classList.add("is-won");
  controls.inert = true;
  label.inert = true;
  wonBanner.hidden = false;
  quote.hidden = false;
  setTimeout(() => wonBanner.classList.add("leaving"), 2000);
  setTimeout(() => { wonBanner.hidden = true; }, 2500);
  // Le globe revient d'abord sur la France, puis se met doucement à tourner
  globe = true;
  stage.classList.add("globe");
  animateWrap(1);
  let previous = performance.now();
  const start = previous + (reducedMotion.matches ? 0 : 1650);
  freedAt = previous + 3000;
  // Une fois le globe arrivé, les épingles apparaissent, ou rebondissent si elles étaient déjà là
  setTimeout(() => {
    if (!postes.length) return;
    if (showPostes && pinsT >= 1) bounceStart = performance.now();
    else {
      showPostes = true;
      animatePins(1);
    }
  }, reducedMotion.matches ? 0 : 1650);
  setTimeout(() => {
    stage.classList.add("won-free");
    label.inert = false;
  }, 3000);
  const spin = now => {
    // Arrêtée tant que le joueur tient ou lance le globe, la rotation repart doucement ensuite
    if (dragging || inertiaStep) touchedAt = now;
    const resume = Math.max(start, touchedAt + PAUSE_SPIN);
    if (!reducedMotion.matches && now > resume)
      rotation[0] += SPIN * smoothstep(resume, resume + 1200, now) * Math.min(32, now - previous);
    previous = now;
    return true;
  };
  animate(spin);
}

/** Lueur bleutée autour du globe (un dégradé, bien moins coûteux qu'un flou). */
function drawGlobeHalo(alpha) {
  const { scale, translate: [x, y] } = projectionLayout();
  const halo = context.createRadialGradient(x, y, scale * .98, x, y, scale + GLOW_BLUR);
  halo.addColorStop(0, GLOW);
  halo.addColorStop(1, "rgba(200,214,255,0)");
  context.save();
  context.globalAlpha = alpha;
  context.fillStyle = halo;
  context.beginPath();
  context.arc(x, y, scale + GLOW_BLUR, 0, 2 * Math.PI);
  context.fill();
  context.restore();
}

/** Lueur pulsante autour du globe gagné. */
function drawWinGlow() {
  const appear = smoothstep(.6, 1, wrapT);
  if (appear <= 0) return;
  const { scale, translate: [x, y] } = projectionLayout();
  const pulse = reducedMotion.matches ? .5 : .5 + .5 * Math.sin(performance.now() / 900);
  const glow = context.createRadialGradient(x, y, scale * .96, x, y, scale * (1.22 + .06 * pulse));
  glow.addColorStop(0, `rgba(244,254,238,${(.55 + .25 * pulse) * appear})`);
  glow.addColorStop(.35, `rgba(213,143,198,${(.32 + .18 * pulse) * appear})`);
  glow.addColorStop(1, "rgba(108,96,169,0)");
  context.fillStyle = glow;
  context.beginPath();
  context.arc(x, y, scale * 1.3, 0, 2 * Math.PI);
  context.fill();
}

canvas.addEventListener("pointerdown", event => {
  // Un clic (sans glisser) affiche le nom du poste touché, ou referme l'étiquette ouverte
  tapStart = { x: event.clientX, y: event.clientY, time: performance.now() };
  if (won && performance.now() < freedAt) return;
  if (!globe) {
    // Sur la carte plane, glisser horizontalement fait coulisser le curseur géant
    faderDrag = { x: event.clientX, t: flatT };
    canvas.setPointerCapture(event.pointerId);
    return;
  }
  stopInertia();
  dragging = true;
  lastPointer = [event.clientX, event.clientY];
  lastPointerTime = performance.now();
  angularVelocity = [0, 0];
  canvas.setPointerCapture(event.pointerId);
});

let faderDrag = null;
canvas.addEventListener("pointermove", event => {
  if (faderDrag && !globe) {
    const dx = event.clientX - faderDrag.x;
    if (Math.abs(dx) < 6 && tapStart) return; // un simple toucher reste un clic
    setProjection(Math.max(0, Math.min(1, faderDrag.t + dx / (viewWidth * FADER_WIDTH))));
    return;
  }
  if (!dragging || !globe) return;
  const next = [event.clientX, event.clientY];
  const now = performance.now();
  const elapsed = Math.max(8, now - lastPointerTime);
  const delta = [(next[0] - lastPointer[0]) * .34, -(next[1] - lastPointer[1]) * .34];
  rotation[0] += delta[0];
  rotation[1] += delta[1];
  angularVelocity = [delta[0] / elapsed, delta[1] / elapsed];
  lastPointer = next;
  lastPointerTime = now;
  requestDraw();
});

function releaseGlobe() {
  if (!dragging) return;
  dragging = false;
  startInertia();
}
canvas.addEventListener("pointerup", event => {
  faderDrag = null;
  releaseGlobe();
  const tap = tapStart;
  tapStart = undefined;
  if (!tap || (won && performance.now() < freedAt)) return;
  if (Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 6 || performance.now() - tap.time > 600) return;
  angularVelocity = [0, 0];
  stopInertia();
  const poste = showPostes && pinsT >= 1 ? pinAt(event.clientX, event.clientY, event.pointerType) : null;
  // Toucher une épingle vaut son lieu ; sinon, le lieu de la carte sous le doigt
  const place = poste ? poste.coordinates : pointerToGeo(event.clientX, event.clientY);
  if (!won && place && inZone(place)) return win();
  // Recliquer l'épingle déjà ouverte referme son étiquette
  if (showPostes && pinsT >= 1) selectPoste(poste === selected ? null : poste);
});
canvas.addEventListener("pointermove", event => {
  // Curseur main au-dessus d'une épingle (souris)
  if (dragging || event.pointerType !== "mouse" || !showPostes) return;
  canvas.classList.toggle("over-pin", Boolean(pinAt(event.clientX, event.clientY, "mouse")));
});
canvas.addEventListener("pointercancel", () => { faderDrag = null; releaseGlobe(); });

canvas.addEventListener("wheel", event => {
  if (!globe) return;
  event.preventDefault();
  zoom = Math.max(.65, Math.min(1.4, zoom * Math.exp(-event.deltaY * .001)));
  requestDraw();
}, { passive: false });

fetch("assets/world-lowres.json")
  .then(response => {
    if (!response.ok) throw new Error("world data unavailable");
    return response.json();
  })
  .then(world => {
    // Les terres d'un seul tenant : deux fois moins de points que les 177 pays, même remplissage
    land = feature(world, world.objects.land);
    const polygons = land.features.flatMap(({ geometry }) => geometry.type === "Polygon" ? [geometry.coordinates]
      : geometry.type === "MultiPolygon" ? geometry.coordinates : []);
    landRings = polygons.flatMap(polygon => polygon.map((ring, i) => ({ xyz: toCartesian(ring), hole: i > 0 })));
    const across = polygon => polygon.some(ring => ring.some((point, k) => k && Math.abs(point[0] - ring[k - 1][0]) > 180));
    flatRings = polygons.filter(polygon => !across(polygon)).flat().map(inRadians);
    landAcross = { type: "MultiPolygon", coordinates: polygons.filter(across) };
    resize();
  })
  .catch(() => document.querySelector(".message").textContent = "carte indisponible");

// Postes du réseau diplomatique et consulaire (généré au build depuis dataSource/)
fetch("assets/postes.json")
  .then(response => {
    if (!response.ok) throw new Error("postes unavailable");
    return response.json();
  })
  .then(list => {
    const west = Math.min(...list.map(p => p.coordinates[0]));
    const east = Math.max(...list.map(p => p.coordinates[0]));
    postes = list
      .map(p => ({
        ...p,
        style: p.type === "consulat" ? "consulat" : "ambassade",
        xyz: toCartesian([p.coordinates]),
        delay: (p.coordinates[0] - west) / (east - west || 1)
      }))
      // Consulats sous les ambassades, et du nord au sud pour que les épingles du bas recouvrent celles du haut
      .sort((a, b) => (a.style === b.style ? 0 : a.style === "consulat" ? -1 : 1) || b.coordinates[1] - a.coordinates[1]);
    postesButton.disabled = false;
  })
  .catch(() => postesButton.remove());

legend.textContent = quiz.question;
/**
 * Vœux enregistrés, lus seulement sur demande : un appui lance la lecture, le second l'arrête et revient
 * au début. Le fichier n'est téléchargé qu'au premier appui ; s'il ne peut pas être lu, les boutons disparaissent.
 */
const listenButtons = [document.querySelector("#listen")];
const voiceover = new Audio();
voiceover.preload = "none";

function setListening(on) {
  for (const button of listenButtons) {
    button.setAttribute("aria-pressed", String(on));
    const text = on ? "Arrêter la lecture" : "Écouter les vœux";
    button.setAttribute("aria-label", text);
    button.title = text;
  }
}

function stopVoiceover() {
  voiceover.pause();
  if (voiceover.src) voiceover.currentTime = 0;
  setListening(false);
}

function toggleVoiceover() {
  if (!voiceover.paused) return stopVoiceover();
  if (!voiceover.src) voiceover.src = "assets/voeux-2027.mp3";
  setListening(true);
  voiceover.play().catch(stopVoiceover);
}

voiceover.addEventListener("ended", stopVoiceover);
voiceover.addEventListener("error", () => {
  stopVoiceover();
  for (const button of listenButtons) button.hidden = true;
});
for (const button of listenButtons) {
  button.hidden = false;
  button.addEventListener("click", toggleVoiceover);
}
addEventListener("pagehide", stopVoiceover);

new ResizeObserver(resize).observe(stage);
document.fonts?.ready.then(() => land && resize());
