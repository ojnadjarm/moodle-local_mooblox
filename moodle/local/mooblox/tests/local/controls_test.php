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

use PHPUnit\Framework\Attributes\CoversClass;

/**
 * Tests for controls.
 *
 * @package    local_mooblox
 * @category   test
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
#[CoversClass(controls::class)]
final class controls_test extends \advanced_testcase {
    /**
     * A known choice is kept, anything else becomes no choice.
     */
    public function test_clean(): void {
        $this->assertSame('keys-both', controls::clean('keys-both'));
        $this->assertSame('mouse-stick', controls::clean('mouse-stick'));
        $this->assertSame('mouse-both-0-20', controls::clean('mouse-both-0-20'));
        $wrong = ['', 'keys', 'keys-both ', "keys-both\n", 'pad-both', '<b>keys</b>-tap', null,
            'mouse-both-21-10', 'mouse-both-5', 'mouse-both-5-5-5'];
        foreach ($wrong as $bad) {
            $this->assertSame('', controls::clean($bad));
        }
    }
}
