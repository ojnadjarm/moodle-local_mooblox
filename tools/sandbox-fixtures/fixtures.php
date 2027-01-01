<?php
// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// Moodle is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Moodle.  If not, see <https://www.gnu.org/licenses/>.

/**
 * Mooblox hub fixtures on the sandbox: students with 0 to 100 courses and a 6-course Path flow path with a lock switch.
 *
 * Usage (from the env root, as www-data): php fixtures.php [--lock=open|hidden|enrol] [--finish=N] [--reset-path] [--bonus=add|remove]
 *        [--cove=hidden|shown]
 *
 * @package    local_mooblox
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

define('CLI_SCRIPT', true);
require(getcwd() . '/config.php');
require_once($CFG->libdir . '/clilib.php');
require_once($CFG->libdir . '/completionlib.php');
require_once($CFG->dirroot . '/course/lib.php');
require_once($CFG->dirroot . '/user/lib.php');
require_once($CFG->dirroot . '/cohort/lib.php');

[$options] = cli_get_params(['lock' => '', 'finish' => 0, 'reset-path' => false, 'bonus' => '', 'cove' => '', 'help' => false], ['h' => 'help']);
if (get_config('local_mooblox', 'fixturesite') !== $CFG->wwwroot) {
    cli_problem('Refused: this site is not marked as the Mooblox sandbox (local_mooblox/fixturesite must equal its wwwroot).');
    exit(3);
}
if ($options['cove'] !== '' && !in_array($options['cove'], ['hidden', 'shown'], true)) {
    cli_error('--cove must be hidden or shown', 2);
}
if ($options['lock'] !== '' && !in_array($options['lock'], ['open', 'hidden', 'enrol'], true)) {
    cli_error('--lock must be open, hidden or enrol', 2);
}
\core\session\manager::set_user(get_admin());
set_config('enablecompletion', 1);

/** Courses per fixture student. */
const MBX_FX_COUNTS = [0, 1, 3, 10, 12, 40, 100];
/** Name of the fixture path. */
const MBX_FX_PATH = 'Mooblox voyage (fixture)';
/** Name of the second path, for the student on two. */
const MBX_FX_STARS = 'Star islands (fixture)';

/**
 * The fixture category, made once.
 *
 * @return int category id
 */
function mbx_fx_category(): int {
    global $DB;
    $id = $DB->get_field('course_categories', 'id', ['idnumber' => 'mbx-fx']);
    return $id ?: (int) \core_course_category::create(['name' => 'Mooblox fixtures', 'idnumber' => 'mbx-fx'])->id;
}

/**
 * A course with completion and one tracked page per section, made once.
 *
 * @param string $shortname short name
 * @param string $fullname full name
 * @param int $categoryid category
 * @param string[] $pages page name per section, from section 1
 * @return stdClass course
 */
function mbx_fx_course(string $shortname, string $fullname, int $categoryid, array $pages): stdClass {
    global $DB;
    if ($course = $DB->get_record('course', ['shortname' => $shortname])) {
        return $course;
    }
    $course = create_course((object) ['shortname' => $shortname, 'fullname' => $fullname, 'category' => $categoryid,
        'enablecompletion' => 1, 'numsections' => count($pages), 'format' => 'topics',
        'summary' => 'Fixture course for the Mooblox hub.', 'summaryformat' => FORMAT_HTML]);
    foreach (array_values($pages) as $i => $name) {
        create_module((object) ['modulename' => 'page', 'course' => $course->id, 'section' => $i + 1, 'visible' => 1,
            'name' => $name, 'introeditor' => ['text' => '', 'format' => FORMAT_HTML, 'itemid' => 0],
            'content' => '<p>' . s($name) . '</p>', 'contentformat' => FORMAT_HTML, 'display' => 5, 'printintro' => 0,
            'printlastmodified' => 0, 'completion' => COMPLETION_TRACKING_MANUAL]);
    }
    return get_course($course->id);
}

/**
 * A manual-auth student, made once.
 *
 * @param string $username user name
 * @param string $firstname first name
 * @return int user id
 */
