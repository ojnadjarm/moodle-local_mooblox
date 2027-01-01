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
 * Tests for the character preference validation.
 *
 * @package    local_mooblox
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

namespace local_mooblox;

use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\DataProvider;

/**
 * Tests for the character preference validation.
 *
 * @package    local_mooblox
 * @category   test
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
#[CoversClass(character::class)]
final class character_test extends \advanced_testcase {
    /**
     * A valid look in the client's field order.
     *
     * @return array
     */
    private static function look(): array {
        return ['v' => 2, 'skin' => 's3', 'hair' => 'afro', 'hairc' => 'blonde', 'eyes' => 'round', 'eyec' => 'green',
            'brows' => 'soft', 'mouth' => 'smile', 'glasses' => 'round', 'glassesc' => 'black', 'top' => 'hoodie', 'topc' => 'red',
            'bottom' => 'shorts', 'bottomc' => 'denim', 'shoes' => 'sneakers', 'shoesc' => 'white'];
    }

    /**
     * A look keeps every field the server knows, byte for byte; an unknown field or item only loses itself.
     *
     * @param string $value submitted value
     * @param string $expected stored value
     */
    #[DataProvider('values')]
    public function test_clean(string $value, string $expected): void {
        $this->assertSame($expected, character::clean($value));
    }

    /**
     * Values for test_clean.
     *
     * @return array
     */
    public static function values(): array {
        $look = self::look();
        $without = fn(string $field) => json_encode(array_diff_key($look, [$field => 1]));
        $more = [];
        for ($i = 10; $i < 60; $i++) {
            $more["newfield$i"] = "newestitem$i";
        }
        return [
            'valid look' => [json_encode($look), json_encode($look)],
            'legacy body' => ['f', 'f'],
            'legacy body and colour' => ['c_green', 'c_green'],
            'unknown hairstyle' => [json_encode(['hair' => 'mullet'] + $look), $without('hair')],
            'unknown colour' => [json_encode(['topc' => '#ff0000'] + $look), $without('topc')],
            'number id' => [json_encode(['skin' => 3] + $look), $without('skin')],
            'nested id' => [json_encode(['skin' => ['s3']] + $look), $without('skin')],
            'missing key' => [$without('shoes'), $without('shoes')],
            'extra key' => [json_encode($look + ['pet' => 'cat']), json_encode($look)],
            'longest look to come' => [json_encode($look + $more), json_encode($look)],
            'newer version' => [json_encode(['v' => 3] + $look), json_encode($look)],
            'other field order' => [json_encode(array_reverse($look)), json_encode($look)],
            'nothing known' => ['{"v":2,"pet":"cat","hair":"mullet"}', ''],
            'empty object' => ['{}', ''],
            'list' => ['["s3"]', ''],
            'text' => ['"s3"', ''],
            'script' => ['<script>alert(1)</script>', ''],
            'broken json' => ['{"v":2,', ''],
            'too long' => [json_encode($look + ['pet' => str_repeat('x', character::MAX)]), ''],
            'legacy unknown colour' => ['c_gold', ''],
        ];
    }

    /**
     * The preference definition routes values through the cleaner, so the web service stores only allowed looks.
     */
    public function test_preference_cleaning(): void {
        $this->resetAfterTest();
        $value = json_encode(self::look());
        $this->assertSame($value, \core_user::clean_preference($value, 'local_mooblox_avatar'));
        $this->assertSame('', \core_user::clean_preference('{"hair":"x"}', 'local_mooblox_avatar'));
    }

    /**
     * Where rewards are on, something not earned gives way to what was saved; where they are off everything goes.
     */
    public function test_clean_earned(): void {
        global $DB;
        $this->resetAfterTest();
        set_config('enabled', 1, 'local_mooblox');
        set_config('rewardsdefault', 1, 'local_mooblox');
        $user = $this->getDataGenerator()->create_and_enrol($this->getDataGenerator()->create_course());
        $this->setUser($user);
        $this->assertSame('{"v":2,"head":"bandana"}', character::clean('{"v":2,"suit":"dragon","head":"bandana","back":"wings"}'));
        set_user_preference(character::PREFERENCE, '{"v":2,"suit":"none","back":"satchel"}');
        $this->assertSame('{"v":2,"suit":"none","back":"satchel"}', character::clean('{"v":2,"suit":"dragon","back":"wings"}'));
        $DB->insert_record('local_mooblox_unlock', ['userid' => $user->id, 'itemkey' => 'kid-wings', 'courseid' => 1,
            'timeunlocked' => 1]);
        $this->assertSame('{"v":2,"suit":"none","back":"wings"}', character::clean('{"v":2,"suit":"dragon","back":"wings"}'));
        set_config('rewardsdefault', 0, 'local_mooblox');
        $this->assertSame('{"v":2,"suit":"dragon"}', character::clean('{"v":2,"suit":"dragon"}'));
    }

    /**
     * Every list the fields name exists and the version is 2.
     */
    public function test_catalogue(): void {
        $catalogue = character::catalogue();
        $this->assertSame(2, $catalogue['version']);
        foreach ($catalogue['fields'] as $list) {
            $this->assertNotEmpty($catalogue['lists'][$list]);
        }
        $this->assertContains('blonde', $catalogue['lists']['hairc']);
    }

    /**
     * Children have these ids saved: a list may grow, no id may leave it.
     */
    public function test_no_id_was_removed(): void {
        $saved = json_decode(file_get_contents(__DIR__ . '/fixtures/look_ids.json'), true);
        $catalogue = character::catalogue();
        foreach ($saved['fields'] as $field => $list) {
            $this->assertSame([], array_diff($saved['lists'][$list], $catalogue['lists'][$catalogue['fields'][$field]]), $field);
        }
    }
}
