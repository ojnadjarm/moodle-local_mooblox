import { AjaxGateway } from '../moodle/ajax-gateway';
import { keepSessionAlive } from '../moodle/session-keeper';
import { readConfig, type PlayConfig } from './config';
import { courseUrl, fallbackStrings, showFallback } from '../ui/world-fallback';
import { startHub } from './hub';
import { brandMark } from '../ui/brand-mark';
import { dismissLoading } from '../ui/loading-screen';
import { WorldShell } from '../shell/world-shell';

const SESSION_TOUCH_MS = 5 * 60 * 1000;

/** Composition root: reads the page config; the hub page builds the hub, play.php enters the course through the shell. */
async function boot(): Promise<void> {
  const root = document.getElementById('mooblox-root');
  if (!root) {
    throw new Error('missing #mooblox-root');
  }
  const assets = new URL(/* @vite-ignore */ './assets/', import.meta.url).href;
  const config = readConfig(document.getElementById('mooblox-config')?.textContent);
  if (config.mode === 'hub') {
    try {
      await openHub(root, config, assets);
    } catch (e) {
      showFallback(root, `${config.wwwroot}/my/courses.php`, fallbackStrings(config.strings));
      throw e;
    } finally {
      dismissLoading();
    }
    brandMark(root);
    return;
  }
  const shell = new WorldShell(root, config, assets);
  Object.assign(window, { moobloxShell: shell });
  try {
    await shell.enterCourse(config.courseid);
  } catch (e) {
    showFallback(root, courseUrl(config.wwwroot, config.courseid), fallbackStrings(config.strings));
    throw e;
  } finally {
    dismissLoading();
  }
  shell.keep(brandMark(root));
}

/** Builds the hub with a portal to every course the user can play. */
async function openHub(root: HTMLElement, config: PlayConfig, assets: string): Promise<void> {
  const gateway = new AjaxGateway(config);
  keepSessionAlive(gateway, SESSION_TOUCH_MS, (e) => console.error('mooblox: session touch failed', e));
  const deps = { gateway, strings: config.strings, assets, avatar: config.avatar, sound: config.sound, from: config.courseid, navigate: (url: string) => location.assign(url) };
  Object.assign(window, { mooblox: await startHub(root, deps) });
}

boot().catch((e: unknown) => console.error('mooblox: boot failed', e));
