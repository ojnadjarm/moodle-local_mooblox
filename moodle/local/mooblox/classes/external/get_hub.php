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
use local_mooblox\local\hub;

/**
 * External function local_mooblox_get_hub: the current user's courses, course paths, badges, mark and egg.
 *
 * @package    local_mooblox
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class get_hub extends external_api {
    /**
     * Describes the parameters.
     *
     * @return external_function_parameters
     */
    public static function execute_parameters(): external_function_parameters {
        return new external_function_parameters([]);
    }

    /**
     * Returns the current user's hub.
     *
     * @return array
     */
    public static function execute(): array {
        global $USER;
        self::validate_context(\context_system::instance());
        if (!get_config('local_mooblox', 'enabled')) {
            throw new \moodle_exception('disabled', 'local_mooblox');
        }
        return hub::build($USER->id);
    }

    /**
     * Describes the return value.
     *
     * @return external_single_structure
     */
    public static function execute_returns(): external_single_structure {
        $course = get_courses::execute_returns()->content;
        $course->keys += [
            'state' => new external_value(PARAM_ALPHA, 'open, locked (a path course not open to the user yet) or done'),
            'reason' => new external_value(PARAM_TEXT, 'Path flow\'s reason for a locked course, empty otherwise'),
        ];
        return new external_single_structure([
            'courses' => new external_multiple_structure($course, 'Courses in site order'),
            'paths' => new external_multiple_structure(new external_single_structure([
                'id' => new external_value(PARAM_INT, 'Path id'),
                'name' => new external_value(PARAM_TEXT, 'Path name'),
                'steps' => new external_multiple_structure(new external_single_structure([
                    'courseid' => new external_value(PARAM_INT, 'Course id'),
                    'name' => new external_value(PARAM_TEXT, 'Course name'),
                    'order' => new external_value(PARAM_INT, 'Place in the path, from 0'),
                    'state' => new external_value(PARAM_ALPHA, 'Path flow\'s state: done, upnext, open or waiting'),
                    'reason' => new external_value(PARAM_TEXT, 'Path flow\'s reason why it waits, empty when it does not'),
                    'enforced' => new external_value(PARAM_BOOL, 'Whether Moodle enforces the path\'s order here'),
                    'enter' => new external_value(PARAM_BOOL, 'Whether Moodle lets the user into the course now'),
                    'progress' => new external_value(PARAM_INT, 'Percent done'),
                ]), 'Course steps in path order'),
                'links' => new external_multiple_structure(new external_single_structure([
                    'from' => new external_value(PARAM_INT, 'Course id'),
                    'to' => new external_value(PARAM_INT, 'Course id'),
                ]), 'Links between the path\'s courses'),
            ]), 'Course paths the user takes, empty without Path flow'),
            'badges' => new external_multiple_structure(new external_single_structure([
                'badgeid' => new external_value(PARAM_INT, 'Badge id'),
                'name' => new external_value(PARAM_RAW, 'Badge name (plain text)'),
                'image' => new external_value(PARAM_URL, 'Badge image URL'),
                'timeissued' => new external_value(PARAM_INT, 'When the badge was issued'),
                'courseid' => new external_value(PARAM_INT, 'Course of a course badge, 0 for a site badge'),
            ]), 'Site and course badges the user holds, oldest first'),
            'boats' => get_rewards::parts_structure('the boatyard'),
            'kids' => get_rewards::parts_structure('the tailor'),
            'mark' => new external_value(PARAM_RAW, 'The user\'s mark as JSON, empty when none'),
            'egg' => new external_value(PARAM_ALPHA, 'The egg: ready (every course was finished), hatched, or empty'),
        ]);
    }
}
