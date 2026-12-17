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
 * The student's one mark: a destination kept in a user preference, the hub or a course with an optional island and activity.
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

    /** Optional ids a course mark may carry. */
    const PARTS = ['section', 'activity'];

    /**
     * Cleans a mark: {"hub":true} or {"course":id} with optional section and activity ids, re-encoded; anything else ''.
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
        if (!is_array($data)) {
            return '';
        }
        if (($data['hub'] ?? null) === true && count($data) === 1) {
            return json_encode(['hub' => true]);
        }
        if (!self::id($data['course'] ?? null)) {
            return '';
        }
        $mark = ['course' => $data['course']];
        foreach (self::PARTS as $part) {
            if (array_key_exists($part, $data)) {
                if (!self::id($data[$part])) {
                    return '';
                }
                $mark[$part] = $data[$part];
            }
        }
        return count($mark) === count($data) ? json_encode($mark) : '';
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

    /**
     * Whether a value is a positive integer id.
     *
     * @param mixed $value value
     * @return bool
     */
    private static function id($value): bool {
        return is_int($value) && $value > 0;
    }
}
