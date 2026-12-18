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
     * A course's guided flow: the first open, completion-tracked, not-done activity step and the section steps, in flow order.
     *
     * @param int $courseid course id
     * @param int $userid user id
     * @return array|null ['next' => cmid or null, 'sections' => section ids]; null when Path flow is absent, the course has
     *     no guided flow or it fails
     */
    public function course_flow(int $courseid, int $userid): ?array {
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
        $next = null;
        $sections = [];
        foreach ($graph['steps'] ?? [] as $step) {
            if (($step['kind'] ?? '') === 'section') {
                $sections[] = (int) ($step['id'] ?? 0);
            }
            if ($next !== null || ($step['kind'] ?? '') !== 'cm' || ($step['state'] ?? '') !== 'open') {
                continue;
            }
            $cm = $cms[(int) ($step['id'] ?? 0)] ?? null;
            if ($cm && $cm->uservisible && $cm->completion != COMPLETION_TRACKING_NONE) {
                $next = (int) $cm->id;
            }
        }
        return ['next' => $next, 'sections' => $sections];
    }

    /**
     * The paths a user takes, each course step with Path flow's state and reason and whether Moodle lets the user in now.
     *
     * A step under a Hidden lock that has not opened (enforced, no entry, a suspended enrolment) is left out, with its links.
     *
     * @param int $userid user id
     * @return array[] id, name, steps (courseid, name, order, state, reason, enforced, enter, progress) in path order and
     *     links (from, to); [] when Path flow is absent or fails
     */
    public function paths(int $userid): array {
        if (!$this->available()) {
            return [];
        }
        try {
            $paths = [];
            foreach (($this->api)::paths_for_user($userid) as $summary) {
                $graph = ($this->api)::path_graph((int) $summary['id'], $userid);
                $steps = [];
                foreach ($graph['steps'] ?? [] as $step) {
                    $courseid = (int) ($step['courseid'] ?? 0);
                    $enter = can_access_course(get_course($courseid), $userid, '', true);
                    $enforced = !empty($step['enforced']);
                    if (!$enter && $enforced && self::suspended($courseid, $userid)) {
                        continue;
                    }
                    $steps[$courseid] = [
                        'courseid' => $courseid,
                        'name' => (string) ($step['name'] ?? ''),
                        'order' => (int) ($step['order'] ?? 0),
                        'state' => (string) ($step['state'] ?? ''),
                        'reason' => (string) ($step['reason'] ?? ''),
                        'enforced' => $enforced,
                        'enter' => $enter,
                        'progress' => (int) ($step['progress'] ?? 0),
                    ];
                }
                $links = [];
                foreach ($graph['edges'] ?? [] as $edge) {
                    $from = (int) ($edge['from'] ?? 0);
                    $to = (int) ($edge['to'] ?? 0);
                    if (isset($steps[$from], $steps[$to])) {
                        $links[] = ['from' => $from, 'to' => $to];
                    }
                }
                $paths[] = [
                    'id' => (int) ($graph['id'] ?? $summary['id']),
                    'name' => (string) ($graph['name'] ?? ''),
                    'steps' => array_values($steps),
                    'links' => $links,
                ];
            }
            return $paths;
        } catch (\Throwable $e) {
            debugging('Path flow could not be read: ' . $e->getMessage(), DEBUG_DEVELOPER);
            return [];
        }
    }

    /**
     * Whether the user holds a suspended enrolment in the course.
     *
     * @param int $courseid course id
     * @param int $userid user id
     * @return bool
     */
    private static function suspended(int $courseid, int $userid): bool {
        global $DB;
        $sql = "SELECT 1
                  FROM {user_enrolments} ue
                  JOIN {enrol} e ON e.id = ue.enrolid
                 WHERE e.courseid = :courseid AND ue.userid = :userid AND ue.status = :status";
        return $DB->record_exists_sql($sql, ['courseid' => $courseid, 'userid' => $userid, 'status' => ENROL_USER_SUSPENDED]);
    }
}
