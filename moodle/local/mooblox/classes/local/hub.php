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

use local_mooblox\rewards\course_switch;
use local_mooblox\rewards\showpieces;

defined('MOODLE_INTERNAL') || die();

require_once($CFG->libdir . '/badgeslib.php');

/**
 * The hub payload of a student: their courses in site order, the course paths they take, their badges, boat parts, mark and egg.
 *
 * @package    local_mooblox
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
final class hub {
    /**
     * Builds the hub of one user.
     *
     * Courses are the playable ones plus the path courses Moodle does not let the user into yet (locked, with Path flow's
     * reason); a course waiting under a path's Hidden lock is in neither courses nor paths, one blocked by a teacher is locked.
     *
     * @param int $userid user id
     * @param flow_source|null $flow Path flow reader
     * @return array courses (course_list rows with state open, locked or done and reason), paths, badges, mark, egg, boats, kids
     */
    public static function build(int $userid, ?flow_source $flow = null): array {
        global $DB;
        $paths = ($flow ?? new flow_source())->paths($userid);
        $courses = [];
        foreach (course_list::for_user($userid) as $row) {
            $courses[$row['id']] = $row + ['state' => $row['completed'] ? 'done' : 'open', 'reason' => ''];
        }
        foreach ($paths as $path) {
            foreach ($path['steps'] as $step) {
                if ($step['enter'] || isset($courses[$step['courseid']])) {
                    continue;
                }
                $course = get_course($step['courseid']);
                $courses[$course->id] = course_list::row($course, $userid, 0)
                    + ['state' => 'locked', 'reason' => $step['reason']];
            }
        }
        if ($courses) {
            $order = $DB->get_records_list('course', 'id', array_keys($courses), '', 'id, sortorder');
            uasort($courses, fn($a, $b) => [(int) $order[$a['id']]->sortorder, $a['id']]
                <=> [(int) $order[$b['id']]->sortorder, $b['id']]);
        }
        $rewarded = array_filter(array_keys($courses), [course_switch::class, 'is_on']);
        if ($rewarded) {
            showpieces::grant(reset($rewarded), $userid);
        }
        return [
            'courses' => array_values($courses),
            'paths' => $paths,
            'badges' => self::badges($userid),
            'mark' => mark::get($userid),
            'egg' => egg::of($userid, $courses),
        ] + showpieces::shown($userid, (bool) $rewarded);
    }

    /**
     * Site and course badges the user holds, oldest first.
     *
     * @param int $userid user id
     * @return array[] badgeid, name, image, timeissued, courseid (0 for a site badge)
     */
    private static function badges(int $userid): array {
        global $CFG;
        if (empty($CFG->enablebadges)) {
            return [];
        }
        $badges = array_values(badges_get_user_badges($userid));
        usort($badges, fn($a, $b) => [(int) $a->dateissued, (int) $a->id] <=> [(int) $b->dateissued, (int) $b->id]);
        $rows = [];
        foreach ($badges as $badge) {
            $context = $badge->type == BADGE_TYPE_COURSE
                ? \context_course::instance($badge->courseid, IGNORE_MISSING)
                : \context_system::instance();
            if (!$context) {
                continue;
            }
            $image = \moodle_url::make_pluginfile_url($context->id, 'badges', 'badgeimage', $badge->id, '/', 'f3', false);
            $rows[] = [
                'badgeid' => (int) $badge->id,
                'name' => plain::text(format_string($badge->name, true, ['context' => $context])),
                'image' => $image->out(false),
                'timeissued' => (int) $badge->dateissued,
                'courseid' => $badge->type == BADGE_TYPE_COURSE ? (int) $badge->courseid : 0,
            ];
        }
        return $rows;
    }
}
