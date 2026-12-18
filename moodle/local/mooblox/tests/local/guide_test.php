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
 * Tests for the guide that feeds the Next mark.
 *
 * @package    local_mooblox
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

namespace local_mooblox\local;

use core_external\external_api;
use local_mooblox\external\get_world;
use local_mooblox\rewards\course_settings;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\DataProvider;

defined('MOODLE_INTERNAL') || die();

global $CFG;
require_once($CFG->libdir . '/completionlib.php');
require_once($CFG->dirroot . '/course/lib.php');

/**
 * Tests for the guide that feeds the Next mark.
 *
 * @package    local_mooblox
 * @category   test
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
#[CoversClass(guide::class)]
#[CoversClass(flow_source::class)]
#[CoversClass(course_settings::class)]
#[CoversClass(get_world::class)]
final class guide_test extends \advanced_testcase {
    /** @var string a facade class that does not exist, as when Path flow is not installed */
    private const ABSENT = 'local_flow\no_such_api';

    /**
     * A course with a tracked page, an untracked page and a second tracked page, and an enrolled student.
     *
     * @return array course, student, cmids in course order
     */
    private function course(): array {
        $gen = $this->getDataGenerator();
        $course = $gen->create_course(['enablecompletion' => 1]);
        $student = $gen->create_and_enrol($course, 'student');
        $cmids = [];
        foreach ([COMPLETION_TRACKING_MANUAL, COMPLETION_TRACKING_NONE, COMPLETION_TRACKING_MANUAL] as $tracking) {
            $cmids[] = (int) $gen->create_module('page', ['course' => $course->id, 'completion' => $tracking])->cmid;
        }
        return [$course, $student, $cmids];
    }

    /**
     * Turns the course's Path flow into a guided flow in course order.
     *
     * @param int $courseid course id
     */
    private function guided_flow(int $courseid): void {
        $service = new \local_flow\service\course_flow_service($courseid);
        $data = $service->load()['flow'];
        $data['mode'] = \local_flow\model\flow::MODE_GUIDED;
        $service->apply($service->wanted($data), get_admin()->id);
    }

    /**
     * Skips a case that needs Path flow when it is not installed here.
     */
    private function require_flow(): void {
        if (!class_exists(\local_flow\api::class)) {
            $this->markTestSkipped('Path flow (local_flow) is not installed');
        }
    }

    /**
     * Without Path flow nothing throws, and version.php does not depend on it.
     */
    public function test_absent_flow(): void {
        $this->resetAfterTest();
        [$course, $student] = $this->course();
        $source = new flow_source(self::ABSENT);
        $this->assertFalse($source->available());
        $this->assertNull($source->course_flow($course->id, $student->id));
        $this->assertNull(guide::of($course->id, $student->id, $source));

        $plugin = new \stdClass();
        require(__DIR__ . '/../../version.php');
        $this->assertArrayNotHasKey('local_flow', $plugin->dependencies ?? []);
    }

    /**
     * A new course reads the setting off; so does a row written before the setting existed.
     */
    public function test_setting_off_by_default(): void {
        global $DB;
        $this->resetAfterTest();
        $gen = $this->getDataGenerator();
        $this->assertSame(0, course_settings::get($gen->create_course()->id)['guide']);
        $upgraded = $gen->create_course();
        $DB->insert_record('local_mooblox_course', ['courseid' => $upgraded->id, 'weekdays' => 3, 'timemodified' => time()]);
        $this->assertSame(0, course_settings::get($upgraded->id)['guide']);
    }

    /**
     * Path flow state by setting.
     *
     * @return array flow, setting, expected source
     */
    public static function cases(): array {
        return [
            'absent, off' => ['absent', 0, null],
            'absent, on' => ['absent', 1, 'sequence'],
            'no guided flow, off' => ['free', 0, null],
            'no guided flow, on' => ['free', 1, 'sequence'],
            'guided flow, off' => ['guided', 0, 'flow'],
            'guided flow, on: the flow wins' => ['guided', 1, 'flow'],
        ];
    }

    /**
     * The guide is the flow when there is one, else the setting's course order, else none.
     *
     * @param string $flow absent, free or guided
     * @param int $setting the course's "Guide to activities"
     * @param string|null $expected the guide's source, null for none
     */
    #[DataProvider('cases')]
    public function test_guide(string $flow, int $setting, ?string $expected): void {
        $this->resetAfterTest();
        $this->setAdminUser();
        [$course, $student, $cmids] = $this->course();
        if ($flow !== 'absent') {
            $this->require_flow();
        }
        if ($flow === 'guided') {
            $this->guided_flow($course->id);
        }
        course_settings::save($course->id, (object) ['enabled' => 0, 'weekdays' => 0, 'goal' => 0, 'guide' => $setting]);
        $source = $flow === 'absent' ? new flow_source(self::ABSENT) : new flow_source();
        $guide = guide::of($course->id, $student->id, $source);
        $this->assertSame($expected, $guide['source'] ?? null);
        $this->assertSame($expected === 'flow' ? $cmids[0] : null, $guide['next'] ?? null);
    }

    /**
     * The flow's next is the first open, tracked, not-done activity step in flow order, and moves on completion.
     */
    public function test_flow_next_moves_on(): void {
        $this->resetAfterTest();
        $this->require_flow();
        $this->setAdminUser();
        [$course, $student, $cmids] = $this->course();
        $this->guided_flow($course->id);
        $source = new flow_source();
        $next = fn() => $source->course_flow($course->id, $student->id)['next'];
        $this->assertSame($cmids[0], $next());

        $completion = new \completion_info($course);
        $completion->update_state(get_fast_modinfo($course)->get_cm($cmids[0]), COMPLETION_COMPLETE, $student->id);
        $this->assertSame($cmids[2], $next(), 'the untracked page is skipped');

        $completion->update_state(get_fast_modinfo($course)->get_cm($cmids[2]), COMPLETION_COMPLETE, $student->id);
        $this->assertNull($next());
    }

    /**
     * The flow's sections come in flow order, a hidden one left out, and reach get_world's guide.
     */
    public function test_flow_sections(): void {
        $this->resetAfterTest();
        $this->require_flow();
        $this->setAdminUser();
        [$course, $student] = $this->course();
        course_create_sections_if_missing($course, [1, 2, 3]);
        \core_courseformat\formatactions::section($course)->update(get_fast_modinfo($course)->get_section_info(2), ['visible' => 0]);
        $this->guided_flow($course->id);
        $ids = [];
        foreach (get_fast_modinfo($course)->get_section_info_all() as $section) {
            if ($section->section != 2) {
                $ids[] = (int) $section->id;
            }
        }
        $this->assertSame($ids, (new flow_source())->course_flow($course->id, $student->id)['sections']);

        $this->setUser($student);
        $world = external_api::clean_returnvalue(get_world::execute_returns(), get_world::execute($course->id));
        $this->assertSame($ids, $world['guide']['sections']);
    }

    /**
     * get_world carries the guide: null with the setting off, sequence with it on.
     */
    public function test_get_world_guide(): void {
        $this->resetAfterTest();
        [$course, $student] = $this->course();
        $this->setUser($student);
        $world = fn() => external_api::clean_returnvalue(get_world::execute_returns(), get_world::execute($course->id));
        $this->assertNull($world()['guide']);
        course_settings::save($course->id, (object) ['enabled' => 0, 'weekdays' => 0, 'goal' => 0, 'guide' => 1]);
        $this->assertSame(['source' => 'sequence', 'next' => null, 'sections' => []], $world()['guide']);
    }
}
