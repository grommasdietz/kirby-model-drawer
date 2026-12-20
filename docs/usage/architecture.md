# Architecture

## PHP

- `ModelDrawer::routes()` adds the drawer routes to the site area. Their patterns are the ones of the page and file views
- `ModelDrawer::from()` turns the props of a page or file view controller into a drawer. It keeps the view's tabs, fields, lock, versions, buttons and the parents from its breadcrumb and swaps the languages dropdown for a drawer version

## Panel

- `modelDrawer(view)` extends a native model view, e.g. `k-page-view`, into a drawer component. It keeps its own content state and talks to the `changes` endpoints of the model, as Kirby's `panel.content` only handles the model of the main view
- The Panel's breadcrumb of a drawer is the list of open drawers. `crumbs` replaces the ones behind the current drawer with the parents of its model, and `onCrumb` opens those that have no drawer yet
- The events of `this.$events` tell the rest of the Panel about the model, both with its `path`. `model.update` follows a save, so that lists load again. `model.changes` with `hasChanges` comes from the state that also shows the form controls, in the same moment and without a request
- `k-drawer-languages-dropdown` switches the language of the drawer and the view behind it
- The plugin wraps `panel.view.load()`. For the reload after a dialog, it only asks for the view with the header `X-Panel-Only`. The Panel closes drawers because the full response has an empty one
- The same wrapper remembers the view and its open drawers in the `sessionStorage` when a preview opens, and returns to them when it closes. It loads the view and the drawers together and shows them in one step

---

Next: Continue with [Contributions](../contributions/index.md)
