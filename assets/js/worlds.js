// The words and colours that belong to a scenario but not to its story file.
export const WORLDS = {
  'prison-escape': {
    phrase: 'a prison break', accent: '#f2a552', ground: '#0f1621',
    leave: 'The sirens do not respect second thoughts. Leave now and the searchlights will find you before freedom does.'
  },
  'escape-room-gauntlet': {
    phrase: 'the Midnight Gauntlet', accent: '#e0a94e', ground: '#190e0c',
    leave: 'The house keeps guests who leave early. Walk out now and the clock will strike without you.'
  },
  'zombie-apocalypse': {
    phrase: 'the outbreak', accent: '#ff8a3d', ground: '#1a0f0b',
    leave: 'The horde is extremely supportive of quitting. Step away now and they will personally escort you into the obituary section.'
  },
  'island-survival': {
    phrase: 'a desert island', accent: '#7fcbd8', ground: '#081a20',
    leave: 'The island has no checkout desk. Walk away now and the tide will do the paperwork.'
  },
  'mars-colony': {
    phrase: 'a failing Mars colony', accent: '#f58a5b', ground: '#22110c',
    leave: 'Mars is very strict about resignation letters. Abandon the colony now and the planet will accept yours in the traditional low-oxygen way.'
  }
};

export const ORDER = ['prison-escape', 'escape-room-gauntlet', 'zombie-apocalypse', 'island-survival', 'mars-colony'];

// Where the camera points. The world moves aside for the text on wide screens and up on tall ones.
export function framing(mode) {
  const tall = innerWidth < innerHeight * 0.9;
  if (mode === 'home') return tall ? { sx: 0, sy: 0.2, zoom: 0.72, dim: 1 } : { sx: 0.2, sy: 0.08, zoom: 1, dim: 1 };
  if (mode === 'play') return tall ? { sx: 0, sy: 0.26, zoom: 0.66, dim: 0.95 } : { sx: 0.28, sy: 0, zoom: 1, dim: 1 };
  if (mode === 'result') return tall ? { sx: 0, sy: 0.26, zoom: 0.66, dim: 0.8 } : { sx: 0.28, sy: 0.04, zoom: 1, dim: 0.85 };
  return { sx: 0, sy: 0.05, zoom: 1.05, dim: 0.5, danger: 0, end: 0 };
}
