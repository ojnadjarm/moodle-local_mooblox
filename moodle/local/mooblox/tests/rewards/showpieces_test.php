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
 * Tests for the boat parts and clothes earned by levelling up.
 *
 * @package    local_mooblox
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

namespace local_mooblox\rewards;

use local_mooblox\character;
use local_mooblox\sea;
use PHPUnit\Framework\Attributes\CoversClass;

/**
 * Tests for the boat parts and clothes earned by levelling up.
 *
 * @package    local_mooblox
 * @category   test
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
#[CoversClass(showpieces::class)]
final class showpieces_test extends \advanced_testcase {
    /**
     * Every catalog item has its number of level-ups, rising in the order of the catalog, and is an option of the boat or the character.
     */
    public function test_catalog(): void {
        foreach ([[catalog::BOATS, showpieces::BOATS], [catalog::KIDS, showpieces::KIDS]] as [$ids, $items]) {
            $this->assertSame($ids, array_keys($items));
            $needed = array_column($items, 0);
            $sorted = $needed;
            sort($sorted);
            $this->assertSame($sorted, $needed);
        }
        $catalogue = character::catalogue();
        foreach (showpieces::KIDS as [, $field, $value]) {
            $this->assertContains($value, $catalogue['lists'][$catalogue['fields'][$field]]);
        }
    }

    /**
     * The level-ups of all courses add up, each part comes once at its number and the rest says how many are left.
     */
    public function test_grant_and_shown(): void {
        global $DB;
        $this->resetAfterTest();
        $user = $this->getDataGenerator()->create_user();
        $this->level($user->id, 101, 1);
        showpieces::grant(101, $user->id);
        $this->assertSame(['part' => 'fox', 'owned' => false, 'left' => 1], showpieces::shown($user->id, true)['boats'][0]);
        $this->level($user->id, 102, 3);
        showpieces::grant(102, $user->id);
        showpieces::grant(102, $user->id);
        $owned = $DB->get_fieldset('local_mooblox_unlock', 'itemkey', ['userid' => $user->id]);
        $this->assertEqualsCanonicalizing(['boat-fox', 'boat-tallship', 'kid-starry', 'kid-goggles'], $owned);
        $this->assertSame([0, 0, 2, 4, 6, 8], array_column(showpieces::shown($user->id, true)['boats'], 'left'));
        $this->assertSame([0, 0, 1, 2, 3, 4], array_slice(array_column(showpieces::shown($user->id, true)['kids'], 'left'), 0, 6));
    }

    /**
     * Without rewards only earned parts show, or every part when they are free there.
     */
    public function test_without_rewards(): void {
        $this->resetAfterTest();
        $user = $this->getDataGenerator()->create_and_enrol($this->getDataGenerator()->create_course());
        $this->level($user->id, 101, 2);
        showpieces::grant(101, $user->id);
        $earned = showpieces::shown($user->id, false, false);
        $this->assertSame([['fox'], ['starry']], [array_column($earned['boats'], 'part'), array_column($earned['kids'], 'part')]);
        $free = showpieces::shown($user->id, false, true);
        $this->assertSame(array_fill(0, 6, true), array_column($free['boats'], 'owned'));
        $this->assertSame(array_fill(0, 13, true), array_column($free['kids'], 'owned'));
        $this->assertTrue(showpieces::allowed($user->id, 'b', '3', true));
        $this->assertFalse(showpieces::allowed($user->id, 'b', '3', false));
        $this->assertTrue(showpieces::allowed($user->id, 'b', '2', false));
        $this->assertTrue(showpieces::allowed($user->id, 'suit', 'dragon', true));
        $this->assertFalse(showpieces::allowed($user->id, 'suit', 'dragon', false));
        $this->assertTrue(showpieces::allowed($user->id, 'suit', 'none', false));
    }

    /**
     * What was put on while it was free is the user's once rewards are on.
     */
    public function test_free_things_are_kept(): void {
        $this->resetAfterTest();
        set_config('enabled', 1, 'local_mooblox');
        $user = $this->getDataGenerator()->create_and_enrol($this->getDataGenerator()->create_course());
        set_user_preference(sea::BOAT, 'h1e88e5.b5.n1.r1', $user);
        $wings = '{"v":2,"suit":"fox","back":"wings"}';
        set_user_preference(character::PREFERENCE, $wings, $user);
        wardrobe::set_look($user->id, ['hat' => 'hat-crown']);
        set_config('rewardsdefault', 1, 'local_mooblox');
        $this->assertFalse(showpieces::allowed($user->id, 'b', '5', true));
        showpieces::grant(101, $user->id);
        $this->assertTrue(showpieces::allowed($user->id, 'b', '5', true));
        $this->assertTrue(showpieces::allowed($user->id, 'r', '1', true));
        $this->assertFalse(showpieces::allowed($user->id, 'b', '3', true));
        $this->assertTrue(showpieces::allowed($user->id, 'suit', 'fox', true));
        $this->assertFalse(showpieces::allowed($user->id, 'suit', 'dragon', true));
        $this->assertSame('hat-crown', wardrobe::set_look($user->id, ['hat' => 'hat-crown'])['hat']);
        $this->expectException(\moodle_exception::class);
        wardrobe::set_look($user->id, ['hat' => 'hat-wizard']);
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
