<?php
declare(strict_types=1);

/** An error whose message is meant for the player. */
final class Refusal extends RuntimeException
{
    public function __construct(string $message, public int $status = 400)
    {
        parent::__construct($message);
    }
}

function config(): array
{
    static $config = null;
    if ($config === null) {
        $file = __DIR__ . '/config.php';
        $config = (is_file($file) ? require $file : []) + [
            // The .ht prefix keeps Apache from serving the file even without our .htaccess.
            'dsn' => 'sqlite:' . __DIR__ . '/data/.ht.tts.sqlite',
            'user' => null,
            'password' => null,
            'google_client_id' => '',
        ];
        foreach (['dsn' => 'TTS_DSN', 'user' => 'TTS_DB_USER', 'password' => 'TTS_DB_PASSWORD'] as $key => $name) {
            if (getenv($name) !== false) {
                $config[$key] = getenv($name);
            }
        }
    }
    return $config;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $c = config();
        $pdo = new PDO($c['dsn'], $c['user'], $c['password'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        if (is_sqlite($pdo)) {
            $pdo->exec('PRAGMA journal_mode=WAL');
            $pdo->exec('PRAGMA busy_timeout=4000');
            $pdo->exec('PRAGMA foreign_keys=ON');
        } else {
            $pdo->exec("SET time_zone = '+00:00'");
        }
        install($pdo);
    }
    return $pdo;
}

function is_sqlite(PDO $pdo): bool
{
    return $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'sqlite';
}

function install(PDO $pdo): void
{
    try {
        $pdo->query('SELECT 1 FROM tts_settings LIMIT 1');
        return;
    } catch (PDOException) {
        // First visit: create the tables below.
    }
    $lite = is_sqlite($pdo);
    $id = $lite ? 'INTEGER PRIMARY KEY AUTOINCREMENT' : 'BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY';
    $ref = $lite ? 'INTEGER' : 'BIGINT UNSIGNED';
    $end = $lite ? '' : ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
    $tables = [
        "CREATE TABLE IF NOT EXISTS tts_users (id $id, name VARCHAR(24) NOT NULL, name_key VARCHAR(24) NOT NULL UNIQUE,
            email VARCHAR(190) NULL UNIQUE, password_hash VARCHAR(255) NULL, google_sub VARCHAR(64) NULL UNIQUE,
            avatar VARCHAR(40) NOT NULL DEFAULT 'general-01', is_admin INT NOT NULL DEFAULT 0, banned_at DATETIME NULL,
            ban_reason VARCHAR(200) NOT NULL DEFAULT '', admin_note VARCHAR(500) NOT NULL DEFAULT '', renamed_at DATETIME NULL,
            streak INT NOT NULL DEFAULT 0, max_streak INT NOT NULL DEFAULT 0, last_outcome VARCHAR(10) NOT NULL DEFAULT '', created_at DATETIME NOT NULL)",
        "CREATE TABLE IF NOT EXISTS tts_logins (token_hash CHAR(64) PRIMARY KEY, user_id $ref NOT NULL, expires_at DATETIME NOT NULL,
            FOREIGN KEY (user_id) REFERENCES tts_users(id) ON DELETE CASCADE)",
        "CREATE TABLE IF NOT EXISTS tts_runs (id $id, token CHAR(32) NOT NULL UNIQUE, user_id $ref NULL, guest INT NOT NULL, story_id VARCHAR(60) NOT NULL,
            start_scene VARCHAR(80) NOT NULL, last_scene VARCHAR(80) NOT NULL DEFAULT '', outcome VARCHAR(10) NULL, abandoned INT NOT NULL DEFAULT 0,
            steps INT NOT NULL DEFAULT 0, hidden INT NOT NULL DEFAULT 0, started_at DATETIME NOT NULL, finished_at DATETIME NULL,
            FOREIGN KEY (user_id) REFERENCES tts_users(id) ON DELETE SET NULL)",
        "CREATE TABLE IF NOT EXISTS tts_unlocks (user_id $ref NOT NULL, achievement_id VARCHAR(60) NOT NULL, unlocked_at DATETIME NOT NULL,
            PRIMARY KEY (user_id, achievement_id), FOREIGN KEY (user_id) REFERENCES tts_users(id) ON DELETE CASCADE)",
        'CREATE TABLE IF NOT EXISTS tts_rarities (achievement_id VARCHAR(60) PRIMARY KEY, rarity VARCHAR(20) NOT NULL)',
        'CREATE TABLE IF NOT EXISTS tts_limits (bucket CHAR(64) PRIMARY KEY, hits INT NOT NULL, reset_at DATETIME NOT NULL)',
        'CREATE TABLE IF NOT EXISTS tts_settings (name VARCHAR(40) PRIMARY KEY, value VARCHAR(200) NOT NULL)',
    ];
    foreach ($tables as $sql) {
        $pdo->exec($sql . $end);
    }
    foreach (['tts_runs_story' => 'tts_runs (story_id, outcome, steps)', 'tts_runs_user' => 'tts_runs (user_id, story_id)', 'tts_runs_feed' => 'tts_runs (outcome, finished_at)'] as $name => $on) {
        try {
            $pdo->exec("CREATE INDEX $name ON $on");
        } catch (PDOException) {
            // Another first visitor created it a moment ago.
        }
    }
    $secret = $lite ? 'INSERT OR IGNORE' : 'INSERT IGNORE';
    $pdo->prepare("$secret INTO tts_settings (name, value) VALUES ('secret', ?)")->execute([bin2hex(random_bytes(32))]);
}

