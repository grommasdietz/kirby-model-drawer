/**
 * Opens page and file views in a drawer.
 *
 * - `modelDrawer()` turns a native model view into a drawer
 * - `k-page-drawer` and `k-file-drawer` are the drawers of the
 *   routes `pages/(:any)`, `(pages/[^/]+)/files/(:any)` and
 *   `(site)/files/(:any)`, e.g. `$panel.drawer.open("pages/notes")`
 * - the breadcrumb shows the path of the model, not the drawers behind it
 * - `k-drawer-languages-dropdown` switches the language in place
 * - when a dialog reloads the view, the drawer stays open
 * - closing the preview leads back to the view and the drawers it was
 *   opened from, and the tab goes along both ways
 */
(() => {
	/**
	 * Events of dialogs that reload the view, but keep the id of the
	 * model. Other dialogs (delete, change slug, duplicate) move it away.
	 */
	const RELOADING = [
		"page.changeStatus",
		"page.changeTemplate",
		"page.changeTitle",
		"page.sort"
	];

	/**
	 * The page and the path of its preview, in any mode
	 */
	const PREVIEW = /^(pages\/[^/]+)\/preview\//;

	/**
	 * Where the preview was opened from. The session
	 * keeps it when the preview is loaded again.
	 */
	const ORIGIN = "grommasdietz$model-drawer$origin";

	/**
	 * The drawer that stays open during the next reload of the view
	 */
	let kept = null;

	/**
	 * The way back from a preview while it is loading,
	 * as a second click must not start it again
	 */
	let returning = null;

	/**
	 * All drawers that are shown at the moment
	 */
	const shown = new Set();

	const clone = (value) => JSON.parse(JSON.stringify(value ?? {}));
	const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

	/**
	 * Path of a view without the URL of the Panel
	 */
	const viewPath = (panel, url) => {
		const base = new URL(`${panel.urls.panel}/`, document.baseURI).pathname;
		const { pathname } = new URL(panel.url(url), document.baseURI);

		return pathname.startsWith(base)
			? pathname.slice(base.length).replace(/\/+$/, "")
			: null;
	};

	/**
	 * The page of a view of a page, `pages/notes` also for the view of
	 * an area such as `office/pages/notes`
	 */
	const PAGE_VIEW = /(?:^|\/)(pages\/[^/]+)$/;

	/**
	 * An address with the tab of the view that is shown, as Kirby reads it
	 * in its preview. Kirby opens and closes its preview without the tab, so
	 * the form would start at the first one. Without a tab, the address
	 * shows the first one as well.
	 */
	const withTab = (panel, url) => {
		const target = new URL(panel.url(url), document.baseURI);
		const tab = new URLSearchParams(window.location.search).get("tab");

		if (tab) {
			target.searchParams.set("tab", tab);
		} else {
			target.searchParams.delete("tab");
		}

		return target.toString();
	};

	/**
	 * Carries the tab into the preview of the view, and back to the view
	 * of the page when it is closed
	 */
	const previewTab = (panel, url) => {
		const path = viewPath(panel, url) ?? "";
		const from = PREVIEW.exec(panel.view.path ?? "")?.[1];
		const to = PREVIEW.exec(path)?.[1];
		const isOpening = to !== undefined && from === undefined;
		const isClosing = from !== undefined && PAGE_VIEW.exec(path)?.[1] === from;

		return isOpening || isClosing ? withTab(panel, url) : url;
	};

	/**
	 * Remembers the view and its drawers when a preview is opened, and
	 * returns them when it is closed. Kirby would always go to the view of
	 * the page, the view of an area may lead back as well. Moving on to the
	 * preview of another page forgets them.
	 *
	 * @returns {{ url: string, drawers: object[] }|null}
	 */
	const previewOrigin = (panel, url) => {
		const path = viewPath(panel, url);
		const from = PREVIEW.exec(panel.view.path ?? "")?.[1];
		const to = PREVIEW.exec(path ?? "")?.[1];

		if (to !== undefined && from === undefined) {
			const drawers = panel.drawer.isOpen ? panel.drawer.history.milestones : [];

			sessionStorage.setItem(
				ORIGIN,
				JSON.stringify({
					page: to,
					url: panel.view.url().toString(),
					drawers: drawers.map(({ path, query }) => ({ path, query }))
				})
			);

			return null;
		}

		if (from === undefined || from === to) {
			return null;
		}

		const origin = JSON.parse(sessionStorage.getItem(ORIGIN));

		// the back button opens the view of the page, or the view of the
		// area that Blueprint Areas puts in its place, for the page of an
		// area its start
		const isBack =
			PAGE_VIEW.exec(path ?? "")?.[1] === from ||
			(origin !== null && path === viewPath(panel, origin.url));

		if (origin === null || isBack === false) {
			sessionStorage.removeItem(ORIGIN);
			return null;
		}

		// the page can have a new address since
		const follow = (url) => url.replace(origin.page, from);

		return {
			// the tab that the preview shows at the end
			url: withTab(panel, follow(origin.url)),
			drawers: origin.drawers.map((drawer) => ({
				...drawer,
				path: follow(drawer.path)
			}))
		};
	};

	/**
	 * Shows a view together with its drawers. Everything is loaded
	 * first, so that the view never appears without them.
	 */
	const restore = async (panel, { url, drawers }) => {
		panel.isLoading = true;

		try {
			// leaving a view drops what was typed right before
			if (panel.content.hasDiff() === true && panel.content.isLocked() === false) {
				await panel.content.update();
			}

			const [view, ...states] = await Promise.all([
				panel.get(url),
				...drawers.map(({ path, query }) =>
					panel.get(path, { query }).catch((error) => panel.error(error))
				)
			]);

			sessionStorage.removeItem(ORIGIN);
			panel.set(view);

			for (const state of states) {
				if (state?.drawer) {
					await panel.drawer.open(state.drawer);
				}
			}
		} catch (error) {
			panel.error(error);
		} finally {
			panel.isLoading = false;
		}

		return panel.view.state();
	};

	/**
	 * Turns a native model view into a drawer. The drawer keeps its own
	 * content state, as `$panel.content` belongs to the view behind it,
	 * and talks to the same `changes` endpoints as the view.
	 *
	 * @param {string} view Name of the view component, e.g. `k-page-view`
	 */
	const modelDrawer = (view) => ({
		extends: view,
		inheritAttrs: false,
		provide() {
			return {
				modelDrawer: this
			};
		},
		props: {
			breadcrumb: {
				type: Array,
				default: () => []
			},
			current: {
				type: Boolean,
				default: true
			},
			expand: {
				type: Boolean,
				default: true
			},
			icon: String,
			// the breadcrumb of the view, without the model itself
			modelParents: {
				type: Array,
				default: () => []
			},
			modelTabs: {
				type: Array,
				default: () => []
			},
			size: {
				type: String,
				default: "large"
			},
			title: String,
			visible: Boolean
		},
		// declared, so the drawer listeners of the Panel
		// are not passed on to the inner `k-drawer`
		emits: [
			"cancel",
			"close",
			"crumb",
			"drop",
			"input",
			"submit",
			"success",
			"tab"
		],
		data() {
			return {
				isDiscarding: false,
				isPublishing: false,
				isSubmitting: false,
				lastModified: this.lock?.modified ?? null,
				latest: clone(this.versions?.latest),
				pendingSave: null,
				saveAgain: false,
				saveRequest: null,
				saveTimer: null,
				values: clone(this.versions?.changes)
			};
		},
		computed: {
			/**
			 * Kirby refuses to release the lock of a model that the
			 * user cannot change, so the request would only fail
			 */
			canUpdate() {
				return this.permissions?.update !== false;
			},
			/**
			 * The columns of the current tab with the endpoints of
			 * each field, as resolved by the native `k-model-form`
			 */
			columns() {
				const columns = {};

				for (const key in this.tab?.columns ?? {}) {
					const column = this.tab.columns[key];
					const fields = {};

					for (const name in column.fields ?? {}) {
						fields[name] = {
							...column.fields[name],
							endpoints: {
								model: this.api,
								field: this.api + "/fields/" + name
							},
							hasDiff: Object.hasOwn(this.diff, name)
						};
					}

					columns[key] = { ...column, fields };
				}

				return columns;
			},
			content() {
				return this.values;
			},
			/**
			 * Kirby lists the open drawers here. This breadcrumb belongs to
			 * the model alone: the parents above it, up to one without a view.
			 * One that is open behind this drawer leads back to its drawer.
			 */
			crumbs() {
				const top = this.modelParents.findLastIndex(({ link }) => !link);

				return [
					...this.modelParents.slice(top + 1).map(
						({ label, link }) =>
							this.breadcrumb.find(({ props }) => props.link === link) ?? {
								id: link,
								props: { title: label }
							}
					),
					...this.breadcrumb.slice(-1)
				];
			},
			diff() {
				const diff = {};

				for (const name in this.values) {
					if (same(this.values[name], this.latest[name]) === false) {
						diff[name] = this.values[name];
					}
				}

				for (const name in this.latest) {
					if (Object.hasOwn(this.values, name) === false) {
						diff[name] = null;
					}
				}

				return diff;
			},
			/**
			 * The view tabs for the drawer header, with the number of
			 * changed fields like the native `k-model-tabs`
			 */
			drawerTabs() {
				const changes = Object.keys(this.diff);

				// tab links would navigate the view behind the drawer
				return this.modelTabs.map(({ link: _link, ...tab }) => {
					const count = (tab.fields ?? []).filter((field) =>
						changes.includes(field.toLowerCase())
					).length;

					return {
						...tab,
						badge: count > 0 ? { text: count } : undefined
					};
				});
			},
			/**
			 * Whether the model has unsaved changes in any language. The
			 * languages button knows about the other ones.
			 */
			hasChanges() {
				return (
					this.hasDiff ||
					this.buttons.some((button) => button?.props?.hasDiff === true)
				);
			},
			hasDiff() {
				return Object.keys(this.diff).length > 0;
			},
			/**
			 * Disables the save buttons, like `$panel.content.isProcessing`.
			 * The save requests while typing do not count, as in the view.
			 */
			isSaving() {
				return this.isPublishing === true || this.isDiscarding === true;
			},
			modified() {
				return this.lastModified;
			}
		},
		watch: {
			// new props from the server replace the local state
			versions(versions) {
				this.latest = clone(versions?.latest);
				this.values = clone(versions?.changes);
				this.isSaved = true;
			},
			/**
			 * The save buttons appear or disappear. Lists and pickers
			 * mark the model at the same moment, before it is saved.
			 */
			hasChanges(hasChanges) {
				this.$events.emit("model.changes", { path: this.api, hasChanges });
			},
			lock: {
				deep: true,
				handler(lock) {
					this.lastModified = lock?.modified ?? null;
				}
			}
		},
		mounted() {
			shown.add(this);

			for (const event of RELOADING) {
				this.$events.on(event, this.onReload);
			}
		},
		beforeUnmount() {
			shown.delete(this);

			// the Panel closes drawers without asking them (Escape,
			// overlay), so pending input is written while closing
			if (this.isLocked === false && this.isSaved === false) {
				this.pendingSave = this.flush().catch(() => {});
				return;
			}

			this.clearSaveTimer();
		},
		unmounted() {
			for (const event of RELOADING) {
				this.$events.off(event, this.onReload);
			}
		},
		template: `
			<k-drawer
				:breadcrumb="crumbs"
				:class="['k-model-drawer', $attrs.class]"
				:current="current"
				:icon="icon"
				:size="size"
				:style="$attrs.style"
				:tab="tab?.name"
				:tabs="drawerTabs"
				:title="title"
				:visible="visible"
				@crumb="onCrumb"
				@submit="onSubmit"
				@tab="onTab"
			>
				<template #options>
					<k-view-buttons :buttons="buttons" @action="onViewAction">
						<template #after>
							<k-form-controls
								:editor="editor"
								:has-diff="hasDiff"
								:is-locked="isLocked"
								:is-processing="isSaving"
								:modified="modified"
								:preview="permissions.preview ? api + '/preview/changes' : false"
								@discard="onDiscard"
								@submit="onPublish"
							/>
						</template>
					</k-view-buttons>
					<k-button
						v-if="expand"
						:title="$t('grommasdietz.model-drawer.expand')"
						class="k-drawer-option"
						icon="expand"
						@click="onExpand"
					/>
				</template>

				<k-file-preview
					v-if="preview"
					v-bind="preview"
					:content="values"
					:is-locked="isLocked"
					@input="onInput"
					@submit="onSubmit"
				/>

				<div :data-locked="isLocked" class="k-model-form">
					<k-grid variant="columns">
						<k-column
							v-for="(column, key) in columns"
							:key="api + '-column-' + key"
							:sticky="column.sticky"
							:width="column.width"
						>
							<k-fieldset
								:disabled="isLocked"
								:fields="column.fields"
								:value="values"
								@input="onInput"
								@submit="onSubmit"
							/>
						</k-column>
					</k-grid>
				</div>
			</k-drawer>
		`,
		methods: {
			/**
			 * Opens the language in place: the view behind the drawer
			 * is loaded in the new language without the drawer state,
			 * so the Panel keeps the drawer open.
			 */
			async changeLanguage(code) {
				if (!code || code === this.$panel.language.code || !this.current) {
					return;
				}

				try {
					await this.flush();

					if (this.isLocked === false && this.canUpdate === true) {
						await this.request("unlock").catch(() => {});
					}

					// release the view like the native language switch does
					if (
						this.$panel.view.props?.versions &&
						(await this.$panel.content.unlock()) !== true
					) {
						return;
					}

					await this.$panel.view.reload({
						query: { language: code },
						headers: { "x-panel-only": "language,view" }
					});

					if (this.$panel.language.code === code) {
						await this.refreshDrawer({ language: undefined });
					}
				} catch (error) {
					this.onError(error);
				}
			},
			clearSaveTimer() {
				clearTimeout(this.saveTimer);
				this.saveTimer = null;
			},
			/**
			 * Waits for running saves and writes all pending input
			 */
			async flush() {
				this.clearSaveTimer();

				if (this.saveRequest !== null) {
					await this.saveRequest;
				}

				while (this.isSaved === false) {
					this.clearSaveTimer();
					await this.save();
				}
			},
			onBeforeUnload(event) {
				if (this.isSaving === true || this.isSaved === false) {
					event.preventDefault();
					event.returnValue = "";
				}

				if (this.isLocked === false) {
					this.unlock(this.api);
				}
			},
			onContentSave() {
				// the native listener belongs to `$panel.content`
			},
			/**
			 * The Panel goes back to an open drawer,
			 * any other parent opens in place of this one
			 */
			onCrumb(id) {
				if (this.breadcrumb.some((drawer) => drawer.id === id)) {
					return this.$emit("crumb", id);
				}

				return this.replace(id);
			},
			async onDiscard() {
				if (this.isLocked === true || this.isPublishing === true) {
					return;
				}

				this.clearSaveTimer();
				this.isDiscarding = true;

				try {
					if (this.saveRequest !== null) {
						await this.saveRequest.catch(() => {});
					}

					await this.request("discard");

					this.values = clone(this.latest);
					this.isSaved = true;
					this.$events.emit("content.discard", {
						api: this.api,
						language: this.$panel.language.code
					});

					// closes the confirmation of the form controls
					this.$panel.dialog.close();
					await this.refreshDrawer();
				} catch (error) {
					this.onError(error);
				} finally {
					this.isDiscarding = false;
				}
			},
			onError(error) {
				if (
					error?.key?.startsWith("error.content.lock") === true &&
					error.details
				) {
					this.$panel.dialog.open({
						component: "k-lock-alert-dialog",
						props: { lock: error.details },
						on: {
							close: () => this.refreshDrawer().catch(() => {})
						}
					});
					return;
				}

				this.$panel.notification.error(error);
			},
			async onExpand() {
				try {
					await this.flush();
					await this.$go(this.link);
				} catch (error) {
					this.onError(error);
				}
			},
			onInput(values) {
				// update the existing object, like `$panel.content.merge()`
				Object.assign(this.values, values);

				this.isSaved = false;
				this.scheduleSave();
			},
			onModelUpdate({ path } = {}) {
				if (path === this.api && this.isSubmitting === false) {
					this.refreshDrawer().catch((error) => this.onError(error));
				}
			},
			/**
			 * Save button of the form controls:
			 * publishes the changes and keeps the drawer open
			 */
			async onPublish() {
				if (this.isLocked === true || this.isDiscarding === true) {
					return;
				}

				try {
					if ((await this.publish()) === false) {
						return;
					}

					// drawers show the message only, without the icon
					this.$panel.notification.success(this.$t("saved"));
					this.$events.emit("model.update", { path: this.api });
				} catch (error) {
					this.onError(error);
				}
			},
			/**
			 * Check button, Enter and the save shortcut of the drawer:
			 * publishes the changes and closes the drawer
			 */
			async onSubmit() {
				if (
					this.isSubmitting === true ||
					this.isPublishing === true ||
					this.isDiscarding === true
				) {
					return;
				}

				this.isSubmitting = true;

				try {
					const published = this.isLocked === false && (await this.publish());

					await this.$panel.drawer.close();

					if (published === true) {
						this.$panel.notification.success(this.$t("saved"));
						this.$events.emit("model.update", { path: this.api });
					}
				} catch (error) {
					this.onError(error);
				} finally {
					this.isSubmitting = false;
				}
			},
			/**
			 * The Panel sends the event of a dialog right before it
			 * reloads the view, see `panel.act()`
			 */
			onReload({ redirect, reload } = {}) {
				if (this.current === true && reload && !redirect) {
					// eslint-disable-next-line @typescript-eslint/no-this-alias -- the drawer outlives the reload of the view
					kept = this;
				}
			},
			async onTab(name) {
				if (!name || name === this.tab?.name) {
					return;
				}

				try {
					await this.flush();
					await this.refreshDrawer({ tab: name });
				} catch (error) {
					this.onError(error);
				}
			},
			/**
			 * Actions of view buttons, such as `replace` of the file view
			 */
			onViewAction(action) {
				if (typeof this.onAction === "function") {
					return this.onAction(action);
				}
			},
			onViewSave() {
				// the save shortcut submits the drawer form instead
			},
			async publish() {
				this.isPublishing = true;

				try {
					await this.flush();

					if (this.hasDiff === false) {
						return false;
					}

					const values = clone(this.values);
					const versions = this.versions;

					await this.request("publish", values);

					// the request can already have brought new props
					if (this.versions === versions) {
						this.latest = clone(values);
						this.isSaved = same(values, this.values);
					}

					this.$events.emit("content.publish", {
						api: this.api,
						language: this.$panel.language.code,
						values
					});

					return true;
				} finally {
					this.isPublishing = false;
				}
			},
			/**
			 * Loads fresh props for this drawer. The history entry is
			 * updated as well, it is restored when the editor returns
			 * from a nested drawer.
			 */
			async refreshDrawer(query = {}) {
				const drawer = this.$panel.drawer;

				if (this.current === false || drawer.isOpen === false) {
					return;
				}

				drawer.query = Object.fromEntries(
					Object.entries({ ...drawer.query, ...query }).filter(
						([, value]) => value !== undefined
					)
				);

				await drawer.refresh();

				const index = drawer.history.index(drawer.id);

				if (index !== -1) {
					drawer.history.replace(index, drawer.state());
				}
			},
			/**
			 * Opens another page or file in place of this drawer
			 *
			 * @param {string} link Its view without the Panel, e.g. `/pages/notes`
			 * @param {object} query Options of the drawer, by default the ones of this drawer
			 */
			async replace(link, query = { expand: this.expand, size: this.size }) {
				try {
					await this.flush();

					// with a path, the Panel would add a drawer and not replace this one
					const { drawer } = await this.$panel.get(`drawers${link}`, { query });

					await this.$panel.drawer.open({ ...drawer, replace: true });
				} catch (error) {
					this.onError(error);
				}
			},
			request(action, values = {}) {
				const language = this.$panel.language.code;

				return this.$api.post(`${this.api}/changes/${action}`, values, {
					headers: language ? { "x-language": language } : {},
					silent: action === "save" || action === "unlock"
				});
			},
			/**
			 * Leads back to a page or file that is already open behind this
			 * drawer, in another one or in the view. Opened a second time,
			 * the one behind would go on with its old values.
			 *
			 * @param {string} link Its view without the Panel, e.g. `/pages/notes`
			 * @returns {boolean} Whether it was open
			 */
			returnTo(link) {
				const { drawer, view } = this.$panel;
				const behind = this.breadcrumb.find(({ props }) => props.link === link);

				if (behind) {
					drawer.goTo(behind.id);
				} else if (view.props.api === link) {
					drawer.close(true);
				} else {
					return false;
				}

				return true;
			},
			async save() {
				if (this.saveRequest !== null) {
					this.saveAgain = true;
					return this.saveRequest;
				}

				if (this.isSaved === true) {
					return;
				}

				const values = clone(this.values);

				this.saveRequest = this.request("save", values);

				try {
					await this.saveRequest;

					this.isSaved = same(values, this.values);
					this.lastModified = new Date();

					this.$events.emit("content.save", {
						api: this.api,
						language: this.$panel.language.code
					});
				} finally {
					this.saveRequest = null;
				}

				if (this.saveAgain === true || this.isSaved === false) {
					this.saveAgain = false;
					this.scheduleSave();
				}
			},
			scheduleSave() {
				this.clearSaveTimer();

				this.saveTimer = setTimeout(() => {
					this.saveTimer = null;
					this.save().catch((error) => this.onError(error));
				}, 500);
			},
			toNext() {},
			toPrev() {},
			/**
			 * Releases the lock once pending input has been written.
			 * Unlike `$panel.content.unlockBeaconRequest()`, this does
			 * not cancel pending saves of the view behind the drawer.
			 */
			unlock(api) {
				if (this.canUpdate === false) {
					return;
				}

				const language = this.$panel.language.code;

				const send = () => {
					const url = this.$panel.url(
						`${this.$panel.api.endpoint}${api}/changes/unlock`,
						{ csrf: this.$panel.api.csrf, language }
					);

					if (navigator.sendBeacon(url) === true) {
						return;
					}

					this.$api
						.post(`${api}/changes/unlock`, {}, {
							headers: language ? { "x-language": language } : {},
							silent: true
						})
						.catch(() => {});
				};

				Promise.resolve(this.pendingSave).finally(send);
			}
		}
	});

	window.panel.plugin("grommasdietz/model-drawer", {
		created(app) {
			const panel = app?.$panel;
			const view = panel?.view;

			if (!view || view.__gdModelDrawer || typeof view.load !== "function") {
				return;
			}

			// `open()`, `reload()` and `$go()` load views through `load()`
			const load = view.load;
			view.__gdModelDrawer = true;
			view.load = async function (url, options = {}) {
				const drawer = kept;
				kept = null;

				if (drawer === null) {
					const origin = previewOrigin(panel, url);

					// a preview shows what was typed right before
					await Promise.all([...shown].map((drawer) => drawer.flush().catch(() => {})));

					if (origin === null) {
						return load.call(this, previewTab(panel, url), options);
					}

					returning ??= restore(panel, origin).finally(() => {
						returning = null;
					});

					return returning;
				}

				// without the drawer state, the Panel keeps the drawer open
				const [state] = await Promise.all([
					load.call(this, url, {
						...options,
						headers: { ...options.headers, "x-panel-only": "language,view" }
					}),
					drawer
						.flush()
						.then(() => drawer.refreshDrawer())
						.catch((error) => drawer.onError(error))
				]);

				return state;
			};
		},
		components: {
			"k-file-drawer": modelDrawer("k-file-view"),
			"k-page-drawer": modelDrawer("k-page-view"),
			"k-drawer-languages-dropdown": {
				extends: "k-languages-dropdown",
				inject: {
					modelDrawer: {
						default: null
					}
				},
				computed: {
					changesBadge() {
						if (this.hasDiff !== true) {
							return null;
						}

						return {
							theme: this.modelDrawer?.isLocked ? "red" : "orange"
						};
					}
				},
				methods: {
					change(language) {
						if (language.current !== true) {
							return this.modelDrawer?.changeLanguage(language.code);
						}
					}
				}
			}
		}
	});
})();
