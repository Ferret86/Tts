<?php
// Copy this file to config.php and fill it in. Without a config.php the game uses
// a SQLite file in api/data, which is fine for trying it out.
return [
    // MySQL / MariaDB on your web host:
    'dsn' => 'mysql:host=localhost;dbname=YOUR_DATABASE;charset=utf8mb4',
    'user' => 'YOUR_DATABASE_USER',
    'password' => 'YOUR_DATABASE_PASSWORD',

    // Optional: OAuth client ID for "Continue with Google". Empty hides the button.
    'google_client_id' => '',
];