function mbx_fx_user(string $username, string $firstname): int {
    global $CFG, $DB;
    if ($id = $DB->get_field('user', 'id', ['username' => $username, 'deleted' => 0])) {
        return (int) $id;
    }
    $password = (string) getenv('MOOBLOX_FIXTURES_PASSWORD');
    if ($password === '') {
        cli_error('MOOBLOX_FIXTURES_PASSWORD is needed to make ' . $username);
    }
    return user_create_user((object) ['username' => $username, 'password' => $password, 'auth' => 'manual',
        'confirmed' => 1, 'mnethostid' => $CFG->mnet_localhost_id, 'firstname' => $firstname, 'lastname' => 'Fixture',
        'email' => $username . '@example.invalid']);
}

/**
 * Enrols a user as a student through the course's manual instance, once.
 *
 * @param int $courseid course id
 * @param int $userid user id
 */
function mbx_fx_enrol(int $courseid, int $userid): void {
    global $DB;
    $plugin = enrol_get_plugin('manual');
    $instance = $DB->get_record('enrol', ['courseid' => $courseid, 'enrol' => 'manual'], '*', IGNORE_MULTIPLE);
    if (!$instance) {
        $instance = $DB->get_record('enrol', ['id' => $plugin->add_default_instance(get_course($courseid))]);
    }
    if (!$DB->record_exists('user_enrolments', ['enrolid' => $instance->id, 'userid' => $userid])) {
        $plugin->enrol_user($instance, $userid, (int) $DB->get_field('role', 'id', ['shortname' => 'student']));
    }
}

/**
 * Takes a user out of the course's manual instance when enrolled there.
 *
 * @param int $courseid course id
 * @param int $userid user id
 */
function mbx_fx_unenrol(int $courseid, int $userid): void {
    global $DB;
    $instance = $DB->get_record('enrol', ['courseid' => $courseid, 'enrol' => 'manual'], '*', IGNORE_MULTIPLE);
    if ($instance && $DB->record_exists('user_enrolments', ['enrolid' => $instance->id, 'userid' => $userid])) {
        enrol_get_plugin('manual')->unenrol_user($instance, $userid);
    }
}

$category = mbx_fx_category();
$courses = [];
for ($i = 1; $i <= 100; $i++) {
    $courses[] = mbx_fx_course(
        sprintf('mbx-fx-%03d', $i),
        sprintf('Fixture course %03d', $i),
        $category,
        ['Start', 'Explore']
    );
}
$courses = array_values($DB->get_records_list('course', 'id', array_column($courses, 'id'), 'sortorder, id', 'id'));
foreach (MBX_FX_COUNTS as $count) {
    $userid = mbx_fx_user('agent-fx-c' . $count, 'Courses' . $count);
    foreach ($courses as $i => $course) {
        if ($i < $count) {
            mbx_fx_enrol((int) $course->id, $userid);
        } else {
            mbx_fx_unenrol((int) $course->id, $userid);
        }
    }
    cli_writeln(sprintf('agent-fx-c%-3d id %-5d %d courses', $count, $userid, $count));
}

