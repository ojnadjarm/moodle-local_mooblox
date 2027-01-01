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
 * The client texts every walkable world needs.
 *
 * @package    local_mooblox
 * @copyright  2026 Oscar Nadjar <oscar.nadjar@gmail.com>
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

namespace local_mooblox\local;

/**
 * Strings of the course world and the hub island: the sea, the keeper, the wardrobe, the creator, rewards and the HUD.
 */
final class world_strings {
    /**
     * The texts by key, placeholders left as client {name} tokens.
     *
     * @return array<string, string>
     */
    public static function get(): array {
        $strings = [
            'lock_notyet' => get_string('lock_notyet', 'local_mooblox'),
            'hub_sail_to' => get_string('hub_sail_to', 'local_mooblox', '{course}'),
            'sea_closed' => get_string('sea_closed', 'local_mooblox', '{name}'),
            'sea_gem_of' => get_string('sea_gem_of', 'local_mooblox', '{activity}'),
        ];
        $same = ['sound', 'sound_on', 'sound_off', 'sound_volume', 'hub_nextcourse', 'point_boat',
            'bag', 'bag_book', 'bag_lobby', 'bag_lobby_label', 'bag_logbook', 'bag_map', 'bag_spyglass', 'controls',
            'controls_both', 'controls_both_help', 'controls_keys', 'controls_keys_help', 'controls_mouse', 'controls_mouse_help',
            'controls_stick', 'controls_stick_help', 'controls_tap', 'controls_tap_help', 'do_dock', 'do_fish', 'do_haul',
            'do_light', 'do_locked', 'do_open', 'do_pearl', 'do_push', 'do_ring', 'do_sail', 'do_setsail', 'do_skip', 'do_star', 'fullsail',
            'tip_both', 'tip_keys', 'tip_mouse', 'tip_stick', 'tip_tap',
            'key_cheer', 'key_close', 'key_faster', 'key_jump', 'key_move', 'key_no', 'key_stretch', 'key_use', 'key_wave',
            'key_yes', 'keys', 'keys_boat', 'keys_land', 'settings', 'settings_turn', 'sea_found', 'sea_gem', 'sea_pearl', 'sea_spotted',
            'sea_star', 'sea_sticker', 'show_skip',
        ];
        foreach ($same as $key) {
            $strings[$key] = get_string($key, 'local_mooblox');
        }
        $finds = ['berrypuffer', 'bigwaves', 'bottle', 'dolphins', 'fallenstar', 'flyingfish', 'fogbank', 'gem', 'goldenguppy', 'lostpage',
            'mintmackerel', 'moonpearl', 'oldboot', 'oldwreck', 'palmsandbar', 'rainbow', 'rainshower', 'rockarch', 'seageyser', 'seaturtle',
            'stormcell', 'stripysnapper', 'sunnysprat', 'sunrays', 'thunderhead', 'treasurechest', 'waterspout', 'whale'];
        foreach ($finds as $key) {
            $strings['find_' . $key] = get_string('find_' . $key, 'local_mooblox');
        }
        $chart = ['world', 'course', 'title', 'find', 'marked', 'here', 'cant', 'none', 'activities', 'locked', 'finished', 'open',
            'path', 'you', 'mark', 'clear', 'cleared'];
        foreach ($chart as $key) {
            $strings['chart_' . $key] = get_string('chart_' . $key, 'local_mooblox');
        }
        $yard = ['title', 'undo', 'redo', 'done', 'tab_boat', 'tab_sail', 'tab_front', 'tab_extras', 'sail', 'flag',
            'draw', 'hull', 'sailc', 'trim', 'sailboat', 'outrigger', 'paddle', 'plain', 'stripes', 'half', 'checks',
            'drawing', 'dragon', 'lanterns', 'bunting', 'petbed', 'tallship', 'narwhal', 'skyboat', 'fox', 'trail', 'puffs',
            'locked_one'];
        foreach ($yard as $key) {
            $strings['yard_' . $key] = get_string('yard_' . $key, 'local_mooblox');
        }
        foreach (['title', 'hair', 'face', 'skin', 'clothes', 'back', 'draw', 'random', 'undo', 'save', 'cancel'] as $key) {
            $strings['creator_' . $key] = get_string('creator_' . $key, 'local_mooblox');
        }
        foreach (array_keys(\local_mooblox\character::catalogue()['fields']) as $field) {
            $strings['creator_field_' . $field] = get_string('creator_field_' . $field, 'local_mooblox');
        }

        $placeholders = [
            'arrive_next' => '{activity}',
            'arrive_progress' => (object) ['done' => '{done}', 'total' => '{total}'],
            'arrive_welcome' => null,
            'badge_earned' => '{badge}',
            'book_earned' => '{date}',
            'book_found' => (object) ['found' => '{found}', 'total' => '{total}'],
            'book_hidden' => null,
            'book_notrophies' => null,
            'book_tab_collection' => null,
            'book_tab_course' => null,
            'book_tab_quests' => null,
            'book_tab_trophies' => null,
            'book_unlocked' => '{item}',
            'book_unlocks' => '{item}',
            'collect_count' => (object) ['found' => '{found}', 'total' => '{total}'],
            'collect_crystal' => null,
            'collect_gem' => null,
            'collect_star' => null,
            'fallback_link' => null,
            'fallback_retry' => null,
            'fallback_text' => null,
            'fallback_title' => null,
            'goal_reached' => null,
            'goal_together' => '{target}',
            'hud_alldone' => null,
            'hud_level' => '{level}',
            'hud_progress' => (object) ['done' => '{done}', 'total' => '{total}'],
            'hud_week' => null,
            'hud_weeks' => '{weeks}',
            'hud_welcome' => null,
            'hud_xp' => (object) ['xp' => '{xp}', 'next' => '{next}'],
            'levelup_boatyard' => null,
            'levelup_boatyard_all' => null,
            'levelup_more' => (object) ['item' => '{item}', 'n' => '{n}'],
            'levelup_skip' => null,
            'levelup_tailor' => null,
            'levelup_tailor_all' => null,
            'levelup_title' => '{level}',
            'levelup_unlocked' => '{item}',
            'teleport_course' => null,
            'teleport_courses' => null,
            'teleport_hello' => null,
            'teleport_here' => null,
            'teleport_hop' => null,
            'teleport_locked' => null,
            'teleport_mark' => null,
            'teleport_next' => null,
            'teleport_nexthere' => null,
            'teleport_nexton' => '{island}',
            'teleport_progress' => (object) ['done' => '{done}', 'total' => '{total}'],
            'teleport_show' => null,
            'teleport_title' => null,
            'unlock_close' => null,
            'unlock_course' => null,
            'unlock_go' => null,
            'unlock_island' => null,
            'unlock_map' => null,
            'unlock_sail' => null,
            'wardrobe_bylevel' => null,
            'wardrobe_byquest' => '{quest}',
            'wardrobe_hat' => null,
            'wardrobe_none' => null,
            'wardrobe_outfit' => null,
            'wardrobe_pet' => null,
            'wardrobe_tab' => null,
            'yard_locked' => '{n}',
        ];
        foreach (\local_mooblox\rewards\catalog::ids() as $id) {
            $placeholders['item_' . str_replace('-', '_', $id)] = null;
        }
        foreach ($placeholders as $key => $a) {
            $strings[$key] = get_string($key, 'local_mooblox', $a);
        }
        return $strings;
    }
}
