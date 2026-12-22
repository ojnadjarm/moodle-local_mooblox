import type { Mover } from '../activity-prop';
import type { Parts } from '../parts';
import { h5pactivity, imscp, lesson, lti, scorm } from './play';
import { book, folder, label, page, resource, subsection, url, video } from './read';
import { assign, quiz, workshop } from './show';
import { bigbluebuttonbn, choice, data, feedback, forum, glossary, wiki } from './together';

/** Lays a model's still parts on `p` in its purpose colour and returns the pieces that move. Metres; +z faces the kid; about 3.6 wide and 4 high. */
export type ModelOf = (p: Parts, colour: number) => readonly Mover[];

/** One model per activity kind: every Moodle core module that reaches the world, and `video` for anything that plays. */
export const MODELS: Readonly<Record<string, ModelOf>> = {
  assign, bigbluebuttonbn, book, choice, data, feedback, folder, forum, glossary, h5pactivity, imscp, label, lesson, lti, page, quiz, resource, scorm, subsection, url, video, wiki, workshop,
};
