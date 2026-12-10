<?php

use GrommasDietz\PageListDrawer\PageListDrawerField;
use Kirby\Cms\App as Kirby;

require_once __DIR__ . '/src/PageCreateDrawerDialogController.php';
require_once __DIR__ . '/src/PageListDrawerField.php';

Kirby::plugin('grommas-dietz/pagelist-drawer', [
    'fields' => [
        'pagelist' => PageListDrawerField::class,
    ],
]);
