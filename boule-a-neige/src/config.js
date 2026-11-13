/**
 * Central configuration: every value worth tuning lives here.
 * Scene coordinates are in the scene's SVG units (viewBox 0 0 400 480).
 */

export const CONFIG = {
  buildings: 'assets/buildings.json',
  drawings: 'assets/buildings', // one SVG per building: <id>.svg, 200 × 300, foot centered at the bottom

  // Glass sphere
  sphere: { cx: 200, cy: 200, r: 170 },
  groundY: 292, // top of the snowy ground inside the sphere

  // The one building, in the center: bottom center, width (building box: 200 × 300, foot centered
  // at the bottom; twice the former back places) and depth level, 1 (far) to 3 (near). It has its
  // own drift of snow at its foot, in its level, so it stays planted whatever the parallax.
  slot: { x: 200, y: 284, width: 164, level: 2 },

  // Flat colors of the globe
  colors: {
    // Monument Valley palette: a dusk sky from violet to pink, pale snow, slate base, teal plaque
    sky: ['#5956a6', '#8970ab', '#d58fc6'], // vertical gradient, top to bottom
    skyBand: '#bd93b6',
    ground: '#f4feee', // near snow, in front of everything
    groundShade: '#cccae9', // far snow
    drift: '#cccae9', // snow at the foot of the buildings: the far snow's color, so only the sunk foot shows
    glass: '#f4feee',
    base: '#383f52',
    baseTop: '#535586',
    plaque: '#51acad',
    plaqueText: '#f4feee',
  },

  message: 'Bonne Année 2027', // on the base, fixed

  // Snow (scene units per second)
  snow: {
    count: 320,
    size: [0.9, 2.6], // flake radius
    stir: 250, // speed given by a full shake
    gravity: 70,
    drag: 1.3, // per second: the water slows the flakes down (falling speed ≈ gravity / drag)
    drift: 30, // sideways sway
    settle: { stay: 4, fade: 2 }, // seconds on the ground, then fading
    // When the globe tilts (mouse or phone, see parallax), the water lags behind and carries the
    // flakes the other way: speed given by a move across the whole range; a strong enough move
    // lifts the visible flakes off the ground
    sway: { push: 260, lift: 45 },
    color: '#f4feee',
  },
  reducedMotion: { count: 140, stir: 70, sway: { push: 0, lift: Infinity } }, // replaces the values above when the system asks for less motion

  // Arrival: the globe fades in (not with reduced motion)
  intro: { duration: 700 },

  // Parallax: the layers inside the globe shift by depth, the reflections slide the other way, and
  // the whole globe turns a little in 3D. Input: the mouse position on a computer, the phone's
  // tilt on a phone (maxAngle degrees either way = the full shift).
  parallax: {
    maxAngle: 33, // degrees, in every direction
    recenter: 0.004, // per reading: the rest position slowly follows how the phone is held
    shift: { x: 26, y: 11 }, // scene units for the nearest layer (depth 1): same feel per degree as 12 × 5 at 15°
    easing: 140, // ms: time to cover about 63 % of the remaining distance (same on every screen rate)
    depths: { skyBand: 0.1, farSnow: 0.3, levels: [0.45, 0.65, 0.85], nearSnow: 1, reflections: -0.25 },
    // The whole globe (sphere, base, snow) turns a little in 3D, as an object seen from the side
    tilt: 9, // degrees at the full input (perspective: see .frame in main.css)
  },

  // Moving the globe
  flip: { duration: 1100, scale: 0.82 }, // turned over and back (ms); smaller halfway, to stay on screen
  wobble: { duration: 520, angle: 7, strength: 0.7 }, // sideways shake: degrees, share of a full stir

  // Phone shakes (acceleration in m/s²; gravity is about 9.8)
  shake: {
    threshold: 9, // a light shake: the snow swirls, the globe sways
    strong: 22, // a strong shake turns the globe over
    interval: 250, // ms between two reactions
  },

  // Android only (iPhone Safari does not vibrate)
  vibration: { flip: 30, wobble: 15 },

  layout: { maxDpr: 2 },
};
