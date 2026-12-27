// Canoe rivers: short, steep and full of waterfalls. Same format as courses.js, with canoe: 1. drops: [at m, height m].
COURSES.push(
  { id: 'fern', canoe: 1, name: 'Fern Steps', grade: 'Falls up to 6 m, good first run', length: 760, par: 210, seed: 223, shape: 'valley', bends: [16, 70, 6, 31], sway: .8, gate: 3, trees: 2.6, gold: .3, ridge: .16, snow: 0, fog: .0046,
    drops: [[150, 2.5], [265, 3.5], [390, 4.5], [515, 5], [660, 6]], bags: [215, 450, 590],
    look: { deep: '#1f6457', shallow: '#74b99c', over: .3, rock: ['#4c5048', '#6b6f62', '#8f9282'], soil: '#6d6238', grass: '#4f8a34', sky: '#5aa5d8', haze: '#dcebdc', sun: [1.2, 1.12, .9], amb: [.44, .54, .54] },
    reaches: [
      [110, 24, 2.9, .06, .002, 9, 20, 0], [175, 20, 4, .2, .008, 7, 26, 0, 'First Hop', '2.5 m'], [230, 26, 2.9, .06, .002, 9, 22, 0], [290, 20, 4.2, .24, .008, 6, 28, 0, 'Mossy Ledge', '3.5 m'],
      [350, 28, 2.9, .06, .002, 9, 22, 0], [415, 19, 4.4, .24, .008, 6, 30, 0, 'Fern Curtain', '4.5 m'], [475, 28, 2.9, .06, .002, 9, 24, 0], [540, 19, 4.4, .24, .008, 5, 32, 0, 'Green Room', '5 m'],
      [620, 24, 4.2, .34, .012, 7, 28, 3, 'Pebble Dance', 'Rocks. Pick a channel'], [690, 18, 4.6, .24, .008, 5, 36, 0, 'Fern Falls', '6 m'], [9999, 34, 2.8, .05, .002, 12, 20, 0]] },

  { id: 'silver', canoe: 1, name: 'Silver Staircase', grade: 'Falls up to 9 m, quick steps', length: 1080, par: 280, seed: 229, shape: 'alpine', bends: [20, 86, 7, 38], sway: 1, gate: 3, trees: 1.6, gold: 0, ridge: .28, snow: 1, fog: .0032,
    drops: [[150, 4], [290, 5], [335, 5], [380, 6], [540, 7], [700, 4], [742, 6.5], [930, 9]], bags: [220, 450, 610, 830],
    look: { deep: '#1d7f94', shallow: '#93dfe0', over: .2, rock: ['#48515c', '#6b7682', '#96a1aa'], soil: '#85877e', grass: '#5d7a56', sky: '#2f82cc', haze: '#dce9f0', sun: [1.2, 1.14, 1.02], amb: [.46, .55, .66] },
    reaches: [
      [115, 28, 2.9, .06, .002, 9, 60, 0], [175, 20, 4.2, .24, .008, 6, 70, 0, 'Bell Ringer', '4 m'], [250, 32, 2.9, .06, .002, 9, 62, 0], [410, 21, 4.4, .24, .008, 5, 78, 0, 'Triple Step', '5, 5 and 6 m, one after another'],
      [495, 34, 2.9, .06, .002, 10, 62, 0], [565, 20, 4.6, .26, .008, 5, 80, 0, 'Icicle', '7 m'], [660, 28, 4.6, .5, .012, 7, 70, 3, 'Snowmelt', 'Waves and rocks'], [775, 20, 4.6, .26, .008, 5, 80, 0, 'Two Bells', '4 m, then 6.5 m'],
      [885, 34, 2.9, .06, .002, 10, 64, 0], [960, 20, 4.8, .26, .008, 5, 90, 0, 'Silver Falls', '9 m. Tilt well down'], [9999, 40, 2.8, .05, .002, 12, 56, 0]] },

  { id: 'veil', canoe: 1, name: 'Thunder Curtain', grade: 'Falls up to 15 m, stormy gorge', length: 1200, par: 300, seed: 233, shape: 'gorge', bends: [18, 80, 7, 36], sway: .9, gate: 2.9, trees: 1.4, gold: 0, ridge: .2, snow: 0, rain: 1, fog: .0062,
    drops: [[160, 6], [320, 8], [500, 7], [555, 9], [760, 12], [1040, 15]], bags: [235, 410, 650, 860, 950],
    look: { deep: '#213f42', shallow: '#7c9c94', rock: ['#343a40', '#4d565c', '#6d7679'], soil: '#4a4a38', grass: '#46603a', sky: '#4a5863', haze: '#93a1a6', cloud: '#626f77', light: .6, sun: [.56, .6, .62], amb: [.52, .58, .64] },
    reaches: [
      [120, 24, 2.9, .08, .002, 6, 44, 0], [190, 19, 4.4, .26, .008, 4, 54, 0, 'Knock Knock', '6 m'], [270, 28, 2.9, .08, .002, 6, 46, 0], [350, 19, 4.6, .26, .008, 4, 58, 0, 'Drumbeat', '8 m'],
      [455, 26, 4.8, .55, .013, 5, 50, 4, 'Dark Water', 'Waves and rocks'], [590, 20, 4.6, .26, .008, 4, 60, 0, 'Lightning, Thunder', '7 m, then 9 m'], [700, 30, 2.9, .08, .002, 6, 48, 0], [795, 19, 4.8, .26, .008, 4, 66, 0, 'The Curtain', '12 m'],
      [980, 24, 5, .7, .014, 5, 52, 2, 'Undertow', 'Big waves. Stay straight'], [1075, 20, 5, .26, .008, 4, 74, 0, 'Thunder Falls', '15 m. A long way down'], [9999, 40, 2.8, .06, .002, 8, 44, 0]] },

  { id: 'edge', canoe: 1, name: 'The Big Edge', grade: 'Falls up to 25 m, only for experts', length: 1420, par: 350, seed: 239, shape: 'alpine', bends: [22, 90, 8, 40], sway: 1, gate: 3, trees: 3, gold: 1, tree: 'palm', ridge: .2, snow: 0, fog: .0042,
    drops: [[170, 8], [370, 12], [580, 10], [640, 14], [900, 18], [1230, 25]], bags: [260, 470, 760, 1010, 1130],
    look: { deep: '#1d6a4c', shallow: '#83bd86', over: .2, rock: ['#45463a', '#66654e', '#8b8868'], soil: '#6a5a30', grass: '#3f8a2c', sky: '#4a9ed8', haze: '#dfeccf', sun: [1.26, 1.12, .82], amb: [.44, .55, .5] },
    reaches: [
      [130, 28, 2.9, .06, .002, 8, 50, 0], [200, 20, 4.6, .26, .008, 5, 62, 0, 'Warm Welcome', '8 m'], [320, 34, 2.9, .06, .002, 9, 54, 0], [405, 20, 4.8, .26, .008, 5, 70, 0, 'Toucan Dive', '12 m'],
      [530, 30, 4.8, .5, .013, 6, 58, 4, 'Root Maze', 'Rocks. Pick a channel'], [680, 21, 4.8, .26, .008, 5, 74, 0, 'Up and Over', '10 m, then 14 m'], [850, 36, 2.9, .06, .002, 9, 56, 0], [940, 21, 5, .26, .008, 5, 82, 0, 'Cloud Maker', '18 m'],
      [1160, 28, 5, .75, .014, 6, 60, 2, 'Last Laugh', 'Big waves. Stay straight'], [1275, 22, 5.2, .26, .007, 5, 96, 0, 'The Big Edge', '25 m. Tilt the nose right down'], [9999, 48, 2.8, .05, .002, 12, 50, 0]] }
);
