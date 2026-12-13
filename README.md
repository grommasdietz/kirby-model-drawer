# Model Drawer

Opens page and file views in a drawer. The drawer is the view itself, with its tabs, fields, buttons, lock and form controls, so editors stay where they came from.

The plugin only provides the drawers. Fields, buttons and other plugins decide when to open them. In this project, [custom-open](../custom-open/README.md) adds the `open: drawer` option to list, picker and buttons fields.

## Classification

- Scope: `project-specific (custom)`
- Mode: `opt-in`

## Requirements

- Kirby 6.0.1 or later, below 7. Checked against Kirby 6.0.2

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

| Drawer path                | View                   |
| -------------------------- | ---------------------- |
| `pages/{id}`               | Page                   |
| `pages/{id}/files/{name}`  | File of a page         |
| `site/files/{name}`        | File of the site       |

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

The drawer shows the buttons of the page or file blueprint. Set `buttons` in the blueprint to hide ones that make no sense for it, such as `open` for pages without a template.

---

## Behavior

### Saving and closing

- Changes are saved as unsaved changes while typing, as in the full view
- The check button in the drawer header, Enter and Cmd+S save the changes and close the drawer
- The Save button of the form controls saves and keeps the drawer open. Discard asks first, then keeps the drawer open
- Escape and a click outside the drawer close it and keep the unsaved changes, as leaving the full view does
- The expand button opens the full view, unless `expand` is `false`. In [Kirby Blueprint Areas](https://github.com/grommasdietz/kirby-blueprint-areas) with `open: area` or `open: drawer`, a subpage of the area opens inside the area

### Files

The file drawer shows Kirby's file preview above the fields, including the focus point of images. The `replace` button works as in the file view.

### Languages and tabs

Switching the language or a tab updates the open drawer in place. The language switch also reloads the view behind the drawer in the new language, without closing the drawer.

### Dialogs in the drawer

Dialogs such as the status or title dialog reload the view when they are submitted, which closes every drawer. The drawer opens again afterwards, unless the dialog navigated somewhere else.

### Permissions

A drawer finds its page or file the way the view does, so it needs the same permissions as the view. Its routes belong to Kirby's site area, so the user's role also needs `access.site`.

---

## How it works

### PHP

- `ModelDrawer::routes()` adds the drawer routes to the site area. Their patterns are the ones of the page and file views
- `ModelDrawer::from()` turns the props of a page or file view controller into a drawer. It keeps the view's tabs, fields, lock, versions and buttons and swaps the languages dropdown for a drawer version

### Panel

- `modelDrawer(view)` extends a native model view, e.g. `k-page-view`, into a drawer component. It keeps its own content state and talks to the `changes` endpoints of the model, as Kirby's `panel.content` only handles the model of the main view
- `k-drawer-languages-dropdown` switches the language of the drawer and the view behind it
- The plugin wraps `panel.view.load()` to open the drawer again after a dialog reloaded the view

---

## Limitations

> [!IMPORTANT]
> The plugin extends internal Panel components such as `k-page-view` and `k-file-view` and wraps `panel.view.load()`. Test it again after every Kirby update.

- Previous and next navigation of the view is left out in the drawer
- The drawer follows the language of the Panel. Untranslatable fields are read-only in secondary languages, as in the full view
- User views have no drawer yet. `modelDrawer("k-user-view")` and routes for `users/(:any)` in the users area would add one
