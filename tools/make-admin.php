<?php
// Makes a registered player an admin:  php tools/make-admin.php "Player Name"
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require __DIR__ . '/../api/lib.php';
$name = $argv[1] ?? '';
echo run('UPDATE tts_users SET is_admin = 1 WHERE name_key = ?', [name_key($name)]) ? "$name is an admin now.\n" : "There is no player called \"$name\".\n";
