<?php
declare(strict_types=1);

// Every request goes to index.php?r=<route>. GET reads, POST changes something.
require __DIR__ . '/lib.php';
require __DIR__ . '/admin.php';

ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

$routes = [
    'GET state' => fn () => state(),
    'GET players' => fn () => players($_GET),
    'GET player' => fn () => player((int) ($_GET['id'] ?? 0)),
    'GET scenario' => fn () => scenario_heat($_GET['id'] ?? ''),
    'POST register' => fn ($in) => register($in),
    'POST login' => fn ($in) => login($in),
    'POST google' => fn ($in) => google($in),
    'POST logout' => function () { sign_out(); return state(); },
    'POST rename' => fn ($in) => rename_me($in),
    'POST avatar' => fn ($in) => choose_avatar($in),
    'POST delete-account' => fn ($in) => delete_account($in),
    'POST run-start' => fn ($in) => run_start($in),
    'POST run-finish' => fn ($in) => run_finish($in),
] + admin_routes();

try {
    $method = $_SERVER['REQUEST_METHOD'];
    $route = $routes["$method " . ($_GET['r'] ?? '')] ?? throw new Refusal('Unknown request.', 404);
    $in = [];
    if ($method === 'POST') {
        // A page on another site cannot send this header without permission, so forged posts stop here.
        if (($_SERVER['HTTP_X_TTS'] ?? '') !== '1') {
            throw new Refusal('This request did not come from the game.', 403);
        }
        $in = json_decode(file_get_contents('php://input', false, null, 0, 65536) ?: '[]', true);
        if (!is_array($in)) {
            throw new Refusal('Unreadable request.');
        }
    }
    $out = ['ok' => true] + $route($in);
} catch (Refusal $e) {
    http_response_code($e->status);
    $out = ['ok' => false, 'error' => $e->getMessage()];
} catch (Throwable $e) {
    error_log('Try To Survive: ' . $e);
    http_response_code(500);
    $out = ['ok' => false, 'error' => 'The server tripped over something. Try again.'];
}
echo json_encode($out, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);

