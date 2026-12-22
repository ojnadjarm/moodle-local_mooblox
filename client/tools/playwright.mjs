// Loads playwright-core from PLAYWRIGHT_CORE or the global Playwright MCP install (no npm dependency). A headless browser never gets pointer lock.
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

export async function loadChromium() {
  const guess = join(dirname(dirname(process.execPath)), 'lib/node_modules/@playwright/mcp/node_modules/playwright-core/index.mjs');
  const path = process.env.PLAYWRIGHT_CORE ?? guess;
  if (!existsSync(path)) {
    throw new Error(`playwright-core not found at ${path}; set PLAYWRIGHT_CORE`);
  }
  const chromium = (await import(path)).chromium;
  return {
    launch: async (options = {}) => {
      const browser = await chromium.launch(options);
      if (options.headless === false) return browser;
      const open = browser.newContext.bind(browser);
      browser.newContext = async (...args) => {
        const context = await open(...args);
        await noPointerLock(context);
        return context;
      };
      return browser;
    },
  };
}

/** Refuses pointer lock in every page of `context`: a locked headless shell floods the page with phantom mousemoves and stalls it (T2733). */
export async function noPointerLock(context) {
  await context.addInitScript(() => {
    Element.prototype.requestPointerLock = () => Promise.reject(new DOMException('pointer lock is off in test rigs', 'NotSupportedError'));
  });
}
