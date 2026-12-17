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

/**
 * Read-only adapter over Path flow (local_flow), the one file that names it; empty answers when it is absent.
 *
 * @package    local_mooblox
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
final class flow_source {
    /**
     * Reads through the given facade class, Path flow's own by default.
     *
     * @param string $api facade class name
     */
    public function __construct(
        /** @var string facade class name */
        private readonly string $api = \local_flow\api::class
    ) {
    }

    /**
     * Whether Path flow is installed, asked on every request.
     *
     * @return bool
     */
    public function available(): bool {
        return class_exists($this->api);
    }

    /**
     * The next activity of a course's guided flow: the first open, completion-tracked, not-done activity step in flow order.
     *
     * @param int $courseid course id
     * @param int $userid user id
     * @return array|null ['next' => cmid or null]; null when Path flow is absent, the course has no guided flow or it fails
     */
    public function course_next(int $courseid, int $userid): ?array {
        if (!$this->available()) {
            return null;
        }
        try {
            $graph = ($this->api)::student_graph($courseid, $userid);
        } catch (\Throwable $e) {
            debugging('Path flow could not be read: ' . $e->getMessage(), DEBUG_DEVELOPER);
            return null;
        }
        if (!is_array($graph)) {
            return null;
        }
        $cms = get_fast_modinfo($courseid, $userid)->get_cms();
        foreach ($graph['steps'] ?? [] as $step) {
            if (($step['kind'] ?? '') !== 'cm' || ($step['state'] ?? '') !== 'open') {
                continue;
            }
            $cm = $cms[(int) ($step['id'] ?? 0)] ?? null;
            if ($cm && $cm->uservisible && $cm->completion != COMPLETION_TRACKING_NONE) {
                return ['next' => (int) $cm->id];
            }
        }
        return ['next' => null];
    }
}
