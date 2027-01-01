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
 * The egg in the hub, a user preference: '' while courses are left, ready once all are finished, hatched once the student saw it.
 *
 * @package    local_mooblox
 * @copyright  2027 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
final class egg {
    /** Preference name. */
    const NAME = 'local_mooblox_egg';

    /** All courses were finished; it hatches when the student comes near. */
    const READY = 'ready';

    /** It hatched, for good. */
    const HATCHED = 'hatched';

    /**
     * The user's egg; the first time every course is done it becomes ready, and a later course does not take that back.
     *
     * @param int $userid user id
     * @param array[] $courses rows of the hub, each with its state
     * @return string '', ready or hatched
     */
    public static function of(int $userid, array $courses): string {
        $egg = self::get($userid);
        if ($egg === '' && $courses && array_unique(array_column($courses, 'state')) === ['done']) {
            set_user_preference(self::NAME, self::READY, $userid);
            return self::READY;
        }
        return $egg;
    }

    /**
     * Cleans what the client sends: only a ready egg can hatch, anything else leaves it as it is.
     *
     * @param mixed $value the submitted value
     * @param string $name the preference name
     * @return string
     */
    public static function clean($value, string $name = ''): string {
        global $USER;
        $egg = self::get($USER->id);
        return $value === self::HATCHED && $egg === self::READY ? self::HATCHED : $egg;
    }

    /**
     * What is stored for the user, '' when nothing.
     *
     * @param int $userid user id
     * @return string
     */
    private static function get(int $userid): string {
        return (string) get_user_preferences(self::NAME, '', $userid);
    }
}
