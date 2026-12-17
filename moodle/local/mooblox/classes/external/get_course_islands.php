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
use core_external\external_multiple_structure;
use core_external\external_single_structure;
use core_external\external_value;
use local_mooblox\local\access;
use local_mooblox\local\world_builder;

/**
 * External function local_mooblox_get_course_islands: one course's islands for the hub book and the teleporter menu.
 *
 * @package    local_mooblox
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class get_course_islands extends external_api {
    /**
     * Describes the parameters.
     *
     * @return external_function_parameters
     */
    public static function execute_parameters(): external_function_parameters {
        return new external_function_parameters([
            'courseid' => new external_value(PARAM_INT, 'Course id'),
        ]);
    }

    /**
     * Returns the islands (sections) of a course the user may enter, with tracked activities done and in total.
     *
     * @param int $courseid course id
     * @return array[]
     */
    public static function execute(int $courseid): array {
        global $USER;
        $params = self::validate_parameters(self::execute_parameters(), ['courseid' => $courseid]);
        $course = get_course($params['courseid']);
        $context = \context_course::instance($course->id);
        self::validate_context($context);
        access::require_play($context);

        $islands = [];
        foreach (world_builder::build($course, $USER)['sections'] as $section) {
            $tracked = array_filter($section['modules'], fn(array $module): bool => $module['completion'] > 0);
            $islands[] = [
                'id' => (int) $section['id'],
                'number' => (int) $section['number'],
                'name' => $section['name'],
                'done' => count(array_filter($tracked, fn(array $module): bool => $module['done'])),
                'total' => count($tracked),
                'available' => $section['available'],
                'reason' => $section['lock'],
            ];
        }
        return $islands;
    }

    /**
     * Describes the return value.
     *
     * @return external_multiple_structure
     */
    public static function execute_returns(): external_multiple_structure {
        return new external_multiple_structure(new external_single_structure([
            'id' => new external_value(PARAM_INT, 'Section id'),
            'number' => new external_value(PARAM_INT, 'Section number'),
            'name' => new external_value(PARAM_TEXT, 'Section name'),
            'done' => new external_value(PARAM_INT, 'Tracked activities done'),
            'total' => new external_value(PARAM_INT, 'Tracked activities'),
            'available' => new external_value(PARAM_BOOL, 'Whether the user can open it'),
            'reason' => new external_value(PARAM_TEXT, 'Short lock reason, empty when open'),
        ]), 'Islands in course order');
    }
}