function state(): array
{
    $scenarios = [];
    foreach (story_ids() as $id) {
        $scenarios[$id] = ['plays' => 0, 'guests' => 0, 'survivals' => 0, 'deaths' => 0, 'ends' => []];
    }
    foreach (rows("SELECT story_id, COUNT(*) AS plays, SUM(guest) AS guests, SUM(CASE WHEN outcome = 'survived' THEN 1 ELSE 0 END) AS survivals,
        SUM(CASE WHEN outcome = 'died' THEN 1 ELSE 0 END) AS deaths FROM tts_runs GROUP BY story_id") as $r) {
        if (isset($scenarios[$r['story_id']])) {
            $scenarios[$r['story_id']] = ['plays' => (int) $r['plays'], 'guests' => (int) $r['guests'], 'survivals' => (int) $r['survivals'], 'deaths' => (int) $r['deaths'], 'ends' => []];
        }
    }
    foreach (rows('SELECT story_id, steps, outcome, COUNT(*) AS n FROM tts_runs WHERE outcome IS NOT NULL GROUP BY story_id, steps, outcome ORDER BY steps') as $r) {
        if (isset($scenarios[$r['story_id']])) {
            $scenarios[$r['story_id']]['ends'][] = [(int) $r['steps'], $r['outcome'], (int) $r['n']];
        }
    }
    $feed = rows("SELECT r.*, u.name FROM tts_runs r LEFT JOIN tts_users u ON u.id = r.user_id
        WHERE r.outcome = 'died' AND r.hidden = 0 AND (u.id IS NULL OR u.banned_at IS NULL) ORDER BY r.finished_at DESC, r.id DESC LIMIT 12");
    $me = me();
    return [
        'me' => $me ? player_view($me, true) : null,
        'scenarios' => $scenarios,
        'feed' => array_map(fn ($r) => death_view($r), $feed),
        'players' => (int) row('SELECT COUNT(*) AS n FROM tts_users WHERE banned_at IS NULL')['n'],
        'rarities' => (object) array_column(rows('SELECT achievement_id, rarity FROM tts_rarities'), 'rarity', 'achievement_id'),
        'googleClientId' => (string) config()['google_client_id'],
    ];
}

function players(array $in): array
{
    $sorts = [
        'survivals' => 'survivals DESC, rate DESC, deaths ASC', 'rate' => 'rate DESC, survivals DESC', 'deaths' => 'deaths DESC', 'plays' => 'plays DESC',
        'choices' => 'choices DESC', 'achievements' => 'achievements DESC', 'streak' => 'u.max_streak DESC', 'panic' => 'panic DESC',
        'newest' => 'u.created_at DESC', 'name' => 'u.name_key ASC',
    ];
    $order = $sorts[$in['sort'] ?? ''] ?? $sorts['survivals'];
    $page = max(1, (int) ($in['page'] ?? 1));
    $size = 25;
    $like = like($in['q'] ?? '');
    $where = "u.banned_at IS NULL AND u.name_key LIKE ? ESCAPE '!'";
    $total = (int) row("SELECT COUNT(*) AS n FROM tts_users u WHERE $where", [$like])['n'];
    $list = rows("SELECT u.*, COALESCE(s.plays, 0) AS plays, COALESCE(s.survivals, 0) AS survivals, COALESCE(s.deaths, 0) AS deaths, COALESCE(s.choices, 0) AS choices,
        COALESCE(s.survivals * 1.0 / s.plays, 0) AS rate, COALESCE(s.choices + 3 * s.deaths, 0) AS panic,
        (SELECT COUNT(*) FROM tts_unlocks x WHERE x.user_id = u.id) AS achievements
        FROM tts_users u LEFT JOIN (SELECT user_id, COUNT(*) AS plays, SUM(steps) AS choices, SUM(CASE WHEN outcome = 'survived' THEN 1 ELSE 0 END) AS survivals,
            SUM(CASE WHEN outcome = 'died' THEN 1 ELSE 0 END) AS deaths FROM tts_runs WHERE user_id IS NOT NULL GROUP BY user_id) s ON s.user_id = u.id
        WHERE $where ORDER BY $order, u.id ASC LIMIT $size OFFSET " . ($page - 1) * $size, [$like]);
    $number = fn ($r, $keys) => array_map('intval', array_intersect_key($r, array_flip($keys)));
    return ['total' => $total, 'page' => $page, 'size' => $size, 'players' => array_map(fn ($r) => [
        'id' => (int) $r['id'], 'name' => $r['name'], 'avatar' => $r['avatar'], 'createdAt' => iso($r['created_at']), 'rate' => (float) $r['rate'], 'streak' => (int) $r['max_streak'],
        'lastOutcome' => $r['last_outcome'],
    ] + $number($r, ['plays', 'survivals', 'deaths', 'choices', 'achievements', 'panic']), $list)];
}

function player(int $id): array
{
    $user = row('SELECT * FROM tts_users WHERE id = ? AND banned_at IS NULL', [$id]) ?? throw new Refusal('This survivor does not exist.', 404);
    $deaths = rows("SELECT * FROM tts_runs WHERE user_id = ? AND outcome = 'died' AND hidden = 0 ORDER BY finished_at DESC, id DESC LIMIT 10", [$id]);
    return ['player' => player_view($user, (me()['id'] ?? 0) === $user['id']), 'deaths' => array_map(fn ($r) => death_view($r, true), $deaths)];
}

/** How many runs ended in each scene, for the map on the result screen. */
function scenario_heat(mixed $id): array
{
    $story = story($id);
    return ['ends' => (object) array_map('intval', array_column(rows('SELECT last_scene, COUNT(*) AS n FROM tts_runs WHERE story_id = ? AND outcome IS NOT NULL AND abandoned = 0 GROUP BY last_scene', [$story['id']]), 'n', 'last_scene'))];
}

function register(array $in): array
{
    limit('register', ip(), 30, 3600);
    $name = clean_name($in['name'] ?? '');
    $email = mb_strtolower(trim((string) ($in['email'] ?? '')));
    if (strlen($email) > 190 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        throw new Refusal('That email address does not look right.');
    }
    $password = (string) ($in['password'] ?? '');
    if (mb_strlen($password) < 8 || strlen($password) > 200) {
        throw new Refusal('Use a password with at least 8 characters.');
    }
    need_free_name($name);
    if (row('SELECT id FROM tts_users WHERE email = ?', [$email])) {
        throw new Refusal('There is already an account with that email. Sign in instead.', 409);
    }
    run('INSERT INTO tts_users (name, name_key, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)', [$name, name_key($name), $email, password_hash($password, PASSWORD_DEFAULT), now()]);
    sign_in((int) db()->lastInsertId());
    return state();
}

function login(array $in): array
{
    $who = mb_strtolower(trim((string) ($in['who'] ?? '')));
    limit('login-ip', ip(), 100, 900);
    limit('login-who', $who, 10, 900);
    $user = row('SELECT * FROM tts_users WHERE email = ? OR name_key = ?', [$who, $who]);
    // Hash even for unknown names, so timing does not reveal who has an account.
    $hash = $user['password_hash'] ?? '$2y$10$abcdefghijklmnopqrstuuKvSg7HsU7TYEbC9dSbDS2fJQTTPd3Oq';
    if (!password_verify((string) ($in['password'] ?? ''), $hash) || !$user) {
        throw new Refusal('Name or password is wrong.', 401);
    }
    if ($user['banned_at']) {
        throw new Refusal('This account is banned.' . ($user['ban_reason'] !== '' ? " Reason: {$user['ban_reason']}" : ''), 403);
    }
    if (password_needs_rehash($hash, PASSWORD_DEFAULT)) {
        run('UPDATE tts_users SET password_hash = ? WHERE id = ?', [password_hash((string) $in['password'], PASSWORD_DEFAULT), $user['id']]);
    }
    sign_in((int) $user['id']);
    return state();
}

function google(array $in): array
{
    limit('google', ip(), 30, 900);
    $client = (string) config()['google_client_id'];
    if ($client === '') {
        throw new Refusal('Google sign-in is not set up here.', 404);
    }
    $curl = curl_init('https://oauth2.googleapis.com/tokeninfo?id_token=' . rawurlencode((string) ($in['credential'] ?? '')));
    curl_setopt_array($curl, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 8]);
    $claims = json_decode((string) curl_exec($curl), true);
    $valid = curl_getinfo($curl, CURLINFO_RESPONSE_CODE) === 200 && is_array($claims) && ($claims['aud'] ?? '') === $client
        && in_array($claims['iss'] ?? '', ['accounts.google.com', 'https://accounts.google.com'], true) && (int) ($claims['exp'] ?? 0) > time() && !empty($claims['sub']);
    if (!$valid) {
        throw new Refusal('Google could not confirm that sign-in.', 401);
    }
    $user = row('SELECT * FROM tts_users WHERE google_sub = ?', [$claims['sub']]);
    if ($user && $user['banned_at']) {
        throw new Refusal('This account is banned.', 403);
    }
    if (!$user) {
        $email = ($claims['email_verified'] ?? '') === 'true' ? mb_strtolower((string) $claims['email']) : null;
        // Emails of password accounts are not verified, so they are never merged automatically.
        if ($email && row('SELECT id FROM tts_users WHERE email = ?', [$email])) {
            throw new Refusal('There is already an account with that email. Sign in with your password.', 409);
        }
        $base = trim((string) preg_replace('/[^\p{L}\p{N} ._-]/u', '', (string) ($claims['given_name'] ?? '')));
        $base = mb_strlen($base) >= 3 ? mb_substr($base, 0, 18) : 'Survivor';
        $name = $base;
        while (!preg_match('/^[\p{L}\p{N}][\p{L}\p{N} ._-]{1,22}[\p{L}\p{N}._-]$/u', $name) || row('SELECT id FROM tts_users WHERE name_key = ?', [name_key($name)])) {
            $name = (preg_match('/^[\p{L}\p{N}]/u', $base) ? $base : 'Survivor') . random_int(100, 99999);
        }
        run('INSERT INTO tts_users (name, name_key, email, google_sub, created_at) VALUES (?, ?, ?, ?, ?)', [$name, name_key($name), $email, $claims['sub'], now()]);
        $user = ['id' => db()->lastInsertId()];
    }
    sign_in((int) $user['id']);
    return state();
}

function rename_me(array $in): array
{
    $user = need_me();
    $name = clean_name($in['name'] ?? '');
    if (rename_unlock($user)) {
        throw new Refusal('You can rename once every 30 days.', 429);
    }
    need_free_name($name, (int) $user['id']);
    run('UPDATE tts_users SET name = ?, name_key = ?, renamed_at = ? WHERE id = ?', [$name, name_key($name), now(), $user['id']]);
    me(true);
    return state();
}

function choose_avatar(array $in): array
{
    $user = need_me();
    $avatar = array_column(content('avatars'), null, 'id')[(string) ($in['avatar'] ?? '')] ?? throw new Refusal('That picture does not exist.', 404);
    if ($avatar['unlock'] !== '' && !row('SELECT 1 AS ok FROM tts_unlocks WHERE user_id = ? AND achievement_id = ?', [$user['id'], $avatar['unlock']])) {
        throw new Refusal('You have not unlocked that picture yet.', 403);
    }
    run('UPDATE tts_users SET avatar = ? WHERE id = ?', [$avatar['id'], $user['id']]);
    me(true);
    return state();
}

function delete_account(array $in): array
{
    $user = need_me();
    if (name_key(trim((string) ($in['name'] ?? ''))) !== $user['name_key']) {
        throw new Refusal('Type your survivor name exactly to confirm.');
    }
    // Runs stay in the scenario statistics, without any link to the person.
    run('DELETE FROM tts_users WHERE id = ?', [$user['id']]);
    sign_out();
    return state();
}

function run_start(array $in): array
{
    limit('run', ip(), 2000, 3600);
    $story = story($in['storyId'] ?? null);
    if (!in_array($in['start'] ?? null, $story['start'], true)) {
        throw new Refusal('This run starts nowhere.');
    }
    $user = me();
    $token = bin2hex(random_bytes(16));
    run('INSERT INTO tts_runs (token, user_id, guest, story_id, start_scene, started_at) VALUES (?, ?, ?, ?, ?, ?)', [$token, $user['id'] ?? null, $user ? 0 : 1, $story['id'], $in['start'], now()]);
    return ['token' => $token, 'unlocked' => $user ? award($user) : []];
}

/** Replays the choices on the server, so a browser cannot simply claim it survived. */
function run_finish(array $in): array
{
    $run = row('SELECT * FROM tts_runs WHERE token = ?', [(string) ($in['token'] ?? '')]) ?? throw new Refusal('This run does not exist.', 404);
    $path = $in['path'] ?? null;
    if (!is_array($path) || !array_is_list($path) || count($path) > 200) {
        throw new Refusal('This run makes no sense.');
    }
    $scenes = story($run['story_id'])['scenes'];
    $at = $run['start_scene'];
    foreach ($path as $choice) {
        $next = is_int($choice) ? ($scenes[$at]['choices'][$choice]['next'] ?? null) : null;
        $at = $next ?? throw new Refusal('This run makes no sense.');
    }
    $end = $scenes[$at]['end'] ?? null;
    $left = $end === null && ($in['abandoned'] ?? false) === true;
    if ($end === null && !$left) {
        throw new Refusal('This run is not over yet.');
    }
    $outcome = $end ?? 'died';
    $done = run('UPDATE tts_runs SET outcome = ?, abandoned = ?, steps = ?, last_scene = ?, finished_at = ? WHERE id = ? AND outcome IS NULL', [$outcome, $left ? 1 : 0, count($path), $at, now(), $run['id']]);
    if ($done === 0) {
        throw new Refusal('This run is already over.', 409);
    }
    $unlocked = [];
    if ($run['user_id']) {
        if ($outcome === 'died') {
            run("UPDATE tts_users SET streak = streak + 1, last_outcome = 'died' WHERE id = ?", [$run['user_id']]);
            run('UPDATE tts_users SET max_streak = streak WHERE id = ? AND streak > max_streak', [$run['user_id']]);
        } else {
            run("UPDATE tts_users SET streak = 0, last_outcome = 'survived' WHERE id = ?", [$run['user_id']]);
        }
        $user = row('SELECT * FROM tts_users WHERE id = ?', [$run['user_id']]);
        $unlocked = $user ? award($user) : [];
    }
    me(true);
    return ['outcome' => $outcome, 'unlocked' => $unlocked];
}