function rows(string $sql, array $args = []): array
{
    $q = db()->prepare($sql);
    $q->execute($args);
    return $q->fetchAll();
}

function row(string $sql, array $args = []): ?array
{
    return rows($sql, $args)[0] ?? null;
}

function run(string $sql, array $args = []): int
{
    $q = db()->prepare($sql);
    $q->execute($args);
    return $q->rowCount();
}

/** A "contains" pattern for LIKE ? ESCAPE '!'. */
function like(mixed $text): string
{
    return '%' . strtr(name_key(trim(is_string($text) ? $text : '')), ['!' => '!!', '%' => '!%', '_' => '!_']) . '%';
}

function now(int $offset = 0): string
{
    return gmdate('Y-m-d H:i:s', time() + $offset);
}

function iso(?string $value): ?string
{
    return $value ? str_replace(' ', 'T', substr($value, 0, 19)) . 'Z' : null;
}

function content(string $name): array
{
    static $cache = [];
    return $cache[$name] ??= json_decode((string) file_get_contents(__DIR__ . "/../content/$name.json"), true, 64, JSON_THROW_ON_ERROR);
}

function story_ids(): array
{
    return array_column(content('index'), 'id');
}

function story(mixed $id): array
{
    if (!is_string($id) || !in_array($id, story_ids(), true)) {
        throw new Refusal('That scenario does not exist.', 404);
    }
    return content("stories/$id");
}

/** Counts a hit and refuses once a bucket is over its limit. Keys are hashed, so no address is stored. */
function limit(string $action, string $who, int $max, int $seconds): void
{
    static $secret = null;
    $secret ??= row("SELECT value FROM tts_settings WHERE name = 'secret'")['value'];
    $bucket = hash_hmac('sha256', "$action|$who", $secret);
    $now = now();
    if (random_int(1, 50) === 1) {
        run('DELETE FROM tts_limits WHERE reset_at < ?', [$now]);
        run('DELETE FROM tts_logins WHERE expires_at < ?', [$now]);
    }
    run('DELETE FROM tts_limits WHERE bucket = ? AND reset_at < ?', [$bucket, $now]);
    if (run('UPDATE tts_limits SET hits = hits + 1 WHERE bucket = ?', [$bucket]) === 0) {
        try {
            run('INSERT INTO tts_limits (bucket, hits, reset_at) VALUES (?, 1, ?)', [$bucket, now($seconds)]);
        } catch (PDOException) {
            run('UPDATE tts_limits SET hits = hits + 1 WHERE bucket = ?', [$bucket]);
        }
    }
    if ((int) row('SELECT hits FROM tts_limits WHERE bucket = ?', [$bucket])['hits'] > $max) {
        throw new Refusal('Too many tries. Give it a few minutes.', 429);
    }
}

function ip(): string
{
    return $_SERVER['REMOTE_ADDR'] ?? '';
}

// ---- Signing in -----------------------------------------------------------

const LOGIN_COOKIE = 'tts_login';
const LOGIN_DAYS = 60;

