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
 * Tests for the shared client texts of the course world and the hub island.
 *
 * @package    local_mooblox
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

namespace local_mooblox\local;

use PHPUnit\Framework\Attributes\CoversClass;

/**
 * Tests for world_strings.
 *
 * @package    local_mooblox
 * @category   test
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
#[CoversClass(world_strings::class)]
final class world_strings_test extends \advanced_testcase {
    /**
     * Every walkable world gets the keeper's, the creator's and the rewards' texts, placeholders as client tokens.
     */
    public function test_get(): void {
        $strings = world_strings::get();
        $this->assertSame(get_string('gate_open', 'local_mooblox'), $strings['gate_open']);
        $this->assertStringContainsString('{island}', $strings['teleport_nexton']);
        $this->assertStringContainsString('{name}', $strings['do_sailing']);
        $this->assertStringContainsString('{name}', $strings['sea_closed']);
        $this->assertArrayHasKey('bag', $strings);
        $this->assertArrayHasKey('creator_title', $strings);
        $this->assertArrayHasKey('fallback_title', $strings);
        foreach (\local_mooblox\rewards\catalog::ids() as $id) {
            $this->assertArrayHasKey('item_' . str_replace('-', '_', $id), $strings);
        }
        foreach ($strings as $key => $text) {
            $this->assertIsString($text, $key);
            $this->assertStringNotContainsString('[[', $text, $key);
        }
    }
}
