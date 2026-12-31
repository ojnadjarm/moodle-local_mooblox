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
 * Tests for the hub payload, the course paths read from Path flow and entering a course.
 *
 * @package    local_mooblox
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

namespace local_mooblox\local;

use core_external\external_api;
use local_mooblox\external\enter_course;
use local_mooblox\external\get_hub;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\TestWith;

defined('MOODLE_INTERNAL') || die();

global $CFG;
require_once($CFG->libdir . '/completionlib.php');
require_once($CFG->dirroot . '/cohort/lib.php');

/**
 * Tests for the hub payload, the course paths read from Path flow and entering a course.
 *
 * @package    local_mooblox
 * @category   test
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
#[CoversClass(hub::class)]
#[CoversClass(flow_source::class)]
#[CoversClass(course_list::class)]
#[CoversClass(get_hub::class)]
#[CoversClass(enter_course::class)]
final class hub_test extends \advanced_testcase {
    /** @var string a facade class that does not exist, as when Path flow is not installed */
    private const ABSENT = 'local_flow\no_such_api';

    /**
     * Skips a case that needs Path flow when it is not installed here.
     */
    private function require_flow(): void {
        if (!class_exists(\local_flow\api::class)) {
            $this->markTestSkipped('Path flow (local_flow) is not installed');
        }
    }

    /**
     * Skips a case when the Path flow here does not tell blocked courses yet.
     */
    private function require_blocked(): void {
        if (get_config('local_flow', 'version') < 2026123104) {
            $this->markTestSkipped('This Path flow does not tell blocked courses');
        }
    }

    /**
     * Three courses in a line, each finished by its one page, taken by a cohort of one learner, with a "Next course" lock.
     *
     * @param string $policy open, hidden or enrol
     * @return array courses, learner, path id
     */
    private function path(string $policy): array {
        $this->require_flow();
        $this->setAdminUser();
        $gen = $this->getDataGenerator();
        $courses = [];
        for ($i = 1; $i <= 3; $i++) {
            $course = $gen->create_course(['enablecompletion' => 1, 'fullname' => 'Course ' . $i]);
            $course->page = $gen->create_module('page', ['course' => $course->id, 'completion' => COMPLETION_TRACKING_MANUAL]);
            $courses[] = $course;
        }
        $cohort = $gen->create_cohort();
        $learner = $gen->create_user();
        cohort_add_member($cohort->id, $learner->id);
        $ids = array_column($courses, 'id');
        $path = \local_flow\template\registry::path('linear', 'Onboarding', \context_system::instance()->id, $ids);
        $path = (new \local_flow\store\flow_repository())->save($path->with(['cohortid' => (int) $cohort->id]), 2);
        $service = new \local_flow\service\path_service();
        $service->apply($service->wanted($path->id, ['accesspolicy' => $policy] + $path->to_array()), 2);
        return [$courses, $learner, (int) $path->id];
    }

    /**
     * The learner marks the course's page done.
     *
     * @param \stdClass $course course
     * @param \stdClass $user learner
     */
    private function finish(\stdClass $course, \stdClass $user): void {
        $cm = get_fast_modinfo($course->id)->get_cm($course->page->cmid);
        (new \completion_info(get_course($course->id)))->update_state($cm, COMPLETION_COMPLETE, $user->id);
    }

    /**
     * The hub of the current user through the web service.
     *
     * @return array
     */
    private function hub(): array {
        return external_api::clean_returnvalue(get_hub::execute_returns(), get_hub::execute());
    }

    /**
     * Without Path flow, paths are empty and the courses are the same; nothing throws.
     */
    public function test_absent_flow(): void {
        $this->resetAfterTest();
        $gen = $this->getDataGenerator();
        $student = $gen->create_user();
        foreach (['Volcanoes', 'Oceans'] as $name) {
            $gen->enrol_user($student->id, $gen->create_course(['fullname' => $name])->id, 'student');
        }
        $absent = hub::build($student->id, new flow_source(self::ABSENT));
        $this->assertSame([], $absent['paths']);
        $this->assertEqualsCanonicalizing(['Volcanoes', 'Oceans'], array_column($absent['courses'], 'fullname'));
        $this->assertSame(['open', 'open'], array_column($absent['courses'], 'state'));
        $this->assertSame($absent['courses'], hub::build($student->id)['courses']);
    }

    /**
     * A student on no path gets empty paths and no locked course.
     */
    public function test_no_path(): void {
        $this->resetAfterTest();
        $gen = $this->getDataGenerator();
        $student = $gen->create_and_enrol($gen->create_course(), 'student');
        $this->setUser($student);
        $hub = $this->hub();
        $this->assertSame([], $hub['paths']);
        $this->assertCount(1, $hub['courses']);
        $this->assertSame([], array_filter($hub['courses'], fn($c) => $c['state'] === 'locked'));
        $this->assertSame('', $hub['mark']);
    }

    /**
     * Each lock, before and after the first course is finished.
     *
     * @return array policy, step 2 present before, its enter before, course 2 in courses before
     */
    public static function locks(): array {
        return [
            'open' => ['open', true, true],
            'not enrolled' => ['enrol', true, false],
            'hidden' => ['hidden', false, false],
        ];
    }

    /**
     * Path steps follow Path flow in path order; each lock shows course 2 as the plan says, and all open once course 1 is done.
     *
     * @param string $policy open, hidden or enrol
     * @param bool $present course 2 is a step before course 1 is finished
     * @param bool $enter course 2 can be entered before course 1 is finished
     */
    #[DataProvider('locks')]
    public function test_locks(string $policy, bool $present, bool $enter): void {
        $this->resetAfterTest();
        [$courses, $learner, $pathid] = $this->path($policy);
        $this->setUser($learner);
        $hub = $this->hub();
        $this->assertCount(1, $hub['paths']);
        $path = $hub['paths'][0];
        $this->assertSame($pathid, $path['id']);
        $graph = \local_flow\api::path_graph($pathid, $learner->id);
        $ids = array_column($path['steps'], 'courseid');
        $kept = array_values(array_filter($graph['steps'], fn($s) => in_array($s['courseid'], $ids)));
        $this->assertSame(array_column($kept, 'courseid'), array_column($path['steps'], 'courseid'), 'path order');
        $this->assertSame(array_column($kept, 'state'), array_column($path['steps'], 'state'));
        $this->assertSame(array_column($kept, 'reason'), array_column($path['steps'], 'reason'));

        $steps = array_column($path['steps'], null, 'courseid');
        $listed = array_column($hub['courses'], null, 'id');
        $c2 = $courses[1]->id;
        $this->assertTrue($steps[$courses[0]->id]['enter']);
        $this->assertSame($present, isset($steps[$c2]));
        $this->assertSame($present, isset($listed[$c2]), 'course 2 in courses');
        if ($present) {
            $this->assertSame($enter, $steps[$c2]['enter']);
            $this->assertSame($enter ? 'open' : 'locked', $listed[$c2]['state']);
            $this->assertSame($enter ? '' : $steps[$c2]['reason'], $listed[$c2]['reason']);
            $this->assertStringContainsString('Course 1', $steps[$c2]['reason']);
            $this->assertContains(['from' => (int) $courses[0]->id, 'to' => (int) $c2], $path['links']);
        } else {
            $this->assertSame([], array_filter($path['links'], fn($l) => in_array($c2, [$l['from'], $l['to']])));
        }
        $locked = array_filter($hub['courses'], fn($c) => $c['state'] === 'locked');
        $this->assertCount($present && !$enter ? 2 : 0, $locked, 'courses 2 and 3 grey only under Not enrolled');
        $this->assertCount($present ? 3 : 1, $hub['courses']);

        if (!$enter) {
            try {
                enter_course::execute($c2);
                $this->fail('enter_course let the learner past the lock');
            } catch (\require_login_exception $e) {
                $this->assertInstanceOf(\require_login_exception::class, $e);
            }
        }

        $this->finish($courses[0], $learner);
        $hub = $this->hub();
        $steps = array_column($hub['paths'][0]['steps'], null, 'courseid');
        $this->assertTrue($steps[$c2]['enter']);
        $this->assertSame('upnext', $steps[$c2]['state']);
        $this->assertSame('open', array_column($hub['courses'], null, 'id')[$c2]['state']);
        $this->assertSame($c2, enter_course::execute($c2)['world']['courseid']);
    }

    /**
     * Two paths share a course: closed, it gives one reason, that of the path the student can go on with; one path that
     * cannot be read leaves the other.
     */
    public function test_two_paths(): void {
        $this->resetAfterTest();
        [$courses, $learner, $pathid] = $this->path('enrol');
        $gen = $this->getDataGenerator();
        $extra = $gen->create_course(['enablecompletion' => 1, 'fullname' => 'Extra']);
        $cohort = $gen->create_cohort();
        cohort_add_member($cohort->id, $learner->id);
        $ids = [$extra->id, $courses[2]->id];
        $second = \local_flow\template\registry::path('linear', 'Zebra', \context_system::instance()->id, $ids);
        $second = $second->with(['cohortid' => (int) $cohort->id, 'accesspolicy' => 'enrol']);
        $service = new \local_flow\service\path_service();
        $second = $service->apply($service->wanted(0, $second->to_array(), \context_system::instance()), 2)['id'];
        $this->setUser($learner);

        $hub = $this->hub();
        $this->assertSame([$pathid, $second], array_column($hub['paths'], 'id'));
        $listed = array_column($hub['courses'], null, 'id');
        $this->assertSame('locked', $listed[$courses[2]->id]['state']);
        $this->assertStringContainsString('Extra', $listed[$courses[2]->id]['reason']);
        foreach ($hub['paths'] as $path) {
            $this->assertStringContainsString('Extra', array_column($path['steps'], 'reason', 'courseid')[$courses[2]->id]);
        }

        $broken = new class {
            /** @var int the path that fails */
            public static int $fails = 0;

            /**
             * Path flow's own list.
             *
             * @param int $userid user id
             * @return array[]
             */
            public static function paths_for_user(int $userid): array {
                return \local_flow\api::paths_for_user($userid);
            }

            /**
             * Path flow's own graph, but for the one that fails.
             *
             * @param int $pathid path id
             * @param int $userid user id
             * @return array
             */
            public static function path_graph(int $pathid, int $userid): array {
                if ($pathid === self::$fails) {
                    throw new \coding_exception('broken path');
                }
                return \local_flow\api::path_graph($pathid, $userid);
            }
        };
        $broken::$fails = $pathid;
        $this->assertSame([$second], array_column((new flow_source($broken::class))->paths($learner->id), 'id'));
        $this->assertDebuggingCalled();
    }

    /**
     * Suspends the learner in every enrolment of a course, as a teacher does.
     *
     * @param \stdClass $course course
     * @param \stdClass $user learner
     */
    private function suspend(\stdClass $course, \stdClass $user): void {
        foreach (enrol_get_instances($course->id, true) as $instance) {
            if ($instance->enrol === 'self') {
                enrol_get_plugin('self')->update_user_enrol($instance, $user->id, ENROL_USER_SUSPENDED);
            }
        }
    }

    /**
     * Suspended in one course of an open path: that course is gone, the rest is there, linked and counted without it.
     */
    public function test_suspended_on_an_open_path(): void {
        $this->resetAfterTest();
        [$courses, $learner] = $this->path('open');
        $this->require_blocked();
        $this->suspend($courses[1], $learner);
        $this->setUser($learner);
        $hub = $this->hub();
        $states = array_column($hub['courses'], 'state', 'fullname');
        $this->assertEquals(['Course 1' => 'open', 'Course 3' => 'open'], $states);
        $this->assertSame(['Course 1', 'Course 3'], array_column($hub['paths'][0]['steps'], 'name'));
        $this->assertSame([['from' => (int) $courses[0]->id, 'to' => (int) $courses[2]->id]], $hub['paths'][0]['links']);
    }

    /**
     * Suspended in the current course of a locked path: it stays, locked with "ask your teacher"; the finished one is open,
     * the later one as hidden or as closed as it was.
     *
     * @param string $policy hidden or enrol
     * @param string[] $later state of the course after it, by name
     */
    #[TestWith(['hidden', []])]
    #[TestWith(['enrol', ['Course 3' => 'locked']])]
    public function test_suspended_on_a_locked_path(string $policy, array $later): void {
        $this->resetAfterTest();
        [$courses, $learner, $pathid] = $this->path($policy);
        $this->require_blocked();
        $this->finish($courses[0], $learner);
        $this->suspend($courses[1], $learner);
        $this->setUser($learner);
        $hub = $this->hub();
        $expected = ['Course 1' => 'done', 'Course 2' => 'locked'] + $later;
        $this->assertEquals($expected, array_column($hub['courses'], 'state', 'fullname'));
        $reasons = array_column($hub['courses'], 'reason', 'fullname');
        $this->assertSame('Not open to you. Ask your teacher.', $reasons['Course 2']);
        $step = $hub['paths'][0]['steps'][1];
        $this->assertSame([(int) $courses[1]->id, 'waiting', false], [$step['courseid'], $step['state'], $step['enter']]);
        $this->assertContains(
            ['from' => (int) $courses[0]->id, 'to' => (int) $courses[1]->id],
            $hub['paths'][0]['links']
        );

        $older = new class {
            /**
             * Path flow's own list.
             *
             * @param int $userid user id
             * @return array[]
             */
            public static function paths_for_user(int $userid): array {
                return \local_flow\api::paths_for_user($userid);
            }

            /**
             * Path flow's graph before it told blocked courses.
             *
             * @param int $pathid path id
             * @param int $userid user id
             * @return array
             */
            public static function path_graph(int $pathid, int $userid): array {
                $graph = \local_flow\api::path_graph($pathid, $userid);
                foreach ($graph['steps'] as &$step) {
                    unset($step['blocked']);
                }
                return $graph;
            }
        };
        $steps = (new flow_source($older::class))->paths($learner->id)[0]['steps'];
        $this->assertNotContains((int) $courses[1]->id, array_column($steps, 'courseid'), 'left out as before');

        $this->expectException(\require_login_exception::class);
        enter_course::execute($courses[1]->id);
    }

    /**
     * Site and course badges come back oldest first, a course badge with its course.
     */
    public function test_badges(): void {
        $this->resetAfterTest();
        $this->setAdminUser();
        $gen = $this->getDataGenerator();
        $course = $gen->create_course();
        $student = $gen->create_and_enrol($course, 'student');
        $badges = $gen->get_plugin_generator('core_badges');
        $site = $badges->create_badge(['name' => 'Explorer']);
        $inner = $badges->create_badge(['name' => 'Sailor', 'type' => BADGE_TYPE_COURSE, 'courseid' => $course->id]);
        $badges->create_issued_badge(['badgeid' => $inner->id, 'userid' => $student->id, 'dateissued' => 2000]);
        $badges->create_issued_badge(['badgeid' => $site->id, 'userid' => $student->id, 'dateissued' => 1000]);
        $this->setUser($student);
        $hub = $this->hub();
        $this->assertSame(['Explorer', 'Sailor'], array_column($hub['badges'], 'name'));
        $this->assertSame([0, (int) $course->id], array_column($hub['badges'], 'courseid'));
    }

    /**
     * 100 courses come back in site order with their trophies.
     */
    public function test_hundred_courses(): void {
        $this->resetAfterTest();
        $this->setAdminUser();
        set_config('rewardsdefault', 1, 'local_mooblox');
        $gen = $this->getDataGenerator();
        $student = $gen->create_user();
        $badges = $gen->get_plugin_generator('core_badges');
        $ids = [];
        for ($i = 0; $i < 100; $i++) {
            $course = $gen->create_course(['fullname' => 'Course ' . $i]);
            $gen->enrol_user($student->id, $course->id, 'student');
            if ($i % 10 === 0) {
                $badge = $badges->create_badge(['name' => 'Cup ' . $i, 'type' => BADGE_TYPE_COURSE, 'courseid' => $course->id]);
                $badges->create_issued_badge(['badgeid' => $badge->id, 'userid' => $student->id]);
            }
            $ids[] = (int) $course->id;
        }
        $order = $GLOBALS['DB']->get_fieldset_sql('SELECT id FROM {course} WHERE id <> ? ORDER BY sortorder, id', [SITEID]);
        $this->setUser($student);
        $hub = $this->hub();
        $this->assertCount(100, $hub['courses']);
        $this->assertSame(array_map('intval', $order), array_column($hub['courses'], 'id'));
        $trophies = array_column($hub['courses'], 'trophies', 'id');
        foreach ($ids as $i => $id) {
            $this->assertCount($i % 10 === 0 ? 1 : 0, $trophies[$id]);
        }
    }

    /**
     * enter_course logs a course view, lands on the central island unless an available island was picked.
     */
    public function test_enter_course(): void {
        $this->resetAfterTest();
        $gen = $this->getDataGenerator();
        $course = $gen->create_course(['numsections' => 2]);
        $student = $gen->create_and_enrol($course, 'student');
        $section = get_fast_modinfo($course)->get_section_info(2);
        $this->setUser($student);
        $sink = $this->redirectEvents();
        $entered = external_api::clean_returnvalue(enter_course::execute_returns(), enter_course::execute($course->id));
        $events = array_filter($sink->get_events(), fn($e) => $e instanceof \core\event\course_viewed);
        $this->assertCount(1, $events);
        $this->assertSame((int) $course->id, $entered['world']['courseid']);
        $this->assertSame(0, $entered['sectionid']);
        $this->assertNull($entered['world']['guide']);
        $this->assertStringContainsString('/local/mooblox/play.php?id=' . $course->id, $entered['urls']['play']);
        $this->assertSame((int) $section->id, enter_course::execute($course->id, $section->id)['sectionid']);
        $this->assertSame(0, enter_course::execute($course->id, 999999)['sectionid']);
    }

    /**
     * enter_course refuses a user who is not enrolled.
     */
    public function test_enter_course_refuses_not_enrolled(): void {
        $this->resetAfterTest();
        $gen = $this->getDataGenerator();
        $course = $gen->create_course();
        $this->setUser($gen->create_user());
        $this->expectException(\require_login_exception::class);
        enter_course::execute($course->id);
    }
}
