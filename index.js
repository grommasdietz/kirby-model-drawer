/**
 * Opens page and file views in a drawer.
 *
 * - `modelDrawer()` turns a native model view into a drawer
 * - `k-page-drawer` and `k-file-drawer` are the drawers of the
 *   routes `pages/(:any)`, `(pages/[^/]+)/files/(:any)` and
 *   `(site)/files/(:any)`, e.g. `$panel.drawer.open("pages/notes")`
 * - `k-drawer-languages-dropdown` switches the language in place
 * - after a dialog reloads the view, the drawer opens again
 */
(() => {
	/**
	 * Dialog events after which the view reloads, but the model keeps its
	 * id. The drawer is opened again once the view has been reloaded.
	 * Other dialogs (delete, change slug, duplicate) move the model away.
	 */
	const RESTORABLE = [
		"page.changeStatus",
		"page.changeTemplate",
		"page.changeTitle",
		"page.sort"
	];

	/**
	 * The drawer to open again after the next view reload
	 * @type {{ url: string, view: string|null, until: number }|null}
	 */
	let restore = null;

	const clone = (value) => JSON.parse(JSON.stringify(value ?? {}));
	const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

	/**
	 * Opens the drawer again that a dialog closed by reloading the view
	 */
	const restoreDrawer = (panel) => {
		if (restore === null) {
			return;
		}

		const { url, view, until } = restore;
		restore = null;

		if (
			Date.now() > until ||
			view !== panel.view.path ||
			panel.drawer.isOpen === true
		) {
			return;
		}

		panel.drawer.open(new URL(url));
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
			hasDiff() {
				return Object.keys(this.diff).length > 0;
			},
			isSaving() {
				return (
					this.saveRequest !== null ||
					this.isPublishing === true ||
					this.isDiscarding === true
				);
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
			lock: {
				deep: true,
				handler(lock) {
					this.lastModified = lock?.modified ?? null;
				}
			}
		},
		mounted() {
			this.$events.on("success", this.onDialogSuccess);
		},
		beforeUnmount() {
			// the Panel closes drawers without asking them (Escape,
			// overlay), so pending input is written while closing
			if (this.isLocked === false && this.isSaved === false) {
				this.pendingSave = this.flush().catch(() => {});
				return;
			}

			this.clearSaveTimer();
		},
		unmounted() {
			this.$events.off("success", this.onDialogSuccess);
		},
		template: `
			<k-drawer
				:breadcrumb="breadcrumb"
				:class="['k-model-drawer', $attrs.class]"
				:current="current"
				:icon="icon"
				:size="size"
				:style="$attrs.style"
				:tab="tab?.name"
				:tabs="drawerTabs"
				:title="title"
				:visible="visible"
				@crumb="$emit('crumb', $event)"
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

					if (this.isLocked === false) {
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
			onDialogSuccess(response = {}) {
				const events = [response.event ?? []].flat();

				if (
					this.current === false ||
					this.$panel.drawer.isOpen === false ||
					response.redirect ||
					response.route ||
					response.reload === false ||
					events.some((event) => RESTORABLE.includes(event)) === false
				) {
					return;
				}

				restore = {
					url: this.$panel.drawer.url().toString(),
					view: this.$panel.view.path,
					until: Date.now() + 10000
				};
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
				await this.flush();

				if (this.hasDiff === false) {
					return false;
				}

				this.isPublishing = true;

				try {
					const values = clone(this.values);

					await this.request("publish", values);

					this.latest = clone(values);
					this.isSaved = true;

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
			request(action, values = {}) {
				const language = this.$panel.language.code;

				return this.$api.post(`${this.api}/changes/${action}`, values, {
					headers: language ? { "x-language": language } : {},
					silent: action === "save" || action === "unlock"
				});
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
			const view = app?.$panel?.view;

			if (!view || view.__gdModelDrawer || typeof view.load !== "function") {
				return;
			}

			// `open()`, `reload()` and `$go()` load views through `load()`
			const load = view.load;
			view.__gdModelDrawer = true;
			view.load = async function (...args) {
				const state = await load.apply(this, args);
				restoreDrawer(app.$panel);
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
