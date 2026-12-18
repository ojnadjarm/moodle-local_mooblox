import { readConfig } from './config';
import { courseUrl, fallbackStrings, showFallback } from '../ui/world-fallback';
import { HubPlace } from '../hub/hub-place';
import { brandMark } from '../ui/brand-mark';
import { dismissLoading } from '../ui/loading-screen';
import { WorldShell } from '../shell/world-shell';

/** Composition root: reads the page config; the hub page (index.php) enters the hub island, play.php the course, both through the shell. */
async function boot(): Promise<void> {
  const root = document.getElementById('mooblox-root');
  if (!root) {
    throw new Error('missing #mooblox-root');
  }
  const assets = new URL(/* @vite-ignore */ './assets/', import.meta.url).href;
  const config = readConfig(document.getElementById('mooblox-config')?.textContent);
  const shell = new WorldShell(root, config, assets);
  Object.assign(window, { moobloxShell: shell });
  const hub = config.mode === 'hub';
  try {
    await (hub ? shell.enter(new HubPlace()) : shell.enterCourse(config.courseid));
  } catch (e) {
    showFallback(root, hub ? `${config.wwwroot}/my/courses.php` : courseUrl(config.wwwroot, config.courseid), fallbackStrings(config.strings));
    throw e;
  } finally {
    dismissLoading();
  }
  shell.keep(brandMark(root));
  shell.markEntry();
}

boot().catch((e: unknown) => console.error('mooblox: boot failed', e));
