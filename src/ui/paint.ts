import type { WeaponId } from '../sim';

// Rag & Bone, study 03. Keep the chipped outer edge fixed as the red paint recedes.
const heart = 'M0 9L5 2L14 0L21 6L28 0L37 2L42 9L40 18L21 37L2 18Z';

export const hearts = `<svg class="hearts" aria-hidden="true" viewBox="0 0 270 77" fill="var(--ink)">
  <path d="M0 32L19 21L8 16L57 16L78 10L76 14L166 9L160 15L239 1L226 11L263 8L248 18L268 24L245 30L252 51L225 48L216 57L180 51L161 63L143 53L67 66L72 61L9 66L18 55L1 52L13 42Z"/>
  <path fill="currentColor" d="M3 26L53 15L24 27ZM67 67L116 59L81 66ZM165 11L199 3L188 9ZM249 36L269 30L258 38Z"/>
  ${Array.from({length:5},(_,i) => `<g transform="translate(${17+47*i} ${23-i*2}) skewX(-9) rotate(${i%2 ? 3 : -4} 20 17)">
    <path d="${heart}" fill="#302f30"/>
    <g class="heart-fill">
      <path d="${heart}" fill="#e85a47"/>
      <path fill="#d94436" d="M2 18L40 12L38 18L21 37Z"/>
      <path fill="#ffb48d" d="M6 10L13 4L17 7L8 12Z"/>
    </g>
    <path d="${heart}" fill="none" stroke="currentColor" stroke-width="2.6"/>
    ${i ? '' : '<path fill="currentColor" d="M18 6L25 5L24 13L31 12V19L24 19V26L18 27L18 19L11 20V13H18Z"/>'}
    <path d="M27 34L34 22L32 30Z"/>
  </g>`).join('')}
  <path d="M118 54L128 56L119 77ZM196 48L200 49L197 63Z"/>
  <circle cx="7" cy="65" r="2"/><circle cx="105" cy="71" r="2"/><circle cx="258" cy="47" r="3"/>
</svg>`;

const profiles = {
  rifle: 'M0 17H6V14H9V17H32V14H42V12H47V8H39L35 10H30V0H35L40 3H51V1H56V3H64V1H69V10H64V8H59V12H65V14H71V17L98 14L100 17L99 28L94 29L75 24H69L66 32L60 31L62 23H54L55 33H44L43 23H31V21H9V23H0Z',
  revolver: 'M2 10H9V6H12V10H36L39 6H58L62 10H68L70 6H76L74 14L78 18L90 33L87 36L73 36L63 24H56L52 28H42L36 23H28V19H2ZM39 12V21H43V12ZM47 12V21H51V12ZM55 12V21H59V12Z',
  spear: 'M0 18L20 5L33 8L24 14H37V11H43V15H88V12H97V15H100V21H97V24H88V21H43V25H37V22H24L33 28L20 31ZM9 18L21 20L29 18L21 16Z',
};

export function silhouette(weapon: WeaponId) {
  const d = profiles[weapon];
  return `<svg aria-hidden="true" class="glyph-${weapon}" viewBox="-7 -7 114 51" fill="var(--ink)"
      fill-rule="evenodd" stroke-linejoin="round">
    <path d="${d}" stroke="var(--ink)" stroke-width="12"/>
    <path d="${d}" stroke="currentColor" stroke-width="6"/>
    <path d="${d}"/>
  </svg>`;
}

export const swipe = `<svg class="ammo-swipe" aria-hidden="true" viewBox="0 0 282 78" fill="var(--ink)">
  <path d="M8 43L23 34L94 26L119 11L121 19L160 1L156 8L204 3L199 22L263 15L258 24L282 22L271 39L278 44L266 56L270 66L216 65L205 71L194 64L184 76L179 70L119 78L128 69L16 75L27 67L0 65L16 54Z"/>
  <path fill="currentColor" d="M100 73L167 68L116 78ZM206 25L264 14L239 23ZM0 71L31 68L20 73Z"/>
  <circle cx="269" cy="62" r="2"/><circle cx="278" cy="67" r="2" fill="currentColor"/>
</svg>`;

export const sack = `<svg class="sack" aria-hidden="true" viewBox="188 10 39 55" fill="var(--fit)">
  <path d="M189 64L202 17L207 11L198 57ZM203 44L212 36L210 30L220 29L219 36L225 40L226 54L203 55Z"/>
  <path d="M208 38L223 35" stroke="var(--ink)" stroke-width="2"/>
</svg>`;

// A drum gets two rows so even its last round has its own stroke.
export function tallies(capacity: number, loaded: number) {
  const rows = capacity > 24 ? 2 : 1;
  const columns = Math.ceil(capacity / rows);
  const step = Math.min(15, 106 / columns);
  const strokes = Array.from({length: capacity}, (_,i) => {
    const x = (i % columns) * step;
    const y = Math.floor(i / columns) * 10;
    return `<path transform="translate(${x} ${y}) scale(${step/12} ${1/rows}) rotate(${i%2 ? -6 : 4})"
      fill="${i < loaded ? 'currentColor' : '#595959'}" d="M1 19L6 1L10 0L7 17Z"/>`;
  });
  return `<svg aria-hidden="true" viewBox="0 0 108 20">${strokes.join('')}</svg>`;
}
