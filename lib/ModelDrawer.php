<?php

namespace GrommasDietz\ModelDrawer;

use Kirby\Cms\App;
use Kirby\Panel\Controller\View\FileViewController;
use Kirby\Panel\Controller\View\PageFileViewController;
use Kirby\Panel\Controller\View\PageViewController;
use Kirby\Panel\Controller\View\SiteFileViewController;
use Kirby\Panel\Ui\Button\ViewButtons;
use Kirby\Panel\Ui\Drawer;
use Kirby\Toolkit\A;
use Kirby\Toolkit\Str;

/**
 * Opens a native page or file view in a drawer.
 *
 * The drawer receives the props of the full view, resolved by Kirby's
 * own view controller, so blueprints, tabs, field props, permissions,
 * locks and content versions stay native. Only the sibling navigation
 * is left out, and the breadcrumb only keeps the parents.
 *
 * Kirby's controller factories find the model as the view does, so the
 * drawer needs the same `access` permission of the model as its view,
 * and the site area's `access.site`, as the routes belong to that area.
 */
final class ModelDrawer
{
    /**
     * Drawer widths supported by the Panel
     */
    public const SIZES = ['tiny', 'small', 'default', 'large', 'huge'];

    /**
     * View buttons that are replaced inside drawers.
     * The native language dropdown reloads the view and with it
     * closes every drawer, the replacement switches in place.
     */
    private const BUTTONS = [
        'k-languages-dropdown' => 'k-drawer-languages-dropdown',
    ];

    /**
     * Drawer routes of the site area. Their patterns are the
     * ones of the page and file views, so a view path such as
     * `pages/office+clients+acme` opens the drawer of the view.
     *
     * @return array<string, array{pattern: string, action: \Closure}>
     */
    public static function routes(): array
    {
        return [
            'model-drawer.page' => [
                'pattern' => 'pages/(:any)',
                'action'  => fn (string $id): Drawer => ModelDrawer::from(
                    PageViewController::factory($id)
                ),
            ],
            'model-drawer.page.file' => [
                'pattern' => '(pages/[^/]+)/files/(:any)',
                'action'  => fn (string $parent, string $filename): Drawer => ModelDrawer::from(
                    PageFileViewController::factory($parent, $filename)
                ),
            ],
            'model-drawer.site.file' => [
                'pattern' => '(site)/files/(:any)',
                'action'  => fn (string $parent, string $filename): Drawer => ModelDrawer::from(
                    SiteFileViewController::factory($parent, $filename)
                ),
            ],
        ];
    }

    /**
     * @param string|null $size Drawer width, the `size` query parameter by default
     * @param bool|null $expand Whether a button opens the full view, the `expand` query parameter by default
     */
    public static function from(
        PageViewController|FileViewController $controller,
        string|null $size = null,
        bool|null $expand = null
    ): Drawer {
        $request = App::instance()->request();
        $model   = $controller->model();
        $props   = $controller->props();

        // the drawer manager keeps its own `tabs` state,
        // so the view tabs travel under their own name
        $tabs = $props['tabs'] ?? [];

        // and its own `breadcrumb`, which already has the model itself
        $parents = array_slice($props['breadcrumb'] ?? [], 0, -1);

        unset(
            $props['breadcrumb'],
            $props['buttons'],
            $props['component'],
            $props['next'],
            $props['prev'],
            $props['tabs'],
            $props['title']
        );

        // views resolve lazy props when they are sent,
        // drawers expect them resolved already
        $props = A::apply($props);

        return new Drawer(...[
            ...$props,
            'component'    => 'k-' . $model::CLASS_ALIAS . '-drawer',
            'buttons'      => self::buttons($controller->buttons()),
            'expand'       => $expand ?? Str::toType($request->get('expand', true), 'bool'),
            'icon'         => $model->panel()->image()['icon'] ?? null,
            'modelParents' => $parents,
            'modelTabs'    => $tabs,
            'size'         => self::size($size ?? $request->get('size')),
            'title'        => $controller->title(),
        ]);
    }

    /**
     * Returns a width that the Panel supports
     */
    public static function size(mixed $size): string
    {
        return in_array($size, self::SIZES, true) ? $size : 'large';
    }

    /**
     * Renders the view buttons and replaces
     * the ones that do not work in a drawer
     */
    private static function buttons(ViewButtons $buttons): array
    {
        return array_map(
            static function (mixed $button): mixed {
                $component = is_array($button) ? ($button['component'] ?? null) : null;

                if (is_string($component) && isset(self::BUTTONS[$component])) {
                    $button['component'] = self::BUTTONS[$component];
                }

                return $button;
            },
            $buttons->render()
        );
    }
}
