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

use local_mooblox\character;
use local_mooblox\sea;

/**
 * The boat parts and clothes a user earns: each has its number of level-ups, counted over all the user's courses.
 *
 * @package    local_mooblox
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
final class showpieces {
    /** @var array<string, array{int, string, string}> Item id => level-ups it takes, its letter in the saved boat and value. */
    public const BOATS = [
        'boat-fox' => [2, 'n', '2'],
        'boat-tallship' => [4, 'b', '3'],
        'boat-puffs' => [6, 'u', '1'],
        'boat-narwhal' => [8, 'b', '4'],
        'boat-trail' => [10, 'r', '1'],
        'boat-skyboat' => [12, 'b', '5'],
    ];

    /** @var array<string, array{int, string, string}> Item id => level-ups it takes, its field in the saved character and value. */
    public const KIDS = [
        'kid-starry' => [1, 'paint', 'starry'],
        'kid-goggles' => [3, 'head', 'goggles'],
        'kid-stormcoat' => [5, 'top', 'stormcoat'],
        'kid-whiskers' => [6, 'paint', 'whiskers'],
        'kid-cape' => [7, 'back', 'cape'],
        'kid-starskirt' => [8, 'bottom', 'starskirt'],
        'kid-fox' => [9, 'suit', 'fox'],
        'kid-flyer' => [10, 'top', 'flyer'],
        'kid-dragon' => [11, 'suit', 'dragon'],
        'kid-trekpack' => [12, 'back', 'trekpack'],
        'kid-shark' => [13, 'suit', 'shark'],
        'kid-drawcape' => [14, 'back', 'drawcape'],
        'kid-wings' => [15, 'back', 'wings'],
    ];

    /**
     * Unlocks everything the user has levelled up enough for, and all they already wear or sail from where it was free.
     *
     * @param int $courseid course the last level-up came from
     * @param int $userid user id
     */
    public static function grant(int $courseid, int $userid): void {
        global $DB;
        $levels = self::level_ups($userid);
        $boat = explode('.', (string) get_user_preferences(sea::BOAT, '', $userid));
        $kid = json_decode((string) get_user_preferences(character::PREFERENCE, '', $userid), true);
        $items = array_filter(wardrobe::look($userid));
        foreach (self::BOATS as $item => [$needed, $letter, $value]) {
            if ($levels >= $needed || in_array($letter . $value, $boat, true)) {
                $items[] = $item;
            }
        }
        foreach (self::KIDS as $item => [$needed, $field, $value]) {
            if ($levels >= $needed || (is_array($kid) && ($kid[$field] ?? '') === $value)) {
                $items[] = $item;
            }
        }
        foreach (array_diff($items, self::owned($userid)) as $item) {
            $DB->insert_record('local_mooblox_unlock', ['userid' => $userid, 'itemkey' => $item, 'courseid' => $courseid,
                'timeunlocked' => time()]);
        }
    }

    /**
     * What the boatyard (`boats`) and the tailor (`kids`) show the user.
     *
     * @param int $userid user id
     * @param bool $rewards whether rewards are on where the user is
     * @param bool $free whether everything is free there without them
     * @return array[][] boats and kids, each a list of part, owned, left (level-ups to go)
     */
    public static function shown(int $userid, bool $rewards, bool $free = catalog::FREE_WITHOUT_REWARDS): array {
        $owned = self::owned($userid);
        $levels = $rewards ? self::level_ups($userid) : 0;
        $shown = ['boats' => [], 'kids' => []];
        foreach (['boats' => self::BOATS, 'kids' => self::KIDS] as $kind => $items) {
            foreach ($items as $item => [$needed]) {
                $has = in_array($item, $owned, true) || (!$rewards && $free);
                if ($has || $rewards) {
                    $left = $has ? 0 : max(1, $needed - $levels);
                    $shown[$kind][] = ['part' => explode('-', $item)[1], 'owned' => $has, 'left' => $left];
                }
            }
        }
        return $shown;
    }

    /**
     * Whether the user may put something on: it is nobody's to earn, earned, or free because not all their courses have rewards on.
     *
     * @param int $userid user id
     * @param string $slot letter in the saved boat, or field in the saved character
     * @param string $value its value
     * @param bool $free whether everything is free where rewards are off
     * @return bool
     */
    public static function allowed(int $userid, string $slot, string $value, bool $free = catalog::FREE_WITHOUT_REWARDS): bool {
        $item = array_search([$slot, $value], array_map(fn($part) => array_slice($part, 1), self::BOATS + self::KIDS), true);
        return $item === false || in_array($item, self::owned($userid), true) || ($free && self::without_rewards($userid));
    }

    /**
     * Whether rewards are off in a course of the user, or the user has none.
     *
     * @param int $userid user id
     * @return bool
     */
    public static function without_rewards(int $userid): bool {
        $courses = array_keys(enrol_get_users_courses($userid, true, 'id'));
        return !$courses || array_filter($courses, fn($id) => !course_switch::is_on($id));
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
