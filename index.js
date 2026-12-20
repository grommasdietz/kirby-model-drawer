{let e=[`page.changeStatus`,`page.changeTemplate`,`page.changeTitle`,`page.sort`],t=/^(pages\/[^/]+)\/preview\//,n=`grommasdietz$model-drawer$origin`,r=null,i=null,a=/* @__PURE__ */ new Set,o=e=>JSON.parse(JSON.stringify(e??{})),s=(e,t)=>JSON.stringify(e)===JSON.stringify(t),c=(e,t)=>{let n=new URL(`${e.urls.panel}/`,document.baseURI).pathname,{pathname:r}=new URL(e.url(t),document.baseURI);return r.startsWith(n)?r.slice(n.length).replace(/\/+$/,``):null},l=/(?:^|\/)(pages\/[^/]+)$/,u=(e,t)=>{let n=new URL(e.url(t),document.baseURI),r=new URLSearchParams(window.location.search).get(`tab`);return r?n.searchParams.set(`tab`,r):n.searchParams.delete(`tab`),n.toString()},d=(e,n)=>{let r=c(e,n)??``,i=t.exec(e.view.path??``)?.[1],a=t.exec(r)?.[1]!==void 0&&i===void 0,o=i!==void 0&&l.exec(r)?.[1]===i;return a||o?u(e,n):n},f=(e,r)=>{let i=c(e,r),a=t.exec(e.view.path??``)?.[1],o=t.exec(i??``)?.[1];if(o!==void 0&&a===void 0){let t=e.drawer.isOpen?e.drawer.history.milestones:[];return sessionStorage.setItem(n,JSON.stringify({page:o,url:e.view.url().toString(),drawers:t.map(({path:e,query:t})=>({path:e,query:t}))})),null}if(a===void 0||a===o)return null;let s=JSON.parse(sessionStorage.getItem(n)),d=l.exec(i??``)?.[1]===a||s!==null&&i===c(e,s.url);if(s===null||d===!1)return sessionStorage.removeItem(n),null;let f=e=>e.replace(s.page,a);return{url:u(e,f(s.url)),drawers:s.drawers.map(e=>({...e,path:f(e.path)}))}},p=async(e,{url:t,drawers:r})=>{e.isLoading=!0;try{e.content.hasDiff()===!0&&e.content.isLocked()===!1&&await e.content.update();let[i,...a]=await Promise.all([e.get(t),...r.map(({path:t,query:n})=>e.get(t,{query:n}).catch(t=>e.error(t)))]);sessionStorage.removeItem(n),e.set(i);for(let t of a)t?.drawer&&await e.drawer.open(t.drawer)}catch(t){e.error(t)}finally{e.isLoading=!1}return e.view.state()},m=t=>({extends:t,inheritAttrs:!1,provide(){return{modelDrawer:this}},props:{breadcrumb:{type:Array,default:()=>[]},current:{type:Boolean,default:!0},expand:{type:Boolean,default:!0},icon:String,modelParents:{type:Array,default:()=>[]},modelTabs:{type:Array,default:()=>[]},size:{type:String,default:`large`},title:String,visible:Boolean},emits:[`cancel`,`close`,`crumb`,`drop`,`input`,`submit`,`success`,`tab`],data(){return{isDiscarding:!1,isPublishing:!1,isSubmitting:!1,lastModified:this.lock?.modified??null,latest:o(this.versions?.latest),pendingSave:null,saveAgain:!1,saveRequest:null,saveTimer:null,values:o(this.versions?.changes)}},computed:{canUpdate(){return this.permissions?.update!==!1},columns(){let e={};for(let t in this.tab?.columns??{}){let n=this.tab.columns[t],r={};for(let e in n.fields??{})r[e]={...n.fields[e],endpoints:{model:this.api,field:this.api+`/fields/`+e},hasDiff:Object.hasOwn(this.diff,e)};e[t]={...n,fields:r}}return e},content(){return this.values},crumbs(){let e=this.modelParents.findLastIndex(({link:e})=>!e);return[...this.modelParents.slice(e+1).map(({label:e,link:t})=>this.breadcrumb.find(({props:e})=>e.link===t)??{id:t,props:{title:e}}),...this.breadcrumb.slice(-1)]},diff(){let e={};for(let t in this.values)s(this.values[t],this.latest[t])===!1&&(e[t]=this.values[t]);for(let t in this.latest)Object.hasOwn(this.values,t)===!1&&(e[t]=null);return e},drawerTabs(){let e=Object.keys(this.diff);return this.modelTabs.map(({link:t,...n})=>{let r=(n.fields??[]).filter(t=>e.includes(t.toLowerCase())).length;return{...n,badge:r>0?{text:r}:void 0}})},hasChanges(){return this.hasDiff||this.buttons.some(e=>e?.props?.hasDiff===!0)},hasDiff(){return Object.keys(this.diff).length>0},isSaving(){return this.isPublishing===!0||this.isDiscarding===!0},modified(){return this.lastModified}},watch:{versions(e){this.latest=o(e?.latest),this.values=o(e?.changes),this.isSaved=!0},hasChanges(e){this.$events.emit(`model.changes`,{path:this.api,hasChanges:e})},lock:{deep:!0,handler(e){this.lastModified=e?.modified??null}}},mounted(){a.add(this);for(let t of e)this.$events.on(t,this.onReload)},beforeUnmount(){a.delete(this),this.isLocked===!1&&this.isSaved===!1?this.pendingSave=this.flush().catch(()=>{}):this.clearSaveTimer()},unmounted(){for(let t of e)this.$events.off(t,this.onReload)},template:`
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
		`,methods:{async changeLanguage(e){if(e&&e!==this.$panel.language.code&&this.current)try{if(await this.flush(),this.isLocked===!1&&this.canUpdate===!0&&await this.request(`unlock`).catch(()=>{}),this.$panel.view.props?.versions&&await this.$panel.content.unlock()!==!0)return;await this.$panel.view.reload({query:{language:e},headers:{"x-panel-only":`language,view`}}),this.$panel.language.code===e&&await this.refreshDrawer({language:void 0})}catch(e){this.onError(e)}},clearSaveTimer(){clearTimeout(this.saveTimer),this.saveTimer=null},async flush(){for(this.clearSaveTimer(),this.saveRequest!==null&&await this.saveRequest;this.isSaved===!1;)this.clearSaveTimer(),await this.save()},onBeforeUnload(e){(this.isSaving===!0||this.isSaved===!1)&&(e.preventDefault(),e.returnValue=``),this.isLocked===!1&&this.unlock(this.api)},onContentSave(){},onCrumb(e){return this.breadcrumb.some(t=>t.id===e)?this.$emit(`crumb`,e):this.replace(e)},async onDiscard(){if(this.isLocked!==!0&&this.isPublishing!==!0){this.clearSaveTimer(),this.isDiscarding=!0;try{this.saveRequest!==null&&await this.saveRequest.catch(()=>{}),await this.request(`discard`),this.values=o(this.latest),this.isSaved=!0,this.$events.emit(`content.discard`,{api:this.api,language:this.$panel.language.code}),this.$panel.dialog.close(),await this.refreshDrawer()}catch(e){this.onError(e)}finally{this.isDiscarding=!1}}},onError(e){e?.key?.startsWith(`error.content.lock`)===!0&&e.details?this.$panel.dialog.open({component:`k-lock-alert-dialog`,props:{lock:e.details},on:{close:()=>this.refreshDrawer().catch(()=>{})}}):this.$panel.notification.error(e)},async onExpand(){try{await this.flush(),await this.$go(this.link)}catch(e){this.onError(e)}},onInput(e){Object.assign(this.values,e),this.isSaved=!1,this.scheduleSave()},onModelUpdate({path:e}={}){e===this.api&&this.isSubmitting===!1&&this.refreshDrawer().catch(e=>this.onError(e))},async onPublish(){if(this.isLocked!==!0&&this.isDiscarding!==!0)try{if(await this.publish()===!1)return;this.$panel.notification.success(this.$t(`saved`)),this.$events.emit(`model.update`,{path:this.api})}catch(e){this.onError(e)}},async onSubmit(){if(this.isSubmitting!==!0&&this.isPublishing!==!0&&this.isDiscarding!==!0){this.isSubmitting=!0;try{let e=this.isLocked===!1&&await this.publish();await this.$panel.drawer.close(),e===!0&&(this.$panel.notification.success(this.$t(`saved`)),this.$events.emit(`model.update`,{path:this.api}))}catch(e){this.onError(e)}finally{this.isSubmitting=!1}}},onReload({redirect:e,reload:t}={}){this.current===!0&&t&&!e&&(r=this)},async onTab(e){if(e&&e!==this.tab?.name)try{await this.flush(),await this.refreshDrawer({tab:e})}catch(e){this.onError(e)}},onViewAction(e){if(typeof this.onAction==`function`)return this.onAction(e)},onViewSave(){},async publish(){this.isPublishing=!0;try{if(await this.flush(),this.hasDiff===!1)return!1;let e=o(this.values),t=this.versions;return await this.request(`publish`,e),this.versions===t&&(this.latest=o(e),this.isSaved=s(e,this.values)),this.$events.emit(`content.publish`,{api:this.api,language:this.$panel.language.code,values:e}),!0}finally{this.isPublishing=!1}},async refreshDrawer(e={}){let t=this.$panel.drawer;if(this.current===!1||t.isOpen===!1)return;t.query=Object.fromEntries(Object.entries({...t.query,...e}).filter(([,e])=>e!==void 0)),await t.refresh();let n=t.history.index(t.id);n!==-1&&t.history.replace(n,t.state())},async replace(e,t={expand:this.expand,size:this.size}){try{await this.flush();let{drawer:n}=await this.$panel.get(`drawers${e}`,{query:t});await this.$panel.drawer.open({...n,replace:!0})}catch(e){this.onError(e)}},request(e,t={}){let n=this.$panel.language.code;return this.$api.post(`${this.api}/changes/${e}`,t,{headers:n?{"x-language":n}:{},silent:e===`save`||e===`unlock`})},returnTo(e){let{drawer:t,view:n}=this.$panel,r=this.breadcrumb.find(({props:t})=>t.link===e);if(r)t.goTo(r.id);else if(n.props.api===e)t.close(!0);else return!1;return!0},async save(){if(this.saveRequest!==null)return this.saveAgain=!0,this.saveRequest;if(this.isSaved===!0)return;let e=o(this.values);this.saveRequest=this.request(`save`,e);try{await this.saveRequest,this.isSaved=s(e,this.values),this.lastModified=/* @__PURE__ */ new Date,this.$events.emit(`content.save`,{api:this.api,language:this.$panel.language.code})}finally{this.saveRequest=null}(this.saveAgain===!0||this.isSaved===!1)&&(this.saveAgain=!1,this.scheduleSave())},scheduleSave(){this.clearSaveTimer(),this.saveTimer=setTimeout(()=>{this.saveTimer=null,this.save().catch(e=>this.onError(e))},500)},toNext(){},toPrev(){},unlock(e){if(this.canUpdate===!1)return;let t=this.$panel.language.code;Promise.resolve(this.pendingSave).finally(()=>{let n=this.$panel.url(`${this.$panel.api.endpoint}${e}/changes/unlock`,{csrf:this.$panel.api.csrf,language:t});navigator.sendBeacon(n)!==!0&&this.$api.post(`${e}/changes/unlock`,{},{headers:t?{"x-language":t}:{},silent:!0}).catch(()=>{})})}}});window.panel.plugin(`grommasdietz/model-drawer`,{created(e){let t=e?.$panel,n=t?.view;if(!n||n.__gdModelDrawer||typeof n.load!=`function`)return;let o=n.load;n.__gdModelDrawer=!0,n.load=async function(e,n={}){let s=r;if(r=null,s===null){let r=f(t,e);return await Promise.all([...a].map(e=>e.flush().catch(()=>{}))),r===null?o.call(this,d(t,e),n):i??=p(t,r).finally(()=>{i=null})}let[c]=await Promise.all([o.call(this,e,{...n,headers:{...n.headers,"x-panel-only":`language,view`}}),s.flush().then(()=>s.refreshDrawer()).catch(e=>s.onError(e))]);return c}},components:{"k-file-drawer":m(`k-file-view`),"k-page-drawer":m(`k-page-view`),"k-drawer-languages-dropdown":{extends:`k-languages-dropdown`,inject:{modelDrawer:{default:null}},computed:{changesBadge(){return this.hasDiff===!0?{theme:this.modelDrawer?.isLocked?`red`:`orange`}:null}},methods:{change(e){if(e.current!==!0)return this.modelDrawer?.changeLanguage(e.code)}}}}})}