import { injectStyle, UI_FONT } from './style';

const CSS = `
.mooblox-next-pill { display: inline-flex; align-items: center; gap: 4px; padding: 2px 10px 2px 6px; border-radius: 999px; background: #ff8a00;
  color: #fff; font: 900 13px/1.3 ${UI_FONT}; letter-spacing: .02em; white-space: nowrap; box-shadow: inset 0 -2px 0 rgba(122, 58, 0, .35); }
.mooblox-next-pill svg { width: 14px; height: 14px; flex: none; }
`;

/** The orange gem of the Next marker, as an inline icon. */
export const NEXT_GEM = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5 20 12l-8 10.5L4 12z" fill="#ffd27a"/><path d="M12 1.5 20 12h-8zM4 12h8v10.5z" fill="#fff" opacity=".55"/></svg>';

/** A small orange "Next" pill with the gem, the same sign the world's marker shows. */
export function nextPill(label: string): HTMLElement {
  injectStyle('mooblox-next-pill-style', CSS);
  const pill = document.createElement('span');
  pill.className = 'mooblox-next-pill';
  pill.innerHTML = NEXT_GEM;
  pill.append(label);
  return pill;
}
