<?php

namespace GrommasDietz\PageListDrawer;

use Kirby\Cms\Find;
use Kirby\Cms\Page;
use Kirby\Cms\Site;
use Kirby\Exception\NotFoundException;
use Kirby\Panel\Controller\Dialog\PageCreateDialogController;
use Kirby\Panel\Ui\Dialog;
use Kirby\Panel\Ui\Dialog\FormDialog;

/**
 * Uses Kirby's native page-create dialog, but returns the new page ID
 * and suppresses the normal full-page redirect for drawer-enabled lists.
 *
 * @since 0.1.0
 */
class PageCreateDrawerDialogController extends PageCreateDialogController
{
    protected string|null $createdSlug = null;

    public function __construct(
        Page|Site|null $parent = null,
        array|null $blueprints = null,
        protected string $sourceEndpoint = ''
    ) {
        parent::__construct(
            parent: $parent,
            blueprints: $blueprints
        );
    }

    /**
     * Keeps the native create form even when it has no visible fields.
     * Kirby's native fast path calls Panel::go() for that case, which would
     * leave the originating page and bypass the drawer-opening response.
     */
    public function load(): Dialog
    {
        $blueprints = $this->blueprints();
        $status     = $this->blueprint()->create()['status'] ?? 'draft';
        $label      = $this->blueprint()->status()[$status]['label'] ?? null;
        $label    ??= $this->i18n('page.status.' . $status);

        return new FormDialog(
            component:    'k-page-create-dialog',
            blueprints:   $blueprints,
            fields:       $this->fields(),
            submitButton: $this->i18n('page.create', ['status' => $label]),
            template:     $this->template(),
            value:        $this->value()
        );
    }

    /**
     * Capture the resolved slug, including blueprint template processing.
     */
    public function sanitize(array $input): array
    {
        $sanitized = parent::sanitize($input);
        $this->createdSlug = $sanitized['slug'] ?? null;

        return $sanitized;
    }

    /**
     * Keep Kirby's normal validation and creation, then return enough
     * information for the originating pagelist to open the new page.
     */
    public function submit(): array
    {
        $response = parent::submit();

        // The native controller redirects to the full page view by default.
        unset($response['redirect']);
        $response['reload'] = false;

        if ($this->createdSlug === null) {
            return $response;
        }

        $parentId = $this->parent instanceof Page
            ? $this->parent->id() . '/'
            : '';

        try {
            $page = Find::page($parentId . $this->createdSlug);
        } catch (NotFoundException) {
            // Do not turn a successful native creation into a failed request
            // if the new page cannot be resolved for some unexpected reason.
            return $response;
        }

        $response['data'] = [
            'id'     => $page->id(),
            'source' => $this->sourceEndpoint,
        ];

        return $response;
    }
}
