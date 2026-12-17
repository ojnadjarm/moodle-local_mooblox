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
 * Tests for the mark preference: cleaning, the hub payload and privacy.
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
 * Tests for the mark preference: cleaning, the hub payload and privacy.
 *
 * @package    local_mooblox
 * @category   test
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
#[CoversClass(mark::class)]
#[CoversClass(provider::class)]
final class mark_test extends \core_privacy\tests\provider_testcase {
    /**
     * Submitted values and what is kept.
     *
     * @return array value, cleaned
     */
    public static function values(): array {
        return [
            'hub' => ['{"hub":true}', '{"hub":true}'],
            'course' => ['{"course":7}', '{"course":7}'],
            'island' => ['{"course":7,"section":12}', '{"course":7,"section":12}'],
            'activity' => ['{"activity":40,"course":7,"section":12}', '{"course":7,"section":12,"activity":40}'],
            'hub with a course' => ['{"hub":true,"course":7}', ''],
            'unknown key' => ['{"course":7,"x":1}', ''],
            'string id' => ['{"course":"7"}', ''],
            'zero id' => ['{"course":0}', ''],
            'nested' => ['{"course":{"id":7}}', ''],
            'list' => ['[7]', ''],
            'not json' => ['course 7', ''],
            'too long' => ['{"course":7' . str_repeat(' ', 2100) . '}', ''],
        ];
    }

    /**
     * Only the hub or a course with optional positive section and activity ids is kept.
     *
     * @param string $value submitted
     * @param string $cleaned kept
     */
    #[DataProvider('values')]
    public function test_clean(string $value, string $cleaned): void {
        $this->assertSame($cleaned, mark::clean($value));
    }

    /**
     * The mark set through the preference path reaches the hub, is exported, then deleted for that user only.
     */
    public function test_preference_hub_and_privacy(): void {
        global $CFG;
        require_once($CFG->dirroot . '/user/externallib.php');
        $this->resetAfterTest();
        $user = $this->getDataGenerator()->create_user();
        $other = $this->getDataGenerator()->create_user();
        $this->setUser($user);
        $set = fn(string $value) => \core_user_external::update_user_preferences(
            0,
            null,
            [['type' => mark::NAME, 'value' => $value]]
        );
        $set('{"course":7,"x":1}');
        $this->assertSame('', mark::get($user->id));
        $set('{"course":7}');
        $this->assertSame('{"course":7}', mark::get($user->id));
        $this->assertSame('{"course":7}', hub::build($user->id)['mark']);
        set_user_preference(mark::NAME, '{"hub":true}', $other);

        $contextlist = provider::get_contexts_for_userid($user->id);
        $this->assertEquals([\context_user::instance($user->id)->id], array_values($contextlist->get_contextids()));
        provider::export_user_preferences($user->id);
        $prefs = writer::with_context(\context_system::instance())->get_user_preferences('local_mooblox');
        $this->assertSame('{"course":7}', $prefs->{mark::NAME}->value);

        provider::delete_data_for_user(new approved_contextlist($user, 'local_mooblox', $contextlist->get_contextids()));
        $this->assertSame('', mark::get($user->id));
        $this->assertSame('{"hub":true}', mark::get($other->id));
    }
}
