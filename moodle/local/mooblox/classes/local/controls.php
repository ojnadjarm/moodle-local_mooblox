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
 * How the user gets about in the world.
 *
 * @package    local_mooblox
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

namespace local_mooblox\local;

/**
 * The user's choice of controls and how fast the view turns, for a computer and for a touch screen.
 */
final class controls {
    /** Preference name. */
    const NAME = 'local_mooblox_controls';

    /**
     * Keeps a choice the world knows, `<computer>-<touch>` and both turning speeds (0 to 20); anything else becomes no choice.
     *
     * @param mixed $value submitted value
     * @return string
     */
    public static function clean($value): string {
        return preg_match('/^(mouse|keys)-(both|stick|tap)((-(1?\d|20)){2})?$/D', (string) $value) ? (string) $value : '';
    }
}
