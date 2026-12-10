<?php

namespace GrommasDietz\PageListDrawer;

use Kirby\Exception\InvalidArgumentException;
use Kirby\Form\Field\PageListField;
use Kirby\Panel\Controller\View\PageViewController;
use Kirby\Panel\Ui\Drawer;
use Kirby\Reflection\Attributes\Prop;

/**
 * Extends the native pagelist field with optional page-in-drawer navigation.
 *
 * @since 0.1.0
 */
class PageListDrawerField extends PageListField
{
    /**
     * Where a page should open when selected from this pagelist.
     *
     * `page` keeps Kirby's default navigation; `drawer` opens the
     * standard page editor inside a Panel drawer.
     */
    #[Prop]
    protected string $open = 'page';

    /**
     * Drawer configuration.
     *
     * @var array<string, mixed>
     */
    #[Prop]
    protected array $drawer = [];

    /**
     * Retains Kirby's native create dialog, but changes its success response
     * in drawer mode so the new page opens in this pagelist's drawer.
     */
    public function dialogs(): array
    {
        if ($this->open !== 'drawer') {
            return parent::dialogs();
        }

        return [
            'create' => [
                'action' => fn () => new PageCreateDrawerDialogController(
                    parent:         $this->parentModel(),
                    blueprints:     $this->acceptedPageBlueprints(),
                    sourceEndpoint: $this->sourceEndpoint()
                ),
            ],
        ];
    }

    /**
     * Adds the field-specific drawer route while keeping the native
     * pagelist API, creation dialog and rendering logic intact.
     */
    public function drawers(): array
    {
        if ($this->open !== 'drawer') {
            return parent::drawers();
        }

        $field = $this;

        return [
            [
                'pattern' => 'pages/(:all)',
                'action'  => function (string $id) use ($field): Drawer {
                    $controller = PageViewController::factory($id);
                    $props      = $controller->props();
                    $page       = $controller->model();
                    $title      = $controller->title();
                    $icon       = $page->blueprint()->icon() ?? 'page';

                    // The native drawer manager has its own `tabs` state.
                    // Pass the page-view tabs separately, while retaining the
                    // resolved active page tab under its normal `tab` prop.
                    $pageTabs = $props['tabs'] ?? [];
                    $pageTab  = $props['tab'] ?? null;

                    // The native View serializes ViewButtons before sending
                    // them to Vue; Drawer attributes need the rendered array.
                    if (
                        isset($props['buttons']) &&
                        is_object($props['buttons']) &&
                        method_exists($props['buttons'], 'render')
                    ) {
                        $props['buttons'] = array_values(array_filter(
                            $props['buttons']->render(),
                            static fn ($button): bool =>
                                is_array($button) === false ||
                                ($button['component'] ?? null) !== 'k-open-view-button'
                        ));
                    }

                    // These are first-class callables in the native page view;
                    // drawer navigation does not use the full-view sibling bar.
                    unset(
                        $props['component'],
                        $props['title'],
                        $props['breadcrumb'],
                        $props['tabs'],
                        $props['tab'],
                        $props['next'],
                        $props['prev']
                    );

                    $drawerProps = [
                        'component'  => 'k-page-drawer',
                        'class'      => 'k-page-drawer',
                        'icon'       => $icon,
                        'title'      => $title,
                        'size'       => $field->drawerSize(),
                        'breadcrumb' => [[
                            'id'    => $page->id(),
                            'props' => [
                                'title' => $title,
                                'icon'  => $icon,
                            ],
                        ]],
                        'pageTabs' => $pageTabs,
                        'tab'      => $pageTab,
                        ...$props,
                    ];

                    return new Drawer(...$drawerProps);
                },
            ],
        ];
    }

    /**
     * Ensures table column query values are valid Kirby string templates.
     *
     * Kirby's native ModelListField::row() passes each non-empty `value`
     * directly to ModelWithContent::toString(), which only accepts a string.
     * Without this check, an array in a table column's `value` option results
     * in a low-level TypeError while loading the pagelist API endpoint.
     */
    public function columns(): array
    {
        $columns = parent::columns();

        foreach ($columns as $name => $column) {
            $value = $column['value'] ?? '';

            if ($value !== '' && is_string($value) === false) {
                throw new InvalidArgumentException(
                    message: sprintf(
                        "The value of pagelist table column \"%s\" must be a string template; %s given. Use a string such as '{{ page.%s }}'.",
                        $name,
                        get_debug_type($value),
                        $name
                    )
                );
            }
        }

        return $columns;
    }

    /**
     * Normalizes the `open` option for the Panel component.
     */
    public function props(): array
    {
        return [
            ...parent::props(),
            'open'   => $this->open === 'drawer' ? 'drawer' : 'page',
            'drawer' => $this->drawer,
        ];
    }

    /**
     * Returns the API endpoint of this field (not the pagelist's queried parent).
     */
    protected function sourceEndpoint(): string
    {
        return $this->model()->apiUrl(true) . '/fields/' . $this->name();
    }

    /**
     * Returns a supported Panel drawer size.
     */
    protected function drawerSize(): string
    {
        $size = $this->drawer['size'] ?? 'large';

        return in_array($size, ['tiny', 'small', 'default', 'large', 'huge'], true)
            ? $size
            : 'large';
    }
}
