// The object every neighbour is known by. No people in this game: a sledge
// left on the bank says who has come. The same drawing is used in the menus
// and, as a picture, on the snow beside the house.

import type { Rival } from '../core/rivals.ts';

const INK = '#12303e';
/** Drawn in a square of 64 with the ground at y = 58. */
const DRAWINGS: Record<Rival['id'], string> = {
  // A sledge.
  tymko: `<path d="M8 52q-4 0-4-5t5-6" fill="none" stroke="${INK}" stroke-width="3"/><path d="M7 54h48" stroke="${INK}" stroke-width="3.4"/><path d="M17 53V40M45 53V40" stroke="#7a522e" stroke-width="4"/>
    <path d="M10 39h42" stroke="#d99a4e" stroke-width="6"/><path d="M12 32.500h38" stroke="#b2264e" stroke-width="5"/><path d="M9 38Q3 26 14 18" fill="none" stroke="#2c5f98" stroke-width="2.2"/>`,
  // A postbag.
  olia: `<path d="M17 28Q32 2 47 28" fill="none" stroke="#7a522e" stroke-width="4"/><rect x="9" y="26" width="46" height="31" rx="5" fill="#2c5f98"/><path d="M9 31q23 20 46 0v-1q0-4-5-4H14q-5 0-5 4z" fill="#4279b5"/>
    <rect x="28" y="36" width="8" height="9" rx="1.5" fill="#f4b921"/><path d="M17 27l5-9 14 4-2 5z" fill="#fbfbf8" stroke="${INK}" stroke-width="1.3"/>`,
  // A bucket with a short winter rod.
  panas: `<path d="M13 28h32l-4 29H17z" fill="#8fa9b5"/><path d="M13 28h32l-.8 6H13.800z" fill="#b9ccd4"/><path d="M14 28Q29 8 44 28" fill="none" stroke="${INK}" stroke-width="2.4"/>
    <path d="M38 56L58 14" stroke="#7a522e" stroke-width="3.4"/><path d="M58 14q4 14-2 24" fill="none" stroke="${INK}" stroke-width="1.2"/><circle cx="55.5" cy="40" r="3" fill="#b2264e"/><path d="M20 42q8-6 14 0-6 6-14 0l-4-3v6z" fill="#fbfbf8"/>`,
  // An anvil with a hammer.
  hnat: `<path d="M6 27h42q8 0 10-5v13H42q-3 8 5 12v5H15v-5q9-5 6-12Q8 36 6 27z" fill="#3b4a54"/><path d="M6 27h42q8 0 10-5v5H8z" fill="#6b7d88"/><path d="M12 52h38v6H12z" fill="#7a522e"/>
    <path d="M22 24L40 8" stroke="#a87439" stroke-width="4"/><path d="M34 3l11 11" stroke="${INK}" stroke-width="9"/>`,
  // A straw hive.
  motria: `<path d="M12 54Q10 18 32 12q22 6 20 42z" fill="#e0ad4f"/><g fill="none" stroke="#a87432" stroke-width="2.2"><path d="M20 21q12 5 24 0M15 31q17 6 34 0M12.5 41q19.5 7 39 0"/></g><path d="M7 56h50" stroke="#7a522e" stroke-width="5"/>
    <path d="M27 54v-4q0-5 5-5t5 5v4z" fill="${INK}"/><path d="M32 12V7" stroke="#a87432" stroke-width="4"/>`,
  // A sack of flour.
  lukash: `<path d="M17 24Q4 40 10 55q22 5 44 0 6-15-7-31z" fill="#efe6d2"/><path d="M47 24q13 16 7 31-7 2-14 2.300Q50 40 41 24z" fill="#d5c6a6"/><path d="M19 23Q13 13 22 9q5 3 10 0 5 3 10 0 9 4 3 14z" fill="#efe6d2"/>
    <path d="M17 24h30" stroke="#b2264e" stroke-width="4"/><path d="M31 32v18M31 37l-6-4M31 37l6-4M31 43l-6-4M31 43l6-4M31 49l-6-4M31 49l6-4" stroke="#c08a35" stroke-width="2.2" fill="none"/>`,
  // A wooden set square with compasses.
  sofiia: `<path d="M8 57V12l45 45zM18 47h11L18 36z" fill="#e0ad4f" fill-rule="evenodd"/><path d="M8 22h4M8 30h4M8 38h4M8 46h4" stroke="#7a522e" stroke-width="1.8"/>
    <path d="M44 12L33 40M44 12l13 27" stroke="${INK}" stroke-width="3.2"/><circle cx="44" cy="11" r="4.5" fill="#b2264e"/><path d="M38 28q7 3 13 0" stroke="${INK}" stroke-width="2" fill="none"/>`,
  // A lantern.
  ovsii: `<path d="M20 20Q32-4 44 20" fill="none" stroke="${INK}" stroke-width="2.6"/><path d="M22 20h20l-3-7H25z" fill="#3b4a54"/><path d="M19 27q-3 11 3 21h20q6-10 3-21l-4-7H23z" fill="#fdf0c4"/><path d="M32 30q8 10 0 16-8-6 0-16z" fill="#f4b921"/>
    <path d="M19 27q-3 11 3 21M45 27q3 11-3 21M20 34h24" stroke="${INK}" stroke-width="1.8" fill="none"/><path d="M18 48h28v9H18z" fill="#3b4a54"/>`,
};

const svg = (id: Rival['id'], attributes: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" stroke-linecap="round" stroke-linejoin="round" ${attributes}>${DRAWINGS[id]}</svg>`;

export const emblem = (id: Rival['id']): string => svg(id, 'class="emblem" aria-hidden="true"');

/** The same as a picture for the canvas. */
export function emblemPicture(id: Rival['id']): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg(id, 'width="256" height="256"'))}`;
  return new Promise((resolve, reject) => {
    image.onload = () => resolve(image);
    image.onerror = reject;
  });
}