$pathcourses = [];
for ($i = 1; $i <= 6; $i++) {
    $pathcourses[] = mbx_fx_course('mbx-fx-path-' . $i, 'Voyage ' . $i, $category, ['Finish voyage ' . $i]);
}
// Voyage 1's second island opens once its first page is done: a section unlock beside the course unlock (T2775).
$first = $pathcourses[0];
if (!$DB->record_exists('course_sections', ['course' => $first->id, 'name' => 'Treasure cove'])) {
    $gate = array_values(get_fast_modinfo($first->id)->get_instances_of('page'))[0];
    $cove = course_create_section($first->id);
    course_update_section($first->id, $cove, ['name' => 'Treasure cove', 'availability' => json_encode(
        \core_availability\tree::get_root_json([\availability_completion\condition::get_json($gate->id, COMPLETION_COMPLETE)])
    )]);
    create_module((object) ['modulename' => 'page', 'course' => $first->id, 'section' => $cove->section, 'visible' => 1,
        'name' => 'Treasure map', 'introeditor' => ['text' => '', 'format' => FORMAT_HTML, 'itemid' => 0],
        'content' => '<p>Treasure map</p>', 'contentformat' => FORMAT_HTML, 'display' => 5, 'printintro' => 0,
        'printlastmodified' => 0, 'completion' => COMPLETION_TRACKING_NONE]);
}
// Untracked, so "Finish voyage 1" alone still finishes the course.
$map = array_values(array_filter(get_fast_modinfo($first->id)->get_instances_of('page'), fn($cm) => $cm->name === 'Treasure map'));
if ($map && $map[0]->completion != COMPLETION_TRACKING_NONE) {
    $DB->set_field('course_modules', 'completion', COMPLETION_TRACKING_NONE, ['id' => $map[0]->id]);
    rebuild_course_cache($first->id, true);
}
$learner = mbx_fx_user('agent-fx-path', 'Voyager');
$cohortid = $DB->get_field('cohort', 'id', ['idnumber' => 'mbx-fx-path']);
if (!$cohortid) {
    $cohortid = cohort_add_cohort((object) ['contextid' => context_system::instance()->id, 'name' => 'Mooblox voyage fixture',
        'idnumber' => 'mbx-fx-path']);
}
if (!cohort_is_member($cohortid, $learner)) {
    cohort_add_member($cohortid, $learner);
}

$repository = new \local_flow\store\flow_repository();
$service = new \local_flow\service\path_service();
$path = null;
foreach ($repository->paths() as $candidate) {
    if ($candidate->name === MBX_FX_PATH) {
        $path = $candidate;
    }
}
if (!$path) {
    $draft = \local_flow\template\registry::path(
        'linear',
        MBX_FX_PATH,
        context_system::instance()->id,
        array_column($pathcourses, 'id')
    );
    $path = $repository->save($draft->with(['cohortid' => (int) $cohortid]), get_admin()->id);
    $options['lock'] = $options['lock'] ?: 'open';
}
if ($options['lock'] !== '') {
    $data = ['accesspolicy' => $options['lock']] + $path->to_array();
    $result = $service->apply($service->wanted($path->id, $data), get_admin()->id);
    if ($result['skipped']) {
        cli_problem('Path flow skipped: ' . json_encode($result['skipped']));
    }
    $path = $service->get($path->id);
}

if ($options['reset-path']) {
    foreach ($pathcourses as $course) {
        $cmids = array_keys(get_fast_modinfo($course->id)->get_cms());
        [$insql, $params] = $DB->get_in_or_equal($cmids ?: [0], SQL_PARAMS_NAMED);
        $DB->delete_records_select(
            'course_modules_completion',
            "userid = :userid AND coursemoduleid $insql",
            ['userid' => $learner] + $params
        );
        $DB->delete_records('course_completions', ['userid' => $learner, 'course' => $course->id]);
    }
    cache::make('core', 'completion')->purge();
    cache::make('core', 'coursecompletion')->purge();
    // A course that opened stays open: the path starts over only for who is not in it.
    $lock = new \local_flow\path\lock_enrolment();
    foreach ($pathcourses as $course) {
        $instance = $lock->instance((int) $course->id, (int) $path->id);
        if ($instance && $DB->record_exists('user_enrolments', ['enrolid' => $instance->id, 'userid' => $learner])) {
            enrol_get_plugin('self')->unenrol_user($instance, $learner);
        }
    }
    $lock->sync_path((int) $path->id);
    cli_writeln('agent-fx-path: no path course finished');
}
// A course that changes shape (T2806): an open section "Bonus bay" with one page added to Voyage 1, or taken away.
$bonus = $DB->get_record('course_sections', ['course' => $first->id, 'name' => 'Bonus bay']);
if ($options['bonus'] === 'add' && !$bonus) {
    $bay = course_create_section($first->id);
    course_update_section($first->id, $bay, ['name' => 'Bonus bay']);
    create_module((object) ['modulename' => 'page', 'course' => $first->id, 'section' => $bay->section, 'visible' => 1,
        'name' => 'Bonus page', 'introeditor' => ['text' => '', 'format' => FORMAT_HTML, 'itemid' => 0],
        'content' => '<p>Bonus page</p>', 'contentformat' => FORMAT_HTML, 'display' => 5, 'printintro' => 0,
        'printlastmodified' => 0, 'completion' => COMPLETION_TRACKING_NONE]);
    cli_writeln('Voyage 1: Bonus bay added');
}
if ($options['bonus'] === 'remove' && $bonus) {
    course_delete_section($first->id, $bonus, true, false);
    cli_writeln('Voyage 1: Bonus bay removed');
}
// Treasure cove's lock shown greyed out (shown) or the section hidden entirely until it opens (hidden, T2807).
if ($options['cove'] !== '') {
    $cove = $DB->get_record('course_sections', ['course' => $first->id, 'name' => 'Treasure cove'], '*', MUST_EXIST);
    $tree = json_decode($cove->availability);
    $tree->showc = array_fill(0, count($tree->c), $options['cove'] === 'shown');
    course_update_section($first->id, $cove, ['availability' => json_encode($tree)]);
    cli_writeln('Voyage 1: Treasure cove ' . ($options['cove'] === 'shown' ? 'shown locked' : 'hidden until it opens'));
}
if ($options['finish']) {
    $course = $pathcourses[(int) $options['finish'] - 1];
    $cm = array_values(get_fast_modinfo($course->id)->get_instances_of('page'))[0];
    (new completion_info($course))->update_state($cm, COMPLETION_COMPLETE, $learner);
    cli_writeln('agent-fx-path finished ' . $course->fullname);
}

