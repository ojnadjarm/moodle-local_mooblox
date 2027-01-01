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

namespace local_mooblox\rewards;

use local_mooblox\sea;

/**
 * The boat parts a user earns: each has its number of level-ups, counted over all the user's courses.
 *
 * @package    local_mooblox
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
final class boat_parts {
    /** @var array<string, array{int, string, string}> Item id => level-ups it takes, its letter and value in the saved boat. */
    public const PARTS = [
        'boat-fox' => [2, 'n', '2'],
        'boat-tallship' => [4, 'b', '3'],
        'boat-puffs' => [6, 'u', '1'],
        'boat-narwhal' => [8, 'b', '4'],
        'boat-trail' => [10, 'r', '1'],
        'boat-skyboat' => [12, 'b', '5'],
    ];

    /**
     * Unlocks every part the user has levelled up enough for, and those their boat already has from where they were free.
     *
     * @param int $courseid course the last level-up came from
     * @param int $userid user id
     */
    public static function grant(int $courseid, int $userid): void {
        global $DB;
        $levels = self::level_ups($userid);
        $owned = self::owned($userid);
        $boat = explode('.', (string) get_user_preferences(sea::BOAT, '', $userid));
        foreach (self::PARTS as $item => [$needed, $letter, $value]) {
            if (($levels >= $needed || in_array($letter . $value, $boat, true)) && !in_array($item, $owned, true)) {
                $DB->insert_record('local_mooblox_unlock', ['userid' => $userid, 'itemkey' => $item, 'courseid' => $courseid,
                    'timeunlocked' => time()]);
            }
        }
    }

    /**
     * The parts the boatyard shows the user.
     *
     * @param int $userid user id
     * @param bool $rewards whether rewards are on where the user is
     * @param bool $free whether every part is free there without them
     * @return array[] part, owned, left (level-ups to go)
     */
    public static function shown(int $userid, bool $rewards, bool $free = catalog::FREE_WITHOUT_REWARDS): array {
        $owned = self::owned($userid);
        $levels = $rewards ? self::level_ups($userid) : 0;
        $shown = [];
        foreach (self::PARTS as $item => [$needed]) {
            $has = in_array($item, $owned, true) || (!$rewards && $free);
            if ($has || $rewards) {
                $left = $has ? 0 : max(1, $needed - $levels);
                $shown[] = ['part' => substr($item, strlen('boat-')), 'owned' => $has, 'left' => $left];
            }
        }
        return $shown;
    }

    /**
     * Whether the user may put a part on: it is nobody's to earn, earned, or free because not all their courses have rewards on.
     *
     * @param int $userid user id
     * @param string $letter letter of the part in the saved boat
     * @param string $value its value
     * @param bool $free whether every part is free where rewards are off
     * @return bool
     */
    public static function allowed(int $userid, string $letter, string $value, bool $free = catalog::FREE_WITHOUT_REWARDS): bool {
        $item = array_search([$letter, $value], array_map(fn($part) => array_slice($part, 1), self::PARTS), true);
        if ($item === false || in_array($item, self::owned($userid), true)) {
            return true;
        }
        $courses = array_keys(enrol_get_users_courses($userid, true, 'id'));
        return $free && (!$courses || array_filter($courses, fn($id) => !course_switch::is_on($id)));
    }

    /**
     * How often the user has levelled up, over all courses; a level lost again still counts.
     *
     * @param int $userid user id
     * @return int
     */
    private static function level_ups(int $userid): int {
        global $DB;
        return (int) $DB->get_field('local_mooblox_xp', 'SUM(peaklevel)', ['userid' => $userid]);
    }

    /**
     * The items the user has unlocked.
     *
     * @param int $userid user id
     * @return string[]
     */
    private static function owned(int $userid): array {
        global $DB;
        return $DB->get_fieldset('local_mooblox_unlock', 'itemkey', ['userid' => $userid]);
    }
}
