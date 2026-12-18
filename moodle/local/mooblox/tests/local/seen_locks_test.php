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
 * Tests for the seen-locks preferences: cleaning, the preference path and privacy.
 *
 * @package    local_mooblox
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

namespace local_mooblox\local;

use core_privacy\local\request\approved_contextlist;
use core_privacy\local\request\writer;
use local_mooblox\privacy\provider;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\DataProvider;

/**
 * Tests for the seen-locks preferences: cleaning, the preference path and privacy.
 *
 * @package    local_mooblox
 * @category   test
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
#[CoversClass(seen_locks::class)]
#[CoversClass(provider::class)]
final class seen_locks_test extends \core_privacy\tests\provider_testcase {
    /**
     * Submitted values and what is kept.
     *
     * @return array value, cleaned
     */
    public static function values(): array {
        return [
            'ids' => ['[3, 12]', '[3,12]'],
            'none' => ['[]', '[]'],
            'zero' => ['[0]', ''],
            'string id' => ['["3"]', ''],
            'object' => ['{"a":3}', ''],
            'nested' => ['[[3]]', ''],
            'not json' => ['3,12', ''],
            'too long' => ['[' . str_repeat('1,', 700) . '1]', ''],
        ];
    }

    /**
     * Only a list of positive ids is kept.
     *
     * @param string $value submitted
     * @param string $cleaned kept
     */
    #[DataProvider('values')]
    public function test_clean(string $value, string $cleaned): void {
        $this->assertSame($cleaned, seen_locks::clean($value));
    }

    /**
     * The value set through the preference path is kept per scope, exported, then deleted for that user only.
     */
    public function test_preference_and_privacy(): void {
        global $CFG;
        require_once($CFG->dirroot . '/user/externallib.php');
        $this->resetAfterTest();
        $user = $this->getDataGenerator()->create_user();
        $other = $this->getDataGenerator()->create_user();
        $this->setUser($user);
        \core_user_external::update_user_preferences(0, null, [
            ['type' => seen_locks::PREFIX . '0', 'value' => '[5,6]'],
            ['type' => seen_locks::PREFIX . '7', 'value' => '["x"]'],
        ]);
        $this->assertSame('[5,6]', get_user_preferences(seen_locks::PREFIX . '0', null, $user->id));
        $this->assertSame('', (string) get_user_preferences(seen_locks::PREFIX . '7', '', $user->id));
        set_user_preference(seen_locks::PREFIX . '0', '[9]', $other);

        $contextlist = provider::get_contexts_for_userid($user->id);
        $this->assertEquals([\context_user::instance($user->id)->id], array_values($contextlist->get_contextids()));
        provider::export_user_preferences($user->id);
        $prefs = writer::with_context(\context_system::instance())->get_user_preferences('local_mooblox');
        $this->assertSame('[5,6]', $prefs->{seen_locks::PREFIX . '0'}->value);

        provider::delete_data_for_user(new approved_contextlist($user, 'local_mooblox', $contextlist->get_contextids()));
        $this->assertSame([], seen_locks::names($user->id));
        $this->assertSame('[9]', get_user_preferences(seen_locks::PREFIX . '0', null, $other->id));
    }
}
