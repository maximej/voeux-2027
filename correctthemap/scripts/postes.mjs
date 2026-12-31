// Postes publiés : dataSource/postes.json s'il existe (voir readPostes). Sinon, convertit
// dataSource/POSTES_MEAE_2026-10.csv en un JSON public minimal : nom de la ville,
// pays, coordonnées, type de poste et site internet du poste (tiré de reseau_mae.xlsx).
// Les autres colonnes des fichiers source ne sont pas publiées.
import { readFile } from "node:fs/promises";
import { linkFor, readReseau } from "./reseau.mjs";

export const POSTES_SOURCE = "dataSource/POSTES_MEAE_2026-10.csv";

/** Découpe une ligne CSV séparée par des points-virgules, avec champs éventuellement entre guillemets. */
function splitLine(line) {
  const cells = [];
  let cell = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ";") { cells.push(cell); cell = ""; }
    else cell += char;
  }
  cells.push(cell);
  return cells;
}

export function parsePostes(text) {
  const [header, ...lines] = text.replace(/^﻿/, "").split(/\r?\n/).filter(Boolean).map(splitLine);
  const column = name => header.indexOf(name);
  const get = (cells, name) => (cells[column(name)] ?? "").trim();
  const postes = [];
  for (const cells of lines) {
    // Ambassades ouvertes (postes de présence diplomatique compris) et consulats généraux ;
    // les ambassades fermées, représentations permanentes et bureaux ne sont pas affichés.
    const embassy = get(cells, "AMBASSADE") === "1" && get(cells, "TYPE_DIPL") !== "Ambassade fermée";
    const consulate = get(cells, "CONS_GAL") === "1";
    if (!embassy && !consulate) continue;
    const lat = Number(get(cells, "LATITUDE")), lon = Number(get(cells, "LONGITUDE"));
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    postes.push({
      name: get(cells, "NOM"),
      country: get(cells, "NOM_ETAT"),
      type: embassy && consulate ? "ambassade+consulat" : embassy ? "ambassade" : "consulat",
      coordinates: [Math.round(lon * 1e4) / 1e4, Math.round(lat * 1e4) / 1e4]
    });
  }
  return postes;
}

/**
 * Liste publiée : dataSource/postes.json (nom, pays, type, coordonnées, site du poste), fournie avec les
 * bonnes adresses de site. Seuls ces cinq champs sont gardés. Sans ce fichier, l'ancienne méthode :
 * le CSV des postes, et le site retrouvé dans reseau_mae.xlsx.
 */
export const POSTES_LIST = "dataSource/postes.json";
export async function readPostes(root) {
  const list = await readFile(new URL(POSTES_LIST, root), "utf8").then(JSON.parse, () => null);
  if (list) return list.map(({ name, country, type, coordinates, link }) => ({ name, country, type, coordinates, link }));
  const [postes, reseau] = await Promise.all([
    readFile(new URL(POSTES_SOURCE, root), "utf8").then(parsePostes),
    readReseau(root)
  ]);
  return postes.map(poste => ({ ...poste, link: linkFor(poste, reseau) }));
}
