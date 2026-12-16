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

namespace local_mooblox;

/**
 * The sea's preferences: the kid's boat and flag, and the sea progress kept per course.
 *
 * @package    local_mooblox
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class sea {
    /** @var string Boat preference name. */
    const BOAT = 'local_mooblox_boat';

    /** @var string Prefix of the per-course sea progress preference (the course id follows). */
    const PROGRESS = 'local_mooblox_sea_';

    /** @var string Boat value: hull, sail and trim colours, sail pattern, 16 x 12 flag pixels in base 8. */
    const BOAT_FORMAT = '/^h[0-9a-f]{6}\.s[0-9a-f]{6}\.t[0-9a-f]{6}\.p[0-2]\.f[0-7]{192}$/';

    /** @var string Keys of the progress object: the sea memory and the logbook of one course. */
    const PROGRESS_KEY = '/^mooblox-sea(-log)?-\d+$/';

    /** @var int Largest progress value kept (bytes). */
    const PROGRESS_MAX = 65536;

    /**
     * Cleans a boat value: valid as is, anything else ''.
     *
     * @param mixed $value the submitted value
     * @param string $name the preference name
     * @return string
     */
    public static function clean_boat($value, string $name = ''): string {
        return is_string($value) && preg_match(self::BOAT_FORMAT, $value) ? $value : '';
    }

    /**
     * Cleans a sea progress value: a JSON object of memory and logbook by key, re-encoded; anything else ''.
     *
     * @param mixed $value the submitted value
     * @param string $name the preference name
     * @return string
     */
    public static function clean_progress($value, string $name = ''): string {
        if (!is_string($value) || strlen($value) > self::PROGRESS_MAX) {
            return '';
        }
        $data = json_decode($value, true, 8);
        if (!is_array($data) || array_is_list($data) && $data !== []) {
            return '';
        }
        foreach ($data as $key => $part) {
            if (!is_string($key) || !preg_match(self::PROGRESS_KEY, $key) || !is_array($part)) {
                return '';
            }
        }
        return json_encode((object) $data, JSON_UNESCAPED_UNICODE);
    }

    /**
     * Returns the names of the user's sea progress preferences.
     *
     * @param int $userid user id
     * @return string[]
     */
    public static function progress_names(int $userid): array {
        global $DB;
        $like = $DB->sql_like('name', ':name');
        $params = ['userid' => $userid, 'name' => $DB->sql_like_escape(self::PROGRESS) . '%'];
        return $DB->get_fieldset_select('user_preferences', 'name', "userid = :userid AND $like", $params);
    }
}