// A student on two paths that share Voyage 2: "Mooblox voyage", its first course done, and "Star islands", not begun.
$stars = [
    mbx_fx_course('mbx-fx-star-1', 'Star island', $category, ['Finish star island']),
    $pathcourses[1],
    mbx_fx_course('mbx-fx-star-2', 'Moon island', $category, ['Finish moon island']),
];
$both = mbx_fx_user('agent-fx-two', 'Twopaths');
$starcohort = $DB->get_field('cohort', 'id', ['idnumber' => 'mbx-fx-star']) ?: cohort_add_cohort((object) [
    'contextid' => context_system::instance()->id, 'name' => 'Star islands fixture', 'idnumber' => 'mbx-fx-star']);
if (!array_filter($repository->paths(), fn($p) => $p->name === MBX_FX_STARS)) {
    $draft = \local_flow\template\registry::path('linear', MBX_FX_STARS, context_system::instance()->id, array_column($stars, 'id'));
    $data = $draft->with(['cohortid' => (int) $starcohort, 'accesspolicy' => 'enrol'])->to_array();
    $service->apply($service->wanted(0, $data, context_system::instance()), get_admin()->id);
}
foreach ([$cohortid, $starcohort] as $id) {
    if (!cohort_is_member($id, $both)) {
        cohort_add_member($id, $both);
    }
}
$cm = array_values(get_fast_modinfo($first->id)->get_instances_of('page'))[0];
(new completion_info($first))->update_state($cm, COMPLETION_COMPLETE, $both);
cli_writeln('agent-fx-two id ' . $both);
foreach (\local_flow\api::paths_for_user($both) as $summary) {
    $steps = \local_flow\api::path_graph($summary['id'], $both)['steps'];
    cli_writeln('  ' . $summary['name'] . ': ' . implode(', ', array_map(fn($s) => $s['name'] . ' ' . $s['state'], $steps)));
}

cli_writeln(sprintf(
    'agent-fx-path id %d, path %d "%s", lock %s, courses %s',
    $learner,
    $path->id,
    $path->name,
    $path->accesspolicy,
    implode(' ', array_column($pathcourses, 'id'))
));
foreach (\local_flow\api::path_graph((int) $path->id, $learner)['steps'] as $step) {
    cli_writeln(sprintf('  %d %-9s %-8s %s', $step['courseid'], $step['name'], $step['state'], $step['reason']));
}
cli_writeln('Hub: ' . (new moodle_url('/local/mooblox/index.php'))->out(false));
