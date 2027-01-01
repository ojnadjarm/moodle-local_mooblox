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

use core_external\external_api;
use core_privacy\local\request\approved_contextlist;
use core_privacy\local\request\writer;
use local_mooblox\external\get_hub;
use local_mooblox\privacy\provider;
use PHPUnit\Framework\Attributes\CoversClass;

/**
 * Tests for the egg: ready from real completion only, hatched once and for good, and privacy.
 *
 * @package    local_mooblox
 * @category   test
 * @copyright  2027 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
#[CoversClass(egg::class)]
#[CoversClass(hub::class)]
#[CoversClass(provider::class)]
final class egg_test extends \core_privacy\tests\provider_testcase {
    /**
     * A course with one page to finish, the user enrolled in it.
     *
     * @param \stdClass $user student
     * @return \stdClass the course, with its page
     */
    private function course(\stdClass $user): \stdClass {
        $gen = $this->getDataGenerator();
        $course = $gen->create_course(['enablecompletion' => 1]);
        $course->page = $gen->create_module('page', ['course' => $course->id, 'completion' => COMPLETION_TRACKING_MANUAL]);
        $gen->enrol_user($user->id, $course->id, 'student');
        return $course;
    }

    /**
     * The student marks the course's page done.
     *
     * @param \stdClass $course course
     * @param \stdClass $user student
     */
    private function finish(\stdClass $course, \stdClass $user): void {
        $cm = get_fast_modinfo($course->id)->get_cm($course->page->cmid);
        (new \completion_info(get_course($course->id)))->update_state($cm, COMPLETION_COMPLETE, $user->id);
    }

    /**
     * The egg in the hub of the current user, through the web service.
     *
     * @return string
     */
    private function egg(): string {
        return external_api::clean_returnvalue(get_hub::execute_returns(), get_hub::execute())['egg'];
    }

    /**
     * The client asks for a value, as it does when the egg hatched.
     *
     * @param \stdClass $user student
     * @param string $value value
     */
    private function ask(\stdClass $user, string $value): void {
        \core_user_external::set_user_preferences([['name' => egg::NAME, 'value' => $value, 'userid' => $user->id]]);
    }

    /**
     * Ready only when every course is done, hatched only from ready, and a new course changes neither.
     */
    public function test_hatches_once_from_real_completion(): void {
        global $CFG;
        require_once($CFG->dirroot . '/user/externallib.php');
        $this->resetAfterTest();
        $user = $this->getDataGenerator()->create_user();
        $this->setUser($user);
        $this->assertSame('', $this->egg(), 'no courses, a whole egg');
        $first = $this->course($user);
        $second = $this->course($user);
        $this->finish($first, $user);
        $this->assertSame('', $this->egg());
        $this->ask($user, 'hatched');
        $this->ask($user, 'ready');
        $this->assertSame('', $this->egg(), 'the client cannot say so');
        $this->finish($second, $user);
        $this->assertSame('ready', $this->egg());
        $third = $this->course($user);
        $this->assertSame('ready', $this->egg(), 'finished once, a new course does not take it back');
        $this->ask($user, 'hatched');
        $this->assertSame('hatched', $this->egg());
        $this->ask($user, '');
        $this->ask($user, 'ready');
        $this->assertSame('hatched', $this->egg(), 'for good');
        $this->finish($third, $user);
        $this->assertSame('hatched', $this->egg());
    }

    /**
     * Rewards off in the course do not hold the egg back.
     */
    public function test_rewards_off(): void {
        $this->resetAfterTest();
        $user = $this->getDataGenerator()->create_user();
        $course = $this->course($user);
        $this->assertFalse(\local_mooblox\rewards\course_switch::is_on((int) $course->id));
        $this->finish($course, $user);
        $this->setUser($user);
        $this->assertSame('ready', $this->egg());
    }

    /**
     * The egg is exported, then deleted for that user only.
     */
    public function test_privacy(): void {
        $this->resetAfterTest();
        $user = $this->getDataGenerator()->create_user();
        $other = $this->getDataGenerator()->create_user();
        set_user_preference(egg::NAME, 'hatched', $user);
        set_user_preference(egg::NAME, 'ready', $other);
        $context = \context_user::instance($user->id);
        $contexts = provider::get_contexts_for_userid($user->id)->get_contextids();
        $this->assertSame([(int) $context->id], array_map('intval', $contexts));
        provider::export_user_preferences($user->id);
        $prefs = writer::with_context(\context_system::instance())->get_user_preferences('local_mooblox');
        $this->assertSame('hatched', $prefs->{egg::NAME}->value);
        provider::delete_data_for_user(new approved_contextlist($user, 'local_mooblox', [$context->id]));
        $this->assertNull(get_user_preferences(egg::NAME, null, $user->id));
        $this->assertSame('ready', get_user_preferences(egg::NAME, null, $other->id));
    }
}
