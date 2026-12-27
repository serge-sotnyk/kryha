// The light of the hour and the weather: the colours everything is baked with.

import type { Look } from '../core/pond.ts';

export interface Light {
  /** The sky from the top down to the horizon. */
  sky: [string, string, string];
  sun: string;
  /** 0: hidden, 1: bright. */
  glow: number;
  /** The far shore, from the farthest to the nearest layer. */
  far: [string, string, string];
  snow: string;
  snowShade: string;
  ice: string;
  iceDeep: string;
  /** What the ice mirrors near the horizon. */
  mirror: string;
  mirrorStrength: number;
  shadow: string;
  shadowStrength: number;
  reed: [string, string];
  /** Windows are lit. */
  lamps: boolean;
  /** How much the far shore dissolves in the air. */
  haze: number;
}

const TIMES: Record<Look['time'], Light> = {
  morning: {
    sky: ['#a9cbdc', '#d5e2e4', '#f8e3cf'], sun: '#fff6e2', glow: 0.75,
    far: ['#b9c7d0', '#93a6b3', '#6f8593'], snow: '#f7f6f3', snowShade: '#cddbe5',
    ice: '#9dc6cb', iceDeep: '#4f8d99', mirror: '#f6e6d8', mirrorStrength: 0.72,
    shadow: '#1d4657', shadowStrength: 0.38, reed: ['#d9c193', '#a08455'], lamps: false, haze: 0.42,
  },
  day: {
    sky: ['#86b6d8', '#b9d8e8', '#e6f1f3'], sun: '#ffffff', glow: 0.45,
    far: ['#a8bfcd', '#7f9aac', '#5c7888'], snow: '#fbfcfc', snowShade: '#cfdfec',
    ice: '#93c4cf', iceDeep: '#3f8496', mirror: '#e9f4f6', mirrorStrength: 0.62,
    shadow: '#17415a', shadowStrength: 0.42, reed: ['#dfc797', '#a48858'], lamps: false, haze: 0.3,
  },
  evening: {
    sky: ['#8fa9c6', '#d9b9b0', '#fbdcb0'], sun: '#fff0c9', glow: 1,
    far: ['#bba5ae', '#94808f', '#6d6274'], snow: '#fbf1e8', snowShade: '#cdc9dd',
    ice: '#a3c4c4', iceDeep: '#48828d', mirror: '#fbdcb8', mirrorStrength: 0.8,
    shadow: '#2b3f5c', shadowStrength: 0.42, reed: ['#ddb981', '#97744a'], lamps: true, haze: 0.38,
  },
  dusk: {
    sky: ['#4f6d90', '#8d9dba', '#dcb9b2'], sun: '#fdf3e0', glow: 0.35,
    far: ['#8794ad', '#647390', '#475672'], snow: '#dbe2ee', snowShade: '#a5b5d0',
    ice: '#7fa6b9', iceDeep: '#37677f', mirror: '#cfb9bf', mirrorStrength: 0.66,
    shadow: '#132a45', shadowStrength: 0.45, reed: ['#b6a081', '#75644c'], lamps: true, haze: 0.4,
  },
};

const grey = (hex: string, to: string, t: number): string => {
  const p = (s: string, i: number): number => parseInt(s.slice(i, i + 2), 16);
  return '#' + [1, 3, 5].map((i) => Math.round(p(hex, i) + (p(to, i) - p(hex, i)) * t).toString(16).padStart(2, '0')).join('');
};

export function lightOf(look: Look): Light {
  const base = TIMES[look.time];
  if (look.weather === 'clear') return base;
  // Falling snow and mist take the colour and the contrast away.
  const dark = look.time === 'dusk';
  const veil = dark ? '#a3aec0' : '#e3e8ea';
  const t = look.weather === 'mist' ? 0.6 : 0.45;
  return {
    ...base,
    sky: [grey(base.sky[0], veil, t), grey(base.sky[1], veil, t), grey(base.sky[2], veil, t * 0.8)],
    far: [grey(base.far[0], veil, t), grey(base.far[1], veil, t * 0.8), grey(base.far[2], veil, t * 0.55)],
    glow: base.glow * (look.weather === 'mist' ? 0.4 : 0.15),
    mirror: grey(base.mirror, veil, 0.6),
    mirrorStrength: base.mirrorStrength * 0.8,
    shadowStrength: base.shadowStrength * 0.7,
    haze: Math.min(0.85, base.haze + (look.weather === 'mist' ? 0.35 : 0.2)),
  };
}
