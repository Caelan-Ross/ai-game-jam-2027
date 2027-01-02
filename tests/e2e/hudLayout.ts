import { expect, type Page } from '@playwright/test';

export const hudSizes = [[1280, 720], [2560, 1440], [1920, 1080], [1024, 768]];

export async function checkLayout(page: Page, selector: string) {
  const problems = await page.locator(selector).evaluateAll(nodes => {
    const visible = nodes.filter(node => node.getClientRects().length && getComputedStyle(node).visibility === 'visible');
    const issues: string[] = [];
    for (const [i, el] of visible.entries()) {
      const a = el.getBoundingClientRect();
      if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight
        || el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) {
        issues.push(el.className + ' clipped');
      }
      for (const other of visible.slice(i + 1)) {
        const b = other.getBoundingClientRect();
        if (a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom) {
          issues.push(el.className + ' overlaps ' + other.className);
        }
      }
    }
    return issues;
  });
  expect(problems).toEqual([]);
}

/** Except for the reticle, keep the middle 80% of the view clear, including prompts.
 * The combat canvas carries temporary, world-projected hits and enemy markers. */
export async function expectClearView(page: Page) {
  const plates = '.hud-layer > :not(canvas,.overlay-backdrop,.reticle,.optic-mark)';
  await checkLayout(page, plates + ',.reticle');
  await checkLayout(page, '.weapon-slot kbd,.part-chip,.hud-feedback');
  const intrusions = await page.locator(plates).evaluateAll(nodes => {
    const visible = nodes.filter(n => n.getClientRects().length && getComputedStyle(n).visibility === 'visible');
    return visible.filter(n => {
      const box = n.getBoundingClientRect();
      return box.bottom > innerHeight * 0.06 && box.top < innerHeight * 0.86;
    }).map(n => n.className);
  });
  expect(intrusions).toEqual([]);
}
