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
 * Tests for the local_mooblox_get_course_islands external function.
 *
 * @package    local_mooblox
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

namespace local_mooblox\external;

use core_external\external_api;
use PHPUnit\Framework\Attributes\CoversClass;

defined('MOODLE_INTERNAL') || die();

global $CFG;
require_once($CFG->libdir . '/completionlib.php');

/**
 * Tests for the local_mooblox_get_course_islands external function.
 *
 * @package    local_mooblox
 * @category   test
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
#[CoversClass(get_course_islands::class)]
final class get_course_islands_test extends \advanced_testcase {
    /**
     * Each island counts its tracked activities done and in total; a restricted island is unavailable with its reason.
     */
    public function test_islands(): void {
        $this->resetAfterTest();
        $gen = $this->getDataGenerator();
        $course = $gen->create_course(['enablecompletion' => 1, 'numsections' => 2]);
        $student = $gen->create_and_enrol($course, 'student');
        $done = $gen->create_module('page', ['course' => $course->id, 'section' => 1, 'completion' => COMPLETION_TRACKING_MANUAL]);
        $gen->create_module('page', ['course' => $course->id, 'section' => 1, 'completion' => COMPLETION_TRACKING_MANUAL]);
        $gen->create_module('page', ['course' => $course->id, 'section' => 1]);
        $restriction = json_encode(\core_availability\tree::get_root_json([
            \availability_date\condition::get_json('>=', time() + DAYSECS),
        ]));
        $section = get_fast_modinfo($course)->get_section_info(2);
        $GLOBALS['DB']->set_field('course_sections', 'availability', $restriction, ['id' => $section->id]);
        rebuild_course_cache($course->id, true);
        $cm = get_fast_modinfo($course)->get_cm($done->cmid);
        (new \completion_info($course))->update_state($cm, COMPLETION_COMPLETE, $student->id);

        $this->setUser($student);
        $islands = external_api::clean_returnvalue(
            get_course_islands::execute_returns(),
            get_course_islands::execute($course->id)
        );
        $this->assertSame([0, 1, 2], array_column($islands, 'number'));
        $this->assertSame([1, 2], [$islands[1]['done'], $islands[1]['total']]);
        $this->assertSame([true, ''], [$islands[1]['available'], $islands[1]['reason']]);
        $this->assertSame((int) $section->id, $islands[2]['id']);
        $this->assertFalse($islands[2]['available']);
        $this->assertNotSame('', $islands[2]['reason']);
    }

    /**
     * A user who is not enrolled is refused.
     */
    public function test_refuses_not_enrolled(): void {
        $this->resetAfterTest();
        $course = $this->getDataGenerator()->create_course();
        $this->setUser($this->getDataGenerator()->create_user());
        $this->expectException(\require_login_exception::class);
        get_course_islands::execute($course->id);
    }
}
