import { build } from "esbuild";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readPostes } from "./postes.mjs";

/**
 * Carte publiée : seulement l'objet « land » (les terres, contours des côtes) et ses arcs. Les pays ne
 * sont pas dessinés séparément (aucune frontière intérieure) : leurs arcs intérieurs sont inutiles.
 */
function landOnly(topology) {
  const used = new Map();
  const remap = arcs => typeof arcs[0] === "number"
    ? arcs.map(i => {
      const index = i < 0 ? ~i : i;
      if (!used.has(index)) used.set(index, used.size);
      return i < 0 ? ~used.get(index) : used.get(index);
    })
    : arcs.map(remap);
  const land = topology.objects.land;
  const geometries = land.geometries.map(g => ({ ...g, arcs: remap(g.arcs) }));
  return {
    ...topology,
    objects: { land: { ...land, geometries } },
    arcs: [...used.keys()].map(index => topology.arcs[index])
  };
}

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const out = resolve(root, "dist");
const pages = resolve(root, "docs");
await rm(out, { recursive: true, force: true });
await rm(pages, { recursive: true, force: true });
await mkdir(resolve(out, "assets"), { recursive: true });
await build({
  entryPoints: [resolve(root, "src/app.js")],
  outfile: resolve(out, "map.js"),
  bundle: true,
  minify: true,
  format: "iife",
  platform: "browser",
  target: "es2020"
});
await Promise.all([
  cp(resolve(root, "src/index.html"), resolve(out, "index.html")),
  cp(resolve(root, "src/styles.css"), resolve(out, "map.css")),
  // Marianne (Regular, Medium, Medium italique, Bold, ExtraBold), copiée depuis « Marianne web » à la racine
  cp(resolve(root, "assets/fonts"), resolve(out, "assets/fonts"), { recursive: true }),
  // Vœux enregistrés (MP3 tiré du WAV de studio, qui n'est jamais publié)
  cp(resolve(root, "assets/voeux-2027.mp3"), resolve(out, "assets/voeux-2027.mp3")),
  readFile(resolve(root, "assets/world-lowres.json"), "utf8").then(text =>
    writeFile(resolve(out, "assets/world-lowres.json"), JSON.stringify(landOnly(JSON.parse(text))))),
  // Seul ce JSON minimal (ville, pays, coordonnées, type) est publié, jamais dataSource/
  readPostes(pathToFileURL(root + "/")).then(postes =>
    writeFile(resolve(out, "assets/postes.json"), JSON.stringify(postes)))
]);
await cp(out, pages, { recursive: true });
// Adresse courte …/voeux-2027/correctthemap/ : la même page, qui charge tout depuis docs/
const page = await readFile(resolve(out, "index.html"), "utf8");
await writeFile(resolve(root, "index.html"), page.replace("<head>", '<head>\n  <base href="docs/">'));
