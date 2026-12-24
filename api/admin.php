<?php
declare(strict_types=1);

const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'unique'];

function admin_routes(): array
{
    return [
        'GET admin' => fn () => admin_overview($_GET),
        'POST admin-ban' => fn ($in) => admin_ban($in),
        'POST admin-note' => fn ($in) => admin_change($in, fn ($u) => run('UPDATE tts_users SET admin_note = ? WHERE id = ?', [mb_substr(trim((string) ($in['note'] ?? '')), 0, 500), $u['id']])),
        'POST admin-rename' => fn ($in) => admin_rename($in),
        'POST admin-password' => fn ($in) => admin_password($in),
        'POST admin-delete' => fn ($in) => admin_change($in, fn ($u) => run('DELETE FROM tts_users WHERE id = ?', [$u['id']]), true),
        'POST admin-rarity' => fn ($in) => admin_rarity($in),
        'POST admin-hide' => fn ($in) => admin_hide($in),
    ];
}

function admin_overview(array $in): array
{
    need_admin();
    $like = like($in['q'] ?? '');
    $page = max(1, (int) ($in['page'] ?? 1));
    $where = "u.name_key LIKE ? ESCAPE '!' OR u.email LIKE ? ESCAPE '!'";
    $list = rows("SELECT u.*, (SELECT COUNT(*) FROM tts_runs r WHERE r.user_id = u.id) AS plays, (SELECT MAX(started_at) FROM tts_runs r WHERE r.user_id = u.id) AS last_run
        FROM tts_users u WHERE $where ORDER BY u.id DESC LIMIT 25 OFFSET " . ($page - 1) * 25, [$like, $like]);
    $day = now(-86400);
    $week = now(-7 * 86400);
    return [
        'counts' => [
            'players' => (int) row('SELECT COUNT(*) AS n FROM tts_users')['n'],
            'newPlayers' => (int) row('SELECT COUNT(*) AS n FROM tts_users WHERE created_at > ?', [$week])['n'],
            'runsToday' => (int) row('SELECT COUNT(*) AS n FROM tts_runs WHERE started_at > ?', [$day])['n'],
            'runs' => (int) row('SELECT COUNT(*) AS n FROM tts_runs')['n'],
            'unfinished' => (int) row('SELECT COUNT(*) AS n FROM tts_runs WHERE outcome IS NULL')['n'],
        ],
        'total' => (int) row("SELECT COUNT(*) AS n FROM tts_users u WHERE $where", [$like, $like])['n'],
        'page' => $page,
        'players' => array_map(fn ($u) => [
            'id' => (int) $u['id'], 'name' => $u['name'], 'email' => $u['email'], 'avatar' => $u['avatar'], 'isAdmin' => (bool) $u['is_admin'], 'google' => $u['password_hash'] === null,
            'bannedAt' => iso($u['banned_at']), 'banReason' => $u['ban_reason'], 'note' => $u['admin_note'], 'createdAt' => iso($u['created_at']), 'plays' => (int) $u['plays'], 'lastRun' => iso($u['last_run']),
        ], $list),
        'feed' => array_map(fn ($r) => death_view($r) + ['hidden' => (bool) $r['hidden']], rows("SELECT r.*, u.name FROM tts_runs r LEFT JOIN tts_users u ON u.id = r.user_id WHERE r.outcome = 'died' ORDER BY r.finished_at DESC, r.id DESC LIMIT 30")),
    ];
}

/** Runs a change on another player. Admin accounts are off limits here. */
function admin_change(array $in, callable $change, bool $confirm = false): array
{
    need_admin();
    $user = row('SELECT * FROM tts_users WHERE id = ?', [(int) ($in['id'] ?? 0)]) ?? throw new Refusal('This player does not exist.', 404);
    if ($user['is_admin']) {
        throw new Refusal('Admin accounts cannot be changed here.', 403);
    }
    if ($confirm && ($in['name'] ?? '') !== $user['name']) {
        throw new Refusal('Type the player name exactly to confirm.');
    }
    $result = $change($user);
    return is_array($result) ? $result : [];
}

function admin_ban(array $in): array
{
    return admin_change($in, function ($user) use ($in) {
        $ban = ($in['ban'] ?? false) === true;
        run('UPDATE tts_users SET banned_at = ?, ban_reason = ? WHERE id = ?', [$ban ? now() : null, $ban ? mb_substr(trim((string) ($in['reason'] ?? '')), 0, 200) : '', $user['id']]);
        if ($ban) {
            run('DELETE FROM tts_logins WHERE user_id = ?', [$user['id']]);
        }
    });
}

function admin_rename(array $in): array
{
    return admin_change($in, function ($user) use ($in) {
        $name = clean_name($in['name'] ?? '');
        need_free_name($name, (int) $user['id']);
        run('UPDATE tts_users SET name = ?, name_key = ? WHERE id = ?', [$name, name_key($name), $user['id']]);
    });
}

/** Sets a random password and shows it once, for players who forgot theirs. */
function admin_password(array $in): array
{
    return admin_change($in, function ($user) {
        if ($user['password_hash'] === null) {
            throw new Refusal('This player signs in with Google.');
        }
        $password = rtrim(strtr(base64_encode(random_bytes(9)), '+/', 'xy'), '=');
        run('UPDATE tts_users SET password_hash = ? WHERE id = ?', [password_hash($password, PASSWORD_DEFAULT), $user['id']]);
        run('DELETE FROM tts_logins WHERE user_id = ?', [$user['id']]);
        return ['password' => $password];
    });
}

function admin_rarity(array $in): array
{
    need_admin();
    $id = (string) ($in['achievement'] ?? '');
    if (!in_array($id, array_column(content('achievements'), 'id'), true) || !in_array($in['rarity'] ?? '', RARITIES, true)) {
        throw new Refusal('Unknown achievement or rarity.');
    }
    run('DELETE FROM tts_rarities WHERE achievement_id = ?', [$id]);
    run('INSERT INTO tts_rarities (achievement_id, rarity) VALUES (?, ?)', [$id, $in['rarity']]);
    return [];
}

function admin_hide(array $in): array
{
    need_admin();
    run('UPDATE tts_runs SET hidden = ? WHERE id = ?', [($in['hidden'] ?? false) === true ? 1 : 0, (int) ($in['id'] ?? 0)]);
    return [];
}
