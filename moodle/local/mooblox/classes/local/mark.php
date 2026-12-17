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

namespace local_mooblox\local;

/**
 * The student's one mark: a destination kept in a user preference, the hub, a course, an island or an activity.
 *
 * @package    local_mooblox
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
final class mark {
    /** Preference name. */
    const NAME = 'local_mooblox_mark';

    /** Longest stored value, in bytes. */
    const MAX = 2048;

    /** Ids each kind of mark carries, in order. */
    const KINDS = [
        'hub' => [],
        'course' => ['course'],
        'island' => ['course', 'section'],
        'activity' => ['course', 'section', 'activity'],
    ];

    /**
     * Cleans a mark: {"kind": hub, course, island or activity} with exactly that kind's positive ids, re-encoded; else ''.
     *
     * @param mixed $value the submitted value
     * @param string $name the preference name
     * @return string
     */
    public static function clean($value, string $name = ''): string {
        if (!is_string($value) || strlen($value) > self::MAX) {
            return '';
        }
        $data = json_decode($value, true, 2);
        $kind = is_array($data) ? ($data['kind'] ?? null) : null;
        if (!is_string($kind) || !isset(self::KINDS[$kind]) || count($data) !== count(self::KINDS[$kind]) + 1) {
            return '';
        }
        $mark = ['kind' => $kind];
        foreach (self::KINDS[$kind] as $key) {
            if (!is_int($data[$key] ?? null) || $data[$key] <= 0) {
                return '';
            }
            $mark[$key] = $data[$key];
        }
        return json_encode($mark);
    }

    /**
     * The user's mark, '' when none.
     *
     * @param int $userid user id
     * @return string
     */
    public static function get(int $userid): string {
        return (string) get_user_preferences(self::NAME, '', $userid);
    }
}