function set_login_cookie(string $value, int $expires): void
{
    setcookie(LOGIN_COOKIE, $value, [
        'expires' => $expires,
        'path' => rtrim(dirname($_SERVER['SCRIPT_NAME'] ?? '/'), '/') . '/',
        'secure' => ($_SERVER['HTTPS'] ?? 'off') !== 'off' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function sign_in(int $userId): void
{
    $token = bin2hex(random_bytes(32));
    run('INSERT INTO tts_logins (token_hash, user_id, expires_at) VALUES (?, ?, ?)', [hash('sha256', $token), $userId, now(LOGIN_DAYS * 86400)]);
    $_COOKIE[LOGIN_COOKIE] = $token;
    me(true);
    set_login_cookie($token, time() + LOGIN_DAYS * 86400);
}

function sign_out(): void
{
    run('DELETE FROM tts_logins WHERE token_hash = ?', [hash('sha256', (string) ($_COOKIE[LOGIN_COOKIE] ?? ''))]);
    unset($_COOKIE[LOGIN_COOKIE]);
    me(true);
    set_login_cookie('', 1);
}

/** The signed-in player, or null. */
function me(bool $refresh = false): ?array
{
    static $user = false;
    if ($refresh) {
        $user = false;
    }
    if ($user === false) {
        $token = $_COOKIE[LOGIN_COOKIE] ?? '';
        $user = is_string($token) && $token !== ''
            ? row('SELECT u.* FROM tts_logins l JOIN tts_users u ON u.id = l.user_id WHERE l.token_hash = ? AND l.expires_at > ? AND u.banned_at IS NULL', [hash('sha256', $token), now()])
            : null;
    }
    return $user;
}

function need_me(): array
{
    return me() ?? throw new Refusal('Sign in first.', 401);
}

function need_admin(): array
{
    $user = need_me();
    if (!$user['is_admin']) {
        throw new Refusal('Only admins can do that.', 403);
    }
    return $user;
}

// ---- Players, stats and achievements --------------------------------------

function clean_name(mixed $value): string
{
    $name = trim((string) preg_replace('/\s+/u', ' ', is_string($value) ? $value : ''));
    if (!preg_match('/^[\p{L}\p{N}][\p{L}\p{N} ._-]{1,22}[\p{L}\p{N}._-]$/u', $name)) {
        throw new Refusal('Pick a name with 3 to 24 letters, numbers, spaces, dots or dashes.');
    }
    return $name;
}

function name_key(string $name): string
{
    return mb_strtolower($name);
}

function need_free_name(string $name, int $except = 0): void
{
    if (row('SELECT id FROM tts_users WHERE name_key = ? AND id <> ?', [name_key($name), $except])) {
        throw new Refusal('That name is taken.', 409);
    }
}

/** Raw counters per scenario for one player. */
function player_stats(array $user): array
{
    $stats = ['plays' => 0, 'survivals' => 0, 'deaths' => 0, 'choices' => 0, 'byScenario' => []];
    $found = rows("SELECT story_id, COUNT(*) AS plays, SUM(CASE WHEN outcome = 'survived' THEN 1 ELSE 0 END) AS survivals,
        SUM(CASE WHEN outcome = 'died' THEN 1 ELSE 0 END) AS deaths, SUM(steps) AS choices FROM tts_runs WHERE user_id = ? GROUP BY story_id", [$user['id']]);
    foreach ($found as $line) {
        $id = $line['story_id'];
        foreach (['plays', 'survivals', 'deaths', 'choices'] as $key) {
            $stats[$key] += (int) $line[$key];
            $stats['byScenario'][$id][$key] = (int) $line[$key];
        }
    }
    $stats['byScenario'] = (object) $stats['byScenario'];
    return $stats + ['deathStreak' => (int) $user['streak'], 'maxDeathStreak' => (int) $user['max_streak'], 'lastOutcome' => $user['last_outcome']];
}

/** The numbers achievement rules can ask for. Mirrors facts() in assets/js/rules.js. */
function facts(array $stats, int $achievements): array
{
    $facts = [
        'plays' => $stats['plays'], 'survivals' => $stats['survivals'], 'deaths' => $stats['deaths'], 'choices' => $stats['choices'],
        'maxDeathStreak' => $stats['maxDeathStreak'], 'survivalRate' => $stats['plays'] ? $stats['survivals'] / $stats['plays'] : 0,
        'panicIndex' => $stats['choices'] + 3 * $stats['deaths'], 'achievements' => $achievements,
        'scenariosPlayed' => 0, 'scenariosDied' => 0, 'scenariosSurvived' => 0, 'maxPlaysOneScenario' => 0,
    ];
    foreach (story_ids() as $id) {
        $s = $stats['byScenario']->$id ?? ['plays' => 0, 'survivals' => 0, 'deaths' => 0];
        $facts['scenariosPlayed'] += $s['plays'] > 0 ? 1 : 0;
        $facts['scenariosDied'] += $s['deaths'] > 0 ? 1 : 0;
        $facts['scenariosSurvived'] += $s['survivals'] > 0 ? 1 : 0;
        $facts['maxPlaysOneScenario'] = max($facts['maxPlaysOneScenario'], $s['plays']);
        $facts["survived:$id"] = $s['survivals'];
        $facts["died:$id"] = $s['deaths'];
    }
    return $facts;
}

/** Stores newly earned achievements and returns their ids. */
function award(array $user): array
{
    $stats = player_stats($user);
    $have = array_column(rows('SELECT achievement_id FROM tts_unlocks WHERE user_id = ?', [$user['id']]), 'achievement_id');
    $new = [];
    do {
        $added = false;
        foreach (content('achievements') as $a) {
            if (in_array($a['id'], $have, true)) {
                continue;
            }
            $facts = facts($stats, count($have));
            foreach ($a['when'] as $rule) {
                $value = $facts[$rule['stat']] ?? 0;
                $min = isset($rule['all']) ? count(story_ids()) : ($rule['min'] ?? null);
                if (($min !== null && $value < $min) || (isset($rule['below']) && $value >= $rule['below'])) {
                    continue 2;
                }
            }
            try {
                run('INSERT INTO tts_unlocks (user_id, achievement_id, unlocked_at) VALUES (?, ?, ?)', [$user['id'], $a['id'], now()]);
                $new[] = $a['id'];
            } catch (PDOException) {
                // A second tab was faster.
            }
            $have[] = $a['id'];
            $added = true;
        }
    } while ($added);
    return $new;
}

function rename_unlock(array $user): ?string
{
    if ($user['is_admin'] || !$user['renamed_at']) {
        return null;
    }
    $next = strtotime($user['renamed_at'] . ' UTC') + 30 * 86400;
    return $next > time() ? gmdate('Y-m-d\TH:i:s\Z', $next) : null;
}

/** A player as everyone may see them; the owner also gets the private fields. */
function player_view(array $user, bool $private = false): array
{
    $view = [
        'id' => (int) $user['id'], 'name' => $user['name'], 'avatar' => $user['avatar'], 'createdAt' => iso($user['created_at']),
        'stats' => player_stats($user),
        'achievements' => array_map(fn ($u) => ['id' => $u['achievement_id'], 'at' => iso($u['unlocked_at'])],
            rows('SELECT achievement_id, unlocked_at FROM tts_unlocks WHERE user_id = ? ORDER BY unlocked_at DESC', [$user['id']])),
    ];
    if ($private) {
        $view += ['email' => $user['email'], 'isAdmin' => (bool) $user['is_admin'], 'google' => $user['password_hash'] === null, 'renameLockedUntil' => rename_unlock($user)];
    }
    return $view;
}

/** What the public feed says about a death: "NAME died while ...". */
function death_view(array $run, bool $ending = false): array
{
    $scene = content("stories/{$run['story_id']}")['scenes'][$run['last_scene']] ?? null;
    if ($run['abandoned']) {
        $while = 'getting second thoughts at exactly the wrong time';
    } else {
        $while = $scene['publicDeath'] ?? 'making one extremely educational mistake';
    }
    $view = ['id' => (int) $run['id'], 'storyId' => $run['story_id'], 'while' => $while, 'at' => iso($run['finished_at'])];
    if ($ending) {
        $view += ['title' => $scene['title'] ?? '', 'ending' => $run['abandoned'] ? 'You walked out. The scenario took that personally.' : ($scene['ending'] ?? '')];
    } else {
        $view += ['name' => $run['name'] ?? 'Guest', 'playerId' => $run['user_id'] ? (int) $run['user_id'] : null];
    }
    return $view;
}
