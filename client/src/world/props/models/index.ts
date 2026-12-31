import type { Mover } from '../activity-prop';
import type { Parts } from '../parts';
import { h5pactivity, imscp, lesson, lti, scorm } from './play';
import { book, folder, label, page, resource, subsection, url, video } from './read';
import { assign, quiz, workshop } from './show';
import { bigbluebuttonbn, choice, data, feedback, forum, glossary, wiki } from './together';

/**
 * Lays a model's still parts on `p` in its purpose colour, what only shows from close by on `f`, and returns the pieces that move.
 * Metres before the prop's scale of 1.2; +z faces the kid; about 3.6 wide and 3.3 high, so that no prop hides the stone animal's face.
 */
export type ModelOf = (p: Parts, colour: number, f: Parts) => readonly Mover[];

/** One model per activity kind: every Moodle core module that reaches the world, and `video` for anything that plays. */
export const MODELS: Readonly<Record<string, ModelOf>> = {
  assign, bigbluebuttonbn, book, choice, data, feedback, folder, forum, glossary, h5pactivity, imscp, label, lesson, lti, page, quiz, resource, scorm, subsection, url, video, wiki, workshop,
};
