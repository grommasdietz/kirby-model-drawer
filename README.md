# Kirby Pagelist Drawer

A Kirby 6 plugin that extends the native `pagelist` field with an optional page editor drawer.

## Requirements

- Kirby 6.0+ (source compatibility checked against Kirby 6.0.2)

## Installation

Copy this directory to `site/plugins/pagelist-drawer` (or install it through Composer once a package is published).

## Blueprint usage

The default keeps Kirby's native page navigation:

```yaml
clients:
  type: pagelist
```

Open pages in a drawer instead:

```yaml
clients:
  type: pagelist
  open: drawer
```

Set the drawer width:

```yaml
clients:
  type: pagelist
  open: drawer
  drawer:
    size: large # tiny, small, default, large, huge
```

The plugin retains Kirby's native pagelist data, item rendering, status actions, filtering, pagination, sorting and create dialog. Drawer opening is supported for the native `list`, `cardlets`, `cards` and `table` layouts. In list/card layouts, the page item itself opens the drawer while status buttons, selection controls, sorting and dropdown actions retain their native behaviour. In table layout, the title link opens the drawer; other links and actions remain native.

When a page is created from a drawer-enabled pagelist, the plugin keeps Kirby's native create dialog and validation, suppresses the normal full-page redirect, and opens the new page in the same drawer after a successful create response. When the create blueprint has no visible fields and only one accepted template, the plugin keeps a confirmation dialog instead of allowing Kirby's automatic full-page redirect fast path.

## Table column values

For `layout: table`, a column's `value` option is a Kirby string template, not an array of button properties. For example:

```yaml
columns:
  email:
    label: " "
    type: button
    value: "{{ page.email }}"
    scheme: mailto
    icon: email
```

The plugin checks this before returning the pagelist data and reports the affected column by name if `value` is configured as an array or another non-string type. Button presentation options belong on the column itself; `value` remains the string template that resolves the row's content.

## How it works

- The PHP field class extends Kirby's native `PageListField`; it only adds the `open` and `drawer` options and a field-specific drawer route.
- The Panel pagelist component extends the native `k-pagelist-field`; it changes item navigation but keeps Kirby's native list behaviour.
- The drawer gets its page tabs, columns and field definitions from Kirby's `PageViewController`. This means blueprint inheritance, field options, `when` conditions and other server-side field resolution continue to come from Kirby.
- The drawer uses Kirby's native `k-fieldset`, `k-view-buttons` and `k-form-controls`. Its content state is isolated per drawer and it calls Kirby's native `/changes/save`, `/changes/publish`, `/changes/discard` and `/changes/unlock` endpoints directly. This is necessary because Kirby's singleton `panel.content` manager is bound to the currently active full-page view and cannot edit a second model in a drawer.
- Page creation uses Kirby's own `PageCreateDialogController` for sanitizing, validation, creation and status handling. The subclass only augments the successful response with the created page ID and originating field endpoint.

## Notes

- This overrides Kirby's built-in `pagelist` field class registration. The plugin is deliberately small, but this is an integration point that should be regression-tested against each Kirby 6 minor release.
- The Panel component extends the built-in `k-pagelist-field` and `k-page-view` components. It uses internal Panel component contracts, which can change between Kirby releases. The native page-view buttons are rendered using Kirby's `ViewButtons::render()` method; sibling navigation is intentionally omitted inside the drawer.
- The drawer keeps the native page-view tabs, page buttons, form controls, lock information and preview action, but implements isolated draft state and save/discard orchestration so it does not navigate away from the parent view.
- This is an initial implementation. PHP and JavaScript syntax are checked, and the integration was compared against Kirby 6.0.2 source; it has not yet been runtime-tested in a project Panel. Test your page blueprints and custom field types before using it in production.
