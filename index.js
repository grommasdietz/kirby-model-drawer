(() => {
	const pageIdPath = (id) =>
		String(id)
			.split("/")
			.map((part) => encodeURIComponent(part))
			.join("/");

	panel.plugin("grommas-dietz/pagelist-drawer", {
		components: {
			/**
			 * Keep Kirby's native pagelist implementation and only change how
			 * collection items are opened when `open: drawer` is configured.
			 */
			"k-pagelist-field": {
				extends: "k-pagelist-field",
				props: {
					open: {
						type: String,
						default: "page"
					},
					drawer: {
						type: Object,
						default: () => ({})
					}
				},
				template: `
					<k-field
						:id="id"
						:class="['k-modellist-field', $attrs.class]"
						:help="help"
						:input="false"
						:label="label"
						:link="link"
						:name="name"
						:required="Boolean(min)"
						:style="$attrs.style"
						:type="type"
					>
						<template v-if="buttons.length > 0" #options>
							<k-button-group :buttons="buttons" size="xs" variant="filled" />
						</template>

						<k-dropzone :disabled="!canDrop" @drop="onDrop">
							<k-input
								v-if="isSearching"
								:autofocus="true"
								:placeholder="$t('filter') + ' …'"
								:value="searchterm"
								class="k-modellist-field-search"
								icon="search"
								type="text"
								@input="searchterm = $event"
								@keydown.esc="onSearchToggle"
							/>

							<k-validator v-bind="validator">
								<div @click.capture="onCollectionClickCapture">
									<k-collection
										:columns="state.columns"
										:empty="emptyProps"
										:fields="fields"
										:items="items"
										:layout="layout"
										:link="open !== 'drawer'"
										:pagination="state.pagination"
										:selected="selected"
										:selecting="isSelecting"
										:size="size"
										:sortable="isSortable"
										v-on="canAdd ? { empty: onAdd } : {}"
										@action="onAction"
										@change="onChange"
										@paginate="onPaginate"
										@select="onSelect"
										@sort="onSort"
									/>
								</div>
							</k-validator>
						</k-dropzone>
					</k-field>
				`,
				methods: {
					refreshEvents() {
						return ["model.update", "page.create"];
					},
					onRefresh(response) {
						if (response?.redirect || response?.reload) {
							return;
						}

						this.refresh();

						// The native create dialog returns the created page ID and
						// this field's endpoint in the successful page.create event.
						if (
							this.open !== "drawer" ||
							response?.event !== "page.create" ||
							response?.data?.source !== this.endpoints?.field
						) {
							return;
						}

						if (response.data.id) {
							this.openPage({ id: response.data.id });
						}
					},
					onCollectionClickCapture(event) {
						if (
							this.open !== "drawer" ||
							this.isSelecting === true ||
							event.button !== 0 ||
							event.metaKey ||
							event.ctrlKey ||
							event.shiftKey ||
							event.altKey
						) {
							return;
						}

						const target =
							event.target instanceof Element
								? event.target
								: event.target?.parentElement;

						if (!target) {
							return;
						}

						if (this.layout === "table") {
							// The native table layout renders its title as a link.
							// Intercept only that link; other cells and actions stay native.
							const link = target.closest(
								'td[data-column-id="title"] a[href]'
							);

							if (!link) {
								return;
							}

							const href = link.getAttribute("href");
							const page = this.state.models.find((model) => {
								const target = model.title?.href ?? model.link;

								if (!target || !href) {
									return false;
								}

								try {
									return (
										new URL(target, document.baseURI).pathname ===
										new URL(href, document.baseURI).pathname
									);
								} catch {
									return target === href;
								}
							});

							if (!page) {
								return;
							}

							event.preventDefault();
							event.stopPropagation();
							this.openPage(page);
							return;
						}

						// In list/card layouts, k-item emits its click from the root
						// even when a status or options button was clicked. Delegate
						// here and ignore interactive controls to avoid opening a drawer
						// when an item action is used.
						if (
							target.closest(
								'.k-item-options, .k-item-options-checkbox, .k-item-sort-handle, button, a, label, input, select, textarea, [role="button"]'
							)
						) {
							return;
						}

						const item = target.closest(".k-item[data-id]");
						const page = this.state.models.find(
							(model) => model.id === item?.dataset.id
						);

						if (page) {
							this.openPage(page);
						}
					},
					openPage(page) {
						if (!page?.id || !this.endpoints?.field) {
							return;
						}

						const path = `${this.endpoints.field}/pages/${pageIdPath(page.id)}`;

						return this.$panel.drawer.open(path).catch((error) => {
							this.$panel.error(error);
						});
					}
				}
			},

			/**
			 * Uses Kirby's resolved page-view props and blueprint fields while
			 * keeping isolated draft state for the drawer editor.
			 */
			"k-page-drawer": {
				extends: "k-page-view",
				emits: ["cancel", "crumb", "drop", "submit", "tab"],
				props: {
					breadcrumb: {
						type: Array,
						default: () => []
					},
					icon: String,
					pageTabs: {
						type: Array,
						default: () => []
					},
					size: {
						type: String,
						default: "large"
					}
				},
				data() {
					return {
						drawerLatest: this.cloneContent(this.versions?.latest),
						drawerContent: this.cloneContent(this.versions?.changes),
						drawerSaving: false,
						drawerPublishing: false,
						drawerDiscarding: false,
						drawerSavePromise: null,
						drawerSaveTimer: null,
						drawerSaveAgain: false,
						drawerModified: this.lock?.modified ?? null
					};
				},
				computed: {
					diff() {
						return this.drawerDiff;
					},
					drawerDiff() {
						const latest = this.drawerLatest ?? {};
						const current = this.drawerContent ?? {};
						const diff = {};

						for (const name in current) {
							if (
								JSON.stringify(current[name]) !==
								JSON.stringify(latest[name])
							) {
								diff[name] = current[name];
							}
						}

						for (const name in latest) {
							if (!Object.hasOwn(current, name)) {
								diff[name] = null;
							}
						}

						return diff;
					},
					hasDiff() {
						return Object.keys(this.drawerDiff).length > 0;
					},
					isSaving() {
						return (
							this.drawerSaving ||
							this.drawerPublishing ||
							this.drawerDiscarding
						);
					},
					modified() {
						return this.drawerModified;
					},

					/**
					 * Resolve the columns and their fields once per reactive change.
					 *
					 * This follows Kirby's native ModelForm.vue implementation.
					 * In particular, it prevents field definitions from being
					 * recreated on unrelated component re-renders, e.g. when
					 * the autosave processing state changes.
					 */
					resolvedColumns() {
						const columns = {};

						for (const key in this.tab?.columns ?? {}) {
							const column = this.tab.columns[key];

							columns[key] = {
								...column,
								fields: this.fieldsWithAdditionalData(column.fields)
							};
						}

						return columns;
					}
				},
				watch: {
					/**
					 * Only synchronize when Kirby provides a new versions object.
					 *
					 * Nested changes are managed locally by the drawer, so a deep
					 * watcher would unnecessarily reset the local draft state.
					 */
					versions(versions) {
						this.drawerLatest = this.cloneContent(versions?.latest);
						this.drawerContent = this.cloneContent(versions?.changes);
						this.isSaved = true;
					},
					lock: {
						deep: true,
						handler(lock) {
							this.drawerModified = lock?.modified ?? null;
						}
					}
				},
				template: `
					<k-drawer
						:breadcrumb="breadcrumb"
						:icon="icon"
						:id="id"
						:size="size"
						:tab="null"
						:tabs="{}"
						:title="title"
						class="k-page-drawer"
						@cancel="onCancel"
						@crumb="onCrumb"
						@drop="$emit('drop', $event)"
						@submit="onSubmit"
						@tab="$emit('tab', $event)"
					>
						<template #options>
							<k-view-buttons :buttons="buttons">
								<template #after>
									<k-form-controls
										:editor="editor"
										:has-diff="hasDiff"
										:is-locked="isLocked"
										:is-processing="isSaving"
										:modified="modified"
										:preview="permissions.preview ? api + '/preview/changes' : false"
										@discard="onDiscard"
										@submit="onSubmit"
									/>
								</template>
							</k-view-buttons>
						</template>

						<div class="k-page-drawer-content">
							<nav v-if="pageTabs.length > 1" class="k-tabs k-page-drawer-tabs">
								<k-button
									v-for="pageTab in pageTabs"
									:key="pageTab.name"
									:current="pageTab.name === tab?.name"
									class="k-tabs-button"
									variant="dimmed"
									@click="selectTab(pageTab.name)"
								>
									{{ pageTab.label ?? pageTab.text ?? pageTab.name }}
								</k-button>
							</nav>

							<k-grid v-if="tab" variant="columns">
								<k-column
									v-for="(column, columnKey) in resolvedColumns"
									:key="api + '-column-' + columnKey"
									:width="column.width"
									:sticky="column.sticky"
								>
									<k-fieldset
										:disabled="isLocked"
										:fields="column.fields"
										:value="drawerContent"
										@input="onInput"
										@submit="onSubmit"
									/>
								</k-column>
							</k-grid>
						</div>
					</k-drawer>
				`,
				methods: {
					apiOptions() {
						const language = this.$panel.language.code;

						return language
							? { headers: { "x-language": language } }
							: {};
					},
					clearSaveTimer() {
						if (this.drawerSaveTimer !== null) {
							clearTimeout(this.drawerSaveTimer);
							this.drawerSaveTimer = null;
						}
					},
					cloneContent(content) {
						return JSON.parse(JSON.stringify(content ?? {}));
					},
					sameContent(first, second) {
						return JSON.stringify(first) === JSON.stringify(second);
					},
					requestChanges(method, values = {}) {
						return this.$api.post(
							`${this.api}/changes/${method}`,
							values,
							{
								...this.apiOptions(),
								...(method === "save" || method === "unlock"
									? { silent: true }
									: {})
							}
						);
					},
					scheduleSave() {
						this.clearSaveTimer();

						this.drawerSaveTimer = setTimeout(() => {
							this.drawerSaveTimer = null;

							this.persistChanges().catch((error) => {
								if (this.showLockError(error) === false) {
									this.$panel.error(error);
								}
							});
						}, 500);
					},
					async persistChanges() {
						if (this.drawerSaving === true) {
							this.drawerSaveAgain = true;
							return this.drawerSavePromise;
						}

						if (this.isSaved === true) {
							return;
						}

						this.drawerSaving = true;

						const snapshot = this.cloneContent(this.drawerContent);
						const request = this.requestChanges("save", snapshot);

						this.drawerSavePromise = request;

						let succeeded = false;

						try {
							await request;

							succeeded = true;
							this.isSaved = this.sameContent(
								snapshot,
								this.drawerContent
							);

							this.drawerModified = new Date();

							this.$events.emit("content.save", {
								api: this.api,
								language: this.$panel.language.code
							});
						} finally {
							this.drawerSaving = false;
							this.drawerSavePromise = null;

							if (
								succeeded &&
								(this.drawerSaveAgain || this.isSaved === false)
							) {
								this.drawerSaveAgain = false;
								this.scheduleSave();
							}
						}
					},
					async flushChanges() {
						this.clearSaveTimer();

						while (this.isSaved === false) {
							if (this.drawerSavePromise) {
								await this.drawerSavePromise;
							}

							if (this.isSaved === true) {
								break;
							}

							this.clearSaveTimer();
							await this.persistChanges();
						}
					},
					onInput(values) {
						/**
						 * Keep the drawerContent object stable.
						 *
						 * Kirby's native content.merge() also updates the
						 * existing content object instead of replacing it.
						 */
						Object.assign(this.drawerContent, values);

						this.isSaved = false;
						this.scheduleSave();
					},
					async onSubmit() {
						if (
							this.isLocked ||
							this.drawerPublishing ||
							this.drawerDiscarding
						) {
							return;
						}

						try {
							await this.flushChanges();

							if (this.hasDiff === false) {
								return;
							}

							this.drawerPublishing = true;

							const values = this.cloneContent(this.drawerContent);

							await this.requestChanges("publish", values);

							this.drawerLatest = this.cloneContent(values);
							this.drawerContent = this.cloneContent(values);
							this.isSaved = true;

							this.$events.emit("content.publish", {
								api: this.api,
								language: this.$panel.language.code,
								values
							});

							this.$events.emit("model.update", {
								path: this.api
							});

							this.$panel.notification.success();
						} catch (error) {
							if (this.showLockError(error) === false) {
								this.$panel.notification.error(error);
							}
						} finally {
							this.drawerPublishing = false;
						}
					},
					async onDiscard() {
						if (
							this.isLocked ||
							this.drawerSaving ||
							this.drawerPublishing
						) {
							return;
						}

						this.clearSaveTimer();
						this.drawerDiscarding = true;

						try {
							if (this.drawerSavePromise) {
								await this.drawerSavePromise;
							}

							await this.requestChanges("discard");

							this.isSaved = true;

							this.$events.emit("content.discard", {
								api: this.api,
								language: this.$panel.language.code
							});

							await this.$panel.drawer.close();

							this.$events.emit("model.update", {
								path: this.api
							});
						} catch (error) {
							if (this.showLockError(error) === false) {
								this.$panel.error(error);
							}
						} finally {
							this.drawerDiscarding = false;
						}
					},
					async onCancel() {
						try {
							await this.flushChanges();
							this.$emit("cancel");
						} catch (error) {
							if (this.showLockError(error) === false) {
								this.$panel.error(error);
							}
						}
					},
					async onCrumb(id) {
						try {
							await this.flushChanges();
							this.$emit("crumb", id);
						} catch (error) {
							if (this.showLockError(error) === false) {
								this.$panel.error(error);
							}
						}
					},
					async selectTab(name) {
						if (!name || name === this.tab?.name) {
							return;
						}

						try {
							await this.flushChanges();

							const url = this.$panel.drawer.url();
							url.searchParams.set("tab", name);

							await this.$panel.drawer.open({
								url,
								replace: true
							});
						} catch (error) {
							if (this.showLockError(error) === false) {
								this.$panel.error(error);
							}
						}
					},
					onBeforeUnload(event) {
						if (
							this.drawerSaving === true ||
							this.drawerPublishing === true ||
							this.drawerDiscarding === true ||
							this.isSaved === false
						) {
							event.preventDefault();
							event.returnValue = "";
						}

						if (this.isLocked === false) {
							this.unlock(this.api);
						}
					},
					/**
					 * Use Kirby's native beacon implementation for releasing
					 * the content lock when the view is unloaded.
					 */
					unlock(api) {
						this.$panel.content.unlockBeaconRequest({
							api,
							language: this.$panel.language.code
						});
					},
					showLockError(error) {
						if (
							error?.key?.startsWith("error.content.lock") !== true ||
							!error.details
						) {
							return false;
						}

						this.$panel.dialog.open({
							component: "k-lock-alert-dialog",
							props: {
								lock: error.details
							},
							on: {
								close: () => {
									this.$panel.drawer.refresh().catch((refreshError) => {
										this.$panel.error(refreshError);
									});
								}
							}
						});

						return true;
					},
					onContentSave() {
						// The inherited ModelView listener is tied to the active
						// page's content manager; drawer saves are tracked locally.
					},
					onModelUpdate({ path } = {}) {
						if (path === this.api) {
							this.$panel.drawer.refresh().catch((error) => {
								this.$panel.error(error);
							});
						}
					},
					onViewSave() {},
					fieldsWithAdditionalData(fields) {
						const result = {};

						for (const name in fields ?? {}) {
							result[name] = {
								...fields[name],
								endpoints: {
									model: this.api,
									field: `${this.api}/fields/${name}`
								},
								hasDiff: Object.hasOwn(this.drawerDiff, name)
							};
						}

						return result;
					},
					toNext() {},
					toPrev() {}
				}
			}
		}
	});
})();