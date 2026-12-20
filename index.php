<?php

use GrommasDietz\ModelDrawer\ModelDrawer;
use Kirby\Cms\App;

// Composer installations and the development playground already autoload the plugin and
// its dependencies. Only a manual installation loads the plugin's own vendor folder, so the development
// packages of a checkout never replace the site's.
if (!class_exists(\GrommasDietz\ModelDrawer\ModelDrawer::class)) {
    $autoload = __DIR__ . '/vendor/autoload.php';

    if (is_file($autoload)) {
        require_once $autoload;
    } else {
        spl_autoload_register(static function (string $class): void {
            $prefix = 'GrommasDietz\\ModelDrawer\\';

            if (!str_starts_with($class, $prefix)) {
                return;
            }

            $relative = substr($class, strlen($prefix));
            $file = __DIR__ . '/lib/' . str_replace('\\', '/', $relative) . '.php';

            if (is_file($file)) {
                require_once $file;
            }
        });
    }
}

App::plugin(
    name: 'grommasdietz/model-drawer',
    extends: [
        'areas' => [
            'site' => fn (): array => [
                'drawers' => ModelDrawer::routes(),
            ],
        ],
        'translations' => [
            'de' => [
                'grommasdietz.model-drawer.expand' => 'In voller Ansicht öffnen',
            ],
            'en' => [
                'grommasdietz.model-drawer.expand' => 'Open in full view',
            ],
        ],
    ]
);
