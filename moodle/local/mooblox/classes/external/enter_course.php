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

namespace local_mooblox\external;

use core_external\external_api;
use core_external\external_function_parameters;
use core_external\external_single_structure;
use core_external\external_value;
use local_mooblox\local\access;
use local_mooblox\local\guide;
use local_mooblox\local\world_builder;
use local_mooblox\rewards\summary;
use local_mooblox\sea;

defined('MOODLE_INTERNAL') || die();

global $CFG;
require_once($CFG->dirroot . '/course/lib.php');

/**
 * External function local_mooblox_enter_course: everything the world needs to enter a course, logged as a course view.
 *
 * @package    local_mooblox
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class enter_course extends external_api {
    /**
     * Describes the parameters.
     *
     * @return external_function_parameters
     */
    public static function execute_parameters(): external_function_parameters {
        return new external_function_parameters([
            'courseid' => new external_value(PARAM_INT, 'Course id'),
            'sectionid' => new external_value(PARAM_INT, 'Island (section id) picked, 0 for the central island', VALUE_DEFAULT, 0),
        ]);
    }

    /**
     * Enters a course the user may enter now: Moodle's own access check, then the play capability.
     *
     * @param int $courseid course id
     * @param int $sectionid picked island, 0 for the central island
     * @return array
     */
    public static function execute(int $courseid, int $sectionid = 0): array {
        global $USER;
        $params = self::validate_parameters(self::execute_parameters(), ['courseid' => $courseid, 'sectionid' => $sectionid]);
        $course = get_course($params['courseid']);
        $context = \context_course::instance($course->id);
        self::validate_context($context);
        access::require_play($context);

        $world = world_builder::build($course, $USER) + ['guide' => guide::of($course->id, $USER->id)];
        $start = 0;
        foreach ($world['sections'] as $section) {
            if ($section['id'] == $params['sectionid'] && $section['available']) {
                $start = (int) $section['id'];
            }
        }
        course_view($context);
        return [
            'world' => $world,
            'rewards' => summary::build($course->id, $USER->id),
            'sea' => (string) get_user_preferences(sea::PROGRESS . $course->id, ''),
            'sectionid' => $start,
            'urls' => [
                'play' => (new \moodle_url('/local/mooblox/play.php', ['id' => $course->id]))->out(false),
                'course' => (new \moodle_url('/course/view.php', ['id' => $course->id]))->out(false),
            ],
        ];
    }

    /**
     * Describes the return value.
     *
     * @return external_single_structure
     */
    public static function execute_returns(): external_single_structure {
        return new external_single_structure([
            'world' => get_world::execute_returns(),
            'rewards' => get_rewards::execute_returns(),
            'sea' => new external_value(PARAM_RAW, 'What the user met at sea in the course, as JSON, empty when nothing'),
            'sectionid' => new external_value(PARAM_INT, 'Island to land on: the picked section id, 0 for the central island'),
            'urls' => new external_single_structure([
                'play' => new external_value(PARAM_URL, 'URL of the course world'),
                'course' => new external_value(PARAM_URL, 'URL of the Moodle course page'),
            ]),
        ]);
    }
}
