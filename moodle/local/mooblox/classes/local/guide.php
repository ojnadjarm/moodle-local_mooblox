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

use local_mooblox\rewards\course_settings;

/**
 * Which guide feeds a course's Next mark: its Path flow guided flow, else Moodle's order when the course turns it on, else none.
 *
 * @package    local_mooblox
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
final class guide {
    /**
     * The guide of a course for one user.
     *
     * @param int $courseid course id
     * @param int $userid user id
     * @param flow_source|null $flow Path flow reader
     * @return array|null null without a guide, else source (flow or sequence), next (the flow's cmid, null for sequence) and
     *     sections (the flow's section ids in flow order, [] for sequence)
     */
    public static function of(int $courseid, int $userid, ?flow_source $flow = null): ?array {
        $step = ($flow ?? new flow_source())->course_flow($courseid, $userid);
        if ($step !== null) {
            return ['source' => 'flow', 'next' => $step['next'], 'sections' => $step['sections']];
        }
        return course_settings::get($courseid)['guide'] ? ['source' => 'sequence', 'next' => null, 'sections' => []] : null;
    }
}
