# Kirby Model Drawer

Opens page and file views in a drawer. The drawer is the view itself, with its tabs, fields, buttons, lock and form controls, so editors stay where they came from.

The plugin only provides the drawers. Fields, buttons and other plugins decide when to open them. In this project, [kirby-open](https://github.com/grommasdietz/kirby-open#readme) adds the `open: drawer` option to list, picker and buttons fields.

## Requirements

- Kirby 6.0.1 or later, below 7. Checked against Kirby 6.0.2
- PHP 8.3 or later

## Installation

The repository is private for now. Add it to the `composer.json` of the site and require the plugin:

```bash
composer config repositories.kirby-model-drawer vcs https://github.com/grommasdietz/kirby-model-drawer
composer require grommasdietz/kirby-model-drawer:dev-main
```

Composer suggests these plugins, which work together with this one:

- [kirby-open](https://github.com/grommasdietz/kirby-open#readme): Adds `open: drawer` to lists, pickers and buttons

---

## Usage

A drawer has the path of its view. Open it wherever Kirby accepts a drawer, such as the `drawer` option of a button:

```yaml
buttons:
  client:
    type: buttons
    buttons:
      - text: "{{ page.client.toPage.title }}"
        icon: users
        drawer: "pages/{{ page.client.toPage.panel.id }}"
```

The same works for [view buttons](https://getkirby.com/docs/reference/panel/view-buttons) in a blueprint's `buttons` and in Panel code:

```js
this.$panel.drawer.open("pages/office+clients+acme");
this.$panel.drawer.open("pages/office+clients+acme/files/contract.pdf");
this.$panel.drawer.open("site/files/logo.svg");
```

| Drawer path               | View             |
| ------------------------- | ---------------- |
| `pages/{id}`              | Page             |
| `pages/{id}/files/{name}` | File of a page   |
| `site/files/{name}`       | File of the site |

Set the width with the `size` query parameter: `tiny`, `small`, `default`, `large` or `huge`. The default is `large`:

```js
this.$panel.drawer.open("pages/office+clients+acme", {
  query: { size: "huge" }
});
```

The expand button in the drawer header opens the full view. Hide it with the `expand` query parameter:

```js
this.$panel.drawer.open("pages/office+clients+acme", {
  query: { expand: false }
});
```

### In fields and buttons

Components inside a drawer can inject it as `modelDrawer`. It is `null` outside of a drawer:

```js
inject: {
  modelDrawer: { default: null }
}
```

| Method                 | Effect                                                                                                                                                                                          |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `replace(link, query)` | Opens another page or file in place of the drawer. `link` is the path of its view, such as `/pages/office+clients+acme`. `query` takes `size` and `expand`, by default as in the current drawer |
| `returnTo(link)`       | Leads back to the page or file if it is open in a drawer or the view behind, and returns whether it was                                                                                         |

### Buttons of the drawer

The drawer shows the buttons of the page or file blueprint. Set `buttons` in the blueprint to hide ones that make no sense for it, such as `open` for pages without a template.

---

## Behavior

### Saving and closing

- Changes are saved as unsaved changes while typing, as in the full view
- The check button in the drawer header, Enter and Cmd+S save the changes and close the drawer
- The Save button of the form controls saves and keeps the drawer open. Discard asks first, then keeps the drawer open
- Escape and a click outside the drawer close it and keep the unsaved changes, as leaving the full view does
- Lists, pickers and tables behind the drawer can mark a page with unsaved changes at the moment the buttons to save and discard appear or disappear
- The expand button opens the full view, unless `expand` is `false`. In [Kirby Blueprint Areas](https://github.com/grommasdietz/kirby-blueprint-areas) with `open: area` or `open: drawer`, a subpage of the area opens inside the area

### Breadcrumb

The header shows where the page or file belongs, not what it was opened from: “Website / Design” for a service inside another one, also if it was opened from an offer. Closing the drawer leads back to the offer.

- A parent opens in place of the drawer. If it is open in a drawer behind, the crumb leads back to that one
- The path starts below the last parent without a view, such as a page with `access: false`

### Preview

Closing the preview of a page leads back to where it was opened: the same view with the same drawers, both at the same moment. Without this, Kirby always opens the view of the page. The way back also works after the browser has loaded the preview again or the page has a new slug. Changes that were typed right before are saved first, in both directions.

A preview that was opened by its address still leads to the view of the page.

The tab goes along both ways: the form of the preview starts at the tab of the view, and closing the preview shows the tab it ended at. Kirby leaves the tab out and starts at the first one. A view inside an area of [Blueprint Areas](https://github.com/grommasdietz/kirby-blueprint-areas) is a way back as well. Since its version 4.2.2, the area also takes back a preview in which another page of the area was chosen.

### Files

The file drawer shows Kirby's file preview above the fields, including the focus point of images. The `replace` button works as in the file view.

### Languages and tabs

Switching the language or a tab updates the open drawer in place. The language switch also reloads the view behind the drawer in the new language, without closing the drawer.

### Dialogs in the drawer

Dialogs such as the status or title dialog reload the view when they are submitted, which would close every drawer. The drawer stays open instead and updates in place, also inside another drawer. It only closes when the dialog navigates somewhere else.

### Permissions

A drawer finds its page or file the way the view does, so it needs the same permissions as the view. Its routes belong to Kirby's site area, so the user's role also needs `access.site`.

---

## How it works

### PHP

- `ModelDrawer::routes()` adds the drawer routes to the site area. Their patterns are the ones of the page and file views
- `ModelDrawer::from()` turns the props of a page or file view controller into a drawer. It keeps the view's tabs, fields, lock, versions, buttons and the parents from its breadcrumb and swaps the languages dropdown for a drawer version

### Panel

- `modelDrawer(view)` extends a native model view, e.g. `k-page-view`, into a drawer component. It keeps its own content state and talks to the `changes` endpoints of the model, as Kirby's `panel.content` only handles the model of the main view
- The Panel's breadcrumb of a drawer is the list of open drawers. `crumbs` replaces the ones behind the current drawer with the parents of its model, and `onCrumb` opens those that have no drawer yet
- The events of `this.$events` tell the rest of the Panel about the model, both with its `path`. `model.update` follows a save, so that lists load again. `model.changes` with `hasChanges` comes from the state that also shows the form controls, in the same moment and without a request
- `k-drawer-languages-dropdown` switches the language of the drawer and the view behind it
- The plugin wraps `panel.view.load()`. For the reload after a dialog, it only asks for the view with the header `X-Panel-Only`. The Panel closes drawers because the full response has an empty one
- The same wrapper remembers the view and its open drawers in the `sessionStorage` when a preview opens, and returns to them when it closes. It loads the view and the drawers together and shows them in one step

---

## Limitations

> [!IMPORTANT]
> The plugin extends internal Panel components such as `k-page-view` and `k-file-view` and wraps `panel.view.load()`. Test it again after every Kirby update.

- Previous and next navigation of the view is left out in the drawer
- The drawer follows the language of the Panel. Untranslatable fields are read-only in secondary languages, as in the full view
- User views have no drawer yet. `modelDrawer("k-user-view")` and routes for `users/(:any)` in the users area would add one
