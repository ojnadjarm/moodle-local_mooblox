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
 * What the student last saw locked, so the world tells an unlock once: course ids (scope 0) or a course's section ids.
 *
 * @package    local_mooblox
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
final class seen_locks {
    /** Preference name prefix; the scope follows (0 for the courses, else the course id). */
    const PREFIX = 'local_mooblox_locked_';

    /** Longest stored value, in bytes. */
    const MAX = 1333;

    /**
     * Cleans a value: a JSON list of positive ids, re-encoded; anything else ''.
     *
     * @param mixed $value the submitted value
     * @param string $name the preference name
     * @return string
     */
    public static function clean($value, string $name = ''): string {
        if (!is_string($value) || strlen($value) > self::MAX) {
            return '';
        }
        $ids = json_decode($value, true, 2);
        if (!is_array($ids) || !array_is_list($ids)) {
            return '';
        }
        foreach ($ids as $id) {
            if (!is_int($id) || $id <= 0) {
                return '';
            }
        }
        return json_encode($ids);
    }

    /**
     * Returns the names of the user's seen-locks preferences.
     *
     * @param int $userid user id
     * @return string[]
     */
    public static function names(int $userid): array {
        global $DB;
        $like = $DB->sql_like('name', ':name');
        $params = ['userid' => $userid, 'name' => $DB->sql_like_escape(self::PREFIX) . '%'];
        return $DB->get_fieldset_select('user_preferences', 'name', "userid = :userid AND $like", $params);
    }
}
