import { CompletionState, CompletionTracking, type Activity, type Section, type WorldData } from '../domain/types';

const ICONS = import.meta.glob('./icons/*.svg', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const PURPOSE: Record<string, string> = {
  assign: 'assessment', bigbluebuttonbn: 'communication', book: 'content', choice: 'communication', data: 'collaboration', feedback: 'communication',
  folder: 'content', forum: 'collaboration', glossary: 'collaboration', h5pactivity: 'interactivecontent', imscp: 'interactivecontent', label: 'content',
  lesson: 'interactivecontent', lti: 'other', page: 'content', quiz: 'assessment', resource: 'content', scorm: 'interactivecontent', subsection: 'content',
  url: 'content', wiki: 'collaboration', workshop: 'assessment', attendance: 'administration', board: 'collaboration', game: 'interactivecontent',
};
let next = 100;

export function activity(modname: string, name: string, more: Partial<Activity> & { done?: boolean } = {}): Activity {
  const id = next++;
  return {
    id, sectionId: 0, modname, name, url: modname === 'label' ? '' : `https://moodle.example/mod/${modname}/view.php?id=${id}`,
    purpose: PURPOSE[modname] ?? 'other', iconUrl: ICONS[`./icons/${modname}.svg`] ?? '', available: true, availableInfo: '', lock: '',
    completion: { tracking: CompletionTracking.Automatic, state: more.done ? CompletionState.Complete : CompletionState.Incomplete, automatic: true },
    dates: [], media: null, ...more,
  };
}

const video = { media: { type: 'file', mimetype: 'video/mp4', src: 'https://moodle.example/v.mp4' } } as const;

/** Extra islands of so many activities each. */
const many = (list: string): [string, Activity[]][] => list.split(',').filter(Boolean).map((n, i) => {
  const kinds = ['page', 'book', 'quiz', 'forum', 'url', 'assign', 'choice', 'wiki', 'h5pactivity', 'data', 'glossary', 'lesson', 'scorm', 'folder', 'workshop'];
  return [`More ${i}`, Array.from({ length: +n }, (_, k) => activity(kinds[k % kinds.length]!, `Activity ${k + 1}`))];
});

/** A course with one island of each mix, the first the one the picture is taken on. */
export function course(): WorldData {
  const plan: [string, Activity[]][] = [
    ['Welcome', [activity('label', 'Welcome aboard!')]],
    ['Rocks', [
      activity('data', 'Rock collection', { done: true }), activity('glossary', 'Rock glossary', { done: true }), activity('forum', 'Rock forum'),
      activity('subsection', 'Side quest'), activity('wiki', 'Rock wiki'), activity('quiz', 'Rock quiz'),
    ]],
    ['Volcanoes', [
      activity('quiz', 'Volcano quiz'),
      activity('book', 'Inside a volcano', { done: true }),
      activity('resource', 'Eruption film', { ...video, done: true }),
      activity('assign', 'Send your volcano'),
      activity('forum', 'Lava talk'),
      activity('lesson', 'Climb the crater'),
      activity('url', 'Volcanoes today'),
    ]],
    ['Oceans', [activity('scorm', 'Tide lab'), activity('wiki', 'Our reef'), activity('feedback', 'How was it?'), activity('board', 'Idea board'), activity('page', 'Deep water')]],
    ['Forests', [activity('glossary', 'Tree words'), activity('h5pactivity', 'Leaf game'), activity('data', 'Leaf collection'), activity('choice', 'Pick a tree'), activity('workshop', 'Rate a poster')]],
    ...many(new URLSearchParams(location.search).get('more') ?? '12,10'),
  ];
  // ?list=quiz,page!,book#|url: islands of these kinds; ! finished, # locked, "video" a film.
  const list = new URLSearchParams(location.search).get('list');
  if (list) plan.splice(1, plan.length, ...list.split('|').map((l, i): [string, Activity[]] => [`Island ${i + 1}`, l.split(',').map((k) => {
    const kind = k.replace(/[!#]/g, '');
    const label: Record<string, string> = { video: 'Eruption film', bigbluebuttonbn: 'Live class', h5pactivity: 'Leaf game', lti: 'Star lab', imscp: 'Rock pages', data: 'Collection', label: 'Welcome' };
    return activity(kind === 'video' ? 'resource' : kind, label[kind] ?? kind[0]!.toUpperCase() + kind.slice(1), { ...(kind === 'video' ? video : {}), done: k.includes('!'), ...(k.includes('#') ? { available: false } : {}) });
  })]));
  const sections = plan.map(([name, list], i): Section => ({
    id: 500 + i, number: i, name, available: true, availableInfo: '', lock: '', activities: list.map((a) => ({ ...a, sectionId: 500 + i })),
  }));
  return { courseId: 7, courseName: 'Our Planet', firstName: 'Mia', sections, nextChange: 0, guide: null };
}

/** Every activity that reaches the world, by what a kid does there; plugins the default stands in for last. */
export function groups(): { title: string; list: Activity[] }[] {
  return [
    { title: 'Read and watch', list: [activity('book', 'Book'), activity('page', 'Page'), activity('resource', 'File'), activity('resource', 'File: a video', video), activity('folder', 'Folder'), activity('url', 'URL')] },
    { title: 'Show what you know', list: [activity('quiz', 'Quiz'), activity('assign', 'Assignment'), activity('workshop', 'Workshop')] },
    { title: 'Play and explore', list: [activity('lesson', 'Lesson'), activity('h5pactivity', 'H5P'), activity('scorm', 'SCORM'), activity('imscp', 'IMS package'), activity('lti', 'External tool')] },
    { title: 'Together', list: [activity('forum', 'Forum'), activity('wiki', 'Wiki'), activity('glossary', 'Glossary'), activity('data', 'Database'), activity('choice', 'Choice'), activity('feedback', 'Feedback'), activity('bigbluebuttonbn', 'BigBlueButton')] },
    { title: 'Around the course', list: [activity('subsection', 'Subsection'), activity('label', 'Text and media')] },
    { title: 'Any other plugin', list: [activity('board', 'Board'), activity('game', 'Game'), activity('attendance', 'Attendance')] },
  ];
}
