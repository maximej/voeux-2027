// Lit dataSource/reseau_mae.xlsx (annuaire des représentations françaises) et retrouve, pour chaque
// poste de la carte, son site internet (colonne « Sites internet » ; s'il y en a plusieurs, celui qui
// nomme la ville du poste, sinon le premier).
// Seul ce lien est publié ; les adresses, téléphones et courriels du fichier ne le sont pas.
import { readFile } from "node:fs/promises";
import { inflateRawSync } from "node:zlib";

export const RESEAU_SOURCE = "dataSource/reseau_mae.xlsx";
// Annuaire des représentations françaises, quand le poste n'a pas de site dans le fichier
export const GENERIC_LINK = "https://www.diplomatie.gouv.fr/fr/services/j-ai-une-question/annuaire-et-contacts";

/** Contenu d'un fichier d'une archive zip (un .xlsx en est une). */
function unzip(buffer, name) {
  let end = buffer.length - 22;
  while (end >= 0 && buffer.readUInt32LE(end) !== 0x06054b50) end--;
  let entry = buffer.readUInt32LE(end + 16);
  for (let i = buffer.readUInt16LE(end + 10); i > 0; i--) {
    const nameLength = buffer.readUInt16LE(entry + 28);
    const next = entry + 46 + nameLength + buffer.readUInt16LE(entry + 30) + buffer.readUInt16LE(entry + 32);
    if (buffer.toString("utf8", entry + 46, entry + 46 + nameLength) === name) {
      const local = buffer.readUInt32LE(entry + 42);
      const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
      const data = buffer.subarray(start, start + buffer.readUInt32LE(entry + 20));
      return (buffer.readUInt16LE(entry + 10) === 8 ? inflateRawSync(data) : data).toString("utf8");
    }
    entry = next;
  }
  throw new Error(`${name} absent de ${RESEAU_SOURCE}`);
}

const unescape = text => text.replace(/&(amp|lt|gt|quot|apos|#\d+);/g, (_, code) =>
  ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" })[code] ?? String.fromCharCode(code.slice(1)));

/** Lignes de la feuille : { A: "Nom du lieu", B: "Type", …, sites: adresses de la colonne K }. */
export function parseReseau(buffer) {
  const sheet = unzip(buffer, "xl/worksheets/sheet1.xml");
  return [...sheet.matchAll(/<row [^>]*>(.*?)<\/row>/gs)].slice(1).map(([, row]) => {
    const cells = {};
    for (const [, column, body = ""] of row.matchAll(/<c r="([A-Z]+)\d+"[^>/]*(?:\/>|>(.*?)<\/c>)/gs))
      cells[column] = unescape(unescape([...body.matchAll(/<(?:t|v)[^>]*>(.*?)<\/(?:t|v)>/gs)].map(m => m[1]).join("")));
    cells.sites = (cells.K ?? "").match(/https?:\/\/\S+/g) ?? [];
    return cells;
  });
}

const norm = text => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]+/g, " ").trim();

function distance([lon1, lat1], [lon2, lat2]) {
  const r = Math.PI / 180;
  const cos = Math.sin(lat1 * r) * Math.sin(lat2 * r) + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.cos((lon1 - lon2) * r);
  return 6371 * Math.acos(Math.max(-1, Math.min(1, cos)));
}

/**
 * Site d'un poste, pris sur sa ligne : l'ambassade du même pays (pays de l'adresse) ou de la même ville, le consulat
 * général de la même ville (nom ou moins de 60 km dans le même pays). Les sections consulaires et
 * représentations permanentes sont ignorées. Sans ligne ou sans site, le lien générique de l'annuaire.
 * Un poste à la fois ambassade et consulat général renvoie à l'ambassade.
 */
export function linkFor(poste, reseau) {
  const embassy = poste.type.startsWith("ambassade");
  const name = norm(poste.name), country = norm(poste.country);
  let best = null;
  for (const row of reseau) {
    const title = norm(row.A ?? "");
    if (!title.startsWith(embassy ? "ambassade de" : "consulat general de france")) continue;
    const sameCountry = norm(row.G ?? "") === country;
    const sameCity = name !== "" && (title.includes(name) || norm(row.C ?? "").includes(name));
    const km = distance(poste.coordinates, [Number(row.N), Number(row.M)]);
    const near = Number.isFinite(km) && km < 60;
    const ok = embassy ? sameCountry || sameCity : sameCity || (near && sameCountry);
    if (!ok) continue;
    const score = 2 * sameCity + 2 * sameCountry + 3 * near;
    if (!best || score > best.score) best = { score, row };
  }
  if (!best) return GENERIC_LINK;
  const { sites, C = "" } = best.row;
  const city = [name, norm(C)].filter(Boolean);
  return sites.find(site => city.some(c => norm(site).includes(c))) ?? sites[0] ?? GENERIC_LINK;
}

export async function readReseau(root) {
  return parseReseau(await readFile(new URL(RESEAU_SOURCE, root)));
}
