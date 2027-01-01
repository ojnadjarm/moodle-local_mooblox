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

namespace local_mooblox;

use PHPUnit\Framework\Attributes\CoversClass;

/**
 * Tests for the sea preferences: boat and per-course sea progress.
 *
 * @package    local_mooblox
 * @category   test
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
#[CoversClass(sea::class)]
final class sea_test extends \advanced_testcase {
    /** @var string A boat as the client encodes it. */
    const BOAT = 'h1e88e5.sfff8ee.tf8f8f8.p1.f';

    /**
     * A boat keeps every part the server knows; an unknown or broken part only loses itself.
     */
    public function test_clean_boat(): void {
        $flag = str_repeat('07', 96);
        $boat = self::BOAT . $flag;
        $this->assertSame($boat, sea::clean_boat($boat));
        $this->assertSame($boat, sea::clean_boat($boat . '.bnarwhal.nfox'));
        $new = str_replace('p1', 'p4', $boat) . '.b2.n1.l1.g0.y1';
        $this->assertSame($new, sea::clean_boat($new));
        $this->assertSame($boat . '.n1', sea::clean_boat($boat . '.b6.n1.l2.y'));
        $this->assertSame($boat, sea::clean_boat('f' . $flag . '.' . substr(self::BOAT, 0, -2)));
        $this->assertSame($boat, sea::clean_boat($boat . '.b' . str_repeat('x', 300)));
        $this->assertSame('h1e88e5.p1', sea::clean_boat('h1e88e5.p1'));
        $this->assertSame('h1e88e5.p1', sea::clean_boat('h1e88e5.sred.t12345.p9.p1.f012'));
        $this->assertSame(substr(self::BOAT, 0, -2), sea::clean_boat(self::BOAT . '0'));
        $this->assertSame(substr(self::BOAT, 0, -2), sea::clean_boat($boat . '<b>'));
        $this->assertSame(substr(self::BOAT, 0, -2), sea::clean_boat($boat . "\n"));
        $this->assertSame('', sea::clean_boat('bnarwhal.nfox'));
        $this->assertSame('', sea::clean_boat(''));
        $this->assertSame('', sea::clean_boat($boat . '.b' . str_repeat('x', sea::BOAT_MAX)));
        $this->assertSame('', sea::clean_boat(['x']));
    }

    /**
     * With rewards on, a part to earn is saved only once it is unlocked; refused, the part saved before stays.
     */
    public function test_clean_boat_earned(): void {
        global $DB;
        $this->resetAfterTest();
        set_config('enabled', 1, 'local_mooblox');
        set_config('rewardsdefault', 1, 'local_mooblox');
        $user = $this->getDataGenerator()->create_and_enrol($this->getDataGenerator()->create_course());
        $this->setUser($user);
        $this->assertSame('h1e88e5.l1', sea::clean_boat('h1e88e5.b3.n2.l1.r1.u1'));
        set_user_preference(sea::BOAT, 'h1e88e5.b2.n1');
        $this->assertSame('hf8f8f8.b2.n1.r0', sea::clean_boat('hf8f8f8.b5.n2.r0'));
        $DB->insert_record('local_mooblox_unlock', ['userid' => $user->id, 'itemkey' => 'boat-skyboat', 'courseid' => 1,
            'timeunlocked' => 1]);
        $this->assertSame('hf8f8f8.b5.n1', sea::clean_boat('hf8f8f8.b5.n2'));
        set_config('rewardsdefault', 0, 'local_mooblox');
        $this->assertSame('hf8f8f8.b3.n2.r1.u1', sea::clean_boat('hf8f8f8.b3.n2.r1.u1'));
    }

    /**
     * Progress keeps the memory and the logbook by key; lists, foreign keys, scalars and oversize values become ''.
     */
    public function test_clean_progress(): void {
        $progress = ['mooblox-sea-90' => ['awake' => [12], 'lit' => [], 'hauled' => []],
            'mooblox-sea-log-90' => ['entries' => [['kind' => 'arrive', 'name' => 'Río']], 'seen' => [], 'best' => null]];
        $this->assertSame($progress, json_decode(sea::clean_progress(json_encode($progress)), true));
        $this->assertSame('{}', sea::clean_progress('{}'));
        $this->assertSame('', sea::clean_progress('[1]'));
        $this->assertSame('', sea::clean_progress('{"other":[]}'));
        $this->assertSame('', sea::clean_progress('{"mooblox-sea-90":3}'));
        $this->assertSame('', sea::clean_progress('{'));
        $this->assertSame('', sea::clean_progress(json_encode(['mooblox-sea-90' => [str_repeat('x', sea::PROGRESS_MAX)]])));
    }

    /**
     * The client's save path (core_user_update_user_preferences) stores both for the current user, per course for the sea.
     */
    public function test_saved_through_the_preferences_service(): void {
        global $CFG;
        require_once($CFG->dirroot . '/user/externallib.php');
        $this->resetAfterTest();
        $user = $this->getDataGenerator()->create_user();
        $this->setUser($user);
        $boat = self::BOAT . str_repeat('3', 192);
        $progress = json_encode(['mooblox-sea-90' => ['awake' => [12], 'lit' => [], 'hauled' => []]]);
        \core_user_external::update_user_preferences(0, null, [
            ['type' => sea::BOAT, 'value' => $boat],
            ['type' => sea::PROGRESS . '90', 'value' => $progress],
            ['type' => sea::PROGRESS . '91', 'value' => '{"x":1}'],
        ]);
        $this->assertSame($boat, get_user_preferences(sea::BOAT));
        $this->assertSame($progress, get_user_preferences(sea::PROGRESS . '90'));
        $this->assertSame('', (string) get_user_preferences(sea::PROGRESS . '91'));
        $this->assertSame([sea::PROGRESS . '90', sea::PROGRESS . '91'], array_values(sea::progress_names($user->id)));
    }
}
