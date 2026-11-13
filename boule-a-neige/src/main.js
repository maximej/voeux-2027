/**
 * Boule à neige: a snow globe with one building, to turn over so it snows.
 * Choose the building (one of the sites labelled « Patrimoine et Diplomatie ») and turn the globe
 * over to make it snow.
 */

import { CONFIG } from './config.js';
import { Scene } from './scene/Scene.js';
import { Picker } from './ui/Picker.js';
import { Snow } from './snow/Snow.js';
import { Motion } from './scene/Motion.js';
import { attachControls } from './input/Controls.js';
import { ShakeSensor } from './input/ShakeSensor.js';
import { Parallax } from './scene/Parallax.js';
import { TiltInput } from './input/TiltInput.js';

const buildings = await fetch(CONFIG.buildings).then(r => r.json());
const drawings = await Promise.all(buildings.map(b => fetch(`${CONFIG.drawings}/${b.id}.svg`).then(r => r.text())));

// A building drawn at random on arrival; an old shared address (?b=…, ?msg=…) is dropped
let current = Math.floor(Math.random() * buildings.length);
if (location.search) history.replaceState(null, '', location.pathname);

const picker = new Picker(document.querySelector('#picker'), buildings, index => {
  show(index);
  document.querySelector('.building')?.focus(); // keyboard users keep their place
});
const scene = new Scene(document.querySelector('#stage'), CONFIG, buildings, drawings, () => picker.open(current));
scene.setMessage(CONFIG.message);

// Snow, over the scene (taps go through to the buildings); it is not part of the parallax
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = document.createElement('canvas');
canvas.className = 'snow';
document.querySelector('#stage').append(canvas);
const snow = new Snow(canvas, { ...CONFIG, snow: { ...CONFIG.snow, ...(reduced ? CONFIG.reducedMotion : {}) } });
new ResizeObserver(([entry]) => {
  const { width, height } = entry.contentRect;
  snow.resize(width, height, Math.min(CONFIG.layout.maxDpr, devicePixelRatio || 1));
}).observe(document.querySelector('#stage'));

// Turning the globe over stirs the snow
const vibrate = ms => navigator.vibrate?.(ms);
const motion = new Motion(document.querySelector('#stage'), CONFIG, strength => {
  snow.shake(strength);
  vibrate(strength >= 1 ? CONFIG.vibration.flip : CONFIG.vibration.wobble);
});
attachControls(document.querySelector('#stage'), motion);

// Parallax: mouse on a computer, tilt on a phone (not with reduced motion)
// Tilting the globe also carries the snow (the water lags behind)
const parallax = new Parallax(scene.layers, CONFIG.parallax, document.querySelector('#stage'), (dx, dy) => snow.sway(dx, dy));
const tilt = new TiltInput(CONFIG.parallax, (nx, ny) => parallax.set(nx, ny));
if (!reduced) tilt.start();

// Phone: shaking it turns the globe over (strong shake) or sways it, the snow swirling more as the
// shake gets stronger. iPhone: a button asks the permission first. Without sensors, or if refused,
// tapping the globe still turns it over.
const hint = document.querySelector('#hint');
const HINTS = {
  touch: 'Touchez la boule pour la retourner · le bâtiment pour le changer',
  shake: 'Secouez le téléphone pour faire neiger · touchez le bâtiment pour le changer',
  computer: 'Cliquez la boule ou ↑ pour la retourner · cliquez le bâtiment pour le changer',
};
hint.textContent = matchMedia('(pointer: coarse)').matches ? HINTS.touch : HINTS.computer;

if (ShakeSensor.available) {
  const sensor = new ShakeSensor(CONFIG.shake, (intensity, direction, strong) => {
    if (strong) motion.flip() || motion.wobble(direction, 1);
    else motion.wobble(direction, 0.3 + 0.7 * intensity);
  });
  // Listen at once: where readings arrive without asking (Android), no button is needed. Where none
  // arrive and the browser asks for a permission (iPhone), the button appears.
  const confirm = () => setTimeout(() => sensor.receiving && (hint.textContent = HINTS.shake), 1000);
  sensor.start();
  confirm();
  setTimeout(() => {
    if (sensor.receiving || !ShakeSensor.needsPermission) return;
    const button = document.querySelector('#motion');
    button.hidden = false;
    button.addEventListener('click', async () => {
      button.hidden = true;
      // Both permissions asked within the same tap (Safari requires the tap for each request)
      const shaking = sensor.enable();
      if (!reduced) tilt.enable();
      if (await shaking) confirm();
    });
  }, 1000);
}

/** Shows the building of index `index`. */
function show(index) {
  current = index;
  scene.setBuilding(current);
}

show(current);

// Arrival: the globe fades in; it only snows once the globe is turned over
if (!reduced) {
  document.querySelector('#stage').animate(
    [{ opacity: 0, transform: 'scale(0.94)' }, { opacity: 1, transform: 'none' }],
    { duration: CONFIG.intro.duration, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' },
  );
}
document.body.classList.remove('is-loading');
