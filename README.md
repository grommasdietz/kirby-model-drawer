# Kirby Model Drawer

Open page and file views in a drawer in the [Kirby CMS](https://getkirby.com) Panel, on top of the current view. The drawer is the view itself: its tabs, fields and buttons, and Kirby's lock while another user edits the page.

## Requirements

- Kirby 6.0.1 or later in the Kirby 6 series
- PHP 8.3+

## Installation

```bash
composer require grommasdietz/kirby-model-drawer
```

> [!TIP]
> For a manual install, download the **Source code (zip)** archive of a GitHub release and copy it to `site/plugins/kirby-model-drawer`.

## Quickstart

A drawer has the path of its view. Open it wherever Kirby accepts a drawer, such as in Panel code:

```js
this.$panel.drawer.open("pages/notes+idea");
this.$panel.drawer.open("site/files/logo.svg");
```

The plugin only provides the drawers. [Kirby Blueprint Open](https://github.com/grommasdietz/kirby-blueprint-open) adds `open: drawer` to the lists, pickers and buttons of blueprints.

### Documentation

- [Usage](docs/usage/index.md): Opening drawers, their buttons and their behavior
- [Architecture](docs/usage/architecture.md): How the plugin builds on Kirby

All guides, including [contributions](docs/contributions/index.md) and [maintenance](docs/maintenance/index.md), are listed in the [documentation](docs/index.md).

---

## Project information

- [Changelog](CHANGELOG.md)
- [Security policy and reporting](SECURITY.md)
- [Contributing](CONTRIBUTING.md)

---

## License

[MIT](LICENSE.md) © 2026 Grommas Dietz
