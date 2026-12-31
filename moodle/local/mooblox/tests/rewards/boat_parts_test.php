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

/**
 * Tests for the sea preferences: boat and per-course sea progress.
 *
 * @package    local_mooblox
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

namespace local_mooblox\rewards;

use local_mooblox\sea;
use PHPUnit\Framework\Attributes\CoversClass;

/**
 * Tests for the boat parts earned by levelling up.
 *
 * @package    local_mooblox
 * @category   test
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
#[CoversClass(boat_parts::class)]
final class boat_parts_test extends \advanced_testcase {
    /**
     * Every catalog part has its number of level-ups, rising in the order of the catalog.
     */
    public function test_catalog(): void {
        $this->assertSame(catalog::BOATS, array_keys(boat_parts::PARTS));
        $needed = array_column(boat_parts::PARTS, 0);
        $sorted = $needed;
        sort($sorted);
        $this->assertSame($sorted, $needed);
    }

    /**
     * The level-ups of all courses add up, each part comes once at its number and the rest says how many are left.
     */
    public function test_grant_and_shown(): void {
        global $DB;
        $this->resetAfterTest();
        $user = $this->getDataGenerator()->create_user();
        $this->level($user->id, 101, 1);
        boat_parts::grant(101, $user->id);
        $this->assertSame(['part' => 'fox', 'owned' => false, 'left' => 1], boat_parts::shown($user->id, true)[0]);
        $this->level($user->id, 102, 3);
        boat_parts::grant(102, $user->id);
        boat_parts::grant(102, $user->id);
        $owned = $DB->get_fieldset('local_mooblox_unlock', 'itemkey', ['userid' => $user->id]);
        $this->assertEqualsCanonicalizing(['boat-fox', 'boat-tallship'], $owned);
        $this->assertSame([0, 0, 2, 4, 6, 8], array_column(boat_parts::shown($user->id, true), 'left'));
    }

    /**
     * Without rewards only earned parts show, or every part when they are free there.
     */
    public function test_without_rewards(): void {
        $this->resetAfterTest();
        $user = $this->getDataGenerator()->create_and_enrol($this->getDataGenerator()->create_course());
        $this->level($user->id, 101, 2);
        boat_parts::grant(101, $user->id);
        $this->assertSame(['fox'], array_column(boat_parts::shown($user->id, false, false), 'part'));
        $free = boat_parts::shown($user->id, false, true);
        $this->assertSame(array_fill(0, 6, true), array_column($free, 'owned'));
        $this->assertTrue(boat_parts::allowed($user->id, 'b', '3', true));
        $this->assertFalse(boat_parts::allowed($user->id, 'b', '3', false));
        $this->assertTrue(boat_parts::allowed($user->id, 'b', '2', false));
    }

    /**
     * Parts put on while they were free are the user's once rewards are on.
     */
    public function test_free_boat_is_kept(): void {
        $this->resetAfterTest();
        set_config('enabled', 1, 'local_mooblox');
        $user = $this->getDataGenerator()->create_and_enrol($this->getDataGenerator()->create_course());
        set_user_preference(sea::BOAT, 'h1e88e5.b5.n1.r1', $user);
        set_config('rewardsdefault', 1, 'local_mooblox');
        $this->assertFalse(boat_parts::allowed($user->id, 'b', '5', true));
        boat_parts::grant(101, $user->id);
        $this->assertTrue(boat_parts::allowed($user->id, 'b', '5', true));
        $this->assertTrue(boat_parts::allowed($user->id, 'r', '1', true));
        $this->assertFalse(boat_parts::allowed($user->id, 'b', '3', true));
    }

    /**
     * Records a peak level.
     *
     * @param int $userid user id
     * @param int $courseid course id
     * @param int $level level
     */
    private function level(int $userid, int $courseid, int $level): void {
        global $DB;
        $DB->insert_record('local_mooblox_xp', ['courseid' => $courseid, 'userid' => $userid, 'xp' => 0, 'level' => 0,
            'peaklevel' => $level, 'rulesversion' => 'x', 'timecomputed' => 1]);
    }
}
