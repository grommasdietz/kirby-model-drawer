<?php

use GrommasDietz\ModelDrawer\ModelDrawer;
use Kirby\Cms\App;

load([
    'GrommasDietz\\ModelDrawer\\ModelDrawer' => 'src/ModelDrawer.php',
], __DIR__);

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
