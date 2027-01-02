import { type Part, type WeaponId } from '../sim';
import { icon } from './icons';

export const slots = ['rifle', 'revolver', 'spear'] as const;
export const weaponNames = { rifle: 'Rifle', revolver: 'Six-shooter', spear: 'Spear' };
export const safe = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

export function label(node: HTMLElement, value: string) {
  if (node.textContent !== value) node.textContent = value;
}

// These nodes are checked on every frame. Avoid rewriting reflected DOM attributes
// while the presentation is unchanged.
export function hide(node: HTMLElement, hidden: boolean) {
  if (node.hidden !== hidden) node.hidden = hidden;
}

// Hand-cut 12 × 18 letter punches. Gaps in the bowls are the bridges that
// hold a real stencil together. The original label remains readable to AT.
const dies: Record<string, string> = {
  '0': 'M5.4 0H3L0 3V15L3 18H5.4V14.5H4V3.5H5.4ZM6.6 0H9L12 3V15L9 18H6.6V14.5H8V3.5H6.6Z',
  '1': 'M1 3L5 0H9V14H12V18H1V14H4.5V5.5L1 7Z',
  '2': 'M0 3L3 0H9L12 3V8L4 13.5V14.5H12V18H0V12L8 6.3V3.5H4V6H0Z',
  '3': 'M0 0H12V4L8 7H10L12 9V15L9 18H3L0 15V12H4V14.5H8V10.5H4V7.5L8 3.5H0Z',
  '4': 'M6.5 0H11V10H12V14H11V18H7V14H0V10L4 0H5.3V6L4 10H7Z',
  '5': 'M0 0H12V3.5H4V7H9.5L12 9.5V15L9 18H2.5L0 15.5V12.5H4V14.5H8V10.5H0Z',
  '6': 'M0 4L4 0H11V3.5H5L4 4.5V7H9.5L12 9.5V15L9 18H3L0 15ZM4 10V14.5H8V10Z',
  '7': 'M0 0H12V4L6 18H1.5L8 3.5H4V6H0Z',
  '8': 'M3 0H9L12 3V7L10 9L12 11V15L9 18H3L0 15V11L2 9L0 7V3ZM4 3.5V7.5H8V3.5ZM4 10.5V14.5H8V10.5Z',
  '9': 'M12 14L8 18H1V14.5H7L8 13.5V11H2.5L0 8.5V3L3 0H9L12 3ZM4 3.5V8H8V3.5Z',
  A: 'M3 0H9L12 18H8L7.5 14H4.5L4 18H0ZM5 10.5H7L6 3Z',
  B: 'M0 0H4V18H0ZM5 0H9L12 3V7L10 9L12 11V15L9 18H5V14.5H8V10.5H5V7.5H8V3.5H5Z',
  C: 'M0 3L3 0H9L12 3V7H8V3.5H4V14.5H8V11H12V15L9 18H3L0 15Z',
  D: 'M0 0H4V18H0ZM5 0H9L12 3V15L9 18H5V14.5H8V3.5H5Z',
  E: 'M0 0H11V3.5H4V7.3H9V10.7H4V14.5H11V18H0Z',
  F: 'M0 0H11V3.5H4V7.5H10V11H4V18H0Z',
  G: 'M0 3L3 0H9L12 3V6H8V3.5H4V14.5H8V11H6V8H12V18H3L0 15Z',
  H: 'M0 0H4V7H8V0H12V18H8V11H4V18H0Z',
  I: 'M0 0H4.5V18H0Z',
  J: 'M8 0H12V15L9 18H3L0 15V10H4V14.5H8Z',
  K: 'M0 0H4V7L8 0H12L7 8L12 18H7.5L4 11V18H0Z',
  L: 'M0 0H4V14H11V18H0Z',
  M: 'M0 0H5L7 8L9 0H14V18H10V8L8 15H6L4 8V18H0Z',
  N: 'M0 0H4L8.5 10V0H12V18H8L3.5 8V18H0Z',
  P: 'M0 0H4V18H0ZM5 0H9L12 3V9L9 12H5V8.5H8V3.5H5Z',
  Q: 'M3 0H9L12 3V14L10.5 15.5L12 18H7.5L7 17H3L0 14V3ZM4 3.5V13.5H5.5L4.5 11H8V3.5Z',
  R: 'M0 0H4V18H0ZM5 0H9L12 3V8L9.5 10.5L12 18H8L5 9V7.5H8V3.5H5Z',
  S: 'M0 3L3 0H9L12 3V6H8V3.5H4V6.5L12 10V15L9 18H3L0 15V12H4V14.5H8V12L0 8Z',
  T: 'M0 0H12V3.5H8V18H4V3.5H0Z',
  U: 'M0 0H4V14.5H8V0H12V15L9 18H3L0 15Z',
  V: 'M0 0H4L6 13L8 0H12L9 18H3Z',
  W: 'M0 0H4L5 10L6 3H8L9 10L10 0H14L12 18H8.5L7 11L5.5 18H2Z',
  X: 'M0 0H4.5L6 5L7.5 0H12L8.3 9L12 18H7.5L6 13L4.5 18H0L3.7 9Z',
  Y: 'M0 0H4L6 7L8 0H12L8 11V18H4V11Z',
  Z: 'M0 0H12V3.5L4.5 14.5H12V18H0V14.5L7.5 3.5H0Z',
  '-': 'M0 7H8V11H0Z',
};
dies.O = dies[0];

export function stencil(text: string) {
  let x = 0;
  const paths = [...text.toUpperCase()].map(c => {
    const path = dies[c] ? `<path transform="translate(${x})" d="${dies[c]}"/>` : '';
    x += c === 'I' ? 6.5 : c === ' ' ? 7 : c === '-' ? 10 : c === 'M' || c === 'W' ? 16 : 14;
    return path;
  }).join('');
  return `<span class="stencil"><span class="sr-only">${safe(text)}</span><svg aria-hidden="true" viewBox="0 0 ${x-2} 18"
    fill="currentColor" fill-rule="evenodd">${paths}</svg></span>`;
}

export function tab(weapon: WeaponId, active: boolean) {
  return `<button class="btn kit-tab" data-action="kit:${weapon}" aria-pressed="${active}">
    ${icon(weapon)}${weaponNames[weapon]}</button>`;
}

export function seal(core: boolean) {
  return `<span class="seal ${core ? 'core' : 'fit'}">${icon(core ? 'carry' : 'fit')}${core ? 'Carry' : 'Fit'}</span>`;
}

// Ground tags and transient fit notices share the same narrow reading area.
export function tagName(part: Part) {
  return part.id === 'magnet_mag' ? 'Magnet Magazine' : part.name;
}

export function origin(part: Part) {
  const mark = { Pipe: 'pipe', Flame: 'flame', Rail: 'rail', Salvage: 'satchel' } as const;
  return `<span class="maker ${part.origin.toLowerCase()}">${icon(mark[part.origin])}${part.origin}</span>`;
}
