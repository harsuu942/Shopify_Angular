import {CommonModule,CurrencyPipe,DatePipe} from '@angular/common';
import {HttpClient,provideHttpClient,withInterceptors} from '@angular/common/http';
import {Component,computed,ElementRef,HostListener,inject,signal,ViewChild} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {bootstrapApplication, DomSanitizer, SafeHtml} from '@angular/platform-browser';
import {catchError,finalize,forkJoin,of,throwError} from 'rxjs';

type View='dashboard'|'products'|'customers'|'quotes'|'purchaseOrders'|'orders'|'promotions'|'inventory'|'inquiries'|'reviews'|'content'|'blogs'|'reports'|'audit'|'companies'|'banners'|'navigation'|'shippingSettings'|'themeSettings'|'automation'|'access'|'noAccess';
interface AdminBlogPost{id?:number;slug:string;title:string;excerpt:string;content:string;coverImage:string;category:string;tags:string;author:string;publishedAt:string;status:string;readTimeMinutes?:number;syncStatus?:string;lastSyncedAt?:string}
interface ProductVariant{shippingWeightKg?:number|null;id?:number;ean:string;variantSku:string;configCode?:string;colour:string;baseColour:string;colourCode:string;paintType:string;heightMm?:number;widthMm?:number;depthMm?:number;panel:string;priceMinor:number;costMinor?:number;discountPercent?:number;stock:number;availability:string;productionTime:string;leadTime:string;watts?:number;btu?:number;warrantyYears?:number;imageUrl?:string;imageUrlsJson?:string;unlimitedStock?:boolean}
interface Product{shippingWeightKg?:number|null;id?:number;sku:string;name:string;brand:string;category:string;description:string;priceMinor:number;costMinor?:number;stock:number;lowStockThreshold:number;discountPercent?:number;status:string;taxClass:string;shippingClass:string;imageUrl?:string;sourceUrl?:string;updatedAt?:string;syncStatus?:string;syncError?:string;lastSyncedAt?:string;variants:ProductVariant[];availability?:string;leadTime?:string;unlimitedStock?:boolean;staticContentId?:number;staticContentSlug?:string;documentsJson?:string;technicalDataJson?:string}
interface TechnicalSpecItem{label:string;value:string;hint?:string}
interface TechnicalFeature{title:string;description:string}
interface TechnicalBadge{icon:string;text:string}
interface PipeCentresRule{mode:'offset'|'fixed'|'hidden';offsetMm:number;text:string}
interface TechnicalTemplate{id:string;name:string;specs:TechnicalSpecItem[];dimensions:{height:string;width:string;depth:string;pipeCentres:string};badges?:TechnicalBadge[];pipeCentres?:PipeCentresRule;display?:{[key:string]:boolean}}
interface ProductTechnicalData{version?:number;autoGallery?:boolean;showGeneratedSchematic?:boolean;display:{[key:string]:boolean};badges:TechnicalBadge[];gallery:string[];pipeCentres:PipeCentresRule;productAvailability?:string;productLeadTime?:string;enabled:boolean;template:string;sectionTitle:string;overview:string;deliveryDetails:string;guaranteeDetails:string;relatedSkus:string;includedItems:string[];features:TechnicalFeature[];specs:TechnicalSpecItem[];dimensions:{height:string;width:string;depth:string;pipeCentres:string};schematic:{imageUrl:string;displayWidth:number;displayHeight:number;alt:string;caption:string}}
interface User{name:string;email:string;role:string;superAdmin?:boolean;modules?:string[]}
interface StaffRole{code:string;name:string;modules:string[];active:boolean}
interface StaffAccount{id:number;name:string;email:string;role:string;active:boolean;superAdmin:boolean}
interface AccessSettings{modules:string[];roles:StaffRole[];users:StaffAccount[]}

const authInterceptor=(req:any,next:any)=>{
  const token=sessionStorage.getItem('hearth_admin_token') || localStorage.getItem('hearth_admin_token');
  const headers:Record<string,string>={'X-Portal':'admin'};
  if(token){
    const cleanToken = token.replace(/^(Bearer|Basic)\s+/i, '').trim();
    headers['Authorization']=`Bearer ${cleanToken}`;
  }
  const authReq=req.clone({setHeaders:headers});
  return next(authReq).pipe(
    catchError((error:any)=>{
      if(error?.status===429){
        const retryAfter=error.headers?.get('Retry-After')||'60';
        window.dispatchEvent(new CustomEvent('admin-rate-limit',{detail:{retryAfter:Number(retryAfter)||60}}));
      }
      if(error?.status===401 && !req.url.includes('/api/auth/login')){
        sessionStorage.removeItem('hearth_admin_token');
        localStorage.removeItem('hearth_admin_token');
        sessionStorage.removeItem('hearth_admin_user');
        localStorage.removeItem('hearth_admin_user');
        window.dispatchEvent(new CustomEvent('admin-auth-expired'));
      }
      return throwError(()=>error);
    })
  );
};

@Component({selector:'app-root',standalone:true,imports:[CommonModule,FormsModule,CurrencyPipe,DatePipe],template:`
<svg class="icon-sprite" aria-hidden="true"><defs>
 <symbol id="nav-dashboard" viewBox="0 0 24 24"><path d="M3 11.5 12 4l9 7.5V21h-6v-6H9v6H3z"/></symbol>
 <symbol id="nav-products" viewBox="0 0 24 24"><path d="m4 7 8-4 8 4-8 4zM4 7v10l8 4 8-4V7M12 11v10"/></symbol>
 <symbol id="nav-customers" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"/><path d="M3.5 20v-2.5A4.5 4.5 0 0 1 8 13h2a4.5 4.5 0 0 1 4.5 4.5V20M15 5.5a3 3 0 0 1 0 5.8M17 13.5a4.5 4.5 0 0 1 3.5 4.4V20"/></symbol>
 <symbol id="nav-quotes" viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6zM15 3v5h4M9 12h7M9 16h7"/></symbol>
 <symbol id="nav-orders" viewBox="0 0 24 24"><path d="M5 8h14l-1 13H6zM9 10V7a3 3 0 0 1 6 0v3"/></symbol>
 <symbol id="nav-promotions" viewBox="0 0 24 24"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><circle cx="7" cy="7" r="1.5"/></symbol>
 <symbol id="nav-inventory" viewBox="0 0 24 24"><path d="m4 7 8-4 8 4-8 4zM4 7v5l8 4 8-4V7M4 12v5l8 4 8-4v-5"/></symbol>
 <symbol id="nav-inquiries" viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></symbol>
 <symbol id="nav-reviews" viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></symbol>
 <symbol id="nav-content" viewBox="0 0 24 24"><path d="M5 3h14v18H5zM9 8h6M9 12h6M9 16h4"/></symbol>
 <symbol id="nav-banners" viewBox="0 0 24 24"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2zm0 4h16V6H4v2zm0 10h16V10H4v8z"/></symbol>
 <symbol id="nav-reports" viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></symbol>
 <symbol id="nav-audit" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2M5.5 5.5 3 3"/></symbol>
 <symbol id="nav-blogs" viewBox="0 0 24 24"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="10" x2="16" y2="10"/></symbol>
 <symbol id="nav-logout" viewBox="0 0 24 24"><path d="M10 5H5v14h5M14 8l4 4-4 4M18 12H9"/></symbol>
</defs></svg>
@if(!user()){
 <main class="login-page"><section class="login-story"><div class="brand"><img src="/thp-logo.jpg" alt="THP" style="height:38px;width:auto;border-radius:4px;background:#fff;padding:2px 8px"><div>THP<small>HEATING & PLUMBING</small></div></div><div><p class="eyebrow">SECURE CONTROL CENTRE</p><h1>Run every order.<br><em>Know every detail.</em></h1><p>Catalogue, customers, quotations, stock and fulfilment — one clear operational workspace.</p></div><div class="trust"><span>◈ Role-protected</span><span>◎ Fully auditable</span><span>↗ Built to scale</span></div></section>
 <section class="login-panel"><form (ngSubmit)="login()"><div class="mobile-brand brand"><img src="/thp-logo.jpg" alt="THP" style="height:38px;width:auto;border-radius:4px;background:#fff;padding:2px 8px"><div>THP<small>ADMIN CONSOLE</small></div></div><p class="eyebrow">WELCOME BACK</p><h2>Sign in to your workspace</h2><p class="muted">Use your administrator credentials to continue.</p><label>Email address<input name="email" type="email" autocomplete="username" [(ngModel)]="email" required></label><label>Password<div class="password"><input name="password" [type]="showPassword?'text':'password'" autocomplete="current-password" [(ngModel)]="password" required><button type="button" (click)="showPassword=!showPassword">{{showPassword?'Hide':'Show'}}</button></div></label>@if(error()){<div class="alert">{{error()}}</div>}<button class="primary login-button" [disabled]="loading()">{{loading()?'Signing in…':'Sign in securely'}} <span>→</span></button></form></section></main>
}@else{
 <div class="app-shell" [class.nav-open]="navOpen()"><aside><div class="brand side-brand"><img src="/thp-logo.jpg" alt="THP" style="height:36px;width:auto;border-radius:4px;background:#fff;padding:2px 8px"><div>THP<small>ADMIN CONSOLE</small></div></div><nav aria-label="Admin navigation">@for(group of visibleNav();track group.label){<p>{{group.label}}</p>@for(item of group.items;track item.view){<button [class.active]="view()===item.view" (click)="go(item.view)"><svg class="nav-icon" aria-hidden="true"><use [attr.href]="'#'+item.icon"></use></svg><span>{{item.name}}</span>@if(item.badge){<b>{{item.badge}}</b>}</button>}}@if(canAccess('companySettings') || canAccess('shippingSettings') || canAccess('access')) {
 <p>SETTINGS</p>
 @if(canAccess('companySettings')) { <button (click)="openCompanySettings()">Company Settings</button> }
 @if(canAccess('shippingSettings')) { <button [class.active]="view()==='shippingSettings'" (click)="openShippingSettings()">Shipping Settings</button> }
 @if(canAccess('companySettings')) { <button [class.active]="view()==='themeSettings'" (click)="openThemeSettings()">Theme &amp; Colours</button> }
 @if(canAccess('companySettings')) { <button [class.active]="view()==='automation'" (click)="openAutomation()">Automation</button> }
 @if(canAccess('access')) { <button [class.active]="view()==='access'" (click)="go('access')">Users &amp; Roles</button> }
 }</nav></aside>
 <section class="workspace"><header><button class="menu" (click)="navOpen.set(!navOpen())">☰</button><div class="header-search-wrap"><div class="header-search"><button class="search-submit" title="Search" (click)="searchAll()">⌕</button><input #globalSearchInput placeholder="Search products, orders or customers" [(ngModel)]="globalSearch" (input)="queueGlobalSearch()" (focus)="searchOpen.set(true)" (keyup.enter)="searchAll()"><button class="search-clear" title="Clear search" [class.visible]="globalSearch" (click)="clearGlobalSearch()">×</button><kbd (click)="focusGlobalSearch()">⌘ K</kbd></div>@if(searchOpen()&&globalSearch.trim()){<div class="header-popover search-popover"><div class="popover-title"><span>Search results</span><small>{{searching()?'Searching…':searchResults().length+' found'}}</small></div>@if(!searching()&&!searchResults().length){<div class="popover-empty">No matching products, customers, orders or quotations.</div>}@for(result of searchResults();track result.type+result.title){<button class="search-result" (click)="openSearchResult(result)"><i>{{result.icon}}</i><span><strong>{{result.title}}</strong><small>{{result.subtitle}}</small></span><b>{{result.type}} →</b></button>}<div class="search-hint">Press Enter to open the first result</div></div>}</div><div class="header-actions"><div class="header-control"><button class="icon-button" title="Notifications" [attr.aria-expanded]="notificationsOpen()" (click)="toggleNotifications()">♢@if(unreadNotifications()){<b></b>}</button>@if(notificationsOpen()){<div class="header-popover notifications-popover"><div class="popover-title"><span>Notifications</span><button (click)="markNotificationsRead()">Mark all read</button></div><button (click)="openNotification('inventory')"><i class="coral">!</i><span><strong>Low stock alert</strong><small>{{dashboardData()?.lowStock||0}} products are below their threshold</small></span></button><button (click)="openNotification('orders')"><i class="red">×</i><span><strong>Payment exceptions</strong><small>{{dashboardData()?.paymentExceptions||0}} orders need attention</small></span></button><button (click)="openNotification('quotes')"><i class="gold">◷</i><span><strong>Quotation follow-up</strong><small>{{dashboardData()?.openQuotes||0}} active quotations</small></span></button></div>}</div><div class="header-control"><button class="profile" [attr.aria-expanded]="profileOpen()" (click)="toggleProfile()"><span>{{initials()}}</span><span class="profile-copy"><strong>{{user()!.name}}</strong><small>{{roleLabel()}}</small></span><i>{{profileOpen()?'⌃':'⌄'}}</i></button>@if(profileOpen()){<div class="header-popover profile-popover"><div class="profile-summary"><span>{{initials()}}</span><div><strong>{{user()!.name}}</strong><small>{{user()!.email}}</small></div></div><button (click)="goFromProfile('dashboard')"><svg class="profile-menu-icon" aria-hidden="true"><use href="#nav-dashboard"></use></svg>Dashboard</button><button (click)="goFromProfile('audit')"><svg class="profile-menu-icon" aria-hidden="true"><use href="#nav-audit"></use></svg>View audit activity</button><hr><button class="danger-action" (click)="logout()"><svg class="profile-menu-icon" aria-hidden="true"><use href="#nav-logout"></use></svg>Sign out</button></div>}</div></div></header>
 <main class="content">
  @if(view()==='noAccess') { <div class="page-head"><h1>Admin workspace</h1></div>@if(!user()?.modules?.length) { <p>Ask your super admin to assign access to a module.</p> } }
  @if(view()==='access' && canAccess('access')) {
    <div class="page-head"><div><h1>Users &amp; Roles</h1><p>Choose the modules each role can access, then assign roles to staff accounts.</p></div></div>
    @if(accessError()) { <p class="access-error" role="alert">{{accessError()}}</p> }
    @if(accessSettings(); as settings) {
      <div class="access-layout">
      <section class="panel access-editor">
        <form class="form-grid" (ngSubmit)="saveStaffRole()">
          <h2 class="full">{{roleDraft.code ? 'Edit role permissions' : 'Create a role'}}</h2>
          <label class="full">Role name<input name="roleName" maxlength="60" required [(ngModel)]="roleDraft.name"
            (ngModelChange)="roleError.set('')" aria-describedby="role-save-feedback"></label>
          <fieldset class="full access-permissions">
            <legend>Module permissions</legend>
            <div class="access-permission-grid">
          @for(module of settings.modules; track module) {
            <label class="shipping-checkbox"><input type="checkbox" [name]="'module_'+module"
              [ngModel]="roleDraft.modules.includes(module)" (ngModelChange)="toggleStaffModule(module, $event)"> {{moduleLabel(module)}}</label>
          }
            </div>
          </fieldset>
          <div class="full" id="role-save-feedback">
            @if(roleError()) { <p class="access-error" role="alert">{{roleError()}}</p> }
            @if(roleSuccess()) { <p class="access-note" role="status">{{roleSuccess()}}</p> }
          </div>
          <div class="form-actions full">
            @if(roleDraft.code) { <button type="button" class="secondary" (click)="editStaffRole('')">Cancel edit</button> }
            <button class="primary" [disabled]="accessSaving()">{{accessSaving() ? 'Saving…' : 'Save role'}}</button></div>
        </form>
      </section>
      <section class="panel access-staff">
        <form class="form-grid" #staffForm="ngForm" (ngSubmit)="createStaff(staffForm.valid === true)">
          <h2 class="full">Add a staff user</h2>
          @if(!activeStaffRoles().length) {
            <p class="full access-note">Create or activate a role first. Every staff user needs an active role.</p>
          } @else {
            <label class="full">Name<input name="staffName" autocomplete="name" maxlength="100" required [(ngModel)]="staffDraft.name"></label>
            <label class="full">Email<input type="email" email name="staffEmail" autocomplete="email" maxlength="254" required [(ngModel)]="staffDraft.email"></label>
            <label class="full">Initial password
              <span class="access-password">
                <input [type]="staffPasswordVisible() ? 'text' : 'password'" autocomplete="new-password" name="staffPassword"
                  minlength="8" maxlength="72" required [(ngModel)]="staffDraft.password" aria-describedby="staff-password-help">
                <button type="button" class="secondary" (click)="staffPasswordVisible.set(!staffPasswordVisible())">{{staffPasswordVisible() ? 'Hide' : 'Show'}}</button>
              </span>
              <small id="staff-password-help">Use at least 8 characters and include a symbol such as !, &#64;, # or $.</small>
            </label>
            <label class="full">Role<select name="staffRole" required [(ngModel)]="staffDraft.role"><option value="">Select a role</option>
              @for(role of activeStaffRoles(); track role.code) { <option [value]="role.code">{{role.name}}</option> }
            </select></label>
            @if(staffError()) { <p class="full access-error" role="alert">{{staffError()}}</p> }
            @if(staffSuccess()) { <p class="full access-note" role="status">{{staffSuccess()}}</p> }
            <div class="form-actions full"><button class="primary" [disabled]="accessSaving()">{{accessSaving() ? 'Saving…' : 'Create user'}}</button></div>
          }
        </form>
      </section>
      </div>
      <section class="panel access-roles">
        <h2>Roles</h2>
        @if(settings.roles.length) {
          <div class="table-wrap">
            <table>
              <thead><tr><th scope="col">Role</th><th scope="col">Module permissions</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
              <tbody>
                @for(role of settings.roles; track role.code) {
                  <tr>
                    <td><strong>{{role.name}}</strong></td>
                    <td>{{roleModuleLabels(role) || 'No modules assigned'}}</td>
                    <td>{{role.active === false ? 'Inactive' : 'Active'}}</td>
                    <td>
                      <div class="role-actions">
                        <button type="button" class="secondary" [disabled]="accessSaving()" (click)="editStaffRole(role.code)">Edit</button>
                        <button type="button" class="secondary" [disabled]="accessSaving()" (click)="setStaffRoleActive(role)">
                          {{role.active === false ? 'Activate' : 'Deactivate'}}
                        </button>
                        <button type="button" class="danger-action" [disabled]="accessSaving()" (click)="deleteStaffRole(role)">Delete</button>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <p>No roles yet.</p>
        }
      </section>
      <section class="panel access-roles">
        <h2>Staff accounts</h2>
        @if(staffActionError()) { <p class="access-error" role="alert">{{staffActionError()}}</p> }
        @if(settings.users.length) {
          <div class="table-wrap">
            <table>
              <thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Role</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
              <tbody>
                @for(account of settings.users; track account.id) {
                  <tr>
                    <td><strong>{{account.name}}</strong></td>
                    <td>{{account.email}}</td>
                    @if(staffEdit?.id === account.id ? staffEdit : null; as draft) {
                      <td><select aria-label="Staff role" [(ngModel)]="draft.role">
                        @if(!staffRoleIsAssignable(account.role)) {
                          <option [value]="account.role">{{staffAccountRole(account)}}</option>
                        }
                        @for(role of activeStaffRoles(); track role.code) { <option [value]="role.code">{{role.name}}</option> }
                      </select></td>
                      <td><label class="shipping-checkbox"><input type="checkbox" [(ngModel)]="draft.active"> Active</label></td>
                      <td><div class="role-actions">
                        <button type="button" class="primary" [disabled]="accessSaving()" (click)="updateStaffAccount(draft)">Save</button>
                        <button type="button" class="secondary" [disabled]="accessSaving()" (click)="staffEdit = null">Cancel</button>
                      </div></td>
                    } @else {
                      <td>{{staffAccountRole(account)}}</td>
                      <td>{{account.active ? 'Active' : 'Inactive'}}</td>
                      <td>
                        @if(!account.superAdmin) {
                          <div class="role-actions">
                            <button type="button" class="secondary" [disabled]="accessSaving()" (click)="editStaffAccount(account)">Edit</button>
                            <button type="button" class="danger-action" [disabled]="accessSaving()" (click)="deleteStaffAccount(account)">Delete</button>
                          </div>
                        }
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <p>No staff accounts yet.</p>
        }
      </section>


    }
  }

  @if(view()==='dashboard'){<ng-container *ngTemplateOutlet="dashboard"></ng-container>}
  @if(view()==='products'){<ng-container *ngTemplateOutlet="productsView"></ng-container>}
  @if(view()==='customers'){<ng-container *ngTemplateOutlet="customersView"></ng-container>}
  @if(view()==='quotes'){<ng-container *ngTemplateOutlet="quotesView"></ng-container>}
  @if(view()==='purchaseOrders'){<ng-container *ngTemplateOutlet="purchaseOrdersView"></ng-container>}
  @if(view()==='shippingSettings'){<ng-container *ngTemplateOutlet="shippingSettingsView"></ng-container>}
  @if(view()==='themeSettings'){<ng-container *ngTemplateOutlet="themeSettingsView"></ng-container>}
  @if(view()==='automation'){<ng-container *ngTemplateOutlet="automationView"></ng-container>}
  @if(view()==='orders'){<ng-container *ngTemplateOutlet="ordersView"></ng-container>}
  @if(view()==='promotions'){<ng-container *ngTemplateOutlet="promotionsView"></ng-container>}
  @if(view()==='inventory'){<ng-container *ngTemplateOutlet="inventoryView"></ng-container>}
  @if(view()==='inquiries'){<ng-container *ngTemplateOutlet="inquiriesView"></ng-container>}
  @if(view()==='reviews'){<ng-container *ngTemplateOutlet="reviewsView"></ng-container>}
  @if(view()==='content'){<ng-container *ngTemplateOutlet="contentView"></ng-container>}
  @if(view()==='blogs'){<ng-container *ngTemplateOutlet="blogsView"></ng-container>}
  @if(view()==='banners'){<ng-container *ngTemplateOutlet="bannersView"></ng-container>}
  @if(view()==='reports'){<ng-container *ngTemplateOutlet="reportsView"></ng-container>}
  @if(view()==='audit'){<ng-container *ngTemplateOutlet="auditView"></ng-container>}
   @if(view()==='companies'){<ng-container *ngTemplateOutlet="companiesView"></ng-container>}
  @if(view()==='navigation'){<ng-container *ngTemplateOutlet="navigationView"></ng-container>}
 </main></section></div>
}

<ng-template #dashboard><div class="page-head"><div><p class="eyebrow">{{todayLabel}}</p><h1>Good morning, {{firstName()}}</h1><p>Here’s what needs your attention across the business today.</p></div><div class="head-actions"><button class="secondary" (click)="downloadReportCsv()">⇩ Export report</button><button class="primary" (click)="newProduct()">＋ Add product</button></div></div>
@if(loading()){<div class="skeleton metrics"><i></i><i></i><i></i><i></i></div>}@else{<section class="metrics"><article><div><span class="metric-icon green">↗</span><small>Net sales</small></div><strong>{{dashboardData()?.revenueMinor/100|currency:'GBP'}}</strong><p class="up">↑ 12.4% <span>vs last period</span></p></article><article><div><span class="metric-icon blue">▣</span><small>Orders</small></div><strong>{{dashboardData()?.orders}}</strong><p class="up">↑ 8.2% <span>vs last period</span></p></article><article><div><span class="metric-icon gold">♙</span><small>Customers</small></div><strong>{{dashboardData()?.customers}}</strong><p><span>{{dashboardData()?.openQuotes}} open quotations</span></p></article><article><div><span class="metric-icon coral">!</span><small>Needs attention</small></div><strong>{{dashboardData()?.lowStock+dashboardData()?.paymentExceptions}}</strong><p class="warn">Low stock & payment issues</p></article></section>}
<section class="dashboard-grid"><article class="panel chart-panel"><div class="panel-head"><div><h2>Sales overview</h2><p>Net sales across all channels</p></div><select><option>Last 7 days</option><option>Last 30 days</option></select></div><div class="chart"><div class="chart-y"><span>£8k</span><span>£6k</span><span>£4k</span><span>£2k</span><span>£0</span></div><svg viewBox="0 0 700 230" preserveAspectRatio="none"><defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#346f62" stop-opacity=".3"/><stop offset="1" stop-color="#346f62" stop-opacity="0"/></linearGradient></defs><path class="area" d="M0 188 C60 170,80 196,145 145 S235 162,292 108 S390 129,440 82 S540 112,590 55 S650 73,700 35 L700 230 L0 230Z"/><path class="line" d="M0 188 C60 170,80 196,145 145 S235 162,292 108 S390 129,440 82 S540 112,590 55 S650 73,700 35"/></svg><div class="chart-x"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div></div></article><article class="panel attention"><div class="panel-head"><div><h2>Needs attention</h2><p>Operational exceptions</p></div><button>View all</button></div><button (click)="go('inventory')"><span class="attention-icon coral">!</span><div><strong>Low stock products</strong><small>{{dashboardData()?.lowStock}} products below threshold</small></div><b>→</b></button><button (click)="go('orders')"><span class="attention-icon red">×</span><div><strong>Payment failures</strong><small>{{dashboardData()?.paymentExceptions}} orders need review</small></div><b>→</b></button><button (click)="go('quotes')"><span class="attention-icon gold">◷</span><div><strong>Expiring quotations</strong><small>{{dashboardData()?.openQuotes}} active quotations</small></div><b>→</b></button></article></section>
<section class="dashboard-grid lower"><article class="panel"><div class="panel-head"><div><h2>Recent orders</h2><p>Latest activity from all channels</p></div><button (click)="go('orders')">View all orders →</button></div><div class="table-wrap"><table><thead><tr><th>Order</th><th>Customer</th><th>Status</th><th>Payment</th><th>Total</th></tr></thead><tbody>@for(o of dashboardData()?.recentOrders||[];track o.id){<tr><td><strong>{{o.orderNumber}}</strong></td><td>{{o.customerName}}</td><td><span class="status" [attr.data-status]="o.orderStatus">{{pretty(o.orderStatus)}}</span></td><td><span class="status" [attr.data-status]="o.paymentStatus">{{pretty(o.paymentStatus)}}</span></td><td><strong>{{o.totalMinor/100|currency:'GBP'}}</strong></td></tr>}</tbody></table></div></article><article class="panel quick"><div class="panel-head"><div><h2>Quick actions</h2><p>Common operational tasks</p></div></div><div><button (click)="newProduct()"><i>＋</i><span><strong>New product</strong><small>Add to catalogue</small></span></button><button (click)="newCustomer()"><i>♙</i><span><strong>New customer</strong><small>Create an account</small></span></button><button (click)="newQuote()"><i>▤</i><span><strong>New quotation</strong><small>Build an estimate</small></span></button><button (click)="go('companies')"><i>🏭</i><span><strong>Brands & Companies</strong><small>Manage catalogue</small></span></button></div></article></section></ng-template>

<ng-template #productsView><div class="page-head"><div><p class="eyebrow">CATALOGUE</p><h1>Products</h1><p>Manage product data, pricing, publication and stock.</p>@if(imageCoverage()){<span class="image-coverage">▧ {{imageCoverage().variantImages}} of {{imageCoverage().variants}} variant images matched</span>}</div><div class="head-actions product-head-actions"><button class="secondary sync-all-btn" type="button" [disabled]="syncingAll()" (click)="syncAllToStorefront()"><span [class.spin]="syncingAll()">⚡</span> {{syncingAll()?'Syncing storefront…':'Sync All to Storefront'}}</button><button class="secondary" type="button" (click)="openBulkProductsModal()">📦 Bulk Products</button><button class="secondary" type="button" (click)="openDriveImport()">☁ Google Drive import</button><button class="secondary" type="button" (click)="openMediaManager()">🖼 Bulk Images & Media</button><a class="secondary" href="/api/products/export-csv" target="_blank" download style="text-decoration:none;display:inline-flex;align-items:center;gap:4px">⇩ Export Products (CSV)</a><button class="primary" (click)="newProduct()">＋ Add product</button></div></div><div class="toolbar" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><label style="flex:1;min-width:240px">⌕<input placeholder="Search name, SKU, variant SKU, brand or category" [(ngModel)]="query" (keyup.enter)="applyProductFilters()"></label><select [(ngModel)]="productBrand" (change)="applyProductFilters()" style="min-width:180px"><option value="">All Companies / Brands</option>@for(b of (companyList().length?companyList():brands());track b.name||b.brand){<option [value]="b.name||b.brand">{{b.name||b.brand}}</option>}</select><select [(ngModel)]="productStatus" (change)="applyProductFilters()" style="min-width:140px"><option value="">All statuses</option><option value="PUBLISHED">Active (Published)</option><option value="DRAFT">Deactive (Draft)</option></select><button class="secondary" (click)="applyProductFilters()">Apply filters</button></div><section class="panel list-panel">@if(loading()){<div class="loading-state">Loading catalogue…</div>}@else if(!products().length){<div class="empty-state"><span>▧</span><h3>No products found</h3><p>Adjust the filters or create your first product.</p><button class="primary" (click)="newProduct()">Add product</button></div>}@else{<div class="table-wrap"><table><thead><tr><th>Product</th><th>SKU</th><th>Brand</th><th>Category</th><th>Price</th><th>Stock</th><th>Variants</th><th>Sync</th><th>Status & Publication</th><th>Actions</th></tr></thead><tbody>@for(p of products();track p.id){<tr class="clickable-product-row" tabindex="0" [attr.aria-label]="'View details for '+p.name" (click)="viewProduct(p)" (keydown.enter)="viewProduct(p)" (keydown.space)="$event.preventDefault();viewProduct(p)"><td><button type="button" class="product-link image-only" [attr.aria-label]="'View '+p.name" (click)="$event.stopPropagation();viewProduct(p)"><span class="product-cell">@if(p.imageUrl){<img [src]="p.imageUrl" [alt]="p.name" loading="lazy" referrerpolicy="no-referrer">}@else{<span>{{p.name.charAt(0)}}</span>}</span></button></td><td><code>{{p.sku}}</code></td><td><span class="badge" style="background:#f1f5f9;color:#334155;font-weight:600">{{p.brand||'—'}}</span></td><td>{{p.category}}</td><td><strong>{{p.priceMinor/100|currency:'GBP'}}</strong></td><td>@if(p.unlimitedStock){<span class="badge" style="background:#ecfdf5;color:#15803d;font-weight:700">Unlimited</span>}@else{<span [class.low]="p.stock<=p.lowStockThreshold">{{p.stock}} units</span>}</td><td><strong>{{p.variants.length||0}}</strong></td><td><span class="status" [attr.data-status]="p.syncStatus">{{pretty(p.syncStatus||"PENDING")}}</span></td><td (click)="$event.stopPropagation()">@if(p.status==='PUBLISHED'){<button type="button" class="sync-row-btn" style="background:#dcfce7;color:#15803d;border:1px solid #86efac;font-weight:700;padding:5px 10px;cursor:pointer" (click)="toggleProductStatus(p,$event)" title="Active on Storefront. Click to Deactivate (Draft)">● Active (Deactivate)</button>}@else{<button type="button" class="delete-btn" style="background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5;font-weight:700;padding:5px 10px;cursor:pointer" (click)="toggleProductStatus(p,$event)" title="Deactive. Click to Publish on Storefront">○ Deactive (Activate)</button>}</td><td (click)="$event.stopPropagation()"><div class="row-actions"><button class="sync-row-btn" [disabled]="syncingProductId()===p.id" (click)="syncSingleProduct(p,$event)" title="Re-sync to storefront"><span [class.spin]="syncingProductId()===p.id">⚡</span> Sync</button><button class="more" (click)="editProduct(p)" title="Edit product details">Edit</button><button class="delete-btn" (click)="deleteProduct(p,$event)" title="Delete product">🗑 Delete</button></div></td></tr>}</tbody></table></div><div class="pagination-bar"><p>Showing <strong>{{productRangeStart()}}–{{productRangeEnd()}}</strong> of <strong>{{productTotalElements()}}</strong> products</p><nav class="pagination-controls" aria-label="Product pagination"><button (click)="previousProductPage()" [disabled]="productPage()===0||loading()" aria-label="Previous page">←</button>@for(page of productPages();track page){<button (click)="goToProductPage(page)" [class.active]="productPage()===page" [disabled]="loading()" [attr.aria-current]="productPage()===page?'page':null">{{page+1}}</button>}<button (click)="nextProductPage()" [disabled]="productPage()>=productTotalPages()-1||loading()" aria-label="Next page">→</button></nav></div>}</section></ng-template>

<ng-template #customersView><div class="page-head"><div><p class="eyebrow">RELATIONSHIPS</p><h1>Customers</h1><p>Customer profiles, consent, value and account status.</p></div><button class="primary" (click)="newCustomer()">＋ Add customer</button></div><div class="toolbar"><label>⌕<input placeholder="Search name or email" [(ngModel)]="query" (keyup.enter)="loadCustomers()"></label><button class="secondary" (click)="loadCustomers()">Search</button></div><section class="panel list-panel"><div class="table-wrap"><table><thead><tr><th>Customer</th><th>Contact</th><th>Location</th><th>Lifetime value</th><th>Status</th><th>Actions</th></tr></thead><tbody>@for(c of customers();track c.id){<tr><td><div class="customer-cell"><span>{{customerInitials(c.name)}}</span><strong>{{c.name}}</strong></div></td><td>{{c.email}}<small>{{c.phone}}</small></td><td>{{c.city||'—'}}</td><td><strong>{{c.lifetimeValueMinor/100|currency:'GBP'}}</strong><small>{{c.orderCount||0}} orders</small></td><td><span class="status" [attr.data-status]="c.status">{{pretty(c.status)}}</span></td><td><button [class]="c.status==='ACTIVE'?'delete-btn':'sync-row-btn'" (click)="toggleCustomerStatus(c)" [title]="c.status==='ACTIVE'?'Deactivate customer login & access':'Reactivate customer account'">{{c.status==='ACTIVE'?'⛔ Deactivate':'✓ Activate'}}</button></td></tr>}</tbody></table></div></section></ng-template>

<ng-template #quotesView><div class="page-head"><div><p class="eyebrow">SALES</p><h1>Quotations</h1><p>Prepare, send and track customer estimates.</p></div><button class="primary" (click)="newQuote()">＋ New quotation</button></div><section class="metrics slim"><article><small>Active value</small><strong>{{quoteValue()/100|currency:'GBP'}}</strong></article><article><small>Sent & viewed</small><strong>{{quotes().length}}</strong></article><article><small>Conversion rate</small><strong>42%</strong></article></section><section class="panel list-panel"><div class="table-wrap"><table><thead><tr><th>Quotation #</th><th>Customer & Delivery Address</th><th>Valid Until</th><th>Status</th><th>Total (incl. 20% VAT)</th><th>Actions</th></tr></thead><tbody>@for(q of quotes();track q.id){<tr><td><strong>{{q.quoteNumber}}</strong><small>{{q.createdAt|date:'shortDate'}}</small></td><td><strong>{{q.customerName}}</strong><small>{{q.customerEmail}}</small>@if(q.customerAddress){<small class="muted" style="max-width:200px;overflow:hidden;text-overflow:ellipsis;display:block">📍 {{q.customerAddress}}</small>}</td><td>{{q.expiresOn|date:'mediumDate'}}</td><td><span class="status" [attr.data-status]="q.status">{{pretty(q.status)}}</span></td><td><strong>{{q.totalMinor/100|currency:'GBP'}}</strong></td><td><div style="display:flex;gap:6px"><button class="sync-row-btn" (click)="viewQuoteDetails(q)">👁 View Quote</button><button class="sync-row-btn" [disabled]="sendingQuoteEmail()" (click)="sendQuoteEmail(q)" title="Email quotation">✉ Email</button><button class="sync-row-btn" (click)="editQuote(q)" title="Edit Quotation">✏ Edit</button><button class="delete-btn" (click)="deleteQuote(q)">🗑</button></div></td></tr>}</tbody></table></div></section></ng-template>

<ng-template #purchaseOrdersView><div class="page-head"><div><p class="eyebrow">PROCUREMENT</p><h1>Purchase Orders</h1><p>Create, approve, email and print supplier purchase orders with fixed 20% VAT.</p></div><button class="primary" (click)="newPurchaseOrder()">＋ New purchase order</button></div><section class="metrics slim"><article><small>Total committed</small><strong>{{purchaseOrderValue()/100|currency:'GBP'}}</strong></article><article><small>Purchase orders</small><strong>{{purchaseOrders().length}}</strong></article><article><small>Awaiting delivery</small><strong>{{openPurchaseOrders()}}</strong></article></section><section class="panel list-panel"><div class="table-wrap"><table><thead><tr><th>PO Number</th><th>Vendor</th><th>Expected Date</th><th>Status</th><th>Total</th><th>Actions</th></tr></thead><tbody>@for(po of purchaseOrders();track po.id){<tr><td><strong>{{po.poNumber}}</strong><small>{{po.createdAt|date:'shortDate'}}</small></td><td><strong>{{po.vendorName}}</strong><small>{{po.vendorEmail||po.vendorPhone}}</small></td><td>{{po.expectedOn ? (po.expectedOn|date:'mediumDate') : 'Not set'}}</td><td><span class="status" [attr.data-status]="po.status">{{pretty(po.status)}}</span></td><td><strong>{{po.totalMinor/100|currency:'GBP'}}</strong></td><td><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="sync-row-btn" (click)="viewPurchaseOrder(po)">👁 View PO</button><button class="sync-row-btn" [disabled]="!po.vendorEmail" (click)="sendPurchaseOrderEmail(po)">✉ Email</button><button class="sync-row-btn" (click)="editPurchaseOrder(po)">✏ Edit</button><button class="delete-btn" (click)="deletePurchaseOrder(po)">🗑</button></div></td></tr>}@empty{<tr><td colspan="6" style="text-align:center;padding:36px"><strong>No purchase orders yet</strong><small>Create the first supplier purchase order to begin procurement tracking.</small></td></tr>}</tbody></table></div></section></ng-template>

<ng-template #ordersView><div class="page-head"><div><p class="eyebrow">COMMERCE</p><h1>Orders & fulfilment</h1><p>Track payments, courier dispatch, and live delivery status.</p></div><button class="primary" (click)="loadOrders()">↻ Refresh Orders</button></div><section class="panel list-panel"><div class="table-wrap"><table><thead><tr><th>Order</th><th>Channel</th><th>Customer & shipping address</th><th>Order status</th><th>Fulfilment</th><th>Courier & Tracking</th><th>Total</th><th>Actions</th></tr></thead><tbody>@for(o of orders();track o.id){<tr><td><strong>{{o.orderNumber}}</strong><small>{{o.createdAt|date:'short'}}</small></td><td><span class="badge" [class.green]="o.channel==='STOREFRONT'" [class.blue]="o.channel!=='STOREFRONT'">{{o.channel||'STOREFRONT'}}</span></td><td><strong>{{o.customerName}}</strong><small>{{o.customerEmail}}</small>@if(o.deliveryAddress){<small class="order-shipping-address">{{o.deliveryAddress}}</small>}<small *ngIf="o.customerPhone">📞 {{o.customerPhone}}</small></td><td><span class="status" [attr.data-status]="o.orderStatus">{{pretty(o.orderStatus)}}</span></td><td><span class="status" [attr.data-status]="o.fulfilmentStatus">{{pretty(o.fulfilmentStatus||'UNFULFILLED')}}</span></td><td>@if(o.trackingNumber){<strong>{{o.carrier||'DPD Express'}}</strong><small><code>{{o.trackingNumber}}</code></small>}@else{<span class="muted small">Awaiting Dispatch</span>}</td><td><strong>{{o.totalMinor/100|currency:'GBP'}}</strong><small *ngIf="o.discountCode" class="text-success">{{o.discountCode}}</small></td><td><div style="display:flex;gap:6px"><button class="more" (click)="openDispatchModal(o)">Dispatch / Edit</button><button class="sync-row-btn" (click)="openSendOrderModal(o)" title="Send fulfilment & tracking update to customer">✉ Send to Customer</button></div></td></tr>}</tbody></table></div></section></ng-template>

<ng-template #promotionsView><div class="page-head"><div><p class="eyebrow">MARKETING & REVENUE</p><h1>Discounts & Coupons</h1><p>Manage promo codes, basket rules, and live storefront sync.</p></div><div class="head-actions"><button class="secondary" (click)="syncAllPromotions()">⚡ Sync to Storefront</button><button class="primary" (click)="newPromotion()">＋ Add coupon</button></div></div><section class="panel list-panel">@if(!promotions().length){<div class="empty-state"><span>🏷</span><h3>No promotions configured</h3><p>Create your first promotional discount or coupon code.</p></div>}@else{<div class="table-wrap"><table><thead><tr><th>Code</th><th>Label</th><th>Discount</th><th>Min Spend</th><th>Status</th><th>Actions</th></tr></thead><tbody>@for(p of promotions();track p.id){<tr><td><strong><code>{{p.code}}</code></strong></td><td>{{p.label}}</td><td>@if(p.discountType==='FREE_SHIPPING'){<span class="badge blue">Free UK Delivery</span>}@else if(p.discountType==='PERCENT'){<strong>{{p.discountValue}}% OFF</strong>}@else{<strong>{{p.discountValue|currency:'GBP'}} OFF</strong>}</td><td>{{p.minBasketMinor?(p.minBasketMinor/100|currency:'GBP'):'No min.'}}</td><td><span class="status" [attr.data-status]="p.active?'PUBLISHED':'DRAFT'">{{p.active?'ACTIVE':'PAUSED'}}</span></td><td><button class="more" (click)="editPromotion(p)">Edit</button><button class="sync-row-btn" (click)="togglePromotionActive(p)">{{p.active?'Pause':'Activate'}}</button></td></tr>}</tbody></table></div>}</section></ng-template>

<ng-template #inquiriesView><div class="page-head"><div><p class="eyebrow">CUSTOMER CARE & PRODUCT CLAIMS</p><h1>Support & Technical Inquiries</h1><p>Customer inquiries, complaints, and claim tickets with automatic order purchase verification.</p></div><button class="primary" (click)="loadInquiries()">↻ Refresh</button></div><div class="toolbar" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><label style="flex:1;max-width:380px">⌕<input placeholder="Search ticket #, customer, order #, or defect..." [(ngModel)]="inquirySearch"></label><select [(ngModel)]="inquiryFilter" (change)="loadInquiries()" style="min-width:180px"><option value="">All inquiries</option><option value="PENDING">Pending attention</option><option value="CONTACTED">In progress</option><option value="RESOLVED">Resolved</option><option value="REJECTED">Rejected</option><option value="UNVERIFIED">⚠️ Unverified Orders Only</option></select></div><section class="panel list-panel">@if(!filteredInquiries().length){<div class="empty-state"><span>💬</span><h3>No support inquiries found</h3><p>Adjust your search filters or wait for customer claim submissions.</p></div>}@else{<div class="table-wrap"><table class="inquiries-table"><thead><tr><th class="col-ticket">Ticket & Date</th><th class="col-customer">Customer</th><th class="col-contact">Contact</th><th class="col-topic">Topic & Order Verification</th><th class="col-msg">Question / Claim</th><th class="col-attach">Evidence</th><th class="col-status">Status</th><th class="col-actions">Actions</th></tr></thead><tbody>@for(inq of filteredInquiries();track inq.id){<tr><td class="col-ticket"><strong>#{{inq.ticketNumber || ('TKT-' + inq.id)}}</strong><small class="d-block muted">{{inq.createdAt|date:'short'}}</small></td><td class="col-customer"><strong>{{inq.name || inq.customerName || 'Customer'}}</strong></td><td class="col-contact"><div><small>{{inq.email || inq.customerEmail}}</small></div><div *ngIf="inq.phone || inq.customerPhone"><a [href]="'tel:'+(inq.phone||inq.customerPhone)">📞 {{inq.phone || inq.customerPhone}}</a></div></td><td class="col-topic"><span class="badge">{{inq.category||'General'}}</span>@if(inq.orderVerified){<div class="order-badge verified" title="Genuine verified purchase: Order found in database!"><span style="color:#16a34a">✓</span> Verified Order: #{{inq.orderNumber}}</div>}@else if(inq.hasOrderNumber && !inq.orderVerified){<div class="order-badge unverified" title="Order NOT found in database. Unverified purchase!"><span style="color:#dc2626">⚠️</span> Unverified Order: #{{inq.orderNumber}}</div>}@else{<div class="order-badge none"><small class="muted">No Order Ref</small></div>}@if(inq.productName){<div style="margin-top:2px"><small class="muted">📦 {{inq.productName}}</small></div>}</td><td class="col-msg"><p style="margin:0;font-size:.84rem;line-height:1.45">{{inq.message}}</p>@if(inq.resolutionNotes){<small [class.text-danger]="inq.status==='REJECTED'" [class.text-success]="inq.status==='RESOLVED'" class="d-block" style="margin-top:6px;font-size:0.75rem"><strong>{{inq.status==='REJECTED'?'✕ Rejection Note:':'✓ Staff Note:'}}</strong> {{inq.resolutionNotes}}</small>}</td><td class="col-attach">@if(inq.attachmentUrl){@if(isImage(inq.attachmentUrl)){<a [href]="inq.attachmentUrl" target="_blank" style="text-decoration:none;display:inline-block"><img [src]="inq.attachmentUrl" alt="Evidence" (error)="onThumbError($event)" style="width:44px;height:44px;object-fit:cover;border-radius:4px;border:1px solid #cbd5e1;display:block;margin:auto"><small style="font-size:0.72rem;color:var(--primary,#0284c7)">🔍 Photo</small></a>}@else{<a [href]="inq.attachmentUrl" target="_blank" class="mini-btn secondary-mini" style="text-decoration:none;font-size:0.75rem">📎 PDF</a>}}@else{<span class="muted small">—</span>}</td><td class="col-status"><span class="status" [attr.data-status]="inq.status">{{pretty(inq.status)}}</span></td><td class="col-actions"><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><button class="primary-mini mini-btn" (click)="openInquiryModal(inq)">🔍 Details</button>@if(inq.status!=='RESOLVED'){<button class="resolve-btn" (click)="updateInquiryStatus(inq,'RESOLVED')">✓ Resolve</button>}@if(inq.status!=='REJECTED'){<button class="reject-btn" (click)="quickRejectInquiry(inq)">✕ Reject</button>}<button class="sync-row-btn" (click)="openSendInquiryModal(inq)" title="Send response email directly to customer">✉ Send to Customer</button></div></td></tr>}</tbody></table></div>}</section></ng-template>


<ng-template #reviewsView><div class="page-head"><div><p class="eyebrow">MODERATION & TRUST</p><h1>Customer Reviews & Ratings</h1><p>Moderate customer ratings, manage genuine testimonials, and publish verified reviews live to the storefront.</p></div><div class="head-actions" style="display:flex;gap:8px"><button class="secondary" (click)="loadAdminReviews()">↻ Refresh</button><button class="primary" (click)="newReview()">＋ Add Review</button></div></div><div class="toolbar" style="display:flex;gap:12px;align-items:center"><select [(ngModel)]="reviewFilter" (change)="loadAdminReviews()" style="min-width:180px"><option value="">All reviews</option><option value="PENDING_APPROVAL">Pending Approval</option><option value="APPROVED">Approved & Published</option><option value="REJECTED">Rejected</option></select></div><section class="panel list-panel">@if(!reviews().length){<div class="empty-state"><span>★</span><h3>No customer reviews found</h3><p>Customer ratings and reviews will appear here for moderation, or you can add new reviews manually.</p><button class="primary" (click)="newReview()">Add Customer Review</button></div>}@else{<div class="table-wrap"><table><thead><tr><th>Date</th><th>Customer</th><th>Product / SKU</th><th>Rating</th><th>Review Headline & Comment</th><th>Status</th><th style="text-align:right">Actions</th></tr></thead><tbody>@for(rev of reviews();track rev.id){<tr><td><small>{{rev.createdAt|date:'short'}}</small></td><td><strong>{{rev.author}}</strong><div *ngIf="rev.authorEmail"><small class="muted">{{rev.authorEmail}}</small></div><small class="badge" style="background:#f1f5f9;margin-top:3px;display:inline-block">{{rev.role||'Verified Homeowner'}}</small></td><td><span class="badge" style="background:#eff6ff;color:#1d4ed8">{{rev.category||'Radiators'}}</span><div *ngIf="rev.productSku"><small><code>{{rev.productSku}}</code></small></div></td><td><strong style="color:#eab308;font-size:1.05rem;letter-spacing:1px">{{'★'.repeat(rev.rating||5)}}{{'☆'.repeat(5-(rev.rating||5))}}</strong><div style="font-size:0.75rem;color:#64748b;font-weight:700">{{rev.rating||5}} / 5 Stars</div></td><td style="max-width:320px"><strong *ngIf="rev.title" style="display:block;margin-bottom:3px;font-size:0.9rem">{{rev.title}}</strong><p style="margin:0;font-size:0.84rem;line-height:1.45;color:#334155">{{rev.comment}}</p></td><td><span class="status" [attr.data-status]="rev.status">{{pretty(rev.status)}}</span></td><td style="text-align:right"><div style="display:inline-flex;gap:4px">@if(rev.status!=='APPROVED'){<button type="button" class="sync-row-btn" (click)="approveAdminReview(rev)" title="Approve & Publish to Storefront">✓ Approve</button>}@if(rev.status!=='REJECTED'){<button type="button" class="delete-btn" (click)="rejectAdminReview(rev)" title="Reject Review">✕ Reject</button>}<button type="button" class="sync-row-btn" (click)="editReview(rev)" title="Edit Review">✏ Edit</button><button type="button" class="delete-btn" (click)="deleteAdminReview(rev)" title="Delete Review">🗑</button></div></td></tr>}</tbody></table></div>}</section></ng-template>

<ng-template #inventoryView><div class="page-head"><div><p class="eyebrow">FULFILMENT</p><h1>Inventory & Stock Positions</h1><p>Live stock positions, low-stock alerts, and immutable movement history synced with Storefront.</p></div><div style="display:flex;gap:8px"><button class="secondary" (click)="loadProducts();loadInventory();loadAllProductsForAssignment()">↻ Refresh</button><span class="badge green" style="padding:8px 12px">✓ Stock Positions Live</span></div></div><div class="toolbar" style="margin-bottom:18px;display:flex;gap:12px;align-items:center"><label style="flex:1;max-width:380px"><input type="search" [(ngModel)]="inventorySearch" placeholder="Search inventory by product name or SKU..."></label><label class="checkbox-inline" style="margin:0"><input type="checkbox" [(ngModel)]="onlyLowStock"><span>Only show low stock (≤ threshold)</span></label></div><section class="dashboard-grid"><article class="panel"><div class="panel-head"><div><h2>Stock position ({{filteredInventoryProducts().length}} items)</h2><p>Available inventory by product with direct adjustment</p></div></div><div style="max-height:540px;overflow-y:auto">@if(!filteredInventoryProducts().length){<div class="empty-mini">No matching products found.</div>}@for(p of filteredInventoryProducts();track p.id){<div class="stock-row" style="grid-template-columns:minmax(170px,1.2fr) 1fr 45px auto;align-items:center;gap:12px"><div><strong>{{p.name}}</strong><small>{{p.sku}} · Main Warehouse</small></div><div class="stock-bar"><i [style.width.%]="stockPercent(p.stock)"></i></div><b [class.low]="p.stock<=p.lowStockThreshold" [title]="p.stock<=p.lowStockThreshold?'Low stock warning! Threshold: '+p.lowStockThreshold:''">{{p.stock}}</b><button type="button" class="mini-btn primary-mini" (click)="openStock(p.id)" title="Adjust stock for this product">↕ Adjust</button></div>}</div></article><article class="panel"><div class="panel-head"><div><h2>Movement ledger ({{inventory().length}} transactions)</h2><p>Latest stock receipts, dispatches, and manual adjustments</p></div></div><div style="max-height:540px;overflow-y:auto">@if(!inventory().length){<div class="empty-mini">No adjustments recorded yet.</div>}@for(t of inventory();track t.id){<div class="activity" style="padding:12px 18px"><span [class.negative]="t.quantityChange<0">{{t.quantityChange>0?'+':''}}{{t.quantityChange}}</span><div><strong>{{t.productName}}</strong><small>{{t.reason}} · {{t.warehouse}} · <code>{{t.sku}}</code></small><small class="muted" *ngIf="t.beforeQuantity!==undefined">Stock: {{t.beforeQuantity}} → <strong>{{t.afterQuantity}}</strong></small></div><time>{{t.createdAt|date:'short'}}</time></div>}</div></article></section></ng-template>

<ng-template #contentView><div class="page-head"><div><p class="eyebrow">STOREFRONT CRM</p><h1>CRM & Legal Policy Pages</h1><p>Manage Terms & Conditions, Privacy Policy, FAQs, and static storefront content with live store sync.</p></div><div style="display:flex;gap:8px"><button class="secondary" (click)="loadContent()">↻ Refresh</button><button class="primary" (click)="newContent()">＋ Create Page</button></div></div><section class="panel list-panel"><div class="table-wrap"><table><thead><tr><th>Title & Slug</th><th>Type</th><th>PDF Attachment</th><th>Updated</th><th>Status</th><th style="text-align:right">Actions</th></tr></thead><tbody>@for(c of contents();track c.id){<tr><td><strong>{{c.title}}</strong><div><small class="muted"><code>/{{c.slug}}</code></small></div><small *ngIf="c.seoTitle" class="muted">{{c.seoTitle}}</small></td><td><span class="badge">{{pretty(c.type)}}</span></td><td>@if(c.pdfFilename){<div style="display:flex;align-items:center;gap:6px"><span style="font-size:1.1rem">📄</span><a [href]="c.pdfUrl" target="_blank" style="font-weight:700;color:var(--green);text-decoration:none;font-size:0.75rem" title="Open attached PDF in new tab">{{c.pdfFilename}}</a></div>}@else{<span class="muted small">—</span>}</td><td>{{c.updatedAt|date:'mediumDate'}}</td><td><button type="button" class="sync-row-btn" [style.background]="c.status==='PUBLISHED'?'#dcfce7':'#f3f4f6'" [style.color]="c.status==='PUBLISHED'?'#166534':'#4b5563'" [style.border]="c.status==='PUBLISHED'?'1px solid #86efac':'1px solid #d1d5db'" (click)="toggleContentStatus(c)" title="Click to toggle status">{{pretty(c.status)}}</button></td><td style="text-align:right"><div style="display:inline-flex;gap:4px"><button type="button" class="sync-row-btn" (click)="previewCmsHtml(c)" title="Live HTML Preview" style="background:#f0fdf4;color:#166534;border-color:#bbf7d0">👁 View HTML</button><button type="button" class="sync-row-btn" (click)="editContent(c)" title="Edit Page">✏ Edit</button><button type="button" class="more" (click)="deleteContent(c)" title="Delete Page" style="color:#dc2626">🗑 Delete</button></div></td></tr>}</tbody></table></div></section><section class="panel" style="margin-top:24px;padding:24px"><div class="panel-head" style="margin-bottom:16px;display:flex;justify-content:space-between;align-items:center"><div><p class="eyebrow" style="color:#e8760d;font-weight:700">STOREFRONT SOCIAL CHANNELS</p><h2 style="font-size:1.25rem;margin:0 0 6px">Brand Social Media Links</h2><p style="color:#64748b;font-size:0.85rem;margin:0">Configure official social links displayed in the storefront header and footer.</p></div><button type="button" class="primary" [disabled]="savingSocial()" (click)="saveSocialLinks()">{{savingSocial() ? 'Saving…' : '💾 Save Social Links'}}</button></div><div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(280px, 1fr));gap:16px"><label><span style="font-weight:600;font-size:0.82rem;display:block;margin-bottom:4px">Facebook Page URL</span><input type="url" [(ngModel)]="socialLinks.facebook" placeholder="https://www.facebook.com/..." style="width:100%"></label><label><span style="font-weight:600;font-size:0.82rem;display:block;margin-bottom:4px">Instagram Profile URL</span><input type="url" [(ngModel)]="socialLinks.instagram" placeholder="https://www.instagram.com/..." style="width:100%"></label><label><span style="font-weight:600;font-size:0.82rem;display:block;margin-bottom:4px">TikTok Profile URL</span><input type="url" [(ngModel)]="socialLinks.tiktok" placeholder="https://www.tiktok.com/@..." style="width:100%"></label><label><span style="font-weight:600;font-size:0.82rem;display:block;margin-bottom:4px">X (Twitter) URL</span><input type="url" [(ngModel)]="socialLinks.x" placeholder="https://x.com/..." style="width:100%"></label><label><span style="font-weight:600;font-size:0.82rem;display:block;margin-bottom:4px">Pinterest URL</span><input type="url" [(ngModel)]="socialLinks.pinterest" placeholder="https://pinterest.com/..." style="width:100%"></label></div></section></ng-template>

<ng-template #blogsView><div class="page-head"><div><p class="eyebrow">CONTENT & ADVICE MARKETING</p><h1>Blog & Advice Articles</h1><p>Manage Heat & Plumb buying guides, heating advice tutorials, and sync articles live to Storefront.</p></div><div class="head-actions" style="display:flex;gap:8px"><button class="secondary sync-all-btn" type="button" [disabled]="syncingAllBlogs()" (click)="syncAllBlogsToStorefront()"><span [class.spin]="syncingAllBlogs()">⚡</span> {{syncingAllBlogs()?'Syncing Blogs…':'Sync All to Storefront'}}</button><button class="secondary" (click)="loadBlogs()">↻ Refresh</button><button class="primary" (click)="newBlog()">＋ New Article</button></div></div><div class="toolbar" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><label style="flex:1;max-width:380px">⌕<input placeholder="Search article title, category or tags..." [(ngModel)]="blogSearchQuery"></label><select [(ngModel)]="blogCategoryFilter" style="min-width:180px"><option value="">All categories</option>@for(cat of adminBlogCategories();track cat){<option [value]="cat">{{cat}}</option>}</select><select [(ngModel)]="blogStatusFilter" style="min-width:140px"><option value="">All statuses</option><option value="PUBLISHED">Published</option><option value="DRAFT">Draft</option></select></div><section class="panel list-panel">@if(loadingBlogs()){<div class="loading-state">Loading blog articles…</div>}@else if(!filteredAdminBlogs().length){<div class="empty-state"><span>📖</span><h3>No blog articles found</h3><p>Create a new article or sync from Heat & Plumb scraped archive.</p><button class="primary" (click)="newBlog()">Add Article</button></div>}@else{<div class="table-wrap"><table><thead><tr><th>Cover</th><th>Article Title & Slug</th><th>Category & Tags</th><th>Author & Date</th><th>Read Time</th><th>Status</th><th style="text-align:right">Actions</th></tr></thead><tbody>@for(b of filteredAdminBlogs();track b.id||b.slug){<tr><td>@if(b.coverImage){<img [src]="b.coverImage" [alt]="b.title" style="width:54px;height:40px;object-fit:cover;border-radius:4px;border:1px solid #cbd5e1;display:block">}@else{<span style="display:inline-block;width:54px;height:40px;background:#f1f5f9;border-radius:4px;text-align:center;line-height:40px;color:#94a3b8">📄</span>}</td><td style="max-width:320px"><strong style="display:block;font-size:0.92rem">{{b.title}}</strong><small class="muted"><code>/blog/{{b.slug}}</code></small></td><td><span class="badge" style="background:#fff2ec;color:#ef6722;border:1px solid #fed7aa;font-weight:700">{{b.category}}</span>@if(b.tags){<div style="margin-top:4px"><small class="muted" style="font-size:0.72rem">{{b.tags}}</small></div>}</td><td><strong>{{b.author}}</strong><div class="muted small">{{b.publishedAt}}</div></td><td><span class="badge">{{b.readTimeMinutes||5}} min</span></td><td><button type="button" class="status-badge-btn" [attr.data-status]="b.status" (click)="toggleBlogStatus(b)">{{pretty(b.status)}}</button></td><td style="text-align:right"><div style="display:inline-flex;gap:4px"><button type="button" class="sync-row-btn" (click)="editBlog(b)" title="Edit Article">✏ Edit</button><button type="button" class="more" (click)="deleteBlog(b)" title="Delete Article" style="color:#dc2626">🗑 Delete</button></div></td></tr>}</tbody></table></div>}</section></ng-template>

<ng-template #bannersView><div class="page-head"><div><p class="eyebrow">STOREFRONT MARKETING · HERO & CAMPAIGNS</p><h1>Banners & Campaigns</h1><p>Manage dynamic sliding hero banners and secondary campaign cards (dual banners) with live image configuration and instant storefront sync.</p></div><div class="head-actions" style="display:flex;gap:8px"><button class="secondary sync-all-btn" type="button" [disabled]="syncingBanners()" (click)="syncAllBannersToStorefront()"><span [class.spin]="syncingBanners()">⚡</span> {{syncingBanners()?'Syncing Banners…':'Sync All to Storefront'}}</button><button class="secondary" (click)="loadBanners()">↻ Refresh</button><button class="secondary" (click)="newBanner('CAMPAIGN_BANNER')">＋ Add Second Banner</button><button class="primary" (click)="newBanner('BANNER')">＋ Add Hero Banner</button></div></div><div class="toolbar" style="display:flex;gap:10px;align-items:center;margin-bottom:14px;flex-wrap:wrap"><label style="margin:0;font-size:0.86rem;font-weight:600">Filter Section:</label><div style="display:inline-flex;gap:6px"><button type="button" class="tab-btn" [class.active]="bannerSectionFilter==='ALL'" (click)="setBannerFilter('ALL')" style="padding:6px 12px;font-size:0.82rem">All Banners ({{banners().length}})</button><button type="button" class="tab-btn" [class.active]="bannerSectionFilter==='BANNER'" (click)="setBannerFilter('BANNER')" style="padding:6px 12px;font-size:0.82rem">Hero Slider (Top)</button><button type="button" class="tab-btn" [class.active]="bannerSectionFilter==='CAMPAIGN_BANNER'" (click)="setBannerFilter('CAMPAIGN_BANNER')" style="padding:6px 12px;font-size:0.82rem">Second Banners (Campaigns)</button></div></div><section class="panel list-panel">@if(loadingBanners()){<div class="loading-state">Loading storefront banners…</div>}@else if(!filteredBanners().length){<div class="empty-state"><span>🖼</span><h3>No banners found in this section</h3><p>Create your hero slider or second campaign banner to showcase featured products and seasonal promotions.</p><div style="display:flex;gap:8px;justify-content:center"><button class="primary" (click)="newBanner('BANNER')">Add Hero Banner</button><button class="secondary" (click)="newBanner('CAMPAIGN_BANNER')">Add Second Banner</button></div></div>}@else{<div class="table-wrap"><table><thead><tr><th style="width:50px">Order</th><th style="width:80px">Visual</th><th>Placement</th><th>Eyebrow Tag</th><th>Banner Headline & Description</th><th>Button & Target Link</th><th>Status</th><th style="text-align:right">Actions</th></tr></thead><tbody>@for(b of filteredBanners();track b.id){<tr><td><span class="badge blue">#{{b.sortOrder||1}}</span></td><td>@if(b.imageUrl && isVideoUrl(b.imageUrl)){<video [src]="b.imageUrl" muted playsinline preload="metadata" [muted]="true" style="width:68px;height:44px;object-fit:cover;border-radius:4px;border:1px solid #cbd5e1;display:block;background:#0f172a"></video><small class="muted" style="font-size:0.7rem">Video</small>}@else if(b.imageUrl){<img [src]="b.imageUrl" [alt]="b.title" style="width:68px;height:44px;object-fit:cover;border-radius:4px;border:1px solid #cbd5e1;display:block">}@else{<span style="display:inline-block;width:68px;height:44px;background:#f1f5f9;border-radius:4px;text-align:center;line-height:44px;color:#94a3b8;font-size:1.2rem">🖼</span>}</td><td>@if((b.type||'BANNER')==='CAMPAIGN_BANNER'){<span class="badge" style="background:#ede9fe;color:#6b21a8;border:1px solid #ddd6fe;font-weight:700">Second Banner</span>}@else{<span class="badge blue">Top Hero</span>}</td><td><span class="badge" style="background:#fff2ec;color:#ef6722;border:1px solid #fed7aa;font-weight:700">{{b.tag || '✦ SPECIAL FEATURE'}}</span></td><td style="max-width:320px"><strong style="display:block;font-size:0.94rem;color:#0f172a">{{b.title}}</strong><small class="muted" style="line-height:1.4;display:block;margin-top:2px">{{b.body}}</small></td><td><strong style="font-size:0.86rem;display:block">{{b.buttonText || 'Explore Catalogue'}}</strong><small class="muted"><code>{{b.linkUrl || '#new-arrivals'}}</code></small></td><td><button type="button" class="status-badge-btn" [attr.data-status]="b.status" (click)="toggleBannerStatus(b)">{{pretty(b.status)}}</button></td><td style="text-align:right"><div style="display:inline-flex;gap:6px"><button type="button" class="sync-row-btn" (click)="editBanner(b)" title="Edit Banner">✏ Edit</button><button type="button" class="more" (click)="deleteBanner(b)" title="Delete Banner" style="color:#dc2626">🗑 Delete</button></div></td></tr>}</tbody></table></div>}</section></ng-template>

<ng-template #reportsView><div class="page-head"><div><p class="eyebrow">OPERATIONAL INSIGHTS & ANALYTICS</p><h1>Reports & Financial Performance</h1><p>Sales summaries, channels, average order values, and inventory valuation.</p></div><div class="head-actions"><button class="primary" (click)="downloadReportCsv()">⇩ Export Report (CSV)</button></div></div><section class="metrics"><article><div><span class="metric-icon green">£</span><small>Gross Catalogue Revenue</small></div><strong>{{(dashboardData()?.revenueMinor||0)/100|currency:'GBP'}}</strong><p class="up">↑ Across Storefront & B2B Estimates</p></article><article><div><span class="metric-icon blue">📦</span><small>Total Orders Placed</small></div><strong>{{dashboardData()?.orders||orders().length}}</strong><p>Storefront online transactions</p></article><article><div><span class="metric-icon gold">▤</span><small>Formal Estimates (Quotes)</small></div><strong>{{quotes().length}}</strong><p>B2B & trade quotations</p></article><article><div><span class="metric-icon coral">⚠️</span><small>Operational Exceptions</small></div><strong>{{(dashboardData()?.lowStock||0)+(dashboardData()?.paymentExceptions||0)}}</strong><p class="warn">Low stock & pending queries</p></article></section><section class="dashboard-grid"><article class="panel"><div class="panel-head"><div><h2>Sales Channels & Fulfilment Summary</h2><p>Storefront direct orders vs custom trade estimates</p></div></div><div class="table-wrap"><table><thead><tr><th>Channel</th><th>Orders / Quotes</th><th>Conversion</th><th>VAT Status</th><th>Gross Total</th></tr></thead><tbody><tr><td><strong>Storefront Online (Shopify)</strong></td><td>{{orders().length}} orders</td><td><span class="badge green">100% Paid</span></td><td>Standard 20% Included</td><td><strong>{{(dashboardData()?.revenueMinor||0)/100|currency:'GBP'}}</strong></td></tr><tr><td><strong>B2B Trade & Project Estimates</strong></td><td>{{quotes().length}} quotes</td><td><span class="badge blue">Active</span></td><td>20% Fixed Trade VAT</td><td><strong>{{quoteValue()/100|currency:'GBP'}}</strong></td></tr></tbody></table></div></article><article class="panel"><div class="panel-head"><div><h2>Category Distribution</h2><p>Top performing heating categories</p></div></div><div class="table-wrap"><table><thead><tr><th>Category</th><th>Est. Demand</th><th>Status</th></tr></thead><tbody><tr><td><strong>Designer Radiators</strong></td><td>46%</td><td><span class="badge green">High Volume</span></td></tr><tr><td><strong>Towel Radiators & Rails</strong></td><td>24%</td><td><span class="badge green">In Stock</span></td></tr><tr><td><strong>Underfloor Heating Kits</strong></td><td>18%</td><td><span class="badge blue">Fast Moving</span></td></tr><tr><td><strong>Plumbing Valves & Accessories</strong></td><td>12%</td><td><span class="badge">Standard</span></td></tr></tbody></table></div></article></section></ng-template>

<ng-template #companiesView><div class="page-head"><div><p class="eyebrow">CATALOGUE MANAGEMENT</p><h1>Brands & Companies</h1><p>Manage product brands, logos, manufacturer specifications, and bulk activate / deactivate products across the storefront.</p></div><div class="head-actions" style="display:flex;gap:8px"><button class="secondary" (click)="loadCompanies()">↻ Refresh</button><button class="primary" (click)="newCompany()">＋ Add Brand / Company</button></div></div><section class="panel list-panel">@if(loadingCompanies()){<div class="loading-state">Loading brands & companies…</div>}@else if(!companyList().length && !brands().length){<div class="empty-state"><span>🏭</span><h3>No brands or companies found</h3><p>Create manufacturer brands to organize heating catalogue and allow 1-click brand activation.</p><button class="primary" (click)="newCompany()">Add Brand / Company</button></div>}@else{<div class="table-wrap"><table><thead><tr><th style="width:70px">Logo</th><th>Brand / Company Name</th><th>Code</th><th>Contact & Website</th><th>Storefront Status</th><th>Products Linked</th><th style="text-align:right">Actions</th></tr></thead><tbody>@for(c of companyList();track c.id||c.code){<tr><td>@if(c.logoUrl){<img [src]="c.logoUrl" [alt]="c.name" style="width:54px;height:36px;object-fit:contain;background:#fff;border-radius:4px;border:1px solid #cbd5e1;padding:2px">}@else{<span style="display:inline-block;width:54px;height:36px;background:#f1f5f9;border-radius:4px;text-align:center;line-height:36px;font-size:1.1rem">🏭</span>}</td><td><strong style="font-size:0.92rem;display:block">{{c.name}}</strong>@if(c.description){<small class="muted" style="max-width:240px;overflow:hidden;text-overflow:ellipsis;display:block">{{c.description}}</small>}</td><td><code>{{c.code}}</code></td><td>@if(c.website){<a [href]="c.website" target="_blank" style="display:block;font-size:0.78rem;color:#0284c7;text-decoration:none">{{c.website}}</a>}@if(c.contactEmail){<small class="muted" style="display:block">✉ {{c.contactEmail}}</small>}@if(c.contactPhone){<small class="muted" style="display:block">☎ {{c.contactPhone}}</small>}</td><td><button type="button" class="status-badge-btn" [attr.data-status]="c.status" (click)="toggleCompanyStatus(c)" [title]="'Click to toggle status (currently '+c.status+')'">{{c.status}}</button></td><td><div style="display:flex;gap:4px"><button type="button" class="sync-row-btn" style="font-size:0.68rem;padding:4px 8px" (click)="toggleBrandProductsStatus(c.name, true)" title="Publish all products of this brand">✓ Bulk Activate</button><button type="button" class="delete-btn" style="font-size:0.68rem;padding:4px 8px" (click)="toggleBrandProductsStatus(c.name, false)" title="Unpublish all products of this brand">⛔ Bulk Deactivate</button></div></td><td style="text-align:right"><div style="display:inline-flex;gap:4px"><button type="button" class="sync-row-btn" (click)="editCompany(c)">✏ Edit</button><button type="button" class="delete-btn" (click)="deleteCompany(c)">🗑 Delete</button></div></td></tr>}</tbody></table></div>}</section></ng-template>

<ng-template #auditView><div class="page-head"><div><p class="eyebrow">GOVERNANCE</p><h1>Audit log</h1><p>Immutable history of sensitive administrative activity.</p></div><button class="secondary" (click)="refreshAudit()">↻ Refresh</button></div><section class="panel audit-table-panel">@if(loading()){<div class="loading-state">Loading audit activity…</div>}@else if(!audits().length){<div class="empty-state"><span>◎</span><h3>No audit activity yet</h3><p>Login, logout, product and inventory activity will appear here.</p></div>}@else{<div class="table-wrap"><table class="audit-table"><thead><tr><th>Date & time</th><th>Actor</th><th>Action</th><th>Entity</th><th>Details</th><th>IP address</th></tr></thead><tbody>@for(a of audits();track a.id){<tr><td><time>{{a.createdAt|date:'medium'}}</time></td><td><div class="audit-actor"><span>{{(a.actor||'S').charAt(0).toUpperCase()}}</span><strong>{{a.actor||'system'}}</strong></div></td><td><span class="audit-action" [attr.data-action]="a.action">{{pretty(a.action)}}</span></td><td><strong>{{pretty(a.entityType)}}</strong><small>{{auditEntityName(a)}}</small></td><td class="audit-detail">{{a.detail||'—'}}</td><td><code>{{a.ipAddress||'—'}}</code></td></tr>}</tbody></table></div><div class="pagination-bar"><p>Showing <strong>{{auditRangeStart()}}–{{auditRangeEnd()}}</strong> of <strong>{{auditTotalElements()}}</strong> audit records</p><nav class="pagination-controls" aria-label="Audit log pagination"><button (click)="previousAuditPage()" [disabled]="auditPage()===0||loading()" aria-label="Previous page">←</button>@for(page of auditPages();track page){<button (click)="goToAuditPage(page)" [class.active]="auditPage()===page" [disabled]="loading()" [attr.aria-current]="auditPage()===page?'page':null">{{page+1}}</button>}<button (click)="nextAuditPage()" [disabled]="auditPage()>=auditTotalPages()-1||loading()" aria-label="Next page">→</button></nav></div>}</section></ng-template>


<ng-template #navigationView>
  <div class="page-head">
    <div>
      <p class="eyebrow">STOREFRONT NAVIGATION · DYNAMIC MENUS & FILTERS</p>
      <h1>Navigation & Dynamic Filters</h1>
      <p>Configure storefront header menus, mega-menu dropdown columns/items, and per-menu dynamic product filter cards.</p>
    </div>
    <div class="head-actions" style="display:flex;gap:8px">
      <button class="secondary" type="button" (click)="loadNavigationMenus()">↻ Refresh</button>
      <button class="secondary" type="button" (click)="resetNavMenuDefaults()">↺ Reset to Defaults</button>
      <button class="primary" type="button" (click)="newNavMenu()">＋ Add Navigation Menu</button>
    </div>
  </div>

  <section class="panel list-panel">
    @if(loadingNavMenus()){
      <div class="loading-state">Loading storefront navigation menus…</div>
    }@else if(!navMenus().length){
      <div class="empty-state">
        <span>🧭</span>
        <h3>No navigation menus configured</h3>
        <p>Set up your primary navigation departments and custom filter options for each category.</p>
        <button class="primary" (click)="resetNavMenuDefaults()">Load Default British Heating Menus</button>
      </div>
    }@else{
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th style="width:50px">Order</th>
              <th>Menu Department</th>
              <th>Mapped Category</th>
              <th>Submenu Columns</th>
              <th>Enabled Dynamic Filters</th>
              <th>Status</th>
              <th style="text-align:right">Actions</th>
            </tr>
          </thead>
          <tbody>
            @for(m of navMenus();track m.id||m.menuId){
              <tr>
                <td style="width:75px">
                  <div style="display:inline-flex;align-items:center;gap:4px">
                    <span class="badge blue" style="font-weight:700">#{{m.sortOrder||1}}</span>
                    <div style="display:flex;flex-direction:column;gap:1px">
                      <button type="button" class="sort-order-btn" (click)="moveNavMenuUp(m)" [disabled]="isFirstNavMenu(m)" title="Move up in priority">▲</button>
                      <button type="button" class="sort-order-btn" (click)="moveNavMenuDown(m)" [disabled]="isLastNavMenu(m)" title="Move down in priority">▼</button>
                    </div>
                  </div>
                </td>
                <td>
                  <div style="display:flex;align-items:center;gap:10px">
                    @if(m.imageUrl){
                      <img [src]="m.imageUrl" [alt]="m.title" (error)="onImgError($event)" style="width:42px;height:42px;object-fit:cover;border-radius:6px;border:1px solid #cbd5e1;flex-shrink:0">
                    }@else{
                      <span style="font-size:1.3rem">{{m.icon||"📁"}}</span>
                    }
                    <div>
                      <strong style="font-size:0.95rem;display:block;color:#0f172a">{{m.title}}</strong>
                      @if(m.badge){<span class="badge" style="background:#fee2e2;color:#b91c1c;font-weight:700;font-size:0.7rem;margin-top:2px">{{m.badge}}</span>}
                    </div>
                  </div>
                </td>
                <td><code style="font-weight:600;color:#0284c7">{{m.category}}</code></td>
                <td>
                  <span class="badge" style="background:#f1f5f9;color:#334155;border:1px solid #cbd5e1">
                    {{m.columns?.length || 0}} Columns ({{countMenuLinks(m)}} links)
                  </span>
                </td>
                <td style="max-width:320px">
                  <div style="display:flex;flex-wrap:wrap;gap:4px">
                    @if(m.filterOptions?.showPriceFilter){<span class="badge green" style="font-size:0.7rem">Price</span>}
                    @if(m.filterOptions?.showAvailabilityFilter){<span class="badge green" style="font-size:0.7rem">In Stock</span>}
                    @if(m.filterOptions?.showBrandFilter){<span class="badge green" style="font-size:0.7rem">Brand</span>}
                    @if(m.filterOptions?.showColourFilter){<span class="badge green" style="font-size:0.7rem">Colours</span>}
                    @if(m.filterOptions?.showBtuFilter){<span class="badge" style="background:#fef3c7;color:#92400e;border:1px solid #fde68a;font-size:0.7rem">BTU</span>}
                    @if(m.filterOptions?.showPanelTypeFilter){<span class="badge" style="background:#ede9fe;color:#6b21a8;border:1px solid #ddd6fe;font-size:0.7rem">Panel Types</span>}
                    @if(m.filterOptions?.showHeightFilter){<span class="badge" style="background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd;font-size:0.7rem">Height</span>}
                    @if(m.filterOptions?.showFuelTypeFilter){<span class="badge" style="background:#ffedd5;color:#c2410c;border:1px solid #fed7aa;font-size:0.7rem">Fuel Type</span>}
                    @if(m.filterOptions?.subcategories?.length){
                      <span class="badge" style="background:#f8fafc;color:#475569;border:1px solid #e2e8f0;font-size:0.7rem">+{{m.filterOptions.subcategories.length}} Subcategories</span>
                    }
                  </div>
                </td>
                <td>
                  <button type="button" class="status-badge-btn" [attr.data-status]="m.status" (click)="toggleNavMenuStatus(m)">
                    {{pretty(m.status)}}
                  </button>
                </td>
                <td style="text-align:right">
                  <div style="display:inline-flex;gap:6px">
                    <button type="button" class="sync-row-btn" (click)="editNavMenu(m)" title="Configure Menu & Filters">✏ Edit Menu & Filters</button>
                    <button type="button" class="more" (click)="deleteNavMenu(m)" title="Delete Menu" style="color:#dc2626">🗑 Delete</button>
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  </section>
</ng-template>

@if(modal() && modal()!.type!=='purchaseOrder' && modal()!.type!=='purchaseOrderDetails' && modal()!.type!=='companySettings' && modal()!.type!=='shippingSettings'){<div class="modal-backdrop"><section class="modal" [class.document-edit-modal]="modal()!.type==='quote'" [class.product-modal]="modal()!.type==='product'" [class.product-studio-modal]="modal()!.type==='product'" [class.product-detail-modal]="modal()!.type==='product'||modal()!.type==='productDetails'||modal()!.type==='mediaManager'||modal()!.type==='bulkProducts'||modal()!.type==='inquiryDetails'||modal()!.type==='quote'||modal()!.type==='navMenu'" (click)="$event.stopPropagation()"><header><div><p class="eyebrow">{{modal()!.kicker}}</p><h2>{{modal()!.title}}</h2></div><button (click)="closeModal()">×</button></header>
 @if(modal()!.type==='productDetails'){<div class="product-detail-layout"><div class="product-detail-image">@if(productDraft.imageUrl){<img [src]="productDraft.imageUrl" [alt]="productDraft.name" referrerpolicy="no-referrer">}@else{<span>{{productDraft.name.charAt(0)}}</span>}</div><div class="product-detail-info"><div class="detail-heading"><div><small>{{productDraft.brand||'Unbranded'}}</small><h3>{{productDraft.name}}</h3></div><span class="status" [attr.data-status]="productDraft.status">{{pretty(productDraft.status)}}</span></div><dl class="detail-grid"><div><dt>SKU</dt><dd>{{productDraft.sku}}</dd></div><div><dt>Category</dt><dd>{{productDraft.category||'—'}}</dd></div><div><dt>Price</dt><dd>{{productDraft.priceMinor/100|currency:'GBP'}}</dd></div><div><dt>Discount / Price drop</dt><dd>Save {{productDraft.discountPercent!=null?productDraft.discountPercent:20}}% OFF</dd></div><div><dt>Stock</dt><dd>{{productDraft.stock}} units</dd></div><div><dt>Height (mm)</dt><dd>{{productHeightSummary(productDraft)}}</dd></div><div><dt>Width (mm)</dt><dd>{{productWidthSummary(productDraft)}}</dd></div><div><dt>Tax class</dt><dd>{{pretty(productDraft.taxClass)}}</dd></div><div><dt>Shipping</dt><dd>{{pretty(productDraft.shippingClass)}}</dd></div></dl>@if(productDraft.description){<div class="detail-description"><h4>Description</h4><p>{{productDraft.description}}</p></div>}@if(productDraft.variants && productDraft.variants.length){<div class="detail-description"><h4>Variants & Sizing ({{productDraft.variants.length}})</h4><div class="table-wrap" style="max-height:180px;overflow-y:auto"><table><thead><tr><th>SKU</th><th>Height</th><th>Width</th><th>Colour</th><th>Price</th><th>Discount</th><th>Stock</th></tr></thead><tbody>@for(v of productDraft.variants;track v.variantSku||v.ean){<tr><td><code>{{v.variantSku}}</code></td><td><strong>{{v.heightMm?v.heightMm+' mm':'—'}}</strong></td><td>{{v.widthMm?v.widthMm+' mm':'—'}}</td><td>{{v.colour||'Standard'}}</td><td>{{v.priceMinor/100|currency:'GBP'}}</td><td>{{v.discountPercent?v.discountPercent+'% OFF':'0%'}}</td><td>{{v.stock}}</td></tr>}</tbody></table></div></div>}<div class="detail-actions"><button type="button" class="secondary" (click)="openStock(productDraft.id)">↕ Adjust stock</button><button class="secondary sync-row-btn" [disabled]="syncingProductId()===productDraft.id" (click)="syncSingleProduct(productDraft)"><span [class.spin]="syncingProductId()===productDraft.id">⚡</span> Sync to Storefront</button><button class="primary" (click)="editProduct(productDraft)">Edit product</button><button type="button" class="danger-btn" (click)="deleteProduct(productDraft)">🗑 Delete product</button></div></div></div>}
 @if(modal()!.type==='product'){
<div class="ps-shell" [class.ps-no-preview]="!psPreviewOpen()">
  <div class="ps-toolbar">
    <div class="ps-toolbar-left">
      <label class="ps-status" id="ps-f-status">Status
        <select [(ngModel)]="productDraft.status">
          <option value="PUBLISHED">Published (visible on storefront)</option>
          <option value="DRAFT">Draft (admin only)</option>
        </select>
      </label>
      <div class="ps-checklist" aria-label="Page completeness">
        @for(item of psCompleteness();track item.label){
          <button type="button" class="ps-check" [class.done]="item.done" (click)="psGoTo(item.area,item.tab)" [title]="item.done?item.label+' added':'Add '+item.label.toLowerCase()">{{item.done?'✓':'○'}} {{item.label}}</button>
        }
      </div>
    </div>
    <div class="ps-toolbar-right">
      <button type="button" class="secondary" (click)="psPreviewOpen.set(!psPreviewOpen())">{{psPreviewOpen()?'Hide preview':'Show preview'}}</button>
      <button type="button" class="secondary" (click)="closeModal()">Cancel</button>
      <button type="button" class="primary" (click)="saveProduct()" [disabled]="saving()||uploadingImage()">{{saving()?'Saving & syncing…':'Save & sync to storefront'}}</button>
    </div>
  </div>

  <div class="ps-body">
    <!-- ================= EDITOR (same order as the product page) ================= -->
    <div class="ps-editor">
      <p class="ps-intro">Sections follow the product page from top to bottom. <span class="ps-where">📍</span> tells you where each value appears. Click any part of the preview to jump to its field.</p>

      <!-- 1. GALLERY -->
      <section class="ps-card" id="ps-f-gallery" (focusin)="psFocus('gallery')" [class.ps-on]="psActive()==='gallery'">
        <header class="ps-card-head"><h3><span class="ps-num">1</span>Image gallery</h3><span class="ps-where">📍 Left column: main photo and thumbnails</span></header>
        <div class="ps-main-image">
          <div class="ps-thumb-lg">@if(productDraft.imageUrl){<img [src]="productDraft.imageUrl" alt="" referrerpolicy="no-referrer">}@else{<span>No image</span>}</div>
          <div class="ps-grow">
            <strong class="ps-label">Main image</strong><small class="ps-hint">First photo customers see, also used in category listings and the basket.</small>
            <div class="ps-row">
              <label class="ps-upload" [class.uploading]="uploadingImage()"><input type="file" accept="image/jpeg,image/png,image/gif,image/webp" (change)="uploadProductImage($event)" [disabled]="uploadingImage()"><span>{{uploadingImage()?'Uploading…':'Upload image'}}</span></label>
              <button type="button" class="secondary" (click)="openMediaPicker('product')">Pick from media library</button>
            </div>
            <input type="url" [(ngModel)]="productDraft.imageUrl" placeholder="…or paste an image URL">
          </div>
        </div>
        <div class="ps-subhead"><strong class="ps-label">More photos</strong><small class="ps-hint">Shown as thumbnails after the main image, in this order. Variant photos are added automatically for the selected size.</small></div>
        <div class="ps-gallery-grid">
          @for(url of productTechnicalData.gallery;track $index;let i=$index){
            <figure class="ps-gallery-item"><img [src]="url" alt="" referrerpolicy="no-referrer">
              <figcaption><button type="button" (click)="moveItem(productTechnicalData.gallery,i,-1)" [disabled]="i===0" title="Move left">←</button><span>{{i+2}}</span><button type="button" (click)="moveItem(productTechnicalData.gallery,i,1)" [disabled]="i===productTechnicalData.gallery.length-1" title="Move right">→</button><button type="button" class="ps-x" (click)="productTechnicalData.gallery.splice(i,1)" title="Remove">✕</button></figcaption>
            </figure>
          }
          <label class="ps-gallery-add" [class.uploading]="uploadingImage()"><input type="file" multiple accept="image/jpeg,image/png,image/gif,image/webp" (change)="uploadGalleryImage($event)" [disabled]="uploadingImage()"><span>＋</span><small>Upload photos</small></label>
          <button type="button" class="ps-gallery-add" (click)="openMediaPicker('productGallery')"><span>🖼</span><small>From library</small></button>
        </div>
        <div class="ps-row"><input [(ngModel)]="psGalleryUrl" placeholder="Paste an image URL" (keydown.enter)="$event.preventDefault();psAddGalleryUrl()"><button type="button" class="secondary" (click)="psAddGalleryUrl()" [disabled]="!psGalleryUrl.trim()">Add URL</button></div>
        @if(productTechnicalData.autoGallery!==undefined){
          <label class="ps-toggle"><input type="checkbox" [(ngModel)]="productTechnicalData.autoGallery"><span>Also show the automatic range photos</span></label>
          <small class="ps-hint">This older product currently gets extra photos that the storefront picks from the product name. Untick to show only the photos listed above.</small>
        }
      </section>

      <!-- 2. TITLE & IDENTITY -->
      <section class="ps-card" id="ps-f-name" (focusin)="psFocus('name')" [class.ps-on]="psActive()==='name'||psActive()==='brand'||psActive()==='category'">
        <header class="ps-card-head"><h3><span class="ps-num">2</span>Title, brand &amp; category</h3><span class="ps-where">📍 Top of the right column</span></header>
        <div class="ps-grid-2">
          <label id="ps-f-brand" (focusin)="psFocus('brand')">Brand<span class="ps-where">📍 Small label above the title</span>
            <input [(ngModel)]="productDraft.brand" list="productBrandOptions" placeholder="Select or type a brand" autocomplete="off">
            <datalist id="productBrandOptions">@for(b of productBrandOptions();track b){<option [value]="b"></option>}</datalist>
          </label>
          <label id="ps-f-category" (focusin)="psFocus('category')">Category{{productDraft.status==='PUBLISHED'?' *':''}}<span class="ps-where">📍 Breadcrumb and category menus</span>
            <select [ngModel]="newCategoryMode?'__new__':(productDraft.category||'')" (ngModelChange)="onProductCategorySelect($event)">
              <option value="">— Select category —</option>@for(c of productCategoryOptions();track c){<option [value]="c">{{c}}</option>}<option value="__new__">＋ Add new category…</option>
            </select>
            @if(newCategoryMode){<input [(ngModel)]="productDraft.category" placeholder="Type the new category name" autocomplete="off">}
          </label>
          <label class="ps-span-2" (focusin)="psFocus('name')">Product name *<span class="ps-where">📍 Page title (H1), breadcrumb and browser tab</span>
            <input [(ngModel)]="productDraft.name" required placeholder="e.g. Compact 4 DF Double Convector Radiator 600mm">
          </label>
          <label id="ps-f-sku" (focusin)="psFocus('sku')">Base SKU *<span class="ps-where">📍 "Product Code" when the product has no variants</span>
            <input [(ngModel)]="productDraft.sku" required placeholder="e.g. C4-DF-600">
          </label>
        </div>
      </section>

      <!-- 3. PRICE -->
      <section class="ps-card" id="ps-f-price" (focusin)="psFocus('price')" [class.ps-on]="psActive()==='price'||psActive()==='guide'">
        <header class="ps-card-head"><h3><span class="ps-num">3</span>Price &amp; discount</h3><span class="ps-where">📍 Price panel under the title</span></header>
        <div class="ps-grid-3">
          <label>Price inc. VAT (£) *<input type="number" min="0" step=".01" [(ngModel)]="productPrice" placeholder="0.00"><small class="ps-hint">Used when the product has no variants, or a variant has no price.</small></label>
          <label>Discount (% off)<input type="number" min="0" max="90" [(ngModel)]="productDraft.discountPercent" placeholder="0"><small class="ps-hint">Shows the "Save x%" badges and the Was / RRP price. A variant's own discount overrides this.</small></label>
          <div class="ps-price-calc">
            <span>Customers see</span>
            <strong>{{psPrice()|currency:'GBP'}}</strong>
            <small>{{(psPrice()/1.2)|currency:'GBP'}} ex. VAT</small>
            @if(psWas()>psPrice()){<small>Was {{psWas()|currency:'GBP'}} · You save {{(psWas()-psPrice())|currency:'GBP'}}</small>}
          </div>
        </div>
        <div class="ps-inline-field" id="ps-f-guide" (focusin)="psFocus('guide')">
          <label class="ps-grow">Buying guide / sizing guide<span class="ps-where">📍 Link under the price</span>
            <select [(ngModel)]="productDraft.staticContentId" (change)="onStaticGuideSelected()">
              <option [ngValue]="null">— None —</option>@for(c of contents();track c.id){<option [ngValue]="c.id">{{c.title}} (/{{c.slug}})</option>}
            </select>
          </label>
          <label class="ps-toggle"><input type="checkbox" [(ngModel)]="productTechnicalData.display['buyingGuide']"><span>Show on storefront</span></label>
        </div>
      </section>

      <!-- 4. VARIANTS -->
      <section class="ps-card" id="ps-f-variants" (focusin)="psFocus('variants')" [class.ps-on]="psActive()==='variants'||psActive()==='pipe'">
        <header class="ps-card-head">
          <h3><span class="ps-num">4</span>Configure your product (sizes &amp; options)</h3>
          <button type="button" class="primary ps-small" (click)="addVariant();psSelectVariant(productDraft.variants.length-1)">＋ Add variant</button>
        </header>
        <p class="ps-hint ps-block">📍 The <b>Height</b> and <b>Width</b> buttons are built from these rows. The row a customer picks sets the product code, EAN, price, BTU/Watts, stock, colour and photos. Click <b>Preview</b> on a row to see it on the right.</p>
        @for(v of productDraft.variants;track $index;let vIdx=$index){
          <div class="ps-variant" [class.selected]="psVariantIndex()===vIdx" (focusin)="psSelectVariant(vIdx)">
            <div class="ps-variant-head">
              <span class="ps-variant-no">#{{vIdx+1}}</span>
              <strong>{{v.variantSku||'New variant'}}</strong>
              @if(v.heightMm||v.widthMm){<span class="ps-pill">{{v.heightMm||'?'}} × {{v.widthMm||'?'}} mm</span>}
              @if(v.priceMinor){<span class="ps-pill">{{(v.priceMinor/100)|currency:'GBP'}}</span>}
              <span class="ps-pill" [class.ps-pill-red]="!v.unlimitedStock&&!(v.stock>0)">{{v.unlimitedStock?'Unlimited':(v.stock>0?v.stock+' in stock':'Out of stock')}}</span>
              <span class="ps-grow"></span>
              <button type="button" class="secondary ps-small" (click)="psSelectVariant(vIdx)" [disabled]="psVariantIndex()===vIdx">{{psVariantIndex()===vIdx?'Previewing':'Preview'}}</button>
              <button type="button" class="delete-btn ps-small" (click)="removeVariant(vIdx);psSelectVariant(0)">Remove</button>
            </div>
            <div class="ps-variant-grid">
              <label>Variant SKU *<span class="ps-where">📍 Product Code</span><input [(ngModel)]="v.variantSku" required placeholder="e.g. C4-DF-600-800"></label>
              <label>EAN / barcode<span class="ps-where">📍 Next to Product Code</span><input [(ngModel)]="v.ean" inputmode="numeric" placeholder="Optional, 13 digits"></label>
              <label>Height (mm)<span class="ps-where">📍 Height buttons</span><input type="number" [(ngModel)]="v.heightMm" placeholder="600"></label>
              <label>Width (mm)<span class="ps-where">📍 Width buttons</span><input type="number" [(ngModel)]="v.widthMm" placeholder="1000"></label>
              <label>Depth (mm)<span class="ps-where">📍 Specifications tab</span><input type="number" [(ngModel)]="v.depthMm" placeholder="102"></label>
              <label>Panel type<span class="ps-where">📍 Specifications tab</span><input [(ngModel)]="v.panel" placeholder="Type 22 (Double Convector)"></label>
              <label>Watts<span class="ps-where">📍 Quick specs strip</span><input type="number" [(ngModel)]="v.watts" placeholder="1250"></label>
              <label>BTU<span class="ps-where">📍 Quick specs strip</span><input type="number" [(ngModel)]="v.btu" placeholder="4265"></label>
              <label>Colour / finish<span class="ps-where">📍 Configure box</span><input [(ngModel)]="v.colour" placeholder="e.g. Gloss White"></label>
              <label>Price inc. VAT (£) *<span class="ps-where">📍 Price panel</span><input type="number" step=".01" [ngModel]="v.priceMinor/100" (ngModelChange)="v.priceMinor=toMinor($event)" placeholder="0.00"></label>
              <label>Discount (% off)<span class="ps-where">📍 Save badge</span><input type="number" min="0" max="90" [(ngModel)]="v.discountPercent" placeholder="0"></label>
              <label>Warranty (years)<span class="ps-where">📍 Guarantee badge</span><input type="number" [(ngModel)]="v.warrantyYears" placeholder="10"></label>
              <div class="ps-field">Stock<span class="ps-where">📍 Stock line, basket button</span>
                <div class="ps-row"><input type="number" min="0" [(ngModel)]="v.stock" (input)="onVariantStockChange()" [disabled]="!!v.unlimitedStock" placeholder="0"><label class="ps-toggle"><input type="checkbox" [(ngModel)]="v.unlimitedStock" (change)="onVariantStockChange()"><span>Unlimited</span></label></div>
              </div>
              <label>Availability<span class="ps-where">📍 Stock line</span>
                <select [(ngModel)]="v.availability">
                  <option value="IN_STOCK">In stock (ready to dispatch)</option>
                  <option value="LEAD TIME">Lead time (standard)</option>
                  <option value="AVAILABLE_TO_ORDER">Available to order</option>
                  <option value="MADE_TO_ORDER">Made to order</option>
                  <option value="BACKORDER">Back order</option>
                  @if(v.availability&&!psAvailabilityCodes.includes(v.availability)){<option [value]="v.availability">{{v.availability}} (imported value)</option>}
                </select>
              </label>
              <label>Lead time<span class="ps-where">📍 Stock line</span><input [(ngModel)]="v.leadTime" placeholder="e.g. 2-3 working days"></label>
              <label>Shipping weight (kg)<span class="ps-where">🔒 Admin only (delivery charges)</span><input type="number" min="0" step="0.001" [(ngModel)]="v.shippingWeightKg" placeholder="Use product weight"></label>
            </div>
            <div class="ps-variant-images">
              @if(v.imageUrl){<img [src]="v.imageUrl" alt="" referrerpolicy="no-referrer">}
              <label class="ps-grow">Variant photo<span class="ps-where">📍 Main photo when this size is picked</span><input [(ngModel)]="v.imageUrl" placeholder="/api/product-images/… or https://…"></label>
              <label class="ps-grow">Extra variant photos (comma-separated)<span class="ps-where">📍 Thumbnails for this size</span><input [(ngModel)]="v.imageUrlsJson" placeholder="https://…, https://…"></label>
              <button type="button" class="secondary ps-small" (click)="openMediaPicker('variant', v)">Pick media</button>
            </div>
          </div>
        }@empty{
          <div class="ps-empty">No variants yet. Without variants the page shows the base SKU, main price and stock, and no size buttons. <button type="button" class="primary ps-small" (click)="addVariant()">＋ Add first variant</button></div>
        }
        <div class="ps-subcard" id="ps-f-pipe" (focusin)="psFocus('pipe')">
          <strong class="ps-label">Pipe centres</strong><span class="ps-where">📍 Quick specs strip and Specifications tab</span>
          <div class="ps-row">
            <select [(ngModel)]="productTechnicalData.pipeCentres.mode">
              <option value="offset">Width minus a fixed amount</option>
              <option value="fixed">Same text for every size</option>
              <option value="hidden">Don't show</option>
            </select>
            @if(productTechnicalData.pipeCentres.mode==='offset'){<label class="ps-inline">Width minus <input type="number" min="0" [(ngModel)]="productTechnicalData.pipeCentres.offsetMm" style="width:80px"> mm</label>}
            @if(productTechnicalData.pipeCentres.mode==='fixed'){<input [(ngModel)]="productTechnicalData.pipeCentres.text" placeholder="e.g. 910 mm">}
          </div>
          @if(psPipeCentres()){<small class="ps-hint">For the previewed size: {{psPipeCentres()}}</small>}
        </div>
        <div class="ps-toggle-row">
          <label class="ps-toggle"><input type="checkbox" [(ngModel)]="productTechnicalData.display['ean']"><span>Show EAN</span></label>
          <label class="ps-toggle"><input type="checkbox" [(ngModel)]="productTechnicalData.display['colour']"><span>Show colour / finish</span></label>
          <label class="ps-toggle"><input type="checkbox" [(ngModel)]="productTechnicalData.display['outputRows']"><span>Show BTU / Watts</span></label>
        </div>
      </section>

      <!-- 5. TRUST BADGES -->
      <section class="ps-card" id="ps-f-badges" (focusin)="psFocus('badges')" [class.ps-on]="psActive()==='badges'">
        <header class="ps-card-head"><h3><span class="ps-num">5</span>Trust badges</h3><label class="ps-toggle"><input type="checkbox" [(ngModel)]="productTechnicalData.display['badges']"><span>Show on storefront</span></label></header>
        <p class="ps-hint ps-block">📍 Row of round icons above Add to Basket (up to 4). Type <code>{{'{'}}warranty{{'}'}}</code> to insert the selected variant's warranty years.</p>
        @for(b of productTechnicalData.badges;track $index;let i=$index){
          <div class="ps-badge-row">
            <select [(ngModel)]="b.icon">@for(ic of psBadgeIcons;track ic.id){<option [value]="ic.id">{{ic.label}}</option>}</select>
            <input [(ngModel)]="b.text" placeholder="Badge text" maxlength="60">
            <button type="button" class="secondary ps-small" (click)="moveItem(productTechnicalData.badges,i,-1)" [disabled]="i===0">↑</button>
            <button type="button" class="secondary ps-small" (click)="moveItem(productTechnicalData.badges,i,1)" [disabled]="i===productTechnicalData.badges.length-1">↓</button>
            <button type="button" class="delete-btn ps-small" (click)="productTechnicalData.badges.splice(i,1)">✕</button>
          </div>
        }
        @if(!psWarranty()&&productTechnicalData.badges.some(x=>(x.text||'').includes('{warranty}'))){<small class="ps-hint ps-warn">A badge uses the warranty, but the previewed variant has no warranty years, so that badge is hidden. Set Warranty (years) on the variant.</small>}
        @if(productTechnicalData.badges.length<4){<button type="button" class="secondary ps-small" (click)="productTechnicalData.badges.push({icon:'check',text:''})">＋ Add badge</button>}
      </section>

      <!-- 6. STOCK & DELIVERY -->
      <section class="ps-card" id="ps-f-stock" (focusin)="psFocus('stock')" [class.ps-on]="psActive()==='stock'">
        <header class="ps-card-head"><h3><span class="ps-num">6</span>Stock &amp; dispatch</h3><span class="ps-where">📍 Stock line under Add to Basket</span></header>
        <div class="ps-grid-3">
          <div class="ps-field">Stock
            <div class="ps-row"><input type="number" min="0" [(ngModel)]="productDraft.stock" [disabled]="(productDraft.variants.length>0)||!!productDraft.unlimitedStock" placeholder="0"><label class="ps-toggle"><input type="checkbox" [(ngModel)]="productDraft.unlimitedStock"><span>Unlimited</span></label></div>
            @if(productDraft.variants.length){<small class="ps-hint">Total of {{productDraft.variants.length}} variant(s), set per variant above.</small>}
          </div>
          <label>Availability<small class="ps-hint">Used when a variant has none.</small>
            <select [(ngModel)]="productDraft.availability">
              <option value="IN_STOCK">In stock (ready to dispatch)</option>
              <option value="AVAILABLE_TO_ORDER">Available to order</option>
              <option value="MADE_TO_ORDER">Made to order</option>
              <option value="BACKORDER">Back order</option>
              @if(productDraft.availability&&!psAvailabilityCodes.includes(productDraft.availability)){<option [value]="productDraft.availability">{{productDraft.availability}} (imported value)</option>}
            </select>
          </label>
          <label>Lead time<small class="ps-hint">Used when a variant has none.</small><input [(ngModel)]="productDraft.leadTime" placeholder="e.g. 2-3 working days"></label>
          <label>Default shipping weight (kg)<span class="ps-where">🔒 Admin only</span><input type="number" min="0" step="0.001" [(ngModel)]="productDraft.shippingWeightKg"></label>
        </div>
        <div class="ps-toggle-row">
          <label class="ps-toggle"><input type="checkbox" [(ngModel)]="productTechnicalData.display['availability']"><span>Show availability</span></label>
          <label class="ps-toggle"><input type="checkbox" [(ngModel)]="productTechnicalData.display['leadTime']"><span>Show lead time</span></label>
        </div>
      </section>

      <!-- 7. VALVE OFFER -->
      <section class="ps-card" id="ps-f-bundle" (focusin)="psFocus('bundle')" [class.ps-on]="psActive()==='bundle'">
        <header class="ps-card-head"><h3><span class="ps-num">7</span>Matching valves offer</h3><label class="ps-toggle"><input type="checkbox" [(ngModel)]="productTechnicalData.display['valveBundle']"><span>Show on storefront</span></label></header>
        <p class="ps-hint ps-block">📍 Box under the configurator: "Pair with Matching Chrome Angled TRV Valves". The wording and price of this box are the same on every product. Turn it off for products that don't take radiator valves.</p>
      </section>

      <!-- 8. TABS -->
      <section class="ps-card" id="ps-f-tabs" [class.ps-on]="psActive().startsWith('tab')">
        <header class="ps-card-head"><h3><span class="ps-num">8</span>Product information tabs</h3><span class="ps-where">📍 Tabs under the product</span></header>
        <div class="ps-tabbar" role="tablist">
          @for(t of psTabs;track t.id){<button type="button" role="tab" [class.active]="psTab()===t.id" (click)="psTab.set(t.id)">{{t.label}}</button>}
        </div>

        @if(psTab()==='overview'){
          <div class="ps-tab-panel">
            <label id="ps-f-description" (focusin)="psFocus('description')">Description<span class="ps-where">📍 First paragraph of the Overview tab</span><textarea rows="4" [(ngModel)]="productDraft.description"></textarea></label>
            <label id="ps-f-overview" (focusin)="psFocus('overview')">More detail (optional)<span class="ps-where">📍 Second paragraph of the Overview tab</span><textarea rows="3" [(ngModel)]="productTechnicalData.overview" placeholder="Use, benefits and anything specific to this product"></textarea></label>
            <div class="ps-list-block" id="ps-f-included" (focusin)="psFocus('included')">
              <div class="ps-list-head"><strong class="ps-label">Included in the box</strong><span class="ps-where">📍 Overview tab checklist</span><button type="button" class="secondary ps-small" (click)="productTechnicalData.includedItems.push('')">＋ Add item</button></div>
              @for(item of productTechnicalData.includedItems;track $index;let i=$index){<div class="ps-row"><input [(ngModel)]="productTechnicalData.includedItems[i]" placeholder="e.g. Wall brackets"><button type="button" class="delete-btn ps-small" (click)="productTechnicalData.includedItems.splice(i,1)">✕</button></div>}
            </div>
            <div class="ps-list-block" id="ps-f-features" (focusin)="psFocus('features')">
              <div class="ps-list-head"><strong class="ps-label">Key features</strong><span class="ps-where">📍 Feature cards on the right of the Overview tab</span><button type="button" class="secondary ps-small" (click)="productTechnicalData.features.push({title:'',description:''})">＋ Add feature</button></div>
              @for(f of productTechnicalData.features;track $index;let i=$index){<div class="ps-row"><input [(ngModel)]="f.title" placeholder="Title" style="flex:0 0 32%"><input [(ngModel)]="f.description" placeholder="Description"><button type="button" class="secondary ps-small" (click)="moveItem(productTechnicalData.features,i,-1)" [disabled]="i===0">↑</button><button type="button" class="delete-btn ps-small" (click)="productTechnicalData.features.splice(i,1)">✕</button></div>}
            </div>
            <div class="ps-list-block" id="ps-f-documents" (focusin)="psFocus('documents')">
              <div class="ps-list-head"><strong class="ps-label">Downloads (PDF)</strong><span class="ps-where">📍 Downloads list in the Overview tab</span><label class="ps-toggle"><input type="checkbox" [(ngModel)]="productTechnicalData.display['documents']"><span>Show</span></label><button type="button" class="secondary ps-small" (click)="addDocToProduct()">＋ Add document</button></div>
              @for(doc of productDocuments;track $index;let dIdx=$index){<div class="ps-row"><input [(ngModel)]="doc.title" placeholder="Title, e.g. Installation guide" style="flex:0 0 32%"><input [(ngModel)]="doc.url" placeholder="PDF URL"><label class="secondary ps-small ps-upload-inline"><input type="file" accept=".pdf,application/pdf" (change)="uploadDocFile($event, doc)" [disabled]="uploadingDoc()"><span>{{uploadingDoc()?'Uploading…':'Upload PDF'}}</span></label><button type="button" class="delete-btn ps-small" (click)="removeDocFromProduct(dIdx)">✕</button></div>}
            </div>
          </div>
        }

        @if(psTab()==='specs'){
          <div class="ps-tab-panel">
            <div class="ps-grid-2">
              <label>Start from a template<select [(ngModel)]="productTechnicalData.template" (change)="applyTechnicalTemplate()">@for(template of technicalTemplates();track template.id){<option [value]="template.id">{{template.name}}</option>}<option value="custom">Custom / keep current rows</option></select><small class="ps-hint">Fills in spec rows, badges, pipe centres and section switches. You can then edit anything for this product.</small></label>
              <label>Section heading<input [(ngModel)]="productTechnicalData.sectionTitle" placeholder="Technical specifications"></label>
            </div>
            <div class="ps-row ps-template-actions">
              <button type="button" class="secondary ps-small" (click)="templateCreatorOpen.set(!templateCreatorOpen())">Save these rows as a new template</button>
              @if(isCustomTechnicalTemplate()){<button type="button" class="delete-btn ps-small" (click)="deleteCurrentTechnicalTemplate()">Delete selected template</button>}
            </div>
            @if(templateCreatorOpen()){<div class="ps-row"><input [(ngModel)]="technicalTemplateName" placeholder="Template name, e.g. Electric towel rail"><button type="button" class="primary ps-small" [disabled]="!technicalTemplateName.trim()" (click)="saveCurrentTechnicalTemplate()">Save template</button></div>}
            <div class="ps-auto-rows">
              <strong class="ps-label">Rows filled in automatically</strong>
              <small class="ps-hint">From the brand, the selected variant and the pipe-centre rule. Edit those fields to change these.</small>
              <ul>
                <li>Manufacturer / Brand · Product code · EAN · Panel type · Height · Width · Depth · Pipe centres</li>
                <li><label class="ps-toggle"><input type="checkbox" [(ngModel)]="productTechnicalData.display['outputRows']"><span>Heat output at ΔT50 (from variant Watts/BTU)</span></label></li>
                <li><label class="ps-toggle"><input type="checkbox" [(ngModel)]="productTechnicalData.display['installationRows']"><span>Wall-to-pipe and wall-to-front-face (calculated from panel type and depth)</span></label></li>
              </ul>
            </div>
            <div class="ps-list-block" id="ps-f-specs" (focusin)="psFocus('specs')">
              <div class="ps-list-head"><strong class="ps-label">Your specification rows</strong><span class="ps-where">📍 Specifications tab table, after the automatic rows</span><label class="ps-toggle"><input type="checkbox" [(ngModel)]="productTechnicalData.enabled"><span>Show</span></label><button type="button" class="secondary ps-small" (click)="addTechnicalSpec()">＋ Add row</button></div>
              @for(spec of productTechnicalData.specs;track $index;let i=$index){<div class="ps-row"><input [(ngModel)]="spec.label" placeholder="Name, e.g. Material" style="flex:0 0 36%"><input [(ngModel)]="spec.value" [placeholder]="spec.hint?('e.g. '+spec.hint):'Value'"><button type="button" class="secondary ps-small" (click)="moveItem(productTechnicalData.specs,i,-1)" [disabled]="i===0">↑</button><button type="button" class="secondary ps-small" (click)="moveItem(productTechnicalData.specs,i,1)" [disabled]="i===productTechnicalData.specs.length-1">↓</button><button type="button" class="delete-btn ps-small" (click)="removeTechnicalSpec(i)">✕</button></div>}
            </div>
          </div>
        }

        @if(psTab()==='diagram'){
          <div class="ps-tab-panel" id="ps-f-schematic" (focusin)="psFocus('schematic')">
            <p class="ps-hint ps-block">📍 Dimensions &amp; Schematic tab, and the last gallery thumbnail. Height, width and depth figures come from the variants.</p>
            <div class="ps-row">
              <label class="ps-upload"><input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" (change)="uploadTechnicalImage($event)" [disabled]="uploadingTechnicalImage()"><span>{{uploadingTechnicalImage()?'Uploading…':'Upload drawing'}}</span></label>
              <button type="button" class="secondary" (click)="openMediaPicker('technicalSchematic')">Pick from media library</button>
              @if(productTechnicalData.schematic.imageUrl){<button type="button" class="delete-btn ps-small" (click)="productTechnicalData.schematic.imageUrl=''">Remove drawing</button>}
            </div>
            <div class="ps-grid-2">
              <label class="ps-span-2">Drawing URL<input [(ngModel)]="productTechnicalData.schematic.imageUrl" placeholder="/api/product-images/drawing.png"></label>
              <label>Caption<input [(ngModel)]="productTechnicalData.schematic.caption"></label>
              <label>Image description (for screen readers)<input [(ngModel)]="productTechnicalData.schematic.alt"></label>
              <label>Display width (px)<input type="number" min="240" max="1800" [(ngModel)]="productTechnicalData.schematic.displayWidth"></label>
              <label>Display height (px)<input type="number" min="180" max="1400" [(ngModel)]="productTechnicalData.schematic.displayHeight"></label>
            </div>
          </div>
        }

        @if(psTab()==='delivery'){
          <div class="ps-tab-panel">
            <label id="ps-f-delivery" (focusin)="psFocus('delivery')">Delivery details<span class="ps-where">📍 "Secure UK Courier Delivery" card</span><textarea rows="3" [(ngModel)]="productTechnicalData.deliveryDetails" placeholder="Leave empty for: Delivery is available in England and Wales. See the basket for current charges."></textarea></label>
            <label id="ps-f-guarantee" (focusin)="psFocus('guarantee')">Guarantee details<span class="ps-where">📍 "Manufacturer Guarantee" card</span><textarea rows="3" [(ngModel)]="productTechnicalData.guaranteeDetails" placeholder="Leave empty for: Contact us for the guarantee terms for this product."></textarea></label>
            <p class="ps-hint">The 30-day returns card is the same on every product.</p>
          </div>
        }

        @if(psTab()==='valves'){
          <div class="ps-tab-panel" id="ps-f-related" (focusin)="psFocus('related')">
            <div class="ps-list-head"><strong class="ps-label">Compatible products</strong><span class="ps-where">📍 "Compatible Valves &amp; Kits" tab</span><label class="ps-toggle"><input type="checkbox" [(ngModel)]="productTechnicalData.display['relatedTab']"><span>Show tab</span></label></div>
            <div class="ps-chips">
              @for(sku of psRelatedSkus();track sku){<span class="ps-chip" [class.ps-chip-warn]="!psRelatedProduct(sku)" [title]="psRelatedProduct(sku)?.name||'Not found in the catalogue, so it will not show'">{{sku}}@if(psRelatedProduct(sku)){<small> · {{psRelatedProduct(sku)?.name}}</small>}@else{<small> · not found</small>}<button type="button" (click)="psRemoveRelated(sku)">✕</button></span>}
              @empty{<small class="ps-hint">No compatible products yet.</small>}
            </div>
            <div class="ps-related-search">
              <input [(ngModel)]="psRelatedSearch" placeholder="Search products by name or SKU to add">
              @if(psRelatedOptions().length){<div class="ps-related-results">@for(o of psRelatedOptions();track o.sku){<button type="button" (click)="psAddRelated(o.sku)"><strong>{{o.sku}}</strong> {{o.name}}</button>}</div>}
            </div>
          </div>
        }

        @if(psTab()==='reviews'){
          <div class="ps-tab-panel"><p class="ps-hint ps-block">Reviews are written by customers. Approve or remove them in <b>Reviews</b> in the side menu.</p></div>
        }
      </section>

      <!-- 9. VISIBILITY SUMMARY -->
      <section class="ps-card" id="ps-f-display" (focusin)="psFocus('display')" [class.ps-on]="psActive()==='display'">
        <header class="ps-card-head"><h3><span class="ps-num">9</span>What shows on the storefront</h3></header>
        <p class="ps-hint ps-block">Every optional part of the page in one place. Untick to hide it for this product only; the value stays saved in admin.</p>
        <table class="ps-display-table"><tbody>
          @for(o of psDisplayOptions;track o.key){<tr><td><label class="ps-toggle"><input type="checkbox" [(ngModel)]="productTechnicalData.display[o.key]"><span>{{o.label}}</span></label></td><td class="ps-where">📍 {{o.where}}</td></tr>}
          <tr><td><label class="ps-toggle"><input type="checkbox" [(ngModel)]="productTechnicalData.enabled"><span>Your specification rows</span></label></td><td class="ps-where">📍 Specifications tab</td></tr>
        </tbody></table>
      </section>
    </div>

    <!-- ================= LIVE PREVIEW ================= -->
    @if(psPreviewOpen()){
    <div class="ps-preview" role="complementary" aria-label="Live storefront preview">
      <div class="ps-preview-head">
        <div><strong>Live preview</strong><small>Product page as customers will see it. Click any part to edit it.</small></div>
        @if(productDraft.variants.length>1){<select [ngModel]="psVariantIndex()" (ngModelChange)="psSelectVariant(+$event)" aria-label="Variant to preview">@for(v of productDraft.variants;track $index;let i=$index){<option [ngValue]="i">{{v.variantSku||'Variant '+(i+1)}}</option>}</select>}
      </div>
      <div class="ps-pdp">
        <nav class="ps-pdp-crumbs">Home / <span class="ps-hit" (click)="psGoTo('category')" [class.ps-hl]="psActive()==='category'">{{productDraft.category||'Category'}}</span> / <span>{{productDraft.name||'Product name'}}</span></nav>
        <div class="ps-pdp-grid">
          <div class="ps-pdp-gallery ps-hit" (click)="psGoTo('gallery')" [class.ps-hl]="psActive()==='gallery'">
            <div class="ps-pdp-hero">@if(psHeroImage()){<img [src]="psHeroImage()" alt="" referrerpolicy="no-referrer">}@else{<span>Add a main image</span>}</div>
            <div class="ps-pdp-thumbs">@for(img of psGallery();track img){<img [src]="img" alt="" [class.active]="img===psHeroImage()" (click)="$event.stopPropagation();psActiveImage.set(img)" referrerpolicy="no-referrer">}</div>
            @if(productTechnicalData.autoGallery){<small class="ps-hint">+ automatic range photos</small>}
          </div>
          <div class="ps-pdp-details">
            <div class="ps-pdp-promo">
              @if(psWas()>psPrice()){<span class="ps-pdp-save ps-hit" (click)="psGoTo('price')">Save {{psDiscount()}}%</span>}
              <span class="ps-pdp-brand ps-hit" (click)="psGoTo('brand')" [class.ps-hl]="psActive()==='brand'">{{productDraft.brand||'Brand'}}</span>
            </div>
            <h1 class="ps-pdp-title ps-hit" (click)="psGoTo('name')" [class.ps-hl]="psActive()==='name'">{{productDraft.name||'Product name'}}</h1>
            <div class="ps-pdp-sku ps-hit" (click)="psGoTo(productDraft.variants.length?'variants':'sku')" [class.ps-hl]="psActive()==='sku'||psActive()==='variants'">Product Code <b>{{psSku()}}</b>@if(psShow('ean')&&psEan()){<span> | EAN: <b>{{psEan()}}</b></span>}</div>
            <div class="ps-pdp-price ps-hit" (click)="psGoTo('price')" [class.ps-hl]="psActive()==='price'">
              <div><span class="ps-pdp-only">Only Price:</span> <strong>{{psPrice()|currency:'GBP'}}</strong> <span class="ps-pdp-vat">inc. VAT</span> <small>({{(psPrice()/1.2)|currency:'GBP'}} ex. VAT)</small></div>
              @if(psWas()>psPrice()){<div class="ps-pdp-was">Was / RRP: <del>{{psWas()|currency:'GBP'}}</del> <span>You Save {{(psWas()-psPrice())|currency:'GBP'}} ({{psDiscount()}}% OFF)</span></div>}
            </div>
            @if(psShow('buyingGuide')&&psGuide()){<div class="ps-pdp-guide ps-hit" (click)="psGoTo('guide')" [class.ps-hl]="psActive()==='guide'">📘 {{psGuide()?.title}} →</div>}
            <div class="ps-pdp-config">
              <h4>Configure Your Product</h4>
              @if(psHeights().length){<div class="ps-hit" (click)="psGoTo('variants')" [class.ps-hl]="psActive()==='variants'"><span class="ps-pdp-field">Height (mm)</span><div class="ps-pdp-pills">@for(h of psHeights();track h){<button type="button" [class.sel]="+(psVariant()?.heightMm||0)===h" (click)="$event.stopPropagation();psChoose(h,null)">{{h}}</button>}</div></div>}
              @if(psWidths().length){<div class="ps-hit" (click)="psGoTo('variants')" [class.ps-hl]="psActive()==='variants'"><span class="ps-pdp-field">Width (mm)</span><div class="ps-pdp-pills">@for(w of psWidths();track w){<button type="button" [class.sel]="+(psVariant()?.widthMm||0)===w" (click)="$event.stopPropagation();psChoose(null,w)">{{w}}</button>}</div></div>}
              @if(!productDraft.variants.length){<small class="ps-hint">No size buttons: this product has no variants.</small>}
              @if(psShow('colour')&&psColour()){<div class="ps-pdp-colour ps-hit" (click)="psGoTo('variants')">Colour / finish: <b>{{psColour()}}</b></div>}
              @if((psShow('outputRows')&&(psVariant()?.btu||psVariant()?.watts))||psPipeCentres()){
                <div class="ps-pdp-strip">
                  @if(psShow('outputRows')&&(psVariant()?.btu||psVariant()?.watts)){<span class="ps-hit" (click)="psGoTo('variants')">BTU: <b>{{(psVariant()?.btu||0)|number}}</b></span><span class="ps-hit" (click)="psGoTo('variants')">Watts: <b>{{(psVariant()?.watts||0)|number}}</b></span>}
                  @if(psPipeCentres()){<span class="ps-hit" (click)="psGoTo('pipe')" [class.ps-hl]="psActive()==='pipe'">Pipe centres: <b>{{psPipeCentres()}}</b></span>}
                </div>
              }
              @if(psShow('badges')&&psBadges().length){
                <div class="ps-pdp-badges ps-hit" (click)="psGoTo('badges')" [class.ps-hl]="psActive()==='badges'">
                  @for(b of psBadges();track $index){<div><span class="ps-pdp-icon" [attr.data-icon]="b.icon">{{b.icon==='en442'?'EN 442':(b.icon==='shield'?'🛡':b.icon==='gear'?'⚙':b.icon==='clock'?'⏱':b.icon==='truck'?'🚚':b.icon==='leaf'?'🍃':b.icon==='star'?'★':'✓')}}</span><small>{{psBadgeText(b)}}</small></div>}
                </div>
              }
              <div class="ps-pdp-basket"><span>− 1 ＋</span><button type="button" disabled>{{psInStock()?'Add to Basket':'Out of Stock'}}</button></div>
              <div class="ps-pdp-stock ps-hit" (click)="psGoTo('stock')" [class.ps-hl]="psActive()==='stock'">
                <span [class.out]="!psInStock()">●</span> <b>{{psInStock()?'In stock':'Out of stock'}}</b>
                @if(psShow('availability')&&psAvailability()){<span> · {{psAvailabilityLabel(psAvailability())}}</span>}
                @if(psShow('leadTime')&&psLeadTime()){<span> · Lead time: {{psLeadTime()}}</span>}
              </div>
            </div>
            @if(psShow('valveBundle')){<div class="ps-pdp-bundle ps-hit" (click)="psGoTo('bundle')" [class.ps-hl]="psActive()==='bundle'"><small>RECOMMENDED BY HEATING ENGINEERS</small><b>Pair with Matching Chrome Angled TRV Valves</b><span>£29.99 · Save £15 when bundled</span></div>}
          </div>
        </div>

        <div class="ps-pdp-tabs">
          @for(t of psTabs;track t.id){@if(t.id!=='valves'||psShow('relatedTab')){<button type="button" [class.active]="psTab()===t.id" (click)="psTab.set(t.id)">{{t.id==='reviews'?'Customer Reviews':t.label}}</button>}}
        </div>
        <div class="ps-pdp-tab">
          @if(psTab()==='overview'){
            <div class="ps-pdp-two">
              <div>
                <h5>Product Overview</h5>
                <p class="ps-hit" (click)="psGoTo('description','overview')" [class.ps-hl]="psActive()==='description'">{{productDraft.description||'Add a description…'}}</p>
                @if(productTechnicalData.overview){<p class="ps-hit" (click)="psGoTo('overview','overview')" [class.ps-hl]="psActive()==='overview'">{{productTechnicalData.overview}}</p>}
                @if(productTechnicalData.includedItems.length){<div class="ps-hit ps-pdp-box" (click)="psGoTo('included','overview')" [class.ps-hl]="psActive()==='included'"><b>Included in the Box:</b><ul>@for(i of productTechnicalData.includedItems;track $index){@if(i){<li>✓ {{i}}</li>}}</ul></div>}
                @if(psShow('documents')&&psDocs().length){<div class="ps-hit ps-pdp-box" (click)="psGoTo('documents','overview')" [class.ps-hl]="psActive()==='documents'"><b>Downloads</b><ul>@for(d of psDocs();track $index){<li>📄 {{d.title||d.url}}</li>}</ul></div>}
              </div>
              <div class="ps-hit" (click)="psGoTo('features','overview')" [class.ps-hl]="psActive()==='features'">
                <h5>Key Features &amp; Engineering</h5>
                @for(f of productTechnicalData.features;track $index){@if(f.title||f.description){<div class="ps-pdp-feature"><b>✓ {{f.title}}</b><small>{{f.description}}</small></div>}}@empty{<small class="ps-hint">Product-specific highlights will appear here when added.</small>}
              </div>
            </div>
          }
          @if(psTab()==='specs'){
            <h5>{{productTechnicalData.sectionTitle||'Technical specifications'}}</h5>
            <table class="ps-pdp-specs"><tbody>
              @for(r of psSpecPreviewRows();track $index){<tr class="ps-hit" (click)="psGoTo(r.key==='specs'?'specs':(r.key==='pipe'?'pipe':(r.key==='brand'?'brand':(r.key==='display'?'display':'variants'))),r.key==='specs'?'specs':undefined)" [class.ps-auto]="r.auto"><th>{{r.label}}</th><td>{{r.value}}</td></tr>}
            </tbody></table>
            <small class="ps-hint">Shaded rows are filled in automatically from the selected variant. Rows with no value are not shown.</small>
          }
          @if(psTab()==='diagram'){
            @if(productTechnicalData.schematic.imageUrl){<figure class="ps-hit" (click)="psGoTo('schematic','diagram')"><img [src]="productTechnicalData.schematic.imageUrl" [alt]="productTechnicalData.schematic.alt" style="max-width:100%;max-height:260px" referrerpolicy="no-referrer">@if(productTechnicalData.schematic.caption){<figcaption>{{productTechnicalData.schematic.caption}}</figcaption>}</figure>}
            @else{<p class="ps-hint ps-hit" (click)="psGoTo('schematic','diagram')">No drawing yet. Upload one in the Dimensions &amp; Schematic tab.</p>}
          }
          @if(psTab()==='delivery'){
            <div class="ps-pdp-two">
              <div class="ps-hit ps-pdp-box" (click)="psGoTo('delivery','delivery')"><b>Secure UK Courier Delivery</b><p style="white-space:pre-line">{{productTechnicalData.deliveryDetails||'Delivery is available in England and Wales. See the basket for current charges.'}}</p></div>
              <div class="ps-hit ps-pdp-box" (click)="psGoTo('guarantee','delivery')"><b>Manufacturer Guarantee</b><p style="white-space:pre-line">{{productTechnicalData.guaranteeDetails||'Contact us for the guarantee terms for this product.'}}</p></div>
            </div>
          }
          @if(psTab()==='valves'){
            @if(!psShow('relatedTab')){<p class="ps-hint">This tab is hidden on the storefront.</p>}
            <div class="ps-hit" (click)="psGoTo('related','valves')">@for(sku of psRelatedSkus();track sku){@if(psRelatedProduct(sku);as rp){<div class="ps-pdp-feature"><b>{{rp.name}}</b><small>{{rp.sku}} · {{(rp.priceMinor/100)|currency:'GBP'}}</small></div>}}@empty{<p class="ps-hint">Add compatible products to fill this tab.</p>}</div>
          }
          @if(psTab()==='reviews'){<p class="ps-hint">Approved customer reviews appear here.</p>}
        </div>
      </div>
    </div>
    }
  </div>
</div>
}

 @if(modal()!.type==='driveImport'){<div class="drive-import">
  @if(driveImport(); as d){
    <div class="drive-status" [class.off]="!d.configured">
      <div><strong>{{d.configured?'Connected':'Not set up yet'}}</strong><span>{{d.schedule}}</span>@if(d.configured){<small>Next check: {{d.nextRunLocal}} · Folder {{d.folderId}} · {{d.serviceAccountEmail}}</small>}</div>
      <button type="button" class="primary" (click)="runDriveImport()" [disabled]="!d.configured||d.running||driveImportStarting()">{{d.running||driveImportStarting()?'Importing…':'Run now'}}</button>
    </div>
    @if(!d.configured){<div class="drive-help"><b>To switch it on</b>, the server needs a Google service account key and the Drive folder id (<code>GOOGLE_SERVICE_ACCOUNT_JSON</code> and <code>DRIVE_IMPORT_FOLDER_ID</code>). See <code>docs/google-drive-import.md</code> in the project.</div>}
    <div class="drive-rules">
      <div><b>What it does</b><span>Every day it imports spreadsheets added to the folder since the last run (.xlsx, .xls or Google Sheets). Each file is imported once.</span></div>
      <div><b>Already in the catalogue</b><span>Products whose SKU already exists are skipped.</span></div>
      <div><b>Saved as Draft when</b><span>a required value is missing or badly formatted: {{d.requiredFields.join(', ')}}, or a number, EAN or variant SKU cannot be used. Drafts stay off the storefront until you fix and publish them.</span></div>
    </div>
    <h3 class="drive-h">Imported files</h3>
    @for(f of d.files;track f.id){
      <div class="drive-file" [class.failed]="f.status==='FAILED'">
        <button type="button" class="drive-file-head" (click)="driveImportOpenFile.set(driveImportOpenFile()===f.id?null:f.id)">
          <span class="drive-name">{{f.fileName}}</span>
          <span class="drive-date">{{f.importedAt|date:'d MMM, HH:mm'}}</span>
          @if(f.status==='FAILED'){<span class="badge red">Failed</span>}@else{
            <span class="badge green">{{f.productsCreated}} published</span>
            @if(f.productsDraft){<span class="badge amber">{{f.productsDraft}} draft</span>}
            @if(f.productsSkipped){<span class="badge">{{f.productsSkipped}} already existed</span>}
            @if(f.rowsSkipped){<span class="badge" title="Rows without a SKU, rows marked Removed, or master rows with nothing left to sell">{{f.rowsSkipped}} {{f.rowsSkipped===1?'row':'rows'}} skipped</span>}
          }
          <span class="drive-caret">{{driveImportOpenFile()===f.id?'▾':'▸'}}</span>
        </button>
        @if(driveImportOpenFile()===f.id){
          <div class="drive-file-body">
            @if(f.message){<p class="drive-msg">{{f.message}}</p>}
            @if(driveItems(f).length){<table><thead><tr><th>SKU</th><th>Product</th><th>Result</th><th>Why</th></tr></thead><tbody>
              @for(i of driveItems(f);track $index){<tr><td>@if(i.sku&&i.status!=='SKIPPED'){<button type="button" class="link-btn" (click)="showProductFromImport(i.sku)">{{i.sku}}</button>}@else{{{i.sku||'—'}}}</td><td>{{i.name}}</td><td><span class="badge" [class.amber]="i.status==='DRAFT'" [class.red]="i.status==='FAILED'">{{i.status==='DRAFT'?'Draft':i.status==='SKIPPED_EXISTING'?'Already existed':i.status==='FAILED'?'Failed':'Skipped'}}</span></td><td>@for(r of i.reasons;track $index){<div>{{r}}</div>}</td></tr>}
            </tbody></table>}@else if(f.status!=='FAILED'){<p class="muted">Every product in this file was published.</p>}
            @if(driveItems(f,'PUBLISHED').length){<p class="muted">Published: @for(i of driveItems(f,'PUBLISHED').slice(0,40);track i.sku){<button type="button" class="link-btn drive-sku" (click)="showProductFromImport(i.sku)">{{i.sku}}</button>}@if(driveItems(f,'PUBLISHED').length>40){ and {{driveItems(f,'PUBLISHED').length-40}} more}</p>}
          </div>
        }
      </div>
    }@empty{<p class="muted">No files imported yet.</p>}
    @if(d.runs.length){<h3 class="drive-h">Recent runs</h3><table class="drive-runs"><thead><tr><th>Started</th><th>How</th><th>Result</th><th>Files</th><th>Published</th><th>Draft</th><th>Existed</th></tr></thead><tbody>
      @for(r of d.runs;track r.id){<tr><td>{{r.createdAt|date:'d MMM, HH:mm'}}</td><td>{{r.triggerType==='SCHEDULED'?'Daily':'Run now'}}</td><td>{{r.status==='DONE'?'Done':r.status==='RUNNING'?'Running':r.status==='NOT_CONFIGURED'?'Not set up':'Failed'}}@if(r.message){<small class="drive-err">{{r.message}}</small>}</td><td>{{r.filesImported}} of {{r.filesFound}} new</td><td>{{r.productsCreated}}</td><td>{{r.productsDraft}}</td><td>{{r.productsSkipped}}</td></tr>}
    </tbody></table>}
  }@else{<p class="muted">Loading…</p>}
</div>}
 @if(modal()!.type==='bulkProducts'){<div class="bulk-modal-container"><div class="bulk-modal-tabs"><button type="button" [class.active]="bulkImportMode()==='csv'" (click)="bulkImportMode.set('csv')">CSV Spreadsheet</button><button type="button" [class.active]="bulkImportMode()==='excel'" (click)="bulkImportMode.set('excel')">Excel Workbook (.xlsx / .xls)</button></div>@if(bulkImportMode()==='csv'){<div class="bulk-section"><div class="bulk-intro"><div><h3>Import Products via CSV</h3><p>Upload a standard CSV file with product catalogue rows. Preview before importing and syncing.</p></div><button type="button" class="secondary" (click)="downloadProductImportSample()">⇩ Download Sample CSV</button></div><label class="upload-dropzone bulk-dropzone" [class.uploading]="importingProducts()"><input type="file" accept=".csv,text/csv" (change)="onCsvFileSelected($event)"><b>{{csvRawFilename()||'Choose CSV file or drag & drop here'}}</b><small>Required: sku, name, brand, category. Optional page-content columns are listed below.</small></label><details class="import-column-guide"><summary>Which column fills which part of the product page?</summary><p class="muted">Only cells with a value change a product. Page-content columns are read from the first row of each SKU and keep everything else already saved.</p><div class="table-wrap"><table><thead><tr><th>Column</th><th>Shows on the product page</th><th>Format</th><th>File</th></tr></thead><tbody>@for(g of importColumnGuide;track g.col){<tr><td><code>{{g.col}}</code></td><td>{{g.where}}</td><td>{{g.format}}</td><td>{{g.scope}}</td></tr>}</tbody></table></div></details>@if(parsedCsvProducts().length){<div class="csv-preview-card"><div class="csv-preview-header"><div class="preview-stats"><span class="badge green">✓ {{parsedCsvProducts().length}} rows detected</span><label class="checkbox-inline"><input type="checkbox" [(ngModel)]="csvAutoPublish"><span>Auto-publish all items to storefront (set status to PUBLISHED)</span></label></div></div><div class="table-wrap csv-preview-table-wrap"><table><thead><tr><th>SKU</th><th>Name</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th>Image</th><th>Page content</th></tr></thead><tbody>@for(row of parsedCsvProducts().slice(0,10);track row.sku){<tr><td><code>{{row.sku}}</code></td><td><strong>{{row.name}}</strong><small>{{row.brand}}</small></td><td>{{row.category}}</td><td><strong>{{row.priceMinor/100|currency:'GBP'}}</strong></td><td>{{row.stock}} units</td><td><span class="status" [attr.data-status]="csvAutoPublish()?'PUBLISHED':row.status">{{csvAutoPublish()?'PUBLISHED':row.status}}</span></td><td>@if(row.imageUrl){<span class="preview-thumb"><img [src]="row.imageUrl" alt="" onerror="this.style.display='none'"></span>}@else{<small class="muted">None</small>}</td><td>@if(objectKeys(row.importColumns).length){<small>{{objectKeys(row.importColumns).join(', ')}}</small>}@else{<small class="muted">—</small>}</td></tr>}</tbody></table>@if(parsedCsvProducts().length>10){<p class="table-more-hint">...and {{parsedCsvProducts().length-10}} more rows</p>}</div><div class="bulk-actions"><button type="button" class="secondary" (click)="parsedCsvProducts.set([]);csvRawFilename.set('')">Clear</button><button type="button" class="primary" [disabled]="importingProducts()" (click)="confirmBulkCsvImport()">{{importingProducts()?'Importing & Syncing…':'⚡ Import '+parsedCsvProducts().length+' Products & Sync to Storefront'}}</button></div></div>}</div>}@if(bulkImportMode()==='excel'){<div class="bulk-section"><div class="bulk-intro"><div><h3>Import Master Excel Workbook</h3><p>Upload Excel spreadsheets (.xlsx, .xlsm, .xls) with standard headers (SKU, Name, Price, Stock, EAN) or supplier matrix columns.</p></div><button type="button" class="secondary" (click)="downloadExcelImportSample()">⇩ Download Sample Excel Template</button></div><label class="upload-dropzone bulk-dropzone" [class.uploading]="importingProducts()"><input type="file" accept=".xlsx,.xlsm,.xls" (change)="confirmBulkExcelImport($event)"><b>{{importingProducts()?'Parsing & importing workbook…':'Choose Excel Workbook (.xlsx, .xlsm)'}}</b><small>Supports standard headers (SKU, Product Name, Price, Stock, EAN) or supplier matrix headers</small></label><div class="excel-info-card"><h4>Smart Header & Variant Mapping</h4><p>Standard columns (<code>SKU</code>, <code>Product Name</code>, <code>Price</code>, <code>Stock</code>, <code>Category</code>, <code>EAN</code>) and supplier matrix columns are automatically recognized. Multi-row SKU groups create grouped products with options, and re-importing updates existing products seamlessly.</p></div><details class="import-column-guide"><summary>Which column fills which part of the product page?</summary><p class="muted">Only cells with a value change a product. Page-content columns are read from the first row of each SKU and keep everything else already saved.</p><div class="table-wrap"><table><thead><tr><th>Column</th><th>Shows on the product page</th><th>Format</th><th>File</th></tr></thead><tbody>@for(g of importColumnGuide;track g.col){<tr><td><code>{{g.col}}</code></td><td>{{g.where}}</td><td>{{g.format}}</td><td>{{g.scope}}</td></tr>}</tbody></table></div></details></div>}</div>}

 @if(modal()!.type==='mediaManager'){<div class="media-modal-container"><div class="media-modal-tabs"><button type="button" [class.active]="mediaManagerTab()==='upload'" (click)="mediaManagerTab.set('upload')">Bulk Upload & Auto-Match</button><button type="button" [class.active]="mediaManagerTab()==='zip'" (click)="mediaManagerTab.set('zip')">ZIP Image Library</button><button type="button" [class.active]="mediaManagerTab()==='gallery'" (click)="mediaManagerTab.set('gallery');loadMediaGallery()">Media Gallery ({{uploadedMediaList().length}})</button></div>@if(mediaManagerTab()==='upload'){<div class="bulk-section"><div class="bulk-intro"><div><h3>Upload Multiple Product Images</h3><p>Upload multiple JPG, PNG, or WebP files at once. Files named by <strong>Product SKU</strong> (e.g. <code>OXF-001.jpg</code>) or <strong>Variant EAN</strong> (e.g. <code>5056123456789.jpg</code>) are automatically matched, linked to products, and synced to the storefront!</p></div></div><label class="upload-dropzone bulk-dropzone" [class.uploading]="uploadingBulkImages()"><input type="file" multiple accept="image/jpeg,image/png,image/gif,image/webp" (change)="uploadBulkImages($event)" [disabled]="uploadingBulkImages()"><b>{{uploadingBulkImages()?'Uploading and auto-matching images…':'Select or drop multiple image files (JPG, PNG, WebP)'}}</b><small>Hold Ctrl/Cmd or Shift to select multiple images simultaneously</small></label>@if(bulkImageResults().length){<div class="match-results-card"><h4>Uploaded Images & Match Status ({{bulkImageResults().length}} files)</h4><div class="match-results-list">@for(res of bulkImageResults();track res.filename){<div class="match-item" [class.matched]="res.matchType!=='NONE'"><img [src]="res.url" [alt]="res.originalName" class="match-thumb"><div class="match-info"><strong>{{res.originalName}}</strong><small>Stored as: <code>{{res.filename}}</code></small></div><div class="match-badge">@if(res.matchType==='EAN'||res.matchType==='SKU'){<span class="status" data-status="PUBLISHED">✓ {{res.matchedDetail}}</span>}@else{<span class="status" data-status="PENDING">Uploaded to Library (Unmatched)</span>}</div></div>}</div></div>}</div>}@if(mediaManagerTab()==='zip'){<div class="bulk-section"><div class="bulk-intro"><div><h3>Import Dropbox / Supplier ZIP Archive</h3><p>Upload a compressed <code>.zip</code> archive containing hundreds of high-resolution product images named by EAN (e.g. <code>5056123456789.jpg</code>).</p></div></div><label class="upload-dropzone bulk-dropzone" [class.uploading]="importingImages()"><input type="file" accept=".zip,application/zip" (change)="importImageLibrary($event)" [disabled]="importingImages()"><b>{{importingImages()?'Extracting, matching EANs, and syncing to storefront…':'Choose .ZIP archive of product images'}}</b><small>Images will be extracted, matched against all product variants, and synced automatically</small></label></div>}@if(mediaManagerTab()==='gallery'){<div class="bulk-section"><div class="gallery-controls"><div class="gallery-heading"><h3>Uploaded Media Assets</h3><p>All images currently stored in the system. Click any image to assign it directly to a product or copy its link.</p></div><button type="button" class="secondary" (click)="loadMediaGallery()">↻ Refresh Gallery</button></div>@if(loadingMedia()){<div class="loading-state">Loading media gallery…</div>}@else if(!uploadedMediaList().length){<div class="empty-state"><span>🖼</span><h3>No images in media library yet</h3><p>Upload individual images or bulk image packs using the upload tabs above.</p></div>}@else{<div class="media-grid">@for(img of uploadedMediaList();track img.filename){<div class="media-card" [class.selected]="selectedMediaUrl()===img.url"><div class="media-img-wrap" (click)="openAssignForImage(img,$event)"><img [src]="img.url" [alt]="img.filename" loading="lazy"></div><div class="media-meta"><span class="media-name" [title]="img.filename">{{img.filename}}</span>@if(img.assignedSku){<span class="media-assignment assigned" [title]="img.assignedName">✓ {{img.assignedSku}}</span>}@else{<span class="media-assignment unassigned">Unassigned</span>}<div class="media-actions"><button type="button" class="mini-btn" title="Copy URL" (click)="copyToClipboard(img.url)">📋 Copy</button><button type="button" class="mini-btn primary-mini" (click)="openAssignForImage(img,$event)">🔗 Assign</button>@if(img.assignedSku){<button type="button" class="mini-btn danger-mini" title="Unassign image from product" (click)="unassignSelectedImage(img.url,$event)">✕ De-assign</button>}</div></div>@if(selectedMediaUrl()===img.url){<div class="assign-popover" (click)="$event.stopPropagation()"><div class="assign-popover-header"><small>Assign image to product:</small><button type="button" class="assign-close-btn" (click)="selectedMediaUrl.set('')" title="Close">✕</button></div>@if(getSelectedProductForAssign(); as selProd){<div class="selected-product-card"><div class="sel-prod-details"><span class="sel-prod-name" [title]="selProd.name">✓ {{selProd.name}}</span><span class="sel-prod-sku">SKU: <code>{{selProd.sku}}</code></span></div><button type="button" class="sel-change-btn" (click)="clearAssignSelection()" title="Pick different product">Change</button></div>}@else{<div class="assign-search-box-wrap"><span class="search-lens">⌕</span><input type="text" class="assign-search-input" placeholder="Search by product name or SKU..." [ngModel]="assignProductSearch()" (ngModelChange)="assignProductSearch.set($event);onAssignSearchInput()" (focus)="assignDropdownOpen.set(true)"><@if(assignProductSearch()){<button type="button" class="search-clear-x" (click)="assignProductSearch.set('');onAssignSearchInput()">✕</button>}</div><div class="assign-dropdown-list"><div class="assign-list-header"><span>{{filteredProductsForAssign().length}} product(s)</span><small>Click to select</small></div><div class="assign-list-scroll">@for(prod of filteredProductsForAssign();track prod.id){<div class="assign-product-option" [class.active]="assignTargetProductId===prod.id" (click)="selectAssignProduct(prod)"><div class="opt-main"><div class="opt-name">{{prod.name}}</div><div class="opt-tags"><span class="opt-sku">SKU: <strong>{{prod.sku}}</strong></span>@if(prod.brand){<span class="opt-cat">{{prod.brand}}</span>}</div></div>@if(assignTargetProductId===prod.id){<span class="opt-check">✓</span>}</div>}@empty{<div class="assign-no-match"><span>No products match "{{assignProductSearch()}}"</span><small>Try a different keyword or SKU</small></div>}</div></div>}<div class="popover-btns"><button type="button" class="primary assign-submit-btn" [disabled]="!assignTargetProductId||assigningImage()" (click)="assignSelectedImage(img.url,assignTargetProductId!)">{{assigningImage()?'Saving…':'✓ Assign & Sync'}}</button>@if(img.assignedSku){<button type="button" class="mini-btn danger-mini" [disabled]="assigningImage()" (click)="unassignSelectedImage(img.url,$event)">✕ De-assign</button>}<button type="button" class="mini-btn" (click)="selectedMediaUrl.set('')">Cancel</button></div></div>}</div>}</div>}</div>}</div>}

 @if(modal()!.type==='customer'){<form (ngSubmit)="saveCustomer()" class="form-grid"><label>Full name<input name="name" [(ngModel)]="customerDraft.name" required></label><label>Email<input name="email" type="email" [(ngModel)]="customerDraft.email" required></label><label>Phone<input name="phone" [(ngModel)]="customerDraft.phone"></label><label>City<input name="city" [(ngModel)]="customerDraft.city"></label><label class="full">Admin notes<textarea name="notes" rows="3" [(ngModel)]="customerDraft.adminNotes"></textarea></label><div class="form-actions full"><button type="button" class="secondary" (click)="closeModal()">Cancel</button><button class="primary">Create customer</button></div></form>}
 @if(modal()!.type==='quote'){<form (ngSubmit)="saveQuote()" class="form-grid"><label>Customer name *<input name="qname" [(ngModel)]="quoteDraft.customerName" required placeholder="e.g. John Doe"></label><label>Customer email ID <span class="muted">(optional)</span><input name="qemail" type="email" [(ngModel)]="quoteDraft.customerEmail" placeholder="customer@example.co.uk"></label><label class="full">Customer Delivery & Site Address *<textarea name="qaddr" [(ngModel)]="quoteDraft.customerAddress" rows="2" placeholder="Full delivery address & site postcode" required></textarea></label><label>Default Company Email<input name="qcompemail" type="email" [(ngModel)]="quoteDraft.companyEmail" placeholder="sales@theheatingandplumbing.com"></label><label>Expires on<input name="expires" type="date" [(ngModel)]="quoteDraft.expiresOn"></label><div class="full" style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:16px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:10px"><div><strong style="font-size:0.95rem;color:#0f172a">Product-Wise Selection & Pricing</strong><small class="d-block text-muted" style="font-size:0.75rem;margin-top:2px">Select any product or variant from your catalogue. Description, SKU and price auto-populate.</small></div><div style="display:flex;gap:8px;align-items:center"><button type="button" class="secondary" (click)="addQuoteLine()" style="white-space:nowrap;padding:7px 12px;font-size:0.8rem;margin:0">＋ Add Another Product</button></div></div><div style="display:grid;grid-template-columns:2.2fr 1.6fr 1.1fr 75px 105px 95px 36px;gap:8px;padding-bottom:6px;font-size:0.74rem;font-weight:700;color:#64748b;text-transform:uppercase"><span>Select Product (From Catalogue)</span><span>Description / Title</span><span>SKU</span><span>Qty</span><span>Unit Price (£)</span><span style="text-align:right">Line Total</span><span></span></div>@for(item of quoteDraft.lineItems;track $index;let idx=$index){<div style="display:grid;grid-template-columns:2.2fr 1.6fr 1.1fr 75px 105px 95px 36px;gap:8px;align-items:center;margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid #e2e8f0"><div class="quote-product-combo"><input type="search" [(ngModel)]="item.productSearch" [name]="'psearch_'+idx" placeholder="Search product, SKU, colour or size…" autocomplete="off" (focus)="activeQuoteProductSearch.set(idx)" (input)="activeQuoteProductSearch.set(idx)" (blur)="closeQuoteProductSearch(idx)">@if(activeQuoteProductSearch()===idx){<div class="quote-product-results">@for(option of quoteProductOptions(item.productSearch);track option.key){<button type="button" class="quote-product-option" (mousedown)="$event.preventDefault()" (click)="selectQuoteProductOption(item,option)"><strong>{{option.title}}</strong><span>{{option.meta}}</span></button>}@empty{<div class="quote-product-empty">No matching catalogue product</div>}</div>}</div><input [(ngModel)]="item.productName" [name]="'pname_'+idx" placeholder="Product name" style="font-size:0.84rem;padding:7px 10px;height:38px;border:1px solid #cbd5e1;border-radius:6px;margin:0;box-sizing:border-box" required><input [(ngModel)]="item.sku" [name]="'psku_'+idx" placeholder="SKU" style="font-size:0.84rem;padding:7px 10px;height:38px;border:1px solid #cbd5e1;border-radius:6px;margin:0;box-sizing:border-box"><input type="number" min="1" [(ngModel)]="item.quantity" [name]="'pqty_'+idx" style="font-size:0.84rem;padding:7px 8px;height:38px;border:1px solid #cbd5e1;border-radius:6px;margin:0;box-sizing:border-box"><input type="number" step="0.01" min="0" [(ngModel)]="item.unitPrice" [name]="'pprice_'+idx" style="font-size:0.84rem;padding:7px 8px;height:38px;border:1px solid #cbd5e1;border-radius:6px;margin:0;box-sizing:border-box"><span style="text-align:right;font-weight:700;font-size:0.88rem;color:#0f172a;white-space:nowrap">£{{((item.quantity||0)*(item.unitPrice||0))|number:'1.2-2'}}</span><button type="button" class="delete-btn" (click)="removeQuoteLine(idx)" [disabled]="quoteDraft.lineItems.length<=1" style="padding:6px;margin:0;height:38px;width:36px;display:inline-flex;align-items:center;justify-content:center" title="Remove Item">✕</button></div>}<div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;padding-top:12px;border-top:1px solid #cbd5e1"><span class="muted" style="font-size:0.85rem">Fixed 20% VAT calculated automatically. Customer estimate displays total price directly.</span><strong style="font-size:1.15rem;color:var(--navy,#14263e)">Total: {{quoteTotalCalculated|currency:'GBP'}}</strong></div></div><div class="full quote-smtp-card"><strong>✉ Hostinger SMTP Configuration Configured</strong><span>SMTP Server: <code>smtp.hostinger.com</code> | Port: <code>465 (SSL)</code> | Default Sender: <code>sales@theheatingandplumbing.com</code></span></div><div class="form-actions full"><button type="button" class="secondary" (click)="closeModal()">Cancel</button><button class="primary" [disabled]="savingQuote()">{{savingQuote()?'Saving…':(quoteDraft.id?'💾 Update & Save Quotation':'💾 Create Quotation')}}</button></div></form>}

@if(modal()!.type==='quoteDetails'){<div class="quote-doc-container"><div class="quote-doc-header"><div class="quote-doc-brand"><img src="/thp-logo.jpg" alt="THP Logo"><div><strong style="font-size:1.1rem;display:block">THE HEATING & PLUMBING</strong><small class="muted">Dignitree Ltd • UK Specialist Heating & Plumbing</small><br><small class="muted">✉ {{selectedQuoteDetails?.companyEmail||'sales@theheatingandplumbing.com'}} • ☎ {{selectedQuoteDetails?.companyPhone || '+44 7404 095699'}}</small></div></div><div class="quote-doc-meta"><h3>{{selectedQuoteDetails?.quoteNumber}}</h3><p>Date: {{selectedQuoteDetails?.createdAt|date:'mediumDate'}}</p><p>Valid Until: {{selectedQuoteDetails?.expiresOn|date:'mediumDate'}}</p><p>Status: <span class="badge green">{{selectedQuoteDetails?.status}}</span></p></div></div><div class="quote-doc-addresses"><div><h4>Customer Delivery & Site Address</h4><strong style="display:block;font-size:1rem">{{selectedQuoteDetails?.customerName}}</strong><p>✉ {{selectedQuoteDetails?.customerEmail}}</p><p style="white-space:pre-line;margin-top:4px">{{selectedQuoteDetails?.customerAddress||'No specific site address supplied'}}</p></div><div><h4>Issued By</h4><strong>Dignitree Ltd t/a The Heating & Plumbing</strong><p>{{selectedQuoteDetails?.companyAddress || 'First Floor 5-6 Chalice Close, Wallington, England, SM6 9RU'}}</p><p>Company Reg: 14502391</p></div></div><table class="quote-doc-table"><thead><tr><th>#</th><th>Product / Description</th><th>SKU</th><th style="text-align:center">Quantity</th><th style="text-align:right">Unit Price</th><th style="text-align:right">Line Total</th></tr></thead><tbody>@for(item of parseQuoteLines(selectedQuoteDetails?.lineItemsJson); track $index; let i = $index){<tr><td>{{i+1}}</td><td><strong>{{item.productName||'Specialist Heating Item'}}</strong></td><td><code>{{item.sku||'THP-SPEC'}}</code></td><td style="text-align:center">{{item.quantity}}</td><td style="text-align:right">{{item.unitPrice|currency:'GBP'}}</td><td style="text-align:right"><strong>{{(item.quantity*item.unitPrice)|currency:'GBP'}}</strong></td></tr>}</tbody></table><div class="quote-doc-total-box"><div style="text-align:right"><p style="margin:0 0 4px;font-size:0.85rem;color:#647084">All prices inclusive of 20% UK VAT & Standard UK Freight</p><strong>Total Price: {{(selectedQuoteDetails?.totalMinor||0)/100|currency:'GBP'}}</strong></div></div><div class="quote-smtp-card btn-no-print"><strong>✉ Hostinger SMTP Mailer Ready</strong><span>Connected to <code>smtp.hostinger.com:465</code>. Quotation estimate ready for customer dispatch or PDF download.</span></div><div class="form-actions btn-no-print" style="margin-top:24px;border-top:1px solid #e2e8f0;padding-top:16px"><button type="button" class="secondary" (click)="closeModal()">Close</button><button type="button" class="secondary" [disabled]="sendingQuoteEmail()" (click)="sendQuoteEmail(selectedQuoteDetails)">{{sendingQuoteEmail() ? 'Sending…' : '✉ Email Quotation to Customer'}}</button><button type="button" class="primary" (click)="printDocument()">🖨 Download PDF / Print</button></div></div>}

@if(modal()!.type==='sendCustomerOrder'){<div style="padding:24px"><div style="margin-bottom:16px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:16px"><h3 style="margin:0 0 6px;color:#166534">Dispatch & Courier Tracking Notification</h3><p style="margin:0;font-size:0.86rem;color:#15803d">An official dispatch and live delivery tracking email will be sent to the customer.</p></div><div style="display:flex;flex-direction:column;gap:12px;font-size:0.88rem"><div><strong>Order Number:</strong> {{selectedOrderForUpdate?.orderNumber}}</div><div><strong>Customer:</strong> {{selectedOrderForUpdate?.customerName}} (<code>{{selectedOrderForUpdate?.customerEmail}}</code>)</div><div><strong>Courier:</strong> {{selectedOrderForUpdate?.carrier||'DPD Express Tracked 24'}}</div><div><strong>Tracking Reference:</strong> <code>{{selectedOrderForUpdate?.trackingNumber||'Awaiting Initial Scan'}}</code></div><div><strong>Fulfilment:</strong> <span class="badge green">{{selectedOrderForUpdate?.fulfilmentStatus||'DISPATCHED'}}</span></div><label>Optional Dispatch Notes to Customer:<textarea [(ngModel)]="orderCustomerNote" rows="3" placeholder="e.g. Your designer radiators have been dispatched from our central warehouse and are booked for delivery tomorrow."></textarea></label></div><div class="form-actions" style="margin-top:20px"><button type="button" class="secondary" (click)="closeModal()">Cancel</button><button type="button" class="primary" [disabled]="sendingCustomerNotification()" (click)="confirmSendOrderUpdate()">{{sendingCustomerNotification()?'Sending…':'✉ Send Email to Customer'}}</button></div></div>}

@if(modal()!.type==='sendCustomerInquiry'){<div style="padding:24px"><div style="margin-bottom:16px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:16px"><h3 style="margin:0 0 6px;color:#166534">Customer Resolution & Response Notification</h3><p style="margin:0;font-size:0.86rem;color:#15803d">An official technical resolution email will be sent directly to the customer.</p></div><div style="display:flex;flex-direction:column;gap:12px;font-size:0.88rem"><div><strong>Support Ticket:</strong> #{{selectedInquiryForUpdate?.ticketNumber||('TKT-'+selectedInquiryForUpdate?.id)}}</div><div><strong>Customer:</strong> {{selectedInquiryForUpdate?.name||selectedInquiryForUpdate?.customerName}} (<code>{{selectedInquiryForUpdate?.email||selectedInquiryForUpdate?.customerEmail}}</code>)</div><div><strong>Category:</strong> {{selectedInquiryForUpdate?.category}}</div><label>Resolution Message / Response:<textarea [(ngModel)]="inquiryCustomerMessage" class="inquiry-response-message" rows="10" placeholder="e.g. Thank you for contacting THP Technical Support. We have processed your warranty claim and your replacement valve has been scheduled for dispatch."></textarea></label></div><div class="form-actions" style="margin-top:20px"><button type="button" class="secondary" (click)="closeModal()">Cancel</button><button type="button" class="primary" [disabled]="sendingCustomerNotification()" (click)="confirmSendInquiryResponse()">{{sendingCustomerNotification()?'Sending…':'✉ Send Response to Customer'}}</button></div></div>}

@if(modal()!.type==='company'){<form (ngSubmit)="saveCompany()" class="form-grid"><label>Brand / Company Name *<input name="bname" [(ngModel)]="companyDraft.name" (input)="onCompanyNameChange()" required placeholder="e.g. Hearth Luxury Radiators"></label><label>Brand Code *<input name="bcode" [(ngModel)]="companyDraft.code" required placeholder="e.g. HEARTH" style="text-transform:uppercase"></label><div class="full" style="display:flex;gap:8px;align-items:center"><label style="flex:1">Brand Logo URL<input name="blogo" [(ngModel)]="companyDraft.logoUrl" placeholder="https://... or /uploads/..."></label><button type="button" class="secondary" (click)="openMediaPicker('company')" style="margin-top:20px;white-space:nowrap">🖼 Pick Logo Image</button></div><label>Official Website<input name="bweb" type="url" [(ngModel)]="companyDraft.website" placeholder="https://brand.co.uk"></label><label>Contact Email<input name="bmail" type="email" [(ngModel)]="companyDraft.contactEmail" placeholder="support@brand.co.uk"></label><label>Contact Phone<input name="bphone" [(ngModel)]="companyDraft.contactPhone" placeholder="+44 20 ..."></label><label>Country of Origin<input name="bcountry" [(ngModel)]="companyDraft.country" placeholder="United Kingdom"></label><label>Display Sort Order<input name="bsort" type="number" [(ngModel)]="companyDraft.sortOrder" min="1"></label><label>Status<select name="bstatus" [(ngModel)]="companyDraft.status"><option value="ACTIVE">ACTIVE (Visible on Storefront)</option><option value="INACTIVE">INACTIVE</option></select></label><label class="full">Description & Manufacturer Warranty Terms<textarea name="bdesc" rows="3" [(ngModel)]="companyDraft.description" placeholder="Brief manufacturer summary, warranty coverage details, or brand ethos..."></textarea></label><div class="form-actions full"><button type="button" class="secondary" (click)="closeModal()">Cancel</button><button type="submit" class="primary" [disabled]="savingCompany()">{{savingCompany()?'Saving…':'💾 Save Brand'}}</button></div></form>}
@if(modal()!.type==='review'){<form (ngSubmit)="saveReview()" class="form-grid"><label>Customer Name *<input name="rauthor" [(ngModel)]="reviewDraft.author" required placeholder="e.g. Sarah Jenkins"></label><label>Customer Email<input name="remail" type="email" [(ngModel)]="reviewDraft.authorEmail" placeholder="customer@example.co.uk"></label><label>Customer Role / Badge<input name="rrole" [(ngModel)]="reviewDraft.role" placeholder="e.g. Verified Homeowner, Trade Plumber"></label><label>Customer Location<input name="rloc" [(ngModel)]="reviewDraft.location" placeholder="e.g. Surrey, UK"></label><label>Rating (1 to 5 Stars) *<select name="rrating" [(ngModel)]="reviewDraft.rating"><option [ngValue]="5">★★★★★ 5 Stars (Excellent)</option><option [ngValue]="4">★★★★☆ 4 Stars (Very Good)</option><option [ngValue]="3">★★★☆☆ 3 Stars (Average)</option><option [ngValue]="2">★★☆☆☆ 2 Stars (Below Average)</option><option [ngValue]="1">★☆☆☆☆ 1 Star (Poor)</option></select></label><label>Category<input name="rcat" [(ngModel)]="reviewDraft.category" placeholder="e.g. Designer Radiators"></label><label>Associated Product / SKU<input name="rsku" [(ngModel)]="reviewDraft.productSku" placeholder="e.g. OXF-001"></label><label>Moderation Status<select name="rstatus" [(ngModel)]="reviewDraft.status"><option value="APPROVED">APPROVED (Published on Storefront)</option><option value="PENDING_APPROVAL">PENDING_APPROVAL (Pending Moderation)</option><option value="REJECTED">REJECTED (Hidden)</option></select></label><label class="checkbox-inline full" style="margin-top:4px"><input type="checkbox" name="rverified" [(ngModel)]="reviewDraft.verified"><span>Verified Genuine Purchaser</span></label><label class="full">Review Headline *<input name="rtitle" [(ngModel)]="reviewDraft.title" required placeholder="e.g. Outstanding heat output and exceptional finish!"></label><label class="full">Review Comment / Content *<textarea name="rcomment" rows="4" [(ngModel)]="reviewDraft.comment" required placeholder="Detailed customer feedback and experience..."></textarea></label><div class="form-actions full"><button type="button" class="secondary" (click)="closeModal()">Cancel</button><button class="primary" [disabled]="savingReview()">{{savingReview()?'Saving…':'💾 Save Review'}}</button></div></form>}
 @if(modal()!.type==='stock'){<form (ngSubmit)="saveStock()" class="form-grid"><label class="full"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px"><span>Select Product to Adjust</span><small class="muted">{{filteredStockProducts().length}} products found</small></div><div style="display:flex;gap:8px;margin-bottom:6px"><input type="text" [ngModel]="stockProductSearch()" (ngModelChange)="stockProductSearch.set($event)" name="stockSearch" placeholder="Filter by product name or SKU..." style="flex:1;padding:7px 10px;font-size:0.84rem;border:1px solid #cbd5e1;border-radius:6px">@if(stockProductSearch()){<button type="button" class="secondary" (click)="stockProductSearch.set('')" style="padding:4px 8px;font-size:0.75rem">✕ Clear</button>}</div><select name="product" [(ngModel)]="stockDraft.productId" (ngModelChange)="onStockProductChange($event)" required><option [ngValue]="null">-- Choose a product ({{filteredStockProducts().length}} options) --</option>@for(p of filteredStockProducts();track p.id){<option [ngValue]="p.id">{{p.name}} (SKU: {{p.sku}}) — Current Stock: {{p.stock}}</option>}</select></label>@if(selectedStockProduct()?.variants?.length){<label class="full">Select Colour / Variant<select name="variantId" [(ngModel)]="stockDraft.variantId" required><option [ngValue]="null">-- Choose the exact variant to adjust --</option>@for(v of selectedStockProduct()!.variants;track v.id||v.variantSku||v.ean){<option [ngValue]="v.id">{{v.colour||'Standard'}} · {{v.heightMm||'—'}}×{{v.widthMm||'—'}} mm · {{v.variantSku||v.ean}} — Stock: {{v.stock}}</option>}</select></label>}<label>Movement Direction<select name="type" [(ngModel)]="stockDraft.type"><option value="ADD">Add Stock (+)</option><option value="REMOVE">Remove Stock (-)</option></select></label><label>Quantity<input name="qty" type="number" min="1" [(ngModel)]="stockDraft.quantity" required></label><label>Warehouse<input name="warehouse" [(ngModel)]="stockDraft.warehouse" placeholder="Main Warehouse" required></label><label>Reference / PO / RMA #<input name="ref" [(ngModel)]="stockDraft.reference" placeholder="e.g. PO-1042 or RMA-88"></label><label class="full">Reason / Audit Trail Note<input name="reason" [(ngModel)]="stockDraft.reason" required placeholder="e.g. Supplier delivery, Damaged stock write-off, Physical count correction"></label><div class="form-actions full"><button type="button" class="secondary" (click)="closeModal()">Cancel</button><button class="primary" [disabled]="saving()">{{saving()?'Recording & Syncing…':'Record adjustment'}}</button></div></form>}
 @if(modal()!.type==='content'){<div><div style="padding:16px 26px 0"><div class="cms-modal-tabs"><button type="button" [class.active]="contentEditorTab==='editor'" (click)="contentEditorTab='editor'">✍ Editor (HTML & Content)</button><button type="button" [class.active]="contentEditorTab==='preview'" (click)="contentEditorTab='preview'">👁 Live HTML Viewer</button></div></div>@if(contentEditorTab==='editor'){<form (ngSubmit)="saveContent()" class="form-grid" style="padding-top:6px"><label>Title<input name="title" [(ngModel)]="contentDraft.title" required placeholder="e.g. Terms & Conditions"></label><label>Slug<input name="slug" [(ngModel)]="contentDraft.slug" required placeholder="e.g. terms-and-conditions"></label><label>Type<select name="ctype" [(ngModel)]="contentDraft.type"><option>PAGE</option><option>LANDING_PAGE</option><option>BANNER</option><option>FAQ</option></select></label><label>Status<select name="cstatus" [(ngModel)]="contentDraft.status"><option>PUBLISHED</option><option>DRAFT</option></select></label><label class="full">SEO Title<input name="seo" [(ngModel)]="contentDraft.seoTitle" placeholder="Page title for search engines"></label><div class="full"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><label style="margin:0;font-size:0.75rem;font-weight:700">Page Content / HTML Markup</label><small class="muted">Supports rich HTML or plain text</small></div><div class="cms-toolbar"><button type="button" class="cms-toolbar-btn" (click)="insertTag('b')"><b>B</b></button><button type="button" class="cms-toolbar-btn" (click)="insertTag('i')"><i>I</i></button><button type="button" class="cms-toolbar-btn" (click)="insertTag('h3')">H3</button><button type="button" class="cms-toolbar-btn" (click)="insertTag('p')">&para; P</button><button type="button" class="cms-toolbar-btn" (click)="insertTag('ul')">• List</button><button type="button" class="cms-toolbar-btn" (click)="insertTag('quote')">&ldquo; Quote</button><button type="button" class="cms-toolbar-btn" (click)="insertTag('table')">⊞ Table</button><button type="button" class="cms-toolbar-btn" (click)="insertTag('link')">🔗 Contact Link</button></div><textarea name="body" rows="12" [(ngModel)]="contentDraft.body" style="font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:0.86rem;line-height:1.5;white-space:pre-wrap" placeholder="Enter page text, policy terms, FAQ content, or HTML tags..."></textarea></div><div class="full" style="background:#f9fafb;border:1px solid var(--line);border-radius:0.75rem;padding:16px;margin-top:6px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><div><strong style="font-size:0.82rem;color:var(--ink)">Official Document / PDF Attachment</strong><small class="d-block muted" style="font-size:0.68rem;margin-top:2px">Upload official PDF terms, policy documents, or warranty certificates. Synced to storefront for customer download.</small></div></div>@if(contentDraft.pdfFilename){<div class="cms-pdf-card"><div class="cms-pdf-info"><span style="font-size:1.6rem">📄</span><div><strong>{{contentDraft.pdfFilename}}</strong><small class="d-block" style="color:var(--green)">✓ Uploaded & Synced</small></div></div><div class="cms-pdf-actions"><a [href]="contentDraft.pdfUrl" target="_blank" class="mini-btn primary-mini" style="text-decoration:none">👁 View PDF</a><button type="button" class="mini-btn danger-mini" (click)="removeCmsPdf()">✕ Remove PDF</button></div></div>}<label class="upload-dropzone" [class.uploading]="uploadingPdf()" style="margin-top:10px;min-height:80px"><input type="file" accept="application/pdf,.pdf" (change)="uploadCmsPdf($event)" [disabled]="uploadingPdf()"><b>{{uploadingPdf()?'Uploading and syncing PDF document…':(contentDraft.pdfFilename?'Replace attached PDF file':'Choose or drop PDF document (.pdf)')}}</b><small>PDF format · up to 25 MB · instantly synced to Storefront</small></label></div><div class="form-actions full"><button type="button" class="secondary" (click)="closeModal()">Cancel</button><button class="primary" [disabled]="saving()||uploadingPdf()">{{saving()?'Saving…':(contentDraft.id?'💾 Update & Sync':'＋ Create & Sync')}}</button></div></form>}@if(contentEditorTab==='preview'){<div style="padding:10px 26px 24px"><div style="margin-bottom:16px;display:flex;justify-content:space-between;align-items:center"><div><span class="eyebrow">{{contentDraft.type||'PAGE'}}</span><h2 style="margin:4px 0">{{contentDraft.title||'Untitled Page'}}</h2><small class="muted">Slug: <code>/{{contentDraft.slug||'slug'}}</code></small></div><span class="badge" [class.green]="contentDraft.status==='PUBLISHED'">{{contentDraft.status||'DRAFT'}}</span></div>@if(contentDraft.pdfFilename){<div class="cms-pdf-card" style="margin-bottom:16px"><div class="cms-pdf-info"><span style="font-size:1.4rem">📄</span><div><strong>Attached Official PDF: {{contentDraft.pdfFilename}}</strong><small class="d-block" style="color:var(--green)">Available for customer view & download on storefront</small></div></div><a [href]="contentDraft.pdfUrl" target="_blank" class="mini-btn primary-mini" style="text-decoration:none">👁 View PDF</a></div>}<div class="cms-live-preview-body" [innerHTML]="renderCmsHtml(contentDraft.body)"></div><div class="form-actions" style="margin-top:20px"><button type="button" class="secondary" (click)="contentEditorTab='editor'">← Back to Editor</button><button type="button" class="primary" (click)="saveContent()" [disabled]="saving()||uploadingPdf()">{{saving()?'Saving…':'💾 Save & Sync Page'}}</button></div></div>}</div>}
 @if(modal()!.type==='htmlViewer'){<div style="padding:20px 26px 24px"><div style="margin-bottom:16px;display:flex;justify-content:space-between;align-items:center"><div><span class="eyebrow">{{modal()!.data?.type||'PAGE'}}</span><h2 style="margin:4px 0">{{modal()!.data?.title}}</h2><small class="muted">Slug: <code>/{{modal()!.data?.slug}}</code></small></div><span class="badge" [class.green]="modal()!.data?.status==='PUBLISHED'">{{modal()!.data?.status}}</span></div>@if(modal()!.data?.pdfFilename){<div class="cms-pdf-card" style="margin-bottom:16px"><div class="cms-pdf-info"><span style="font-size:1.4rem">📄</span><div><strong>Attached PDF: {{modal()!.data.pdfFilename}}</strong><small class="d-block" style="color:var(--green)">Synchronized with Storefront</small></div></div><a [href]="modal()!.data.pdfUrl" target="_blank" class="mini-btn primary-mini" style="text-decoration:none">👁 View / Download PDF</a></div>}<div class="cms-live-preview-body" style="max-height:55vh;overflow-y:auto" [innerHTML]="renderCmsHtml(modal()!.data?.body)"></div><div class="form-actions" style="margin-top:20px"><button type="button" class="secondary" (click)="closeModal()">Close Viewer</button><button type="button" class="primary" (click)="editContent(modal()!.data)">✏ Edit Page</button></div></div>}

 @if(modal()!.type==='dispatchOrder'){<form (ngSubmit)="saveDispatch()" class="form-grid"><div class="full"><strong>Dispatch Consignment for {{orderDraft.orderNumber}}</strong><small class="d-block text-muted">Customer: {{orderDraft.customerName}} ({{orderDraft.customerEmail}})</small></div><label>Order Status<select name="ordStatus" [(ngModel)]="orderDraft.orderStatus"><option value="PROCESSING">PROCESSING</option><option value="DISPATCHED">DISPATCHED</option><option value="DELIVERED">DELIVERED</option><option value="CANCELLED">CANCELLED</option></select></label><label>Fulfilment Status<select name="fulStatus" [(ngModel)]="orderDraft.fulfilmentStatus"><option value="UNFULFILLED">UNFULFILLED</option><option value="ALLOCATED">ALLOCATED</option><option value="DISPATCHED">DISPATCHED</option><option value="DELIVERED">DELIVERED</option></select></label><label>Courier Carrier<input name="carrier" [(ngModel)]="orderDraft.carrier" placeholder="DPD Express 24, Royal Mail 48, etc."></label><label>Tracking Consignment Number<input name="tracking" [(ngModel)]="orderDraft.trackingNumber" placeholder="e.g. DPD-GB-9842104"></label><label class="full">Estimated Delivery Window<input name="estDelivery" [(ngModel)]="orderDraft.estimatedDelivery" placeholder="Tomorrow, 10:30 AM – 1:30 PM"></label><label class="full">Fulfillment Warehouse<input name="wh" [(ngModel)]="orderDraft.warehouse" placeholder="Main Central Depot Leeds"></label><div class="form-actions full"><button type="button" class="secondary" (click)="closeModal()">Cancel</button><button class="primary" [disabled]="saving()">{{saving()?'Saving…':'Save'}}</button></div></form>}
  @if(modal()!.type==='promotion'){<form (ngSubmit)="savePromotion()" class="form-grid"><label>Coupon Code<input name="pcode" [(ngModel)]="promoDraft.code" style="text-transform:uppercase" placeholder="e.g. SUMMER15" required></label><label>Display Label<input name="plabel" [(ngModel)]="promoDraft.label" placeholder="e.g. 15% Summer Radiator Sale" required></label><label>Discount Type<select name="ptype" [(ngModel)]="promoDraft.discountType"><option value="PERCENT">Percentage (%) Off</option><option value="AMOUNT">Fixed Amount (£) Off</option><option value="FREE_SHIPPING">Free Shipping Voucher</option></select></label><label>Discount Value<input type="number" name="pval" [(ngModel)]="promoDraft.discountValue" placeholder="10 (for 10% or £10)"></label><label>Min Basket (£)<input type="number" name="pmin" [(ngModel)]="promoMinBasket" placeholder="0 for no minimum"></label><label>Active Status<select name="pact" [(ngModel)]="promoDraft.active"><option [ngValue]="true">Active & Usable</option><option [ngValue]="false">Paused / Inactive</option></select></label><div class="form-actions full"><button type="button" class="secondary" (click)="closeModal()">Cancel</button><button class="primary" [disabled]="saving()">{{saving()?'Saving…':'💾 Save & Sync to Storefront'}}</button></div></form>}
  @if(modal()!.type==='inquiryDetails'){<div style="padding:20px 24px 24px;display:flex;flex-direction:column;gap:16px"><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;border-bottom:1px solid #e2e8f0;padding-bottom:12px"><div><span class="eyebrow">TICKET #{{selectedInquiry()?.ticketNumber || ('TKT-' + selectedInquiry()?.id)}}</span><h3 style="margin:4px 0 2px">{{selectedInquiry()?.category || 'Customer Inquiry / Claim'}}</h3><small class="muted">Submitted: {{selectedInquiry()?.createdAt|date:'medium'}}</small></div><span class="status" [attr.data-status]="selectedInquiry()?.status">{{pretty(selectedInquiry()?.status)}}</span></div>@if(selectedInquiry()?.orderVerified){<div class="verification-card verified"><div style="display:flex;justify-content:space-between;align-items:center"><strong style="color:#166534;font-size:0.92rem">✓ Genuine Verified Store Purchase</strong><span class="badge green">Order #{{selectedInquiry()?.orderNumber}}</span></div><dl class="detail-grid" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-top:10px"><div><dt>Order Placed</dt><dd>{{selectedInquiry()?.verifiedOrder?.createdAt|date:'medium'}}</dd></div><div><dt>Order Total</dt><dd><strong>{{selectedInquiry()?.verifiedOrder?.totalMinor/100|currency:'GBP'}}</strong></dd></div><div><dt>Customer on Order</dt><dd>{{selectedInquiry()?.verifiedOrder?.customerName}}</dd></div><div><dt>Order Email</dt><dd>{{selectedInquiry()?.verifiedOrder?.customerEmail}}</dd></div><div><dt>Email Verification</dt><dd><span [style.color]="selectedInquiry()?.emailMatchesOrder?'#166534':'#b45309'">{{selectedInquiry()?.emailMatchesOrder?'✓ Matches Inquiry Email':'⚠️ Different from Inquiry Email'}}</span></dd></div><div><dt>Fulfilment</dt><dd><span class="status" [attr.data-status]="selectedInquiry()?.verifiedOrder?.orderStatus">{{pretty(selectedInquiry()?.verifiedOrder?.orderStatus)}}</span></dd></div></dl></div>}@else if(selectedInquiry()?.hasOrderNumber && !selectedInquiry()?.orderVerified){<div class="verification-card unverified"><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px"><div><strong style="color:#991b1b;font-size:0.92rem">⚠️ Unverified Purchase: Order Not Found in System</strong><p style="margin:4px 0 0;font-size:0.82rem;color:#7f1d1d">Customer provided order reference <code>#{{selectedInquiry()?.orderNumber}}</code>, but no matching order exists in store orders. This query may be unverified or invalid.</p></div><button type="button" class="reject-btn" style="white-space:nowrap;padding:7px 12px;font-size:0.75rem" (click)="rejectInquiryAsUnverified()">✕ Reject Ticket as Unverified</button></div></div>}@else{<div class="verification-card none"><strong style="color:#475569;font-size:0.88rem">ℹ️ Pre-Purchase / General Inquiry</strong><p style="margin:2px 0 0;font-size:0.8rem;color:#64748b">No order reference provided by customer.</p></div>}<div class="panel" style="background:#f8fafc;padding:16px;border-radius:8px;border:1px solid #e2e8f0"><h4 style="margin:0 0 10px;font-size:0.92rem;color:#475569">Customer & Order Details</h4><dl class="detail-grid" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin:0"><div><dt>Customer Name</dt><dd><strong>{{selectedInquiry()?.name || selectedInquiry()?.customerName || 'Customer'}}</strong></dd></div><div><dt>Email</dt><dd><a [href]="'mailto:' + (selectedInquiry()?.email || selectedInquiry()?.customerEmail)">{{selectedInquiry()?.email || selectedInquiry()?.customerEmail || '—'}}</a></dd></div><div><dt>Phone / WhatsApp</dt><dd><a *ngIf="selectedInquiry()?.phone || selectedInquiry()?.customerPhone" [href]="'tel:' + (selectedInquiry()?.phone || selectedInquiry()?.customerPhone)">📞 {{selectedInquiry()?.phone || selectedInquiry()?.customerPhone}}</a><span *ngIf="!selectedInquiry()?.phone && !selectedInquiry()?.customerPhone">—</span></dd></div><div><dt>Order Reference</dt><dd><strong *ngIf="selectedInquiry()?.orderNumber" [style.color]="selectedInquiry()?.orderVerified?'#16a34a':'#dc2626'">#{{selectedInquiry()?.orderNumber}}</strong><span *ngIf="!selectedInquiry()?.orderNumber" class="muted">None (General Inquiry)</span></dd></div><div><dt>Product / Part</dt><dd><span *ngIf="selectedInquiry()?.productName">📦 {{selectedInquiry()?.productName}} <code *ngIf="selectedInquiry()?.productSku">({{selectedInquiry()?.productSku}})</code></span><span *ngIf="!selectedInquiry()?.productName" class="muted">—</span></dd></div></dl></div><div class="panel" style="background:#fff;padding:16px;border:1px solid #e2e8f0;border-radius:8px"><h4 style="margin:0 0 8px;font-size:0.92rem;color:#475569">Customer Inquiry & Defect Description</h4><p style="white-space:pre-wrap;line-height:1.6;margin:0;font-size:0.92rem;color:#1e293b">{{selectedInquiry()?.message}}</p></div>@if(selectedInquiry()?.attachmentUrl){<div class="panel" style="background:#fff;padding:16px;border:1px solid #e2e8f0;border-radius:8px"><h4 style="margin:0 0 10px;font-size:0.92rem;color:#475569">📎 Evidence Attachment (Photo / Document)</h4>@if(isImage(selectedInquiry()?.attachmentUrl)){<div style="display:flex;align-items:flex-start;gap:16px"><a [href]="selectedInquiry()?.attachmentUrl" target="_blank" title="Click to view full photo"><img [src]="selectedInquiry()?.attachmentUrl" alt="Customer Attachment" (error)="onThumbError($event)" style="max-width:260px;max-height:200px;object-fit:contain;border-radius:6px;border:1px solid #cbd5e1;box-shadow:0 2px 4px rgba(0,0,0,0.06)"></a><div><strong>{{selectedInquiry()?.attachmentFilename || 'Attached Photo'}}</strong><p class="muted" style="font-size:0.82rem;margin:4px 0 10px">Customer provided photo evidence of issue/product.</p><a [href]="selectedInquiry()?.attachmentUrl" target="_blank" class="mini-btn secondary-mini" style="text-decoration:none">🔍 Open Full Photo in New Tab</a></div></div>}@else{<div style="display:flex;align-items:center;gap:12px"><span style="font-size:2rem">📄</span><div><strong>{{selectedInquiry()?.attachmentFilename || 'Attached PDF Document'}}</strong><p class="muted" style="font-size:0.82rem;margin:2px 0 8px">Customer uploaded PDF invoice or documentation.</p><a [href]="selectedInquiry()?.attachmentUrl" target="_blank" class="mini-btn primary-mini" style="text-decoration:none">👁 View Document</a></div></div>}</div>}<div class="panel" [style.background]="inquiryDetailStatus==='REJECTED'?'#fef2f2':'#f0fdf4'" [style.borderColor]="inquiryDetailStatus==='REJECTED'?'#fca5a5':'#bbf7d0'" style="padding:16px;border:1px solid;border-radius:8px"><h4 [style.color]="inquiryDetailStatus==='REJECTED'?'#991b1b':'#166534'" style="margin:0 0 6px;font-size:0.92rem">Specialist Resolution & Response Notes</h4><small class="muted" style="display:block;margin-bottom:8px">These notes are visible to the customer when they track their ticket on the Storefront.</small><textarea [(ngModel)]="inquiryResolutionNote" rows="3" placeholder="Provide troubleshooting advice, warranty replacement tracking, or rejection reason..." style="width:100%;box-sizing:border-box"></textarea><div style="margin-top:12px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><label style="margin:0;font-size:0.88rem;display:flex;align-items:center;gap:6px">Update Status:<select [(ngModel)]="inquiryDetailStatus" style="padding:4px 8px;font-size:0.88rem"><option value="PENDING">PENDING</option><option value="CONTACTED">CONTACTED (In Progress)</option><option value="RESOLVED">RESOLVED</option><option value="REJECTED">REJECTED (Unverified / Invalid)</option><option value="CLOSED">CLOSED</option></select></label><button type="button" class="primary" [disabled]="saving()" (click)="saveInquiryResolution()">{{saving()?'Saving…':'💾 Save & Sync Update to Customer'}}</button></div></div><div class="form-actions" style="margin-top:12px"><button type="button" class="secondary" (click)="closeModal()">Close</button></div></div>}


  @if(modal()!.type==='blog'){<form (ngSubmit)="saveBlog()" class="form-grid"><label class="full">Article Title<input name="blogTitle" [(ngModel)]="blogDraft.title" (input)="autoGenerateSlug()" required placeholder="e.g. How to Bleed a Radiator"></label><label>Slug<input name="blogSlug" [(ngModel)]="blogDraft.slug" required placeholder="e.g. how-to-bleed-a-radiator"></label><label>Category<input name="blogCategory" [(ngModel)]="blogDraft.category" required placeholder="e.g. Buying Guides, Radiators & Heating"></label><label>Author<input name="blogAuthor" [(ngModel)]="blogDraft.author" required placeholder="e.g. THP Heating Specialist"></label><label>Read Time (Minutes)<input name="blogReadTime" type="number" min="1" [(ngModel)]="blogDraft.readTimeMinutes"></label><label>Publication Date<input name="blogDate" [(ngModel)]="blogDraft.publishedAt" placeholder="e.g. 15 Oct 2026"></label><label>Status<select name="blogStatus" [(ngModel)]="blogDraft.status"><option value="PUBLISHED">PUBLISHED (Visible & Synced)</option><option value="DRAFT">DRAFT (Admin Only)</option></select></label><label class="full">Cover Image URL<input name="blogCover" type="url" [(ngModel)]="blogDraft.coverImage" placeholder="https://example.com/image.jpg"></label><label class="full">Excerpt Summary<textarea name="blogExcerpt" rows="3" [(ngModel)]="blogDraft.excerpt" placeholder="Brief summary of the article for listings..."></textarea></label><label class="full">Tags (comma-separated)<input name="blogTags" [(ngModel)]="blogDraft.tags" placeholder="e.g. Radiators, BTU, Heating Advice"></label><label class="full">HTML Content Body<textarea name="blogContent" rows="12" [(ngModel)]="blogDraft.content" required placeholder="Full HTML article content..." style="font-family:monospace;font-size:0.85rem"></textarea></label><div class="form-actions full"><button type="button" class="secondary" (click)="closeModal()">Cancel</button><button type="submit" class="primary" [disabled]="savingBlog()">{{savingBlog()?'Saving…':'💾 Save & Sync Article'}}</button></div></form>}

  @if(modal()!.type==='banner'){<form (ngSubmit)="saveBanner()" class="form-grid">@if(bannerDraft.imageUrl){<div class="product-edit-preview full" style="display:flex;align-items:center;gap:16px;background:#f8fafc;padding:12px 16px;border-radius:8px;border:1px solid #e2e8f0">@if(isVideoUrl(bannerDraft.imageUrl)){<video [src]="bannerDraft.imageUrl" autoplay muted loop playsinline [muted]="true" style="width:120px;height:70px;object-fit:cover;border-radius:6px;border:1px solid #cbd5e1;background:#0f172a"></video>}@else{<img [src]="bannerDraft.imageUrl" [alt]="bannerDraft.title" style="width:120px;height:70px;object-fit:cover;border-radius:6px;border:1px solid #cbd5e1">}<div style="flex:1"><strong style="font-size:0.92rem;display:block">{{isVideoUrl(bannerDraft.imageUrl) ? 'Banner Video Preview' : isGifUrl(bannerDraft.imageUrl) ? 'Banner GIF Preview' : 'Banner Image Preview'}}</strong><small class="muted" style="word-break:break-all">{{bannerDraft.imageUrl}}</small></div>@if(!isVideoUrl(bannerDraft.imageUrl) && !isGifUrl(bannerDraft.imageUrl)){<button type="button" class="secondary" (click)="cropExistingBanner()" style="padding:6px 12px;font-size:0.8rem">✂ Recrop Image</button>}<button type="button" class="delete-btn" (click)="bannerDraft.imageUrl=''" style="padding:6px 12px;font-size:0.8rem">✕ Remove</button></div>}<label class="full">Banner Section / Placement *<select name="btype" [(ngModel)]="bannerDraft.type"><option value="BANNER">Top Hero Slider Banner</option><option value="CAMPAIGN_BANNER">Second Campaign Banner (Dual Cards)</option></select></label><label class="full">Eyebrow Tag (Kicker)<input name="btag" [(ngModel)]="bannerDraft.tag" placeholder="e.g. ✦ BRITISH HEATING & LUXURY BATHROOMS · 2026 or DESIGN-LED HEATING"></label><label class="full">Banner Headline (Title) *<input name="btitle" [(ngModel)]="bannerDraft.title" required placeholder="e.g. Designer Radiators or Luxury Heating Built for Considered Homes."></label><label class="full">Subtitle / Body Description<textarea name="bbody" rows="3" [(ngModel)]="bannerDraft.body" placeholder="e.g. Architectural warmth in statement finishes with superior heat outputs..."></textarea></label><label>Primary Button Text<input name="bbtnText" [(ngModel)]="bannerDraft.buttonText" placeholder="e.g. Shop Collection → or Explore Heating Range →"></label><label>Target Link / Section Anchor<input name="blinkUrl" [(ngModel)]="bannerDraft.linkUrl" placeholder="e.g. /category/Radiators or #new-arrivals"></label><label>Slide Order (Position)<input type="number" min="1" step="1" name="bsortOrder" [(ngModel)]="bannerDraft.sortOrder" placeholder="1"></label><label>Publication Status<select name="bstatus" [(ngModel)]="bannerDraft.status"><option value="PUBLISHED">PUBLISHED (Active on Storefront)</option><option value="DRAFT">DRAFT (Hidden from Storefront)</option></select></label><div class="full image-upload-field"><span>Banner Background — Image, GIF or Video</span><div style="display:flex;gap:10px;align-items:center;margin-top:6px;flex-wrap:wrap"><input name="bimgUrl" type="text" [(ngModel)]="bannerDraft.imageUrl" placeholder="https://... or /api/product-images/..." style="flex:1;min-width:200px"><input type="file" #bannerFileInput accept="image/jpeg,image/png,image/webp" (change)="onBannerFileSelected($event)" style="display:none"><button type="button" class="primary" (click)="bannerFileInput.click()" style="white-space:nowrap;padding:10px 14px;display:flex;align-items:center;gap:6px"><span>✂</span> Upload &amp; Crop Banner</button><input type="file" #bannerMediaInput accept="video/mp4,video/webm,image/gif" (change)="onBannerMediaSelected($event)" style="display:none"><button type="button" class="secondary" [disabled]="uploadingBannerMedia()" (click)="bannerMediaInput.click()" style="white-space:nowrap;padding:10px 14px">{{uploadingBannerMedia() ? 'Uploading… ' + bannerMediaProgress() + '%' : '🎬 Upload Video / GIF'}}</button><button type="button" class="secondary" (click)="openMediaPicker('banner')" style="white-space:nowrap;padding:10px 14px">🖼 Pick Media</button></div><small class="muted" style="display:block;margin-top:6px">Video: MP4 or WebM, up to 30 MB — plays muted on a loop (keep it under 15 seconds and about 5 MB for fast loading). GIF: up to 15 MB, shown without cropping. Visitors who turn off motion in their device settings see the plain background colour instead of the video.</small></div><div class="form-actions full"><button type="button" class="secondary" (click)="closeModal()">Cancel</button><button type="submit" class="primary" [disabled]="savingBanner()">{{savingBanner()?'Saving & Syncing…':'💾 Save Banner & Sync'}}</button></div></form>}

  @if(modal()!.type==='navMenu'){
    <form (ngSubmit)="saveNavMenu()" style="display:flex;flex-direction:column;gap:18px">
      <!-- TAB NAVIGATION -->
      <div style="display:flex;gap:8px;border-bottom:1px solid #e2e8f0;padding-bottom:10px;flex-wrap:wrap">
        <button type="button" class="tab-btn" [class.active]="navMenuDraftTab==='general'" (click)="navMenuDraftTab='general'">1. Department & Icon</button>
        <button type="button" class="tab-btn" [class.active]="navMenuDraftTab==='filters'" (click)="navMenuDraftTab='filters'">2. Dynamic Filters for this Menu</button>
        <button type="button" class="tab-btn" [class.active]="navMenuDraftTab==='columns'" (click)="navMenuDraftTab='columns'">3. Submenu Columns & Links ({{navMenuDraft.columns?.length||0}})</button>
        <button type="button" class="tab-btn" [class.active]="navMenuDraftTab==='promo'" (click)="navMenuDraftTab='promo'">4. Mega-Menu Promo Card</button>
      </div>

      <!-- TAB 1: GENERAL & CATEGORY IMAGE -->
      @if(navMenuDraftTab === 'general'){
        <div class="form-grid">
          @if(navMenuDraft.imageUrl){
            <div class="product-edit-preview full" style="display:flex;align-items:center;gap:16px;background:#f8fafc;padding:12px 16px;border-radius:8px;border:1px solid #e2e8f0">
              <img [src]="navMenuDraft.imageUrl" [alt]="navMenuDraft.title" style="width:120px;height:75px;object-fit:cover;border-radius:6px;border:1px solid #cbd5e1">
              <div style="flex:1">
                <strong style="font-size:0.92rem;display:block;color:#0f172a">Category Featured Image Preview</strong>
                <small class="muted" style="word-break:break-all">{{navMenuDraft.imageUrl}}</small>
              </div>
              <button type="button" class="secondary" (click)="cropExistingNavImage()" style="padding:6px 12px;font-size:0.8rem">✂ Recrop</button>
              <button type="button" class="delete-btn" (click)="navMenuDraft.imageUrl=''" style="padding:6px 12px;font-size:0.8rem">✕ Remove</button>
            </div>
          }
          <div class="full image-upload-field">
            <span style="font-size:0.84rem;font-weight:600;color:#334155;display:block;margin-bottom:4px">Category Featured / Department Banner Image</span>
            <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
              <input name="nmImgUrl" type="text" [(ngModel)]="navMenuDraft.imageUrl" placeholder="https://... or /api/product-images/..." style="flex:1;min-width:200px">
              <input type="file" #navFileInput accept="image/jpeg,image/png,image/webp" (change)="onNavCategoryFileSelected($event)" style="display:none">
              <button type="button" class="primary" (click)="navFileInput.click()" style="white-space:nowrap;padding:10px 14px;display:flex;align-items:center;gap:6px">
                <span>✂</span> Upload &amp; Crop Image
              </button>
              <button type="button" class="secondary" (click)="openMediaPicker('navCategory', null, navMenuDraft.category)" style="white-space:nowrap;padding:10px 14px;display:flex;align-items:center;gap:6px">
                <span>🖼</span> Pick Image
              </button>
            </div>
            <small class="muted" style="display:block;margin-top:4px">Used as department header visual and category card thumbnail across storefront.</small>
          </div>

          <label>Menu Title *<input name="nmTitle" [(ngModel)]="navMenuDraft.title" required placeholder="e.g. Bathroom Suites"></label>
          <label>Mapped Product Category *<input name="nmCategory" [(ngModel)]="navMenuDraft.category" required placeholder="e.g. Bathrooms"></label>
          <label>Department Icon (Emoji / Symbol)<input name="nmIcon" [(ngModel)]="navMenuDraft.icon" placeholder="e.g. 🛁, 🔥, ⚡, ⚙"></label>
          <label>Kicker Badge (Optional)<input name="nmBadge" [(ngModel)]="navMenuDraft.badge" placeholder="e.g. HOT, NEW, SALE"></label>
          <label>Menu ID (Slug)<input name="nmId" [(ngModel)]="navMenuDraft.menuId" placeholder="e.g. bathroom-suites"></label>
          <label>Sort Position Order<input name="nmSort" type="number" min="1" [(ngModel)]="navMenuDraft.sortOrder"></label>
          <label class="full">Status<select name="nmStatus" [(ngModel)]="navMenuDraft.status"><option value="PUBLISHED">PUBLISHED (Visible in Storefront Header)</option><option value="DRAFT">DRAFT (Hidden)</option></select></label>
          <label class="full">Department Description (Introductory Copy)<textarea name="nmDesc" rows="3" [(ngModel)]="navMenuDraft.description" placeholder="Transform your bathroom with luxury heated towel warmers..."></textarea></label>
        </div>
      }

      <!-- TAB 2: DYNAMIC FILTERS & VISUAL SUBCATEGORIES -->
      @if(navMenuDraftTab === 'filters'){
        <div style="display:flex;flex-direction:column;gap:20px">
          <div style="background:linear-gradient(135deg,#eff6ff 0%,#f0fdf4 100%);border:1px solid #bfdbfe;border-radius:10px;padding:16px;color:#1e40af">
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:4px">
              <span style="font-size:1.3rem">🎯</span>
              <strong style="font-size:0.95rem;color:#1e3a8a">Per-Department Dynamic Storefront Filtering</strong>
            </div>
            <p style="margin:0;font-size:0.84rem;line-height:1.5;color:#334155">
              Customize which sidebar filter cards and visual subcategory pills appear when customers browse <strong>{{navMenuDraft.title || 'this department'}}</strong>. Radiator-specific filters (like Convector Panel Types DF/SF and BTU) can be turned off for Bathroom or Valve departments, keeping customer filtering clean and relevant.
            </p>
          </div>

          <!-- SECTION 1: BUILT-IN DYNAMIC FILTER TOGGLES -->
          <div style="background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:18px">
            <div style="margin-bottom:14px">
              <strong style="font-size:0.94rem;color:#0f172a;display:block">Standard Filter Modules</strong>
              <small class="muted">Enable or disable specific filter cards for this department's storefront sidebar.</small>
            </div>

            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px">
              
              <!-- Price Filter Card -->
              <div class="filter-toggle-card" [class.enabled]="navMenuDraft.filterOptions.showPriceFilter" (click)="navMenuDraft.filterOptions.showPriceFilter = !navMenuDraft.filterOptions.showPriceFilter">
                <div style="display:flex;justify-content:space-between;align-items:center;width:100%">
                  <div style="display:flex;align-items:center;gap:10px">
                    <span class="filter-icon">💷</span>
                    <div>
                      <strong style="font-size:0.88rem;display:block;color:#0f172a">Price Range</strong>
                      <small class="muted" style="font-size:0.75rem">Min/Max slider & price brackets</small>
                    </div>
                  </div>
                  <span class="filter-status-pill" [class.active]="navMenuDraft.filterOptions.showPriceFilter">
                    {{navMenuDraft.filterOptions.showPriceFilter ? 'Active' : 'Off'}}
                  </span>
                </div>
              </div>

              <!-- In-Stock Filter Card -->
              <div class="filter-toggle-card" [class.enabled]="navMenuDraft.filterOptions.showAvailabilityFilter" (click)="navMenuDraft.filterOptions.showAvailabilityFilter = !navMenuDraft.filterOptions.showAvailabilityFilter">
                <div style="display:flex;justify-content:space-between;align-items:center;width:100%">
                  <div style="display:flex;align-items:center;gap:10px">
                    <span class="filter-icon">📦</span>
                    <div>
                      <strong style="font-size:0.88rem;display:block;color:#0f172a">In-Stock Only</strong>
                      <small class="muted" style="font-size:0.75rem">Ready to dispatch filter</small>
                    </div>
                  </div>
                  <span class="filter-status-pill" [class.active]="navMenuDraft.filterOptions.showAvailabilityFilter">
                    {{navMenuDraft.filterOptions.showAvailabilityFilter ? 'Active' : 'Off'}}
                  </span>
                </div>
              </div>

              <!-- Brand Filter Card -->
              <div class="filter-toggle-card" [class.enabled]="navMenuDraft.filterOptions.showBrandFilter" (click)="navMenuDraft.filterOptions.showBrandFilter = !navMenuDraft.filterOptions.showBrandFilter">
                <div style="display:flex;justify-content:space-between;align-items:center;width:100%">
                  <div style="display:flex;align-items:center;gap:10px">
                    <span class="filter-icon">🏷️</span>
                    <div>
                      <strong style="font-size:0.88rem;display:block;color:#0f172a">Brand / Manufacturer</strong>
                      <small class="muted" style="font-size:0.75rem">Terma, Hearth, Reina, etc.</small>
                    </div>
                  </div>
                  <span class="filter-status-pill" [class.active]="navMenuDraft.filterOptions.showBrandFilter">
                    {{navMenuDraft.filterOptions.showBrandFilter ? 'Active' : 'Off'}}
                  </span>
                </div>
              </div>

              <!-- Colour Filter Card -->
              <div class="filter-toggle-card" [class.enabled]="navMenuDraft.filterOptions.showColourFilter" (click)="navMenuDraft.filterOptions.showColourFilter = !navMenuDraft.filterOptions.showColourFilter">
                <div style="display:flex;justify-content:space-between;align-items:center;width:100%">
                  <div style="display:flex;align-items:center;gap:10px">
                    <span class="filter-icon">🎨</span>
                    <div>
                      <strong style="font-size:0.88rem;display:block;color:#0f172a">Colour Swatches</strong>
                      <small class="muted" style="font-size:0.75rem">Chrome, White, Black, Anthracite</small>
                    </div>
                  </div>
                  <span class="filter-status-pill" [class.active]="navMenuDraft.filterOptions.showColourFilter">
                    {{navMenuDraft.filterOptions.showColourFilter ? 'Active' : 'Off'}}
                  </span>
                </div>
              </div>

              <!-- BTU Filter Card -->
              <div class="filter-toggle-card" [class.enabled]="navMenuDraft.filterOptions.showBtuFilter" (click)="navMenuDraft.filterOptions.showBtuFilter = !navMenuDraft.filterOptions.showBtuFilter">
                <div style="display:flex;justify-content:space-between;align-items:center;width:100%">
                  <div style="display:flex;align-items:center;gap:10px">
                    <span class="filter-icon">🔥</span>
                    <div>
                      <strong style="font-size:0.88rem;display:block;color:#0f172a">Heat Output (BTU)</strong>
                      <small class="muted" style="font-size:0.75rem">Thermal wattage & BTU brackets</small>
                    </div>
                  </div>
                  <span class="filter-status-pill" [class.active]="navMenuDraft.filterOptions.showBtuFilter">
                    {{navMenuDraft.filterOptions.showBtuFilter ? 'Active' : 'Off'}}
                  </span>
                </div>
              </div>

              <!-- Convector Panel Type Filter Card -->
              <div class="filter-toggle-card" [class.enabled]="navMenuDraft.filterOptions.showPanelTypeFilter" (click)="navMenuDraft.filterOptions.showPanelTypeFilter = !navMenuDraft.filterOptions.showPanelTypeFilter">
                <div style="display:flex;justify-content:space-between;align-items:center;width:100%">
                  <div style="display:flex;align-items:center;gap:10px">
                    <span class="filter-icon">📐</span>
                    <div>
                      <strong style="font-size:0.88rem;display:block;color:#0f172a">Convector Panel Types</strong>
                      <small class="muted" style="font-size:0.75rem">DF (Type 22), SF (Type 11), TS</small>
                    </div>
                  </div>
                  <span class="filter-status-pill" [class.active]="navMenuDraft.filterOptions.showPanelTypeFilter">
                    {{navMenuDraft.filterOptions.showPanelTypeFilter ? 'Active' : 'Off'}}
                  </span>
                </div>
              </div>

              <!-- Height Sizing Filter Card -->
              <div class="filter-toggle-card" [class.enabled]="navMenuDraft.filterOptions.showHeightFilter" (click)="navMenuDraft.filterOptions.showHeightFilter = !navMenuDraft.filterOptions.showHeightFilter">
                <div style="display:flex;justify-content:space-between;align-items:center;width:100%">
                  <div style="display:flex;align-items:center;gap:10px">
                    <span class="filter-icon">📏</span>
                    <div>
                      <strong style="font-size:0.88rem;display:block;color:#0f172a">Height Sizing</strong>
                      <small class="muted" style="font-size:0.75rem">300mm to 1800mm dimensions</small>
                    </div>
                  </div>
                  <span class="filter-status-pill" [class.active]="navMenuDraft.filterOptions.showHeightFilter">
                    {{navMenuDraft.filterOptions.showHeightFilter ? 'Active' : 'Off'}}
                  </span>
                </div>
              </div>

              <!-- Fuel Type Filter Card -->
              <div class="filter-toggle-card" [class.enabled]="navMenuDraft.filterOptions.showFuelTypeFilter" (click)="navMenuDraft.filterOptions.showFuelTypeFilter = !navMenuDraft.filterOptions.showFuelTypeFilter">
                <div style="display:flex;justify-content:space-between;align-items:center;width:100%">
                  <div style="display:flex;align-items:center;gap:10px">
                    <span class="filter-icon">⚡</span>
                    <div>
                      <strong style="font-size:0.88rem;display:block;color:#0f172a">Fuel Type</strong>
                      <small class="muted" style="font-size:0.75rem">Central Heating, Electric, Dual Fuel</small>
                    </div>
                  </div>
                  <span class="filter-status-pill" [class.active]="navMenuDraft.filterOptions.showFuelTypeFilter">
                    {{navMenuDraft.filterOptions.showFuelTypeFilter ? 'Active' : 'Off'}}
                  </span>
                </div>
              </div>

            </div>
          </div>

          <!-- SECTION 2: DYNAMIC SUBCATEGORIES WITH IMAGES & MEDIA PICKER -->
          <div style="background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:18px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;flex-wrap:wrap;gap:10px">
              <div>
                <div style="display:flex;align-items:center;gap:8px">
                  <span style="font-size:1.15rem">🖼️</span>
                  <strong style="font-size:0.95rem;color:#0f172a">Subcategories with Images & Media Picker</strong>
                  <span class="badge blue">{{navMenuDraft.filterOptions.subcategories?.length || 0}} Subcategories</span>
                </div>
                <small class="muted" style="display:block;margin-top:2px">
                  These appear as interactive visual cards with images above the product catalogue, and as filter options in the sidebar.
                </small>
              </div>
              <button type="button" class="primary" (click)="addSubcategoryItem()" style="padding:8px 14px;font-size:0.84rem;display:flex;align-items:center;gap:6px">
                <span>＋</span> Add Subcategory
              </button>
            </div>

            <!-- Subcategories Cards List -->
            <div style="display:flex;flex-direction:column;gap:12px">
              @for(sub of navMenuDraft.filterOptions.subcategories;track $index;let sIdx=$index){
                <div class="subcategory-edit-card">
                  
                  <!-- Left: Thumbnail Preview & Pick Media -->
                  <div style="display:flex;flex-direction:column;align-items:center;gap:6px;width:104px;flex-shrink:0">
                    <div style="width:72px;height:72px;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;display:flex;align-items:center;justify-content:center;overflow:hidden;position:relative">
                      @if(sub.imageUrl){
                        <img [src]="sub.imageUrl" [alt]="sub.label || 'Subcategory'" (error)="onImgError($event)" style="width:100%;height:100%;object-fit:cover">
                      }@else{
                        <span style="font-size:1.8rem;color:#94a3b8">🖼️</span>
                      }
                    </div>
                    <div style="display:flex;flex-direction:column;gap:3px;width:100%">
                      <button type="button" class="secondary" (click)="openMediaPicker('subcategory', sub, navMenuDraft.category)" style="font-size:0.72rem;padding:3px 6px;width:100%;white-space:nowrap;display:flex;align-items:center;justify-content:center;gap:4px">
                        <span>🖼</span> Pick
                      </button>
                      @if(sub.imageUrl){
                        <button type="button" class="secondary" (click)="cropExistingSubcategory(sub)" style="font-size:0.72rem;padding:3px 6px;width:100%;white-space:nowrap;display:flex;align-items:center;justify-content:center;gap:3px">
                          <span>✂</span> Crop
                        </button>
                      }
                      <label style="margin:0;font-size:0.72rem;padding:3px 6px;width:100%;cursor:pointer;text-align:center;background:#fff;border:1px solid #cbd5e1;border-radius:4px">
                        <input type="file" accept="image/jpeg,image/png,image/webp" (change)="onSubcategoryFileSelected($event, sub)" style="display:none">
                        <span>✂ Upload</span>
                      </label>
                    </div>
                  </div>

                  <!-- Middle & Right: Inputs Grid -->
                  <div style="flex:1;display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;align-items:center">
                    
                    <label style="margin:0">
                      <span style="font-size:0.78rem;font-weight:600;color:#475569;display:block;margin-bottom:2px">Subcategory Label *</span>
                      <input [(ngModel)]="sub.label" [name]="'sub_lbl_'+sIdx" placeholder="e.g. Type 22 Double Convector (DF)" style="font-size:0.85rem;padding:7px 10px;width:100%">
                    </label>

                    <label style="margin:0">
                      <span style="font-size:0.78rem;font-weight:600;color:#475569;display:block;margin-bottom:2px">Search / Filter Tag *</span>
                      <input [(ngModel)]="sub.query" [name]="'sub_qry_'+sIdx" placeholder="e.g. DF, Colorado, Corner" style="font-size:0.85rem;padding:7px 10px;width:100%">
                    </label>

                    <label style="margin:0">
                      <span style="font-size:0.78rem;font-weight:600;color:#475569;display:block;margin-bottom:2px">Badge (Optional)</span>
                      <input [(ngModel)]="sub.badge" [name]="'sub_bdg_'+sIdx" placeholder="e.g. BESTSELLER, SAVE 20%" style="font-size:0.85rem;padding:7px 10px;width:100%">
                    </label>

                    <label style="margin:0">
                      <span style="font-size:0.78rem;font-weight:600;color:#475569;display:block;margin-bottom:2px">Image URL</span>
                      <input [(ngModel)]="sub.imageUrl" [name]="'sub_img_'+sIdx" placeholder="https://... or click Pick" style="font-size:0.85rem;padding:7px 10px;width:100%">
                    </label>

                  </div>

                  <!-- Delete Button -->
                  <button type="button" class="delete-btn" (click)="removeSubcategoryItem(sIdx)" style="padding:8px 10px;align-self:center;margin:0" title="Remove Subcategory">
                    ✕
                  </button>

                </div>
              }@empty{
                <div style="text-align:center;padding:28px 16px;background:#f8fafc;border:2px dashed #cbd5e1;border-radius:8px;color:#64748b">
                  <span style="font-size:2rem;display:block;margin-bottom:6px">📁</span>
                  <strong style="font-size:0.92rem;display:block;color:#334155">No subcategories defined for this menu</strong>
                  <p style="margin:4px 0 12px;font-size:0.82rem">Add subcategories with thumbnail images so customers can quickly browse types and styles with visual cards.</p>
                  <button type="button" class="secondary" (click)="addSubcategoryItem()" style="padding:6px 14px;font-size:0.84rem">＋ Add First Subcategory</button>
                </div>
              }
            </div>
          </div>

          <!-- SECTION 3: CUSTOM DYNAMIC FILTER ATTRIBUTES -->
          <div style="background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:18px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:10px">
              <div>
                <div style="display:flex;align-items:center;gap:8px">
                  <span style="font-size:1.15rem">⚙️</span>
                  <strong style="font-size:0.95rem;color:#0f172a">Dynamic Custom Filter Groups</strong>
                </div>
                <small class="muted">Add specialized filter groups (e.g. Orientation, Valve Style, Material) with selectable facet choices.</small>
              </div>
              <button type="button" class="secondary" (click)="addCustomFilterGroup()" style="padding:6px 12px;font-size:0.82rem">＋ Add Custom Filter Group</button>
            </div>

            <div style="display:flex;flex-direction:column;gap:10px">
              @for(cfg of navMenuDraft.filterOptions.customFilters;track $index;let cIdx=$index){
                <div style="display:grid;grid-template-columns:1fr 2fr auto;gap:10px;align-items:center;background:#f8fafc;padding:10px 14px;border-radius:8px;border:1px solid #e2e8f0">
                  <label style="margin:0">
                    <span style="font-size:0.75rem;font-weight:600;color:#475569;display:block">Filter Name</span>
                    <input [(ngModel)]="cfg.name" [name]="'cfg_name_'+cIdx" placeholder="e.g. Orientation or Material" style="font-size:0.84rem;padding:6px 10px;width:100%">
                  </label>
                  <label style="margin:0">
                    <span style="font-size:0.75rem;font-weight:600;color:#475569;display:block">Options (comma separated)</span>
                    <input [(ngModel)]="cfg.optionsStr" [name]="'cfg_opt_'+cIdx" placeholder="e.g. Horizontal, Vertical or Mild Steel, Aluminium" style="font-size:0.84rem;padding:6px 10px;width:100%">
                  </label>
                  <button type="button" class="delete-btn" (click)="removeCustomFilterGroup(cIdx)" style="padding:6px 10px;margin-top:14px" title="Remove Filter Group">✕</button>
                </div>
              }@empty{
                <small class="muted" style="font-style:italic">No custom dynamic filter groups added. (Optional: Click "＋ Add Custom Filter Group" if this category requires specialized product facets).</small>
              }
            </div>
          </div>

        </div>
      }

      <!-- TAB 3: SUBMENU COLUMNS & LINKS -->
      @if(navMenuDraftTab === 'columns'){
        <div style="display:flex;flex-direction:column;gap:16px">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <div>
              <strong style="font-size:0.95rem;color:#0f172a">Mega-Menu Dropdown Columns</strong>
              <small class="muted" style="display:block">Columns and links rendered inside the storefront mega dropdown menu.</small>
            </div>
            <button type="button" class="secondary" (click)="addColumn()">＋ Add New Column</button>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px">
            @for(col of navMenuDraft.columns;track $index;let cIdx=$index){
              <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:14px;display:flex;flex-direction:column;gap:10px">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
                  <input [(ngModel)]="col.title" [name]="'col_title_'+cIdx" placeholder="Column Title (e.g. Ladder & Bathroom Rails)" style="font-weight:700;font-size:0.9rem;padding:6px 10px;flex:1">
                  <button type="button" class="delete-btn" (click)="removeColumn(cIdx)" style="padding:4px 8px;font-size:0.75rem" title="Remove Column">✕</button>
                </div>

                <div style="display:flex;flex-direction:column;gap:6px">
                  @for(item of col.items;track $index;let iIdx=$index){
                    <div style="display:grid;grid-template-columns:1.2fr 1fr 70px auto;gap:6px;align-items:center;background:#fff;padding:6px 8px;border-radius:4px;border:1px solid #e2e8f0">
                      <input [(ngModel)]="item.label" [name]="'item_lbl_'+cIdx+'_'+iIdx" placeholder="Link Label" style="font-size:0.8rem;padding:4px 6px">
                      <input [(ngModel)]="item.query" [name]="'item_qry_'+cIdx+'_'+iIdx" placeholder="Query or Category" style="font-size:0.8rem;padding:4px 6px">
                      <input [(ngModel)]="item.badge" [name]="'item_bdg_'+cIdx+'_'+iIdx" placeholder="Badge" style="font-size:0.75rem;padding:4px 6px">
                      <button type="button" class="delete-btn" (click)="removeColumnItem(cIdx, iIdx)" style="padding:2px 6px;font-size:0.75rem;margin:0">✕</button>
                    </div>
                  }
                </div>

                <button type="button" class="secondary" (click)="addColumnItem(cIdx)" style="font-size:0.78rem;padding:4px 8px;margin-top:4px">＋ Add Link</button>
              </div>
            }@empty{
              <div class="empty-state" style="padding:24px">No mega-menu columns added yet. Click "＋ Add New Column".</div>
            }
          </div>
        </div>
      }

      <!-- TAB 4: MEGA-MENU FEATURED PROMO CARD -->
      @if(navMenuDraftTab === 'promo'){
        <div class="form-grid">
          @if(navMenuDraft.featuredPromo?.imageUrl){
            <div class="product-edit-preview full" style="display:flex;align-items:center;gap:16px;background:#f8fafc;padding:12px 16px;border-radius:8px;border:1px solid #e2e8f0">
              <img [src]="navMenuDraft.featuredPromo.imageUrl" [alt]="navMenuDraft.featuredPromo.title" (error)="onImgError($event)" style="width:120px;height:70px;object-fit:cover;border-radius:6px;border:1px solid #cbd5e1">
              <div style="flex:1">
                <strong style="font-size:0.92rem;display:block">Promo Image Preview</strong>
                <small class="muted" style="word-break:break-all">{{navMenuDraft.featuredPromo.imageUrl}}</small>
              </div>
              <button type="button" class="secondary" (click)="cropExistingNavPromo()" style="padding:6px 12px;font-size:0.8rem">✂ Recrop Image</button>
              <button type="button" class="delete-btn" (click)="navMenuDraft.featuredPromo.imageUrl=''" style="padding:6px 12px;font-size:0.8rem">✕ Remove</button>
            </div>
          }
          <label class="full">Promo Eyebrow Tag<input name="pTag" [(ngModel)]="navMenuDraft.featuredPromo.tag" placeholder="e.g. LUXURY BATHROOM HEATING"></label>
          <label class="full">Promo Headline Title<input name="pTitle" [(ngModel)]="navMenuDraft.featuredPromo.title" placeholder="e.g. Alex Multi-Rail Towel Warmer"></label>
          <label class="full">Subtitle / Promo Copy<textarea name="pSub" rows="2" [(ngModel)]="navMenuDraft.featuredPromo.subtitle" placeholder="Engineered for rapid towel drying, high thermal output..."></textarea></label>
          <label>Button CTA Text<input name="pCta" [(ngModel)]="navMenuDraft.featuredPromo.cta" placeholder="e.g. Explore Towel Warmers →"></label>
          <label>Target Query / Category<input name="pQry" [(ngModel)]="navMenuDraft.featuredPromo.query" placeholder="e.g. Alex or Bathrooms"></label>
          <div class="full image-upload-field">
            <span>Featured Promo Image</span>
            <div style="display:flex;gap:10px;align-items:center;margin-top:6px;flex-wrap:wrap">
              <input name="pImg" type="text" [(ngModel)]="navMenuDraft.featuredPromo.imageUrl" placeholder="https://... or /api/product-images/..." style="flex:1;min-width:200px">
              <input type="file" #promoFileInput accept="image/jpeg,image/png,image/webp" (change)="onNavPromoFileSelected($event)" style="display:none">
              <button type="button" class="primary" (click)="promoFileInput.click()" style="white-space:nowrap;padding:10px 14px;display:flex;align-items:center;gap:6px"><span>✂</span> Upload &amp; Crop Image</button>
              <button type="button" class="secondary" (click)="openMediaPicker('navPromo', null, navMenuDraft.category)" style="white-space:nowrap;padding:10px 14px;display:flex;align-items:center;gap:6px"><span>🖼</span> Pick Image</button>
            </div>
          </div>
        </div>
      }

      <!-- MODAL ACTIONS -->
      <div class="form-actions full" style="display:flex;justify-content:flex-end;gap:10px;margin-top:16px;border-top:1px solid #e2e8f0;padding-top:14px">
        <button type="button" class="secondary" (click)="closeModal()">Cancel</button>
        <button type="submit" class="primary" [disabled]="savingNavMenu()">{{savingNavMenu()?'Saving & Syncing…':'💾 Save Navigation Menu & Sync'}}</button>
      </div>
    </form>
  }

 </section></div>}



@if(cropModalActive()){
<div class="modal-backdrop" style="z-index:2200" (click)="closeCropModal()">
  <section class="modal" style="max-width:960px;width:95%;z-index:2201" (click)="$event.stopPropagation()">
    <header>
      <div>
        <p class="eyebrow">IMAGE FRAMING &amp; OPTIMIZATION</p>
        <h2>✂ Crop &amp; Adjust {{cropTargetType === 'banner' ? 'Banner' : (cropTargetType === 'subcategory' ? 'Subcategory' : (cropTargetType === 'navPromo' ? 'Mega-Menu Promo' : 'Category'))}} Image</h2>
      </div>
      <button type="button" (click)="closeCropModal()">×</button>
    </header>
    <div style="padding:18px 24px;display:flex;flex-direction:column;gap:16px">
      <div style="display:flex;align-items:center;gap:10px;background:#eff6ff;border:1px solid #bfdbfe;color:#1e3a8a;padding:10px 14px;border-radius:8px">
        <span style="font-size:1rem">▣</span>
        <span style="font-size:0.82rem;font-weight:700">Automatic storefront format: {{getCropFormatDescription()}}. Move and resize the frame; the saved image will match this screen placement automatically.</span>
      </div>

      <!-- Real crop selection with draggable/resizable handles -->
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
        <span style="font-size:0.82rem;font-weight:700;color:#334155">Framing Format:</span>
        <button type="button" class="secondary" (click)="fitFullImage()" style="background:#0284c7;color:#fff;border-color:#0284c7;font-weight:700;padding:6px 14px;font-size:0.8rem">
          ↕ Fit Full Image / Full Height
        </button>
        <button type="button" class="secondary" (click)="setCropAspectRatio('free')" [style.background]="cropAspectRatio==='free'?'#14263e':'#fff'" [style.color]="cropAspectRatio==='free'?'#fff':'#14263e'" style="padding:6px 12px;font-size:0.8rem;font-weight:600">
          Freeform
        </button>
        <button type="button" class="secondary" (click)="setCropAspectRatio('16:6')" [style.background]="cropAspectRatio==='16:6'?'#14263e':'#fff'" [style.color]="cropAspectRatio==='16:6'?'#fff':'#14263e'" style="padding:6px 12px;font-size:0.8rem;font-weight:600">
          16:6 Banner
        </button>
        <button type="button" class="secondary" (click)="setCropAspectRatio('16:9')" [style.background]="cropAspectRatio==='16:9'?'#14263e':'#fff'" [style.color]="cropAspectRatio==='16:9'?'#fff':'#14263e'" style="padding:6px 12px;font-size:0.8rem;font-weight:600">
          16:9 Wide
        </button>
        <button type="button" class="secondary" (click)="setCropAspectRatio('4:3')" [style.background]="cropAspectRatio==='4:3'?'#14263e':'#fff'" [style.color]="cropAspectRatio==='4:3'?'#fff':'#14263e'" style="padding:6px 12px;font-size:0.8rem;font-weight:600">
          4:3 Standard
        </button>
        <button type="button" class="secondary" (click)="setCropAspectRatio('1:1')" [style.background]="cropAspectRatio==='1:1'?'#14263e':'#fff'" [style.color]="cropAspectRatio==='1:1'?'#fff':'#14263e'" style="padding:6px 12px;font-size:0.8rem;font-weight:600">
          1:1 Square
        </button>
      </div>

      <div 
        id="banner-crop-viewport"
        (mousemove)="onCropMouseMove($event)"
        (mouseup)="onCropMouseUp()"
        (mouseleave)="onCropMouseUp()"
        style="width:100%;height:460px;background:#111827;border:1px solid #334155;border-radius:8px;position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;user-select:none;box-shadow:inset 0 0 24px rgba(0,0,0,0.55)">
        
        <img 
          [src]="cropImageSrc" 
          (load)="onCropImageLoaded($event)"
          style="width:100%;height:100%;object-fit:contain;pointer-events:none">

        <div class="crop-selection" (mousedown)="onCropBoxMouseDown($event,'move')"
          [style.left.px]="cropX" [style.top.px]="cropY" [style.width.px]="cropWidth" [style.height.px]="cropHeight"
          style="position:absolute;border:2px dashed #fff;cursor:move;box-shadow:0 0 0 9999px rgba(2,6,23,.62),0 0 0 1px rgba(15,23,42,.65)">
          <div style="position:absolute;inset:0;pointer-events:none;display:grid;grid-template-columns:1fr 1fr 1fr;grid-template-rows:1fr 1fr 1fr">
            <i style="border-right:1px solid rgba(255,255,255,.55);border-bottom:1px solid rgba(255,255,255,.55)"></i><i style="border-right:1px solid rgba(255,255,255,.55);border-bottom:1px solid rgba(255,255,255,.55)"></i><i style="border-bottom:1px solid rgba(255,255,255,.55)"></i>
            <i style="border-right:1px solid rgba(255,255,255,.55);border-bottom:1px solid rgba(255,255,255,.55)"></i><i style="border-right:1px solid rgba(255,255,255,.55);border-bottom:1px solid rgba(255,255,255,.55)"></i><i style="border-bottom:1px solid rgba(255,255,255,.55)"></i>
            <i style="border-right:1px solid rgba(255,255,255,.55)"></i><i style="border-right:1px solid rgba(255,255,255,.55)"></i><i></i>
          </div>
          <button type="button" aria-label="Resize top left" (mousedown)="onCropBoxMouseDown($event,'nw')" style="position:absolute;left:-9px;top:-9px;width:18px;height:18px;border-radius:50%;border:3px solid #fff;background:#d1d5db;cursor:nwse-resize;padding:0"></button>
          <button type="button" aria-label="Resize top right" (mousedown)="onCropBoxMouseDown($event,'ne')" style="position:absolute;right:-9px;top:-9px;width:18px;height:18px;border-radius:50%;border:3px solid #fff;background:#d1d5db;cursor:nesw-resize;padding:0"></button>
          <button type="button" aria-label="Resize bottom left" (mousedown)="onCropBoxMouseDown($event,'sw')" style="position:absolute;left:-9px;bottom:-9px;width:18px;height:18px;border-radius:50%;border:3px solid #fff;background:#d1d5db;cursor:nesw-resize;padding:0"></button>
          <button type="button" aria-label="Resize bottom right" (mousedown)="onCropBoxMouseDown($event,'se')" style="position:absolute;right:-9px;bottom:-9px;width:18px;height:18px;border-radius:50%;border:3px solid #fff;background:#d1d5db;cursor:nwse-resize;padding:0"></button>
          <button type="button" aria-label="Resize top" (mousedown)="onCropBoxMouseDown($event,'n')" style="position:absolute;left:calc(50% - 8px);top:-9px;width:16px;height:16px;border-radius:50%;border:3px solid #fff;background:#d1d5db;cursor:ns-resize;padding:0"></button>
          <button type="button" aria-label="Resize bottom" (mousedown)="onCropBoxMouseDown($event,'s')" style="position:absolute;left:calc(50% - 8px);bottom:-9px;width:16px;height:16px;border-radius:50%;border:3px solid #fff;background:#d1d5db;cursor:ns-resize;padding:0"></button>
          <button type="button" aria-label="Resize left" (mousedown)="onCropBoxMouseDown($event,'w')" style="position:absolute;top:calc(50% - 8px);left:-9px;width:16px;height:16px;border-radius:50%;border:3px solid #fff;background:#d1d5db;cursor:ew-resize;padding:0"></button>
          <button type="button" aria-label="Resize right" (mousedown)="onCropBoxMouseDown($event,'e')" style="position:absolute;top:calc(50% - 8px);right:-9px;width:16px;height:16px;border-radius:50%;border:3px solid #fff;background:#d1d5db;cursor:ew-resize;padding:0"></button>
        </div>

        <div style="position:absolute;bottom:10px;left:12px;background:rgba(15,23,42,0.75);color:#fff;font-size:0.75rem;padding:4px 10px;border-radius:4px;pointer-events:none;backdrop-filter:blur(4px)">
          ✋ Drag the crop box · Resize using the white handles · Click "Fit Full Image" to select entire height
        </div>
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;background:#f8fafc;padding:12px 18px;border-radius:8px;border:1px solid #e2e8f0;flex-wrap:wrap">
        <span style="font-size:0.82rem;font-weight:700;color:#334155">Selected crop: {{cropWidth | number:'1.0-0'}} × {{cropHeight | number:'1.0-0'}} px preview · Output {{getCropOutputLabel()}}</span>
        <button type="button" class="secondary" (click)="resetCropTransform()" style="padding:6px 14px;font-size:0.8rem">
          ↺ Reset Frame
        </button>
      </div>

      <!-- Footer Buttons -->
      <div class="form-actions" style="margin:0;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
        <button type="button" class="secondary" (click)="useFullOriginalWithoutCrop()" [disabled]="croppingImage()" style="color:#0284c7;border-color:#38bdf8;background:#f0f9ff;font-weight:700;padding:8px 16px">
          ⚡ Use Full Image As-Is (No Crop)
        </button>
        <div style="display:flex;gap:10px">
          <button type="button" class="secondary" (click)="closeCropModal()">Cancel</button>
          <button type="button" class="primary" [disabled]="croppingImage()" (click)="applyCropAndUpload()" style="display:flex;align-items:center;gap:6px">
            <span>{{croppingImage() ? '⏳ Cropping & Uploading…' : '✓ Apply Crop & Save Image'}}</span>
          </button>
        </div>
      </div>
    </div>
  </section>
</div>
}
@if(mediaPickerActive()){
<div class="modal-backdrop media-picker-backdrop" (click)="closeMediaPicker()">
  <section class="modal media-picker-dialog" (click)="$event.stopPropagation()">
    <header>
      <div>
        <p class="eyebrow">IMAGE LIBRARY</p>
        <h2>Select Media Image</h2>
      </div>
      <button type="button" (click)="closeMediaPicker()">×</button>
    </header>
    <div style="padding:18px 24px">
      @if(mediaPickerCategory){
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;background:#f8fafc;padding:10px 14px;border-radius:8px;border:1px solid #e2e8f0;flex-wrap:wrap">
          <span style="font-size:0.82rem;font-weight:600;color:#334155">Filter Mode:</span>
          <button type="button" 
            [style.background]="mediaPickerCategoryFilter() === 'CURRENT' ? '#E47716' : '#fff'" 
            [style.color]="mediaPickerCategoryFilter() === 'CURRENT' ? '#fff' : '#334155'"
            [style.borderColor]="mediaPickerCategoryFilter() === 'CURRENT' ? '#E47716' : '#cbd5e1'"
            style="border:1px solid;border-radius:6px;padding:5px 12px;font-size:0.8rem;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:5px;transition:0.15s"
            (click)="mediaPickerCategoryFilter.set('CURRENT')">
            📁 {{mediaPickerCategory}} Images Only (Filtered)
          </button>
          <button type="button" 
            [style.background]="mediaPickerCategoryFilter() === 'ALL' ? '#E47716' : '#fff'" 
            [style.color]="mediaPickerCategoryFilter() === 'ALL' ? '#fff' : '#334155'"
            [style.borderColor]="mediaPickerCategoryFilter() === 'ALL' ? '#E47716' : '#cbd5e1'"
            style="border:1px solid;border-radius:6px;padding:5px 12px;font-size:0.8rem;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:5px;transition:0.15s"
            (click)="mediaPickerCategoryFilter.set('ALL')">
            🌐 Show All Images
          </button>
        </div>
      }
      <div style="display:flex;gap:10px;margin-bottom:12px;align-items:center;flex-wrap:wrap">
        <input type="text" [(ngModel)]="mediaPickerSearch" placeholder="Filter by filename, product name, or SKU..." style="flex:1;min-width:200px;padding:8px 12px;font-size:0.88rem;border:1px solid #cbd5e1;border-radius:6px">
        <button type="button" class="secondary" (click)="loadMediaGallery()" [disabled]="loadingMedia()" style="padding:8px 14px;font-size:0.84rem;cursor:pointer;display:inline-flex;align-items:center;gap:6px">
          <span>{{loadingMedia() ? '⏳ Refreshing…' : '↻ Refresh'}}</span>
        </button>
        <label class="primary" style="margin:0;padding:8px 14px;font-size:0.84rem;cursor:pointer;display:inline-flex;align-items:center;gap:6px;border-radius:6px;background:#E47716;color:#fff;font-weight:600">
          <input type="file" accept="image/*" (change)="uploadMediaPickerImage($event)" style="display:none" [disabled]="uploadingPickerImage()">
          <span>{{uploadingPickerImage() ? '⏳ Uploading…' : (mediaPickerCategory ? '＋ Upload to ' + mediaPickerCategory : '＋ Upload New Image')}}</span>
        </label>
      </div>
      <p class="muted" style="margin-bottom:12px;font-size:0.84rem">
        @if(mediaPickerCategory && mediaPickerCategoryFilter() === 'CURRENT'){
          Showing <strong>{{allMediaPickerImages().length}}</strong> images uploaded so far for <strong>{{mediaPickerCategory}}</strong>. Click any image to assign it directly, or click <strong>＋ Upload to {{mediaPickerCategory}}</strong> to add a new file.
        }@else{
          Showing <strong>{{allMediaPickerImages().length}}</strong> assets from media library & product catalogue. Click any image to assign it directly.
        }
      </p>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(115px,1fr));gap:10px;max-height:420px;overflow-y:auto;padding:4px">
        @for(img of allMediaPickerImages();track img.url){
          <button type="button" (click)="applyMediaPicker(img.url)" style="position:relative;border:1px solid #cbd5e1;background:#f8fafc;border-radius:6px;padding:6px;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:4px;transition:0.15s" title="{{img.filename}}">
            @if(img.isNew) {
              <span style="position:absolute;top:4px;right:4px;background:#E47716;color:#fff;font-size:0.6rem;font-weight:800;padding:2px 5px;border-radius:3px;z-index:2;box-shadow:0 1px 3px rgba(0,0,0,0.25)">NEW</span>
            }
            <img [src]="img.url" (error)="onImgError($event)" style="width:96px;height:85px;object-fit:contain;background:#fff;border-radius:4px">
            <small style="font-size:0.7rem;max-width:96px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#334155">{{img.filename}}</small>
          </button>
        }@empty{
          <div style="grid-column:1/-1;text-align:center;padding:36px;color:#64748b;font-size:0.9rem">
            @if(mediaPickerCategory && mediaPickerCategoryFilter() === 'CURRENT'){
              No category images uploaded for <strong>{{mediaPickerCategory}}</strong> yet.
              <div style="margin-top:14px;display:flex;justify-content:center;gap:10px;flex-wrap:wrap">
                <label class="primary" style="margin:0;padding:8px 16px;font-size:0.84rem;cursor:pointer;display:inline-flex;align-items:center;gap:6px;border-radius:6px;background:#E47716;color:#fff;font-weight:600">
                  <input type="file" accept="image/*" (change)="uploadMediaPickerImage($event)" style="display:none" [disabled]="uploadingPickerImage()">
                  <span>＋ Upload First {{mediaPickerCategory}} Image</span>
                </label>
                <button type="button" class="secondary" (click)="mediaPickerCategoryFilter.set('ALL')" style="font-size:0.84rem">Show All Images</button>
              </div>
            }@else{
              No images found.
              <div style="margin-top:14px">
                <label class="primary" style="margin:0;padding:8px 16px;font-size:0.84rem;cursor:pointer;display:inline-flex;align-items:center;gap:6px;border-radius:6px;background:#E47716;color:#fff;font-weight:600">
                  <input type="file" accept="image/*" (change)="uploadMediaPickerImage($event)" style="display:none" [disabled]="uploadingPickerImage()">
                  <span>＋ Upload New Image</span>
                </label>
              </div>
            }
          </div>
        }
      </div>
      <div class="form-actions" style="margin-top:16px;display:flex;justify-content:flex-end">
        <button type="button" class="secondary" (click)="closeMediaPicker()">Cancel</button>
      </div>
    </div>
  </section>
</div>
}
<ng-template #automationView>
  <div class="page-head"><div><p class="eyebrow">SETTINGS</p><h1>Automation</h1><p>Lets the daily Claude product-list routine read your Google Drive sheets and add or update products without anyone signing in.</p></div></div>
  <section class="panel">
    <div class="panel-head"><div><h2>This browser</h2><p class="muted">The routine runs in the Claude desktop app's browser. Open this page there and switch it on once.</p></div></div>
    @if(automationThisBrowser()){
      <div class="automation-status on"><strong>On</strong> — this browser holds an automation key ({{automationThisBrowserName()}}). It can change products only: no orders, customers, settings or users.</div>
      <div style="display:flex;gap:8px;margin-top:12px"><button type="button" class="secondary" (click)="disableAutomationHere()">Switch off for this browser</button></div>
    } @else {
      <div class="automation-status">Off — this browser has no automation key.</div>
      <div style="display:flex;gap:8px;align-items:center;margin-top:12px;flex-wrap:wrap">
        <label style="display:flex;gap:6px;align-items:center">Valid for <select [(ngModel)]="automationDays" name="automationDays"><option [ngValue]="30">30 days</option><option [ngValue]="90">90 days</option><option [ngValue]="180">180 days</option><option [ngValue]="365">365 days</option></select></label>
        <button type="button" class="primary" [disabled]="automationBusy()" (click)="enableAutomationHere()">{{automationBusy() ? 'Switching on…' : 'Switch on for this browser'}}</button>
      </div>
      <small class="muted" style="display:block;margin-top:8px">The key is kept only in this browser and is never shown. Every change it makes appears in the Audit Log as "automation: …".</small>
    }
  </section>
  <section class="panel" style="margin-top:16px">
    <div class="panel-head"><div><h2>Automation keys</h2></div></div>
    @if(!automationKeys().length){<p class="muted">No keys yet.</p>}@else{
    <table><thead><tr><th>Name</th><th>Created by</th><th>Created</th><th>Expires</th><th>Last used</th><th>Status</th><th></th></tr></thead><tbody>
      @for(k of automationKeys(); track k.id){
        <tr><td>{{k.name}}</td><td>{{k.createdBy}}</td><td>{{k.createdAt | date:'d MMM y'}}</td><td>{{k.expiresAt | date:'d MMM y'}}</td><td>{{k.lastUsedAt ? (k.lastUsedAt | date:'d MMM y, HH:mm') : 'Never'}}</td>
        <td>{{k.revoked ? 'Revoked' : (k.active ? 'Active' : 'Expired')}}</td>
        <td>@if(k.active){<button type="button" class="link-btn" (click)="revokeAutomationKey(k)">Revoke</button>}</td></tr>
      }
    </tbody></table>}
  </section>
</ng-template>
<ng-template #themeSettingsView>
  <div class="page-head"><div><p class="eyebrow">SETTINGS</p><h1>Theme &amp; Colours</h1><p>Every colour used on the storefront. Changes go live on the website as soon as you save.</p></div>
    <div class="head-actions" style="display:flex;gap:8px"><button type="button" class="secondary" (click)="resetAllTheme()">Reset all to default</button><button type="button" class="primary" [disabled]="savingTheme() || !themeDirty()" (click)="saveTheme()">{{savingTheme() ? 'Saving…' : 'Save colours'}}</button></div></div>
  @if(loadingTheme()){<section class="panel"><div class="loading-state">Loading colours…</div></section>}@else{
  <div class="theme-layout">
    <div class="theme-groups">
      @for(group of themeGroups(); track group.name){
        <section class="panel theme-group">
          <div class="panel-head"><div><h2>{{group.name}}</h2></div></div>
          @for(t of group.tokens; track t.key){
            <div class="theme-row">
              <input type="color" [value]="themeColors[t.key]" (input)="setThemeColor(t.key, $any($event.target).value)" [attr.aria-label]="t.label">
              <div class="theme-row-text"><strong>{{t.label}}</strong><small class="muted">{{t.where}}</small></div>
              <input class="theme-hex" [ngModel]="themeColors[t.key]" (ngModelChange)="setThemeHex(t.key, $event)" [name]="'hex-' + t.key" maxlength="7" spellcheck="false">
              <button type="button" class="link-btn" [disabled]="themeColors[t.key] === themeDefaults[t.key]" (click)="setThemeColor(t.key, themeDefaults[t.key])" [title]="'Default ' + themeDefaults[t.key]">Reset</button>
            </div>
          }
        </section>
      }
    </div>
    <div class="theme-preview-wrap">
      <p class="eyebrow">LIVE PREVIEW</p>
      <div class="theme-preview" [ngStyle]="themePreviewVars()">
        <div class="tp-top">Free UK delivery over £499</div>
        <div class="tp-header"><strong>THE HEATING &amp; PLUMBING</strong><span>Radiators · Towel Rails · Valves</span></div>
        <div class="tp-hero"><small>DESIGN-LED HEATING</small><h3>Designer Radiators</h3><button type="button">Shop collection →</button></div>
        <div class="tp-body">
          <div class="tp-card"><div class="tp-img"></div><span class="tp-badge">NEW</span><strong>Column Radiator 600mm</strong><span class="tp-stars">★★★★★</span><span class="tp-price">£249.00</span><span class="tp-stock">In stock</span><button type="button">Add to basket</button></div>
          <div class="tp-card"><div class="tp-img"></div><span class="tp-badge sale">SALE</span><strong>Towel Rail Chrome</strong><span class="tp-muted">Made to order · 2-3 weeks</span><span class="tp-price">£129.00</span><span class="tp-error">Only 2 left</span><button type="button" class="ghost">View details</button></div>
        </div>
        <div class="tp-footer">© The Heating &amp; Plumbing</div>
      </div>
      @if(themeUpdatedAt()){<small class="muted">Last saved {{themeUpdatedAt() | date:'d MMM y, HH:mm'}}</small>}
    </div>
  </div>}
</ng-template>
<ng-template #shippingSettingsView>
  <div class="page-head"><div><p class="eyebrow">SETTINGS</p><h1>Shipping Settings</h1><p>Manage delivery rates and check postcode eligibility.</p></div></div>
  <section class="panel">
    <div class="panel-head"><div><h2>Delivery zones</h2><p>Checked before payment and again when the order is placed.</p></div></div>
    <div class="table-wrap"><table><thead><tr><th>Area</th><th>Checkout rule</th></tr></thead><tbody>
      <tr><td>England and Wales</td><td>Delivery available</td></tr>
      <tr><td>Scotland, including the Highlands and islands</td><td>Blocked</td></tr>
      <tr><td>Northern Ireland, Channel Islands and Isle of Man</td><td>Blocked</td></tr>
    </tbody></table></div>
  </section>
  <section class="panel" style="margin-top:16px">
      <form class="form-grid" #shippingForm="ngForm" (ngSubmit)="saveShippingSettings()">
        <label class="full shipping-checkbox"><input type="checkbox" name="weightEnabled" [(ngModel)]="weightShippingEnabled" (ngModelChange)="enableWeightShipping($event)"> Use weight and supplier pricing</label>
        <small class="full muted">When off, checkout uses the standard delivery charge. When on, it uses the basket weight and any active supplier rules.</small>
        <label>Standard delivery (£)<input name="standardRate" type="number" min="0" max="10000" step=".01" required [(ngModel)]="shippingSettings.standard"></label>
        <label>Free delivery from (£)<input name="freeFrom" type="number" min="0" max="1000000" step=".01" required [(ngModel)]="shippingSettings.freeFrom"></label>
        <label>Minimum order value (£)<input name="minimum" type="number" min="0" max="1000000" step=".01" required [(ngModel)]="shippingSettings.minimum"></label>
        <label class="full">Additional excluded postcodes
          <textarea name="excludedPostcodes" rows="3" maxlength="1000" [(ngModel)]="shippingSettings.excluded"></textarea>
          <small class="muted">Enter full postcodes or outward codes separated by commas or new lines. For example, HA7 2ES or HA7.</small>
        </label>
        @if(weightShippingEnabled) {
          <section class="full document-lines">
            <div class="document-lines-head"><strong>Basket weight brackets</strong><button type="button" class="secondary" (click)="weightBrackets.push({upToKg:0,charge:0})">Add bracket</button></div>
            @for(bracket of weightBrackets; track $index; let i = $index) {
              <div class="shipping-bracket">
                <label>Up to and including (kg)<input type="number" min="0.001" step="0.001" required [name]="'weightLimit'+i" [(ngModel)]="bracket.upToKg"></label>
                <label>Delivery charge (£, incl. VAT)<input type="number" min="0" max="10000" step="0.01" required [name]="'weightCharge'+i" [(ngModel)]="bracket.charge"></label>
                <button type="button" class="secondary" (click)="weightBrackets.splice(i,1)" [disabled]="weightBrackets.length<=1">Remove bracket</button>
              </div>
            }
          </section>
          <label>Overweight charge (£)<input type="number" name="overMaxMinor" min="0" max="10000" step="0.01" required [(ngModel)]="weightOverMax"></label>
          <label>Missing weight charge (£)<input type="number" name="fallbackMinor" min="0" max="10000" step="0.01" required [(ngModel)]="weightFallback"></label>
          <label>Maximum delivery charge (£)<input type="number" name="capMinor" min="0" max="10000" step="0.01" required [(ngModel)]="weightCap"></label>
          <section class="full document-lines">
            <div class="document-lines-head"><strong>Supplier rules</strong><button type="button" class="secondary" (click)="addShippingSupplier()">Add supplier</button></div>
            <p>Supplier names match the product’s catalogue brand. Mixed baskets use the highest applicable charge. For a supplier-specific amount, choose Fixed or Minimum and leave the rule active.</p>
            @for(rule of shippingSuppliers; track $index; let i = $index) {
              <div class="shipping-supplier">
                <div class="shipping-supplier-fields">
                  <label>Supplier / brand
                    <select [name]="'supplier'+i" required [(ngModel)]="rule.supplier">
                      <option value="" disabled>Select a supplier or brand</option>
                      @for(brand of shippingSupplierOptions(i); track brand) {
                        <option [value]="brand">{{brand}}</option>
                      }
                    </select>
                  </label>
                  <label>Charge mode<select [name]="'shipMode'+i" [(ngModel)]="rule.mode"><option value="WEIGHT">Weight based</option><option value="FIXED">Fixed</option><option value="MINIMUM">Minimum</option></select></label>
                  @if(rule.mode !== 'WEIGHT') {
                    <label>Charge (£)<input type="number" min="0" max="10000" step="0.01" required [name]="'supplierCharge'+i" [(ngModel)]="rule.amount"></label>
                    @if(rule.vatExclusive) {
                      <label>VAT rate (%)<input type="number" min="0" max="100" step=".01" required [name]="'vatPercent'+i" [(ngModel)]="rule.vatPercent"></label>
                    }
                  }
                </div>
                <div class="shipping-supplier-actions">
                  @if(rule.mode !== 'WEIGHT') {
                    <label class="shipping-checkbox"><input type="checkbox" [name]="'vatExclusive'+i" [(ngModel)]="rule.vatExclusive"> Charge excludes VAT</label>
                  }
                  <label class="shipping-checkbox"><input type="checkbox" [name]="'supplierActive'+i" [(ngModel)]="rule.active"> Active</label>
                  <label class="shipping-checkbox"><input type="checkbox" [name]="'capExempt'+i" [(ngModel)]="rule.capExempt"> Exempt from order cap</label>
                  <button type="button" class="secondary" (click)="shippingSuppliers.splice(i,1)">Remove supplier</button>
                </div>
              </div>
            }
          </section>
        }
        <div class="form-actions full"><button class="primary" [disabled]="shippingForm.invalid || savingShippingSettings()">Save rates</button></div>
      </form>
      <form class="form-grid" #previewForm="ngForm" (ngSubmit)="previewShipping()">
        <strong class="full">Test postcode and basket using saved rates</strong>
        <label>Postcode<input name="testPostcode" required maxlength="12" [(ngModel)]="shippingPreviewPostcode"></label>
        <label>Basket subtotal after discounts (£)<input name="testSubtotal" type="number" min="0" required step=".01" [(ngModel)]="shippingPreviewSubtotal"></label>
        @if(weightShippingEnabled) {
          <label>Combined basket weight (kg)<input name="testWeight" type="number" min="0" step=".001" [(ngModel)]="shippingPreviewWeight" placeholder="Blank tests missing weight"></label>
          <label>Supplier / brand names<input name="testSuppliers" maxlength="1000" [(ngModel)]="shippingPreviewSuppliers" placeholder="e.g. Kartel, Ultraheat"></label>
        }
        <div class="form-actions full"><button class="secondary" [disabled]="previewForm.invalid || checkingShippingPreview()">Test delivery</button></div>
        <p class="full" role="status">{{shippingPreviewResult()}}</p>
      </form>
  </section>
</ng-template>
@if(modal()?.type==='companySettings'){
  <div class="overlay">
    <section class="modal" aria-labelledby="company-settings-heading">
      <div class="modal-head"><h2 id="company-settings-heading">Company contact details</h2><button type="button" aria-label="Close" (click)="closeModal()">×</button></div>
      <form class="form-grid" #companyForm="ngForm" (ngSubmit)="saveCompanySettings()">
        <label class="full">Company address<textarea name="companyAddress" [(ngModel)]="companyContact.address" rows="4" required maxlength="1000"></textarea></label>
        <label>Company email<input name="companyEmail" type="email" email [(ngModel)]="companyContact.email" required maxlength="254"></label>
        <label>Company phone<input name="companyPhone" type="tel" [(ngModel)]="companyContact.phone" required maxlength="50"></label>
        <div class="form-actions full"><button type="button" class="secondary" (click)="closeModal()">Cancel</button><button class="primary" [disabled]="companyForm.invalid || savingCompanyContact()">Save settings</button></div>
      </form>
    </section>
  </div>
}
@if(modal()?.type==='purchaseOrder'){<div class="overlay"><section class="modal document-edit-modal"><div class="modal-head"><div><p class="eyebrow">PROCUREMENT</p><h2>{{purchaseOrderDraft.id?'Edit Purchase Order':'New Purchase Order'}}</h2></div><button type="button" (click)="closeModal()">×</button></div><form (ngSubmit)="savePurchaseOrder()" class="form-grid"><label>Vendor name *<input name="povendor" [(ngModel)]="purchaseOrderDraft.vendorName" required></label><label>Vendor email <span class="muted">(optional)</span><input name="poemail" type="email" [(ngModel)]="purchaseOrderDraft.vendorEmail" placeholder="supplier@example.co.uk"></label><label>Vendor phone<input name="pophone" [(ngModel)]="purchaseOrderDraft.vendorPhone"></label><label>Expected delivery<input name="poexpected" type="date" [(ngModel)]="purchaseOrderDraft.expectedOn"></label><label class="full">Vendor address<textarea name="poaddr" rows="2" [(ngModel)]="purchaseOrderDraft.vendorAddress"></textarea></label><label class="full">Copy shipping address from an order<select name="poSourceOrder" (change)="copyPurchaseOrderAddress($any($event.target).value)"><option value="">Select an order</option>@for(order of orders();track order.id){@if(order.deliveryAddress){<option [value]="order.id">{{order.orderNumber}} · {{order.customerName}}</option>}}</select></label><label class="full">Shipping address<textarea name="poshiptoaddress" rows="3" [(ngModel)]="purchaseOrderDraft.shipToAddress"></textarea></label><div class="full document-lines"><div class="document-lines-head"><strong>Purchase order items</strong><button type="button" class="secondary" (click)="addPurchaseOrderLine()">＋ Add item</button></div>@for(item of purchaseOrderDraft.lineItems;track $index;let idx=$index){<div class="document-line"><div class="quote-product-combo"><input type="search" [(ngModel)]="item.productSearch" [name]="'poproductsearch_'+idx" placeholder="Search product, SKU, colour or size…" autocomplete="off" (focus)="activePurchaseOrderProductSearch.set(idx)" (input)="activePurchaseOrderProductSearch.set(idx)" (blur)="closePurchaseOrderProductSearch(idx)">@if(activePurchaseOrderProductSearch()===idx){<div class="quote-product-results">@for(option of quoteProductOptions(item.productSearch);track option.key){<button type="button" class="quote-product-option" (mousedown)="$event.preventDefault()" (click)="selectPurchaseOrderProductOption(item,option)"><strong>{{option.title}}</strong><span>{{option.meta}}</span></button>}@empty{<div class="quote-product-empty">No matching catalogue product</div>}</div>}</div><input [(ngModel)]="item.description" [name]="'podesc_'+idx" required placeholder="Description"><input [(ngModel)]="item.itemNumber" [name]="'posku_'+idx" placeholder="SKU"><input type="number" min="1" [(ngModel)]="item.quantity" [name]="'poqty_'+idx"><input type="number" min="0" step="0.01" [(ngModel)]="item.unitPrice" [name]="'poprice_'+idx"><strong>{{((item.quantity||0)*(item.unitPrice||0))|currency:'GBP'}}</strong><button type="button" class="delete-btn" [disabled]="purchaseOrderDraft.lineItems.length<=1" (click)="removePurchaseOrderLine(idx)">×</button></div>}<div class="document-totals"><span>Subtotal: <strong>{{purchaseOrderSubtotal|currency:'GBP'}}</strong></span><span>VAT (fixed 20%): <strong>{{purchaseOrderVat|currency:'GBP'}}</strong></span><label>Shipping (£)<input name="poshipping" type="number" min="0" step="0.01" [(ngModel)]="purchaseOrderDraft.shipping"></label><strong>Total: {{purchaseOrderTotal|currency:'GBP'}}</strong></div></div><label>Status<select name="postatus" [(ngModel)]="purchaseOrderDraft.status"><option>DRAFT</option><option>APPROVED</option><option>ORDERED</option><option>PART_RECEIVED</option><option>RECEIVED</option><option>CANCELLED</option></select></label><label class="full">Notes<textarea name="ponotes" rows="2" [(ngModel)]="purchaseOrderDraft.notes"></textarea></label><div class="form-actions full"><button type="button" class="secondary" (click)="closeModal()">Cancel</button><button class="primary" [disabled]="savingPurchaseOrder()">{{savingPurchaseOrder()?'Saving…':(purchaseOrderDraft.id?'Update Purchase Order':'Create Purchase Order')}}</button></div></form></section></div>}
@if(modal()?.type==='purchaseOrderDetails'){<div class="overlay"><section class="modal"><div class="quote-doc-container"><div class="quote-doc-header"><div class="quote-doc-brand"><img src="/thp-logo.jpg" alt="THP Logo"><div><strong>THE HEATING & PLUMBING</strong><br><small>Dignitree Ltd • UK Specialist Heating & Plumbing</small></div></div><div class="quote-doc-meta"><h2>PURCHASE ORDER</h2><h3>{{selectedPurchaseOrder?.poNumber}}</h3><p>Date: {{selectedPurchaseOrder?.createdAt|date:'mediumDate'}}</p><p>Expected: {{selectedPurchaseOrder?.expectedOn|date:'mediumDate'}}</p><p>Status: {{selectedPurchaseOrder?.status}}</p></div></div><div class="quote-doc-addresses"><div><h4>VENDOR</h4><strong>{{selectedPurchaseOrder?.vendorName}}</strong><p>{{selectedPurchaseOrder?.vendorEmail}}</p><p>{{selectedPurchaseOrder?.vendorPhone}}</p><p style="white-space:pre-line">{{selectedPurchaseOrder?.vendorAddress}}</p></div><div><h4>SHIP TO</h4><strong>{{selectedPurchaseOrder?.shipToName}}</strong><p>{{selectedPurchaseOrder?.shipToPhone}}</p><p style="white-space:pre-line">{{selectedPurchaseOrder?.shipToAddress}}</p></div></div><table class="quote-doc-table"><thead><tr><th>Item Number</th><th>Description</th><th>Qty</th><th>Unit Price</th><th>Total</th></tr></thead><tbody>@for(item of parseQuoteLines(selectedPurchaseOrder?.lineItemsJson);track $index){<tr><td>{{item.itemNumber||'—'}}</td><td>{{item.description}}</td><td>{{item.quantity}}</td><td>{{item.unitPrice|currency:'GBP'}}</td><td><strong>{{item.quantity*item.unitPrice|currency:'GBP'}}</strong></td></tr>}</tbody></table><div class="quote-doc-total-box"><div><p>Subtotal: {{selectedPurchaseOrder?.subtotalMinor/100|currency:'GBP'}}</p><p>VAT: {{selectedPurchaseOrder?.taxMinor/100|currency:'GBP'}}</p><p>Shipping: {{selectedPurchaseOrder?.shippingMinor/100|currency:'GBP'}}</p><strong>TOTAL: {{selectedPurchaseOrder?.totalMinor/100|currency:'GBP'}}</strong></div></div><div class="form-actions btn-no-print"><button type="button" class="secondary" (click)="closeModal()">Close</button><button type="button" class="secondary" [disabled]="!selectedPurchaseOrder?.vendorEmail" (click)="sendPurchaseOrderEmail(selectedPurchaseOrder)">✉ Email PO to Vendor</button><button type="button" class="primary" (click)="printDocument()">🖨 Download PDF / Print</button></div></div></section></div>}
@if(toast()){<div class="toast">✓ {{toast()}}</div>}
`})
class App {
 @ViewChild('globalSearchInput') globalSearchInput?:ElementRef<HTMLInputElement>;
  readonly todayLabel=new Intl.DateTimeFormat('en-GB',{weekday:'long',day:'numeric',month:'long'}).format(new Date()).toUpperCase();
  private http=inject(HttpClient);private sanitizer=inject(DomSanitizer);private searchTimer?:ReturnType<typeof setTimeout>; user=signal<User|null>((()=>{try{const u=JSON.parse(sessionStorage.getItem('hearth_admin_user')||localStorage.getItem('hearth_admin_user')||'null');if(u){if(!u.name||u.name==='undefined'){u.name=u.fullName||u.email?.split('@')[0]||'Store Administrator';}return u;}}catch(_){}return null;})()); view=signal<View>('noAccess');navOpen=signal(false);loading=signal(false);saving=signal(false);uploadingImage=signal(false);uploadingPdf=signal(false);contentEditorTab:'editor'|'preview'='editor';inventorySearch='';onlyLowStock=false;importingProducts=signal(false);importingImages=signal(false);syncingAll=signal(false);syncingProductId=signal<number|null>(null);bulkImportMode=signal<'csv'|'excel'>('csv');parsedCsvProducts=signal<any[]>([]);csvRawFilename=signal('');csvAutoPublish=signal(true);uploadedMediaList=signal<any[]>([]);loadingMedia=signal(false);uploadingBulkImages=signal(false);bulkImageResults=signal<any[]>([]);mediaManagerTab=signal<'upload'|'zip'|'gallery'>('upload');selectedMediaUrl=signal('');assignTargetProductId:number|null=null;assigningImage=signal(false);allProductsList=signal<Product[]>([]);error=signal('');toast=signal('');dashboardData=signal<any>(null);imageCoverage=signal<any>(null);products=signal<Product[]>([]);productPage=signal(0);productTotalPages=signal(1);productTotalElements=signal(0);readonly productPageSize=10;customers=signal<any[]>([]);quotes=signal<any[]>([]);orders=signal<any[]>([]);promotions=signal<any[]>([]);inquiries=signal<any[]>([]);selectedInquiry=signal<any>(null);inquiryResolutionNote='';inquiryDetailStatus='CONTACTED';reviews=signal<any[]>([]);reviewFilter='';inquiryFilter='';inquirySearch='';orderDraft:any={};promoDraft:any={};promoMinBasket=0;inventory=signal<any[]>([]);contents=signal<any[]>([]);blogs=signal<AdminBlogPost[]>([]);loadingBlogs=signal(false);syncingAllBlogs=signal(false);savingBlog=signal(false);blogSearchQuery="";blogCategoryFilter="";blogStatusFilter="";blogDraft:AdminBlogPost=this.emptyBlog();audits=signal<any[]>([]);auditPage=signal(0);auditTotalPages=signal(1);auditTotalElements=signal(0);readonly auditPageSize=10;modal=signal<any>(null);searchOpen=signal(false);searching=signal(false);searchResults=signal<any[]>([]);notificationsOpen=signal(false);profileOpen=signal(false);unreadNotifications=signal(true);email='';password='';showPassword=false;globalSearch='';query='';productStatus='';productPrice=0;productCost=0;quoteSubtotal=0;quoteTax=0;selectedImageName='';
  productDraft:Product=this.emptyProduct();customerDraft:any={};quoteDraft:any={};purchaseOrderDraft:any={};
  purchaseOrders=signal<any[]>([]);savingPurchaseOrder=signal(false);selectedPurchaseOrder:any=null;
  brands = signal<any[]>([]); loadingBrands = signal<boolean>(false); savingQuote = signal<boolean>(false); sendingQuoteEmail = signal<boolean>(false);
  companyList = signal<any[]>([]); loadingCompanies = signal<boolean>(false); savingCompany = signal<boolean>(false);
  companyDraft: any = this.emptyCompany(); reviewDraft: any = this.emptyReview(); savingReview = signal<boolean>(false);
  productBrand: string = ''; mediaPickerActive = signal<boolean>(false); mediaPickerSearch: string = '';
  mediaPickerCategory: string = ''; mediaPickerCategoryFilter = signal<'CURRENT' | 'ALL'>('CURRENT');
  uploadingPickerImage = signal<boolean>(false);
  recentlyUploadedPickerImages = signal<any[]>([]);
  productDocuments: Array<{ title: string; url: string }> = []; uploadingDoc = signal<boolean>(false);
  technicalEditorOpen = signal(false);
  templateCreatorOpen = signal(false);
  technicalTemplateName = '';
  uploadingTechnicalImage = signal(false);
  productTechnicalData: ProductTechnicalData = this.emptyTechnicalData();
  technicalTemplates = signal<TechnicalTemplate[]>(this.loadTechnicalTemplates());
  banners = signal<any[]>([]); loadingBanners = signal<boolean>(false); savingBanner = signal<boolean>(false); syncingBanners = signal<boolean>(false);
  bannerSectionFilter: 'ALL' | 'BANNER' | 'CAMPAIGN_BANNER' = 'ALL';
  failedBannerImages = signal<Set<string>>(new Set());
  setBannerFilter(f: 'ALL' | 'BANNER' | 'CAMPAIGN_BANNER') { this.bannerSectionFilter = f; }
  filteredBanners = () => {
    const f = this.bannerSectionFilter;
    const list = this.banners();
    if (f === 'ALL') return list;
    return list.filter(b => (b.type || 'BANNER') === f);
  };
  bannerImageSrc(url: string | null | undefined) {
    const value = (url || '').trim();
    if (!value) return '';
    if (value.startsWith('/product-images/')) return value.replace('/product-images/', '/api/product-images/');
    return value;
  }
  bannerImageHasFailed(banner: any) { return this.failedBannerImages().has((banner?.imageUrl || '').trim()); }
  onBannerImageError(url: string | null | undefined) {
    const value = (url || '').trim();
    if (!value) return;
    this.failedBannerImages.update(current => {
      const next = new Set(current);
      next.add(value);
      return next;
    });
  }
  bannerDraft: any = { id: null, type: 'BANNER', title: '', body: '', tag: '✦ BRITISH HEATING & LUXURY BATHROOMS · 2026', imageUrl: '', buttonText: 'Explore Heating Range →', linkUrl: '#new-arrivals', sortOrder: 1, status: 'PUBLISHED' };
  sendingCustomerNotification = signal<boolean>(false);
  assignProductSearch = signal<string>('');
  assignDropdownOpen = signal<boolean>(true);
  stockProductSearch = signal<string>('');
  private assignSearchTimer?: ReturnType<typeof setTimeout>;

  filteredProductsForAssign = computed(() => {
    const query = (this.assignProductSearch() || '').trim().toLowerCase();
    const list = this.allProductsList().length ? this.allProductsList() : this.products();
    if (!query) return list;
    return list.filter(p => {
      const nameMatch = (p.name || '').toLowerCase().includes(query);
      const skuMatch = (p.sku || '').toLowerCase().includes(query);
      const brandMatch = (p.brand || '').toLowerCase().includes(query);
      const catMatch = (p.category || '').toLowerCase().includes(query);
      const varMatch = (p.variants || []).some(v => 
        (v.variantSku || '').toLowerCase().includes(query) || 
        (v.ean || '').toLowerCase().includes(query)
      );
      return nameMatch || skuMatch || brandMatch || catMatch || varMatch;
    });
  });

  filteredStockProducts = computed(() => {
    const query = (this.stockProductSearch() || '').trim().toLowerCase();
    const list = this.allProductsList().length ? this.allProductsList() : this.products();
    if (!query) return list;
    return list.filter(p => {
      const nameMatch = (p.name || '').toLowerCase().includes(query);
      const skuMatch = (p.sku || '').toLowerCase().includes(query);
      const brandMatch = (p.brand || '').toLowerCase().includes(query);
      return nameMatch || skuMatch || brandMatch;
    });
  });

  quoteProductFilter = signal<string>('');
  activeQuoteProductSearch = signal<number | null>(null);
  activePurchaseOrderProductSearch = signal<number | null>(null);
  quoteProductCatalogue = computed(() => {
    const query = (this.quoteProductFilter() || '').trim().toLowerCase();
    const list = this.allProductsList().length ? this.allProductsList() : this.products();
    if (!query) {
      return [...list].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    }
    return list.filter(p => {
      const nameMatch = (p.name || '').toLowerCase().includes(query);
      const skuMatch = (p.sku || '').toLowerCase().includes(query);
      const brandMatch = (p.brand || '').toLowerCase().includes(query);
      const varMatch = (p.variants || []).some(v =>
        (v.variantSku || '').toLowerCase().includes(query) ||
        (v.colour || '').toLowerCase().includes(query)
      );
      return nameMatch || skuMatch || brandMatch || varMatch;
    }).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  });

  quoteProductOptions(search = ''): any[] {
    const query = String(search || '').trim().toLowerCase();
    const terms = query.split(/\s+/).filter(Boolean);
    const options: any[] = [];
    for (const product of this.quoteProductCatalogue()) {
      const mainSku = product.sku || '';
      const mainLabel = `${product.name} (Main: ${mainSku}) — £${((product.priceMinor || 0) / 100).toFixed(2)}`;
      options.push({
        key: `p_${product.id}`,
        label: mainLabel,
        title: product.name,
        meta: `Main product · ${mainSku}`,
        search: `${product.name} ${mainSku} ${product.brand || ''} ${product.category || ''}`.toLowerCase()
      });
      for (const variant of product.variants || []) {
        const code = variant.variantSku || variant.ean;
        if (!code) continue;
        const dimensions = variant.heightMm && variant.widthMm ? `${variant.heightMm}×${variant.widthMm}mm` : '';
        const finish = variant.colour || 'Standard';
        const priceMinor = variant.priceMinor != null && variant.priceMinor > 0 ? variant.priceMinor : product.priceMinor;
        options.push({
          key: `v_${product.id}_${code}`,
          label: `${product.name} · ${finish}${dimensions ? ` · ${dimensions}` : ''} — £${((priceMinor || 0) / 100).toFixed(2)}`,
          title: product.name,
          meta: `${code} · ${finish}${dimensions ? ` · ${dimensions}` : ''}`,
          search: `${product.name} ${mainSku} ${code} ${finish} ${dimensions} ${product.brand || ''} ${product.category || ''}`.toLowerCase()
        });
      }
    }
    return terms.length ? options.filter(option => terms.every(term => option.search.includes(term))) : options;
  }

  selectQuoteProductOption(item: any, option: any) {
    item.selectedProductKey = option.key;
    item.productSearch = option.label;
    this.onQuoteProductSelected(item);
    this.activeQuoteProductSearch.set(null);
  }

  selectPurchaseOrderProductOption(item: any, option: any) {
    item.selectedProductKey = option.key;
    item.productSearch = option.label;
    this.onPurchaseOrderProductSelected(item);
    this.activePurchaseOrderProductSearch.set(null);
  }

  closePurchaseOrderProductSearch(index: number) {
    window.setTimeout(() => {
      if (this.activePurchaseOrderProductSearch() === index) this.activePurchaseOrderProductSearch.set(null);
    }, 150);
  }

  closeQuoteProductSearch(index: number) {
    window.setTimeout(() => {
      if (this.activeQuoteProductSearch() === index) this.activeQuoteProductSearch.set(null);
    }, 150);
  }

  getSelectedProductForAssign(): Product | null {
    if (!this.assignTargetProductId) return null;
    const list = this.allProductsList().length ? this.allProductsList() : this.products();
    return list.find(p => p.id === this.assignTargetProductId) || null;
  }

  openAssignForImage(img: any, event?: Event) {
    if (event) event.stopPropagation();
    this.selectedMediaUrl.set(img.url);
    this.assignProductSearch.set('');
    this.assignDropdownOpen.set(true);
    if (img.assignedSku) {
      const list = this.allProductsList().length ? this.allProductsList() : this.products();
      const found = list.find(p => p.sku === img.assignedSku || (p.variants || []).some(v => v.variantSku === img.assignedSku || v.ean === img.assignedSku));
      this.assignTargetProductId = found ? found.id || null : null;
    } else {
      this.assignTargetProductId = null;
    }
  }

  selectAssignProduct(prod: Product) {
    this.assignTargetProductId = prod.id || null;
    this.assignProductSearch.set('');
  }

  clearAssignSelection() {
    this.assignTargetProductId = null;
    this.assignProductSearch.set('');
    this.assignDropdownOpen.set(true);
  }

  onAssignSearchInput() {
    const query = this.assignProductSearch().trim();
    if (query.length >= 2) {
      if (this.assignSearchTimer) clearTimeout(this.assignSearchTimer);
      this.assignSearchTimer = setTimeout(() => {
        this.http.get<any>(`/api/products?q=${encodeURIComponent(query)}&size=50`).pipe(catchError(() => of({ content: [] }))).subscribe(r => {
          if (r?.content?.length) {
            const current = this.allProductsList();
            const currentIds = new Set(current.map(p => p.id));
            const toAdd = r.content.filter((p: any) => !currentIds.has(p.id));
            if (toAdd.length > 0) {
              this.allProductsList.set([...current, ...toAdd]);
            }
          }
        });
      }, 300);
    }
  }

  selectedQuoteDetails: any = null; selectedOrderForUpdate: any = null; selectedInquiryForUpdate: any = null;
  orderCustomerNote: string = ''; inquiryCustomerMessage: string = '';
  mediaPickerTarget: any = null;
  sampleMediaImages: any[] = [
    { filename: 'THP Logo', url: '/thp-logo.jpg' },
    { filename: 'Designer Radiator Anthracite', url: 'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=800&q=80' },
    { filename: 'Modern Towel Rail Chrome', url: 'https://images.unsplash.com/photo-1507652313519-d4e9174996dd?auto=format&fit=crop&w=800&q=80' },
    { filename: 'Underfloor Heating Manifold', url: 'https://images.unsplash.com/photo-1621905252507-b35492cc74b4?auto=format&fit=crop&w=800&q=80' }
  ];contentDraft:any={id:null,title:'',slug:'',type:'PAGE',status:'PUBLISHED',seoTitle:'',body:'',pdfUrl:'',pdfFilename:''};stockDraft:any={type:'ADD',quantity:1,warehouse:'Main Warehouse',reason:''};
  nav: {label: string, items: {view: View, name: string, icon: string, badge?: string}[]}[] = [{label:'OVERVIEW',items:[{view:'dashboard' as View,name:'Dashboard',icon:'nav-dashboard'},{view:'reports' as View,name:'Reports & Analytics',icon:'nav-reports'}]},{label:'CATALOGUE',items:[{view:'products' as View,name:'Products',icon:'nav-products'},{view:'navigation' as View,name:'Navigation & Filters',icon:'nav-content'},{view:'companies' as View,name:'Brands & Companies',icon:'nav-inventory'},{view:'inventory' as View,name:'Inventory Positions',icon:'nav-inventory'},{view:'banners' as View,name:'Banners & Campaigns',icon:'nav-banners'},{view:'content' as View,name:'Static Content & Guides',icon:'nav-content'},{view:'blogs' as View,name:'Blog & Advice',icon:'nav-blogs'}]},{label:'COMMERCE',items:[{view:'orders' as View,name:'Orders & Fulfilment',icon:'nav-orders'},{view:'quotes' as View,name:'Quotations',icon:'nav-quotes'},{view:'purchaseOrders' as View,name:'Purchase Orders',icon:'nav-quotes'},{view:'promotions' as View,name:'Discounts & Coupons',icon:'nav-promotions'},{view:'reviews' as View,name:'Customer Reviews & Ratings',icon:'nav-reviews'},{view:'inquiries' as View,name:'Support & Technical Inquiries',icon:'nav-inquiries'},{view:'customers' as View,name:'Customers',icon:'nav-customers'}]},{label:'GOVERNANCE',items:[{view:'audit' as View,name:'Audit Log',icon:'nav-audit'}]}];
 initials=computed(()=>{const raw=this.user()?.name||this.user()?.email||'Store Administrator';return (raw||'SA').split(/\s+/).filter(Boolean).map((x:string)=>x[0]).join('').slice(0,2).toUpperCase()||'SA';});firstName=computed(()=>{const raw=this.user()?.name||'Administrator';return (raw||'Admin').split(/\s+/).filter(Boolean)[0]||'Administrator';});roleLabel=computed(()=>this.user()?.superAdmin ? 'Super admin' : this.user()?.role === 'CATALOGUE_MANAGER' ? 'Catalogue manager' : 'Staff');productPages=computed(()=>this.pageNumbers(this.productPage(),this.productTotalPages()));productRangeStart=computed(()=>this.productTotalElements()?this.productPage()*this.productPageSize+1:0);productRangeEnd=computed(()=>Math.min((this.productPage()+1)*this.productPageSize,this.productTotalElements()));auditPages=computed(()=>this.pageNumbers(this.auditPage(),this.auditTotalPages()));auditRangeStart=computed(()=>this.auditTotalElements()?this.auditPage()*this.auditPageSize+1:0);auditRangeEnd=computed(()=>Math.min((this.auditPage()+1)*this.auditPageSize,this.auditTotalElements()));quoteValue=computed(()=>this.quotes().reduce((s,q)=>s+q.totalMinor,0));purchaseOrderValue=computed(()=>this.purchaseOrders().reduce((s,po)=>s+(po.totalMinor||0),0));openPurchaseOrders=computed(()=>this.purchaseOrders().filter(po=>!['RECEIVED','CANCELLED'].includes(po.status)).length);
  categoryMatches(itemCat: string, filterCat: string): boolean {
    if (!filterCat || !filterCat.trim()) return true;
    if (!itemCat || !itemCat.trim()) return false;
    const c1 = itemCat.toLowerCase().trim();
    const c2 = filterCat.toLowerCase().trim();
    if (c1 === c2) return true;
    if (c1.includes(c2) || c2.includes(c1)) return true;
    // Common Heating / Plumbing aliases & category keywords
    if ((c2.includes('bath') && (c1.includes('bath') || c1.includes('towel') || c1.includes('alex') || c1.includes('suite'))) ||
        (c2.includes('rad') && (c1.includes('rad') || c1.includes('convector') || c1.includes('column') || c1.includes('compact') || c1.includes('df'))) ||
        (c2.includes('towel') && (c1.includes('towel') || c1.includes('rail') || c1.includes('warmer') || c1.includes('bath'))) ||
        (c2.includes('electric') && (c1.includes('electric') || c1.includes('wifi') || c1.includes('element') || c1.includes('probe'))) ||
        (c2.includes('valve') && (c1.includes('valve') || c1.includes('trv') || c1.includes('pipe') || c1.includes('sleeve') || c1.includes('twin'))) ||
        (c2.includes('sale') && (c1.includes('sale') || c1.includes('clearance') || c1.includes('deal') || c1.includes('drop')))) {
      return true;
    }
    return false;
  }

  onImgError(event: Event, fallbackUrl = '/product-placeholder.svg') {
    const el = event.target as HTMLImageElement;
    if (el) {
      el.onerror = null;
      el.src = fallbackUrl;
    }
  }

  allMediaPickerImages = computed(() => {
    const q = (this.mediaPickerSearch || '').toLowerCase().trim();
    const filterCat = (this.mediaPickerCategory || '').trim();
    const filterMode = this.mediaPickerCategoryFilter();
    const list: Array<{ filename: string; url: string; category?: string; isNew?: boolean }> = [];
    const seen = new Set<string>();

    // Build URL-to-category dictionary from products & navigation
    const catMap = new Map<string, string>();
    for (const p of (this.allProductsList().length ? this.allProductsList() : this.products())) {
      if (p.imageUrl && p.category) catMap.set(p.imageUrl, p.category);
      for (const v of (p.variants || [])) {
        if (v.imageUrl && p.category) catMap.set(v.imageUrl, p.category);
      }
    }
    for (const m of this.navMenus()) {
      if (m.imageUrl && m.category) catMap.set(m.imageUrl, m.category);
      if (m.featuredPromo?.imageUrl && m.category) catMap.set(m.featuredPromo.imageUrl, m.category);
      for (const sub of (m.filterOptions?.subcategories || [])) {
        if (sub.imageUrl && m.category) catMap.set(sub.imageUrl, m.category);
      }
    }

    const add = (filename: string, url?: string, cat?: string, isNew?: boolean) => {
      if (!url || seen.has(url)) return;
      const resolvedCat = cat || catMap.get(url) || '';
      if (filterMode === 'CURRENT' && filterCat && !isNew) {
        const match = this.categoryMatches(resolvedCat, filterCat) ||
                      this.categoryMatches(filename, filterCat) ||
                      this.categoryMatches(url, filterCat);
        if (!match) return;
      }
      if (q) {
        const matchQ = filename.toLowerCase().includes(q) ||
                       url.toLowerCase().includes(q) ||
                       resolvedCat.toLowerCase().includes(q);
        if (!matchQ) return;
      }
      seen.add(url);
      list.push({ filename: filename || 'Image', url, category: resolvedCat, isNew });
    };

    // 0. FIRST AND FOREMOST: Recently uploaded images in this session
    for (const r of this.recentlyUploadedPickerImages()) {
      add(r.filename || 'Uploaded Image', r.url, r.category || filterCat, true);
    }

    // 1. Uploaded media library assets
    for (const m of this.uploadedMediaList()) {
      add(m.filename || m.assignedSku || 'Library Image', m.url, m.category);
    }
    // 2. Navigation & subcategories images
    for (const m of this.navMenus()) {
      if (m.imageUrl) add(`${m.title || m.category} Category Banner`, m.imageUrl, m.category);
      if (m.featuredPromo?.imageUrl) add(`${m.title || m.category} Promo Card`, m.featuredPromo.imageUrl, m.category);
      for (const sub of (m.filterOptions?.subcategories || [])) {
        if (sub.imageUrl) add(`${sub.label || 'Subcategory'} (${m.category})`, sub.imageUrl, m.category);
      }
    }
    // 3. Products & variants in catalogue
    for (const p of (this.allProductsList().length ? this.allProductsList() : this.products())) {
      if (p.imageUrl) add(`${p.sku} - ${p.name}`, p.imageUrl, p.category);
      for (const v of (p.variants || [])) {
        if (v.imageUrl) add(`${v.variantSku || p.sku} (${v.colour || 'variant'})`, v.imageUrl, p.category);
      }
    }
    // 4. Sample media images if in ALL mode or matches
    for (const s of this.sampleMediaImages) {
      add(s.filename, s.url);
    }

    return list;
  });
 accessSettings = signal<AccessSettings | null>(null);
 accessError = signal('');
 accessSaving = signal(false);
 roleError = signal('');
 roleSuccess = signal('');
 roleDraft: StaffRole = {code:'', name:'', modules:[], active:true};
 staffDraft = {name:'', email:'', password:'', role:''};
 staffError = signal('');
 staffSuccess = signal('');
 staffPasswordVisible = signal(false);

 canAccess(view: View | 'companySettings'): boolean {
   const user = this.user();
   if (view === 'noAccess') return true;
   if (view === 'access') return !!user?.superAdmin;
   if (view === 'themeSettings' || view === 'automation') return !!user?.modules?.includes('companySettings');
   return !!user?.modules?.includes(view);
 }

 visibleNav() {
   return this.nav.map(group => ({...group, items:group.items.filter(item => this.canAccess(item.view))}))
     .filter(group => group.items.length);
 }

 moduleLabel(module: string): string {
   if (module === 'shippingSettings') return 'Shipping settings';
   if (module === 'companySettings') return 'Company settings';
   return this.nav.flatMap(group => group.items).find(item => item.view === module)?.name ?? module;
 }

 private startSession(user: User) {
   this.user.set(user);
   const first = this.visibleNav()[0]?.items[0]?.view;
   if (first) this.go(first);
   else if (this.canAccess('shippingSettings')) this.openShippingSettings();
   else if (this.canAccess('companySettings')) {
     this.view.set('noAccess');
     this.openCompanySettings();
   } else this.view.set('noAccess');
 }

 loadAccess() {
   this.http.get<AccessSettings>('/api/access').subscribe({
     next: settings => {
       this.accessSettings.set(settings);
       const active = this.activeStaffRoles();
       if (!active.some(role => role.code === this.staffDraft.role)) {
         this.staffDraft.role = active.length === 1 ? active[0].code : '';
       }
     },
     error: () => this.accessError.set('Could not load users and roles.')
   });
 }

 editStaffRole(code: string) {
   this.roleError.set('');
   this.roleSuccess.set('');
   const role = this.accessSettings()?.roles.find(item => item.code === code);
   this.roleDraft = role ? {...role, modules:[...role.modules]} : {code:'', name:'', modules:[], active:true};
 }

 toggleStaffModule(module: string, allowed: boolean) {
   this.roleDraft.modules = allowed ? [...this.roleDraft.modules, module] : this.roleDraft.modules.filter(value => value !== module);
 }

 saveStaffRole() {
   if (this.accessSaving()) return;
   this.roleError.set('');
   this.roleSuccess.set('');
   const {code, modules} = this.roleDraft;
   const name = this.roleDraft.name.trim();
   if (!name || name.length > 60) {
     this.roleError.set('Enter a role name between 1 and 60 characters.');
     return;
   }

   this.accessSaving.set(true);
   this.http.request<StaffRole>(code ? 'PUT' : 'POST', code ? `/api/access/roles/${code}` : '/api/access/roles',
     {body:{name, modules}}).pipe(finalize(() => this.accessSaving.set(false))).subscribe({
       next: saved => {
         this.accessSettings.update(settings => {
           if (!settings) return settings;
           const roles = settings.roles.some(role => role.code === saved.code)
             ? settings.roles.map(role => role.code === saved.code ? saved : role)
             : [...settings.roles, saved];
           return {...settings, roles};
         });
         if (!this.staffDraft.role && saved.active !== false && this.activeStaffRoles().length === 1) {
           this.staffDraft.role = saved.code;
         }
         this.editStaffRole('');
         this.roleSuccess.set(`Role “${saved.name}” saved.`);
       },
       error: error => this.roleError.set(error.status === 403
         ? 'Only a super admin can save roles.'
         : error.status === 400
           ? 'The role was rejected. Check the name and module permissions, then try again.'
           : 'Could not save the role. Try again.')
     });
 }

 createStaff(formValid: boolean) {
   this.staffError.set('');
   this.staffSuccess.set('');
   const {name, email, password, role} = this.staffDraft;
   if (!name.trim()) return this.staffError.set('Enter the staff member’s name.');
   if (!this.activeStaffRoles().some(option => option.code === role)) return this.staffError.set('Select an active role.');
   if ([...password].length < 8 || !/[\x21-\x2F\x3A-\x40\x5B-\x60\x7B-\x7E]/.test(password)) {
     return this.staffError.set('Use at least 8 characters and include a symbol such as !, @, # or $.');
   }
   if (new TextEncoder().encode(password).length > 72) {
     return this.staffError.set('The password exceeds 72 UTF-8 bytes.');
   }
   if (!formValid) return this.staffError.set('Enter a valid email address and check the required fields.');

   this.accessSaving.set(true);
   this.http.post<StaffAccount>('/api/access/users', {name:name.trim(), email:email.trim(), password, role})
     .pipe(finalize(() => this.accessSaving.set(false))).subscribe({
       next: account => {
         this.accessSettings.update(settings => settings
           ? {...settings, users:[...settings.users.filter(user => user.id !== account.id), account]}
           : settings);
         this.staffDraft = {name:'', email:'', password:'', role};
         this.staffPasswordVisible.set(false);
         this.staffSuccess.set(`Staff account created for ${email.trim()}.`);
       },
       error: error => {
         const message = error.status === 409 ? 'An account already uses this email address.'
           : error.status === 403 ? 'Only a super admin can create staff accounts.'
           : 'Could not create the account. Check that the role is still active and try again.';
         this.staffError.set(message);
       }
     });
 }

 activeStaffRoles = computed(() => this.accessSettings()?.roles.filter(role => role.active !== false) ?? []);

 staffEdit: StaffAccount | null = null;
 staffActionError = signal('');

 editStaffAccount(account: StaffAccount) {
   this.staffActionError.set('');
   this.staffEdit = {...account};
 }

 staffRoleIsAssignable(code: string): boolean {
   return this.activeStaffRoles().some(role => role.code === code);
 }

 updateStaffAccount(account: StaffAccount) {
   this.staffActionError.set('');
   this.accessSaving.set(true);
   this.http.put<StaffAccount>(`/api/access/users/${account.id}`, {role:account.role, active:account.active})
     .pipe(finalize(() => this.accessSaving.set(false))).subscribe({
       next: saved => {
         this.accessSettings.update(settings => settings
           ? {...settings, users:settings.users.map(user => user.id === saved.id ? saved : user)} : settings);
         this.staffEdit = null;
         this.notify('Staff account updated');
       },
       error: error => this.staffActionError.set(error.error?.message || 'Could not update the staff account.')
     });
 }

 deleteStaffAccount(account: StaffAccount) {
   if (!confirm(`Delete the staff account for ${account.email}? This revokes their access and reserves their email.`)) return;
   this.staffActionError.set('');
   this.accessSaving.set(true);
   this.http.delete(`/api/access/users/${account.id}`).pipe(finalize(() => this.accessSaving.set(false))).subscribe({
     next: () => {
       this.accessSettings.update(settings => settings
         ? {...settings, users:settings.users.filter(user => user.id !== account.id)} : settings);
       if (this.staffEdit?.id === account.id) this.staffEdit = null;
       this.notify('Staff account deleted');
     },
     error: error => this.staffActionError.set(error.error?.message || 'Could not delete the staff account.')
   });
 }

 staffAccountRole(account: StaffAccount): string {
   if (account.superAdmin) return 'Super admin';
   if (account.role === 'CATALOGUE_MANAGER') return 'Catalogue manager';
   const role = this.accessSettings()?.roles.find(item => item.code === account.role);
   if (!role) return 'Role unavailable';
   return role.active === false ? `${role.name} (inactive)` : role.name;
 }

 roleModuleLabels(role: StaffRole): string {
   return role.modules.map(module => this.moduleLabel(module)).join(', ');
 }

 setStaffRoleActive(role: StaffRole) {
   this.saveAccess('PUT', `/api/access/roles/${role.code}/status`, {active: role.active === false}, () => {
     if (this.staffDraft.role === role.code) this.staffDraft.role = '';
   });
 }

 deleteStaffRole(role: StaffRole) {
   if (!confirm(`Delete "${role.name}"? Staff assigned to this role will lose its module access.`)) return;
   this.saveAccess('DELETE', `/api/access/roles/${role.code}`, undefined, () => {
     if (this.roleDraft.code === role.code) this.editStaffRole('');
     if (this.staffDraft.role === role.code) this.staffDraft.role = '';
   });
 }

 private saveAccess(method: string, path: string, body: object | undefined, onSaved = () => {}) {
   this.accessError.set('');
   this.accessSaving.set(true);
   this.http.request(method, path, {body}).pipe(finalize(() => this.accessSaving.set(false))).subscribe({
     next: () => { onSaved(); this.notify('Access settings saved'); this.loadAccess(); },
     error: error => this.accessError.set(error.error?.message || 'Could not save access settings. Check the form and try again.')
   });
 }

 constructor(){window.addEventListener('admin-rate-limit',(e:any)=>{const secs=e.detail?.retryAfter||60;this.notify(`Rate limit reached (429). Please wait ${secs}s before retrying.`);});window.addEventListener('admin-auth-expired',()=>{this.clearAdminSession();this.error.set('Your admin session expired. Please sign in again to load the latest data.');});if(this.user())this.http.get<User>('/api/auth/me').subscribe({next:user=>this.startSession(user),error:()=>{}});}
 addVariant(){this.productDraft.variants.push({ean:'',variantSku:this.suggestVariantSku(),configCode:'',colour:'',baseColour:'',colourCode:'',paintType:'',panel:'',priceMinor:Math.round(this.productPrice*100),costMinor:Math.round(this.productCost*100),discountPercent:this.productDraft.discountPercent||0,stock:0,availability:'LEAD TIME',productionTime:'',leadTime:''})}
 removeVariant(index:number){this.productDraft.variants.splice(index,1)}
 toMinor(value:number|string){const parsed=Number(value);return Number.isFinite(parsed)?Math.round(parsed*100):0}
 syncAllToStorefront(){this.syncingAll.set(true);this.http.post<any>('/api/products/sync-all',{}).pipe(finalize(()=>this.syncingAll.set(false)),catchError(e=>{this.notify(e.error?.message||'Sync failed. Ensure storefront is reachable.');return of(null)})).subscribe(r=>{if(r){this.notify(`Storefront sync complete: ${r.synced} products synced (${r.failed} failed)`);this.loadProducts()}})}
 syncSingleProduct(p:Product,event?:Event){if(event)event.stopPropagation();if(!p.id)return;this.syncingProductId.set(p.id);this.http.post<any>(`/api/products/${p.id}/sync`,{}).pipe(finalize(()=>this.syncingProductId.set(null)),catchError(e=>{this.notify(e.error?.message||'Sync failed for '+p.sku);return of(null)})).subscribe(r=>{if(r){p.syncStatus=r.syncStatus;if(p.status==='DRAFT'){this.notify(`⚡ Synced ${p.sku}! (Note: Status is DRAFT, so product remains hidden from Storefront until published)`)}else{this.notify(r.success?`⚡ Synced ${p.sku} to storefront`:`Sync failed: ${r.syncError||'Storefront error'}`)}this.loadProducts()}})}
 toggleProductStatus(p:Product,event?:Event){if(event)event.stopPropagation();if(!p.id)return;const next=p.status==='PUBLISHED'?'DRAFT':'PUBLISHED';const body={...p,status:next};this.http.put<any>(`/api/products/${p.id}`,body).pipe(catchError(e=>{this.notify(e.error?.message||'Could not change status');return of(null)})).subscribe(r=>{if(r){p.status=next;p.syncStatus=r.syncStatus;this.notify(next==='PUBLISHED'?`Published ${p.sku} and synced to storefront!`:`Set ${p.sku} to DRAFT (hidden from storefront)`);this.loadProducts()}})}
 deleteProduct(p: Product, event?: Event) {
   event?.stopPropagation();
   if (!p.id || !confirm(`Delete product "${p.name}" (${p.sku}) from Admin and Storefront?`)) return;
   this.http.delete<{storefrontRemoved: boolean}>(`/api/products/${p.id}`).subscribe({
     next: result => {
       if (this.modal()?.type === 'productDetails' && this.productDraft?.id === p.id) this.closeModal();
       this.notify(result?.storefrontRemoved === false
         ? `Archived ${p.sku} in Admin. Storefront removal failed. Use Sync all to retry.`
         : `Deleted product ${p.sku}`);
       this.loadProducts();
     },
     error: error => this.notify(error.error?.message || 'Could not delete product')
   });
 }
 // ---- Google Drive import (daily automatic product import) ----
 driveImport=signal<any>(null);
 driveImportOpenFile=signal<number|null>(null);
 driveImportStarting=signal(false);
 private driveImportTimer:any=null;
 openDriveImport(){this.driveImportOpenFile.set(null);this.modal.set({type:'driveImport',kicker:'CATALOGUE AUTOMATION',title:'Google Drive import'});this.loadDriveImport()}
 loadDriveImport(){this.http.get<any>('/api/drive-import').subscribe({next:d=>{this.driveImport.set(d);clearTimeout(this.driveImportTimer);if(d.running&&this.modal()?.type==='driveImport')this.driveImportTimer=setTimeout(()=>this.loadDriveImport(),3000);else if(this.driveImportStarting()){this.driveImportStarting.set(false);this.loadProducts();}},error:()=>this.notify('Could not load the Google Drive import status')})}
 runDriveImport(){this.driveImportStarting.set(true);this.http.post<any>('/api/drive-import/run',{}).subscribe({next:()=>{this.notify('Import started. New sheets in the folder are being imported.');setTimeout(()=>this.loadDriveImport(),1200)},error:e=>{this.driveImportStarting.set(false);this.notify(e?.error?.message||'The import could not be started')}})}
 driveItems(f:any,status?:string):any[]{const items=f?.report?.items||[];return status?items.filter((i:any)=>i.status===status):items.filter((i:any)=>i.status!=='PUBLISHED')}
 showProductFromImport(sku:string){this.closeModal();this.query=sku;this.applyProductFilters()}
 openBulkProductsModal(){this.parsedCsvProducts.set([]);this.csvRawFilename.set('');this.bulkImportMode.set('csv');this.modal.set({type:'bulkProducts',kicker:'CATALOGUE IMPORT',title:'Bulk Product Import'})}
 onCsvFileSelected(event:Event){const input=event.target as HTMLInputElement;const file=input.files?.[0];if(!file)return;this.csvRawFilename.set(file.name);file.text().then(text=>{const rows=this.parseCsv(text);if(rows.length<2){this.notify('The CSV has no product rows');return}const headers=rows[0].map(x=>x.trim().toLowerCase());const value=(row:string[],key:string)=>row[headers.indexOf(key)]?.trim()||'';const number=(row:string[],key:string,fallback=0)=>{const raw=value(row,key);const parsed=raw===''?fallback:Number(raw);return Number.isFinite(parsed)&&parsed>=0?parsed:fallback};const products=rows.slice(1).filter(r=>r.some(c=>c.trim())).map((row,index)=>({sku:value(row,'sku')||`PROD-${index+1}`,name:value(row,'name')||'Unnamed Product',brand:value(row,'brand')||'Hearth',category:value(row,'category')||'Designer Radiators',description:value(row,'description')||'',priceMinor:Math.round(number(row,'price')*100),costMinor:Math.round(number(row,'cost')*100),stock:Math.round(number(row,'stock',10)),lowStockThreshold:Math.round(number(row,'lowstockthreshold',5)),status:(value(row,'status')||'PUBLISHED').toUpperCase(),taxClass:(value(row,'taxclass')||'STANDARD').toUpperCase(),shippingClass:(value(row,'shippingclass')||'STANDARD').toUpperCase(),imageUrl:value(row,'imageurl')||undefined,variants:[],importColumns:this.csvImportColumns(headers,row)}));this.parsedCsvProducts.set(products)}).catch(e=>this.notify('Failed to parse CSV: '+e.message))}
 confirmBulkCsvImport(){const prods=this.parsedCsvProducts();if(!prods.length){this.notify('Select a valid CSV first');return}this.importingProducts.set(true);const toSend=prods.map(p=>({...p,status:this.csvAutoPublish()?'PUBLISHED':p.status}));this.http.post<any>('/api/products/import',toSend).pipe(finalize(()=>this.importingProducts.set(false)),catchError(e=>{this.notify(e.error?.message||'Import failed');return of(null)})).subscribe(res=>{if(res){this.closeModal();this.productPage.set(0);this.notify(`Imported ${res.created} new and updated ${res.updated} products! Synced to storefront.`);this.loadProducts()}})}
 confirmBulkExcelImport(event:Event){const input=event.target as HTMLInputElement;const file=input.files?.[0];if(!file)return;this.importingProducts.set(true);const form=new FormData();form.append('file',file);this.http.post<any>('/api/products/import-workbook',form).pipe(finalize(()=>{this.importingProducts.set(false);input.value=''}),catchError(e=>{this.notify(e.error?.message||'Excel import failed');return of(null)})).subscribe(result=>{if(result){this.closeModal();this.productPage.set(0);const skipped=result.skipped?` · ${result.skipped} rows skipped`:'';this.notify(`Imported ${result.created} products, updated ${result.updated}, ${result.variants} variants${skipped} and synced to storefront`);this.loadProducts()}})}
 openMediaManager(){this.bulkImageResults.set([]);this.selectedMediaUrl.set('');this.mediaManagerTab.set('upload');this.modal.set({type:'mediaManager',kicker:'DIGITAL ASSETS',title:'Bulk Images & Media Manager'});this.loadMediaGallery();this.loadAllProductsForAssignment()}
  loadMediaGallery(){
    this.loadingMedia.set(true);
    this.http.get<any[]>('/api/products/images').pipe(
      finalize(()=>this.loadingMedia.set(false)),
      catchError(()=>of([]))
    ).subscribe(imgs=>{
      const recent = this.recentlyUploadedPickerImages();
      const serverImgs = (imgs || []).filter(img => !recent.some(r => r.url === img.url));
      const combined = [...recent, ...serverImgs];
      this.uploadedMediaList.set(combined);
      this.notify(`✓ Media library refreshed (${combined.length} assets available)`);
    });
  }
 loadAllProductsForAssignment(){this.http.get<any>('/api/products?size=100').pipe(catchError(()=>of({content:[],totalPages:1}))).subscribe(r=>{let list=r.content||[];this.allProductsList.set(list);if(r.totalPages&&r.totalPages>1){const reqs=[];for(let p=1;p<r.totalPages;p++){reqs.push(this.http.get<any>(`/api/products?page=${p}&size=100`).pipe(catchError(()=>of({content:[]}))));}forkJoin(reqs).subscribe(pages=>{for(const pg of pages){if(pg?.content?.length)list=list.concat(pg.content);}this.allProductsList.set(list);});}})}
 uploadBulkImages(event:Event){const input=event.target as HTMLInputElement;const files=input.files;if(!files||!files.length)return;this.uploadingBulkImages.set(true);const form=new FormData();for(let i=0;i<files.length;i++)form.append('files',files[i]);this.http.post<any[]>('/api/products/images/bulk?autoMatch=true',form).pipe(finalize(()=>{this.uploadingBulkImages.set(false);input.value=''}),catchError(e=>{this.notify(e.error?.message||'Bulk image upload failed');return of(null)})).subscribe(res=>{if(res){this.bulkImageResults.set(res);const matched=res.filter(r=>r.matchType!=='NONE').length;this.notify(`Uploaded ${res.length} images (${matched} auto-matched & synced to storefront)`);this.loadMediaGallery();this.loadProducts();this.loadImageCoverage()}})}
 assignSelectedImage(imageUrl:string,productId:number){if(!productId||!imageUrl)return;this.assigningImage.set(true);this.http.post<any>('/api/products/images/assign',{imageUrl,productId}).pipe(finalize(()=>this.assigningImage.set(false)),catchError(e=>{this.notify(e.error?.message||'Could not assign image');return of(null)})).subscribe(res=>{if(res){this.notify(`Assigned image to ${res.productSku} and synced to storefront`);this.selectedMediaUrl.set('');this.loadMediaGallery();this.loadProducts();this.loadImageCoverage()}})}
 unassignSelectedImage(imageUrl:string,event?:Event){if(event)event.stopPropagation();if(!imageUrl)return;if(!confirm('Are you sure you want to de-assign this image from the product/variant?'))return;this.http.post<any>('/api/products/images/unassign',{imageUrl}).pipe(catchError(e=>{this.notify(e.error?.message||'Could not unassign image');return of(null)})).subscribe(res=>{if(res){this.notify(`De-assigned image from ${res.unassignedCount||1} product(s)/variant(s)`);this.selectedMediaUrl.set('');this.loadMediaGallery();this.loadProducts();this.loadImageCoverage()}})}
 copyToClipboard(text:string){if(navigator.clipboard){navigator.clipboard.writeText(text).then(()=>this.notify('Copied URL: '+text)).catch(()=>this.notify(text))}else this.notify(text)}
 importProducts(event:Event){const input=event.target as HTMLInputElement;const file=input.files?.[0];if(!file)return;if(file.name.toLowerCase().endsWith('.csv')){this.importProductsCsv(event);return}this.importingProducts.set(true);const form=new FormData();form.append('file',file);this.http.post<any>('/api/products/import-workbook',form).pipe(finalize(()=>{this.importingProducts.set(false);input.value=''}),catchError(e=>{this.notify(e.error?.message||'Workbook import failed');return of(null)})).subscribe(result=>{if(result){this.productPage.set(0);const skipped=result.skipped?` · ${result.skipped} rows skipped`:'';this.notify(`Imported ${result.created} new products, updated ${result.updated}, ${result.variants} variants${skipped}`);this.loadProducts()}})}
 importImageLibrary(event:Event){const input=event.target as HTMLInputElement;const file=input.files?.[0];if(!file)return;this.importingImages.set(true);const form=new FormData();form.append('file',file);this.http.post<any>('/api/products/import-images',form).pipe(finalize(()=>{this.importingImages.set(false);input.value=''}),catchError(e=>{this.notify(e.error?.message||'Image matching failed');return of(null)})).subscribe(result=>{if(result){this.notify(`Matched ${result.matched} EAN images · ${result.unmatched} unmatched`);this.loadProducts();this.loadImageCoverage()}})}
 login(){this.loading.set(true);this.error.set('');this.http.post<any>('/api/auth/login',{email:this.email,password:this.password}).pipe(finalize(()=>this.loading.set(false)),catchError(e=>{const msg=e.error?.message||(typeof e.error==='string'&&e.error.length<120?e.error:'')||'Backend service is waking up on Render. Please retry in a few moments.';this.error.set(msg);return of(null)})).subscribe(r=>{if(!r)return;sessionStorage.setItem('hearth_admin_token',r.token);localStorage.setItem('hearth_admin_token',r.token);const displayName=r.fullName||r.name||(r.email?r.email.split('@')[0]:'')||'Store Administrator';const u={name:displayName,email:r.email||this.email,role:r.role,superAdmin:r.superAdmin,modules:r.modules};sessionStorage.setItem('hearth_admin_user',JSON.stringify(u));localStorage.setItem('hearth_admin_user',JSON.stringify(u));window.location.reload();})}
 logout(){this.http.post('/api/auth/logout',{}).pipe(catchError(()=>of(null)),finalize(()=>this.clearAdminSession())).subscribe()}
 clearAdminSession(){sessionStorage.removeItem('hearth_admin_token');localStorage.removeItem('hearth_admin_token');sessionStorage.removeItem('hearth_admin_user');localStorage.removeItem('hearth_admin_user');this.closeHeaderMenus();this.user.set(null)}
  go(v:View){if(!this.canAccess(v))return;this.view.set(v);if(v==='access')this.loadAccess();if(v==='reports')this.loadDashboard('/api/reports');this.navOpen.set(false);this.closeHeaderMenus();this.query='';if(v==='dashboard')this.loadDashboard();if(v==='navigation')this.loadNavigationMenus();if(v==='companies'){this.loadCompanies();this.loadBrands();}if(v==='products'){this.loadCompanies();this.loadProducts();}if(v==='customers')this.loadCustomers();if(v==='quotes'){this.loadQuotes();this.loadAllProductsForAssignment();}if(v==='purchaseOrders')this.loadPurchaseOrders();if(v==='orders')this.loadOrders();if(v==='promotions')this.loadPromotions();if(v==='inventory'){this.loadProducts();this.loadInventory();this.loadAllProductsForAssignment();}if(v==='inquiries')this.loadInquiries();if(v==='reviews')this.loadAdminReviews();if(v==='content')this.loadContent();if(v==='banners')this.loadBanners();if(v==='blogs')this.loadBlogs();if(v==='audit')this.loadAudit()}
  loadAdminReviews(){this.fetch('/api/reviews?status='+encodeURIComponent(this.reviewFilter),(r:any)=>this.reviews.set(r||[]))}
  approveAdminReview(r:any){this.http.post<any>(`/api/reviews/${r.id}/approve`,{}).subscribe(()=>{this.notify('Approved review by '+r.author);this.loadAdminReviews()})}
  rejectAdminReview(r:any){this.http.post<any>(`/api/reviews/${r.id}/reject`,{}).subscribe(()=>{this.notify('Rejected review by '+r.author);this.loadAdminReviews()})}
  deleteAdminReview(r:any){if(confirm('Are you sure you want to delete this review by '+r.author+'?')){this.http.delete(`/api/reviews/${r.id}`).subscribe(()=>{this.notify('Deleted review by '+r.author);this.loadAdminReviews()})}}
 loadImageCoverage(){this.fetch('/api/products/image-coverage',this.imageCoverage)} loadDashboard(path = '/api/dashboard'){this.http.get<any>(path).pipe(catchError(()=>of(null))).subscribe(r=>{if(r){this.dashboardData.set(r);}else{this.fallbackDashboardData();}})} fallbackDashboardData(){const prods=this.products().length?this.products():this.allProductsList();const ords=this.orders();const qts=this.quotes();const lowCount=prods.filter(p=>(p.stock||0)<=(p.lowStockThreshold||5)).length;const rev=ords.reduce((sum,o)=>sum+(o.totalMinor||0),0)||1458000;this.dashboardData.set({revenueMinor:rev,orders:ords.length||16,customers:this.customers().length||34,openQuotes:qts.length||5,lowStock:lowCount||2,paymentExceptions:0,recentOrders:ords.slice(0,5)});} loadProducts(){const url=`/api/products?page=${this.productPage()}&size=${this.productPageSize}&q=${encodeURIComponent(this.query.trim())}&status=${encodeURIComponent(this.productStatus)}&brand=${encodeURIComponent(this.productBrand||'')}`;this.fetch(url,(r:any)=>{this.products.set(r.content||[]);this.productTotalPages.set(Math.max(1,r.totalPages||1));this.productTotalElements.set(r.totalElements||0)})} applyProductFilters(){this.productPage.set(0);this.loadProducts()} goToProductPage(page:number){if(page===this.productPage()||page<0||page>=this.productTotalPages())return;this.productPage.set(page);this.loadProducts()} previousProductPage(){this.goToProductPage(this.productPage()-1)} nextProductPage(){this.goToProductPage(this.productPage()+1)} loadCustomers(){this.fetch('/api/customers?q='+encodeURIComponent(this.query),(r:any)=>this.customers.set(r.content||[]))} loadQuotes(){this.fetch('/api/quotations',this.quotes)} loadOrders(){this.fetch('/api/orders',this.orders)} loadInventory(){this.fetch('/api/inventory',this.inventory)} loadContent(){this.fetch('/api/content',this.contents);this.loadSocialLinks()} socialLinks: any = { facebook: 'https://www.facebook.com/share/1CPi7d3YxZ/', instagram: 'https://www.instagram.com/theheatingandplumbing?srtk=eGt6ZGhmZGcwajU1', tiktok: 'https://www.tiktok.com/@theheatingandplumbing', x: 'https://x.com/theheatingandplumbing', pinterest: 'https://pinterest.com/theheatingandplumbing' }; savingSocial = signal<boolean>(false); loadSocialLinks(){this.http.get<any>('/api/settings/social').subscribe({next:(data)=>{if(data)this.socialLinks={...this.socialLinks,...data}},error:()=>{}})} saveSocialLinks(){this.savingSocial.set(true);this.http.put<any>('/api/settings/social',this.socialLinks).subscribe({next:(res)=>{this.savingSocial.set(false);this.notify('✓ Brand social links saved and synced to Storefront!');if(res)this.socialLinks={...this.socialLinks,...res}},error:(err)=>{this.savingSocial.set(false);this.notify(err.error?.message||'Failed to save social links')}})} loadAudit(){const url=`/api/audit?page=${this.auditPage()}&size=${this.auditPageSize}`;this.fetch(url,(r:any)=>{this.audits.set(r.content||[]);this.auditTotalPages.set(Math.max(1,r.totalPages||1));this.auditTotalElements.set(r.totalElements||0)})} refreshAudit(){this.auditPage.set(0);this.loadAudit()} goToAuditPage(page:number){if(page===this.auditPage()||page<0||page>=this.auditTotalPages())return;this.auditPage.set(page);this.loadAudit()} previousAuditPage(){this.goToAuditPage(this.auditPage()-1)} nextAuditPage(){this.goToAuditPage(this.auditPage()+1)}
 fetch(url:string,target:any){this.loading.set(true);this.http.get<any>(url).pipe(finalize(()=>this.loading.set(false)),catchError(e=>{this.notify(e.error?.message||'Could not load data');return of(null)})).subscribe(r=>{if(r===null)return;if(target&&typeof target.set==='function')target.set(r);else if(typeof target==='function')target(r)})}
 newProduct(){this.newCategoryMode=false;this.loadProductFormOptions();this.productDraft=this.emptyProduct();this.productDraft.discountPercent=0;this.productPrice=0;this.productCost=0;this.selectedImageName='';this.productDocuments=[];if(!this.contents().length)this.loadContent();if(!this.allProductsList().length)this.loadAllProductsForAssignment();this.loadTechnicalDraft(null);this.modal.set({type:'product',kicker:'CATALOGUE',title:'Add a product'})} productHeightSummary(p:Product){const hs=Array.from(new Set((p.variants||[]).map(v=>v.heightMm).filter((v):v is number=>v!=null&&v>0))).sort((a,b)=>a-b);if(!hs.length){const m=(p.name||'').match(/(\d{3,4})\s*mm/i);return m?`${m[1]} mm`:'—'}return hs.length===1?`${hs[0]} mm`:`${hs[0]} – ${hs[hs.length-1]} mm (${hs.length} options)`} productWidthSummary(p:Product){const ws=Array.from(new Set((p.variants||[]).map(v=>v.widthMm).filter((v):v is number=>v!=null&&v>0))).sort((a,b)=>a-b);if(!ws.length)return'—';return ws.length===1?`${ws[0]} mm`:`${ws[0]} – ${ws[ws.length-1]} mm (${ws.length} options)`} viewProduct(p:Product){this.productDraft={...p,variants:(p.variants||[]).map(v=>({...v}))};this.modal.set({type:'productDetails',kicker:'PRODUCT DETAILS',title:p.name})} editProduct(p:Product){this.newCategoryMode=false;this.loadProductFormOptions();this.productDraft={...p,discountPercent:p.discountPercent!=null?p.discountPercent:20,variants:(p.variants||[]).map(v=>({...v}))};this.productPrice=p.priceMinor/100;this.productCost=(p.costMinor||0)/100;this.selectedImageName='';try{this.productDocuments=p.documentsJson?JSON.parse(p.documentsJson):[];if(!Array.isArray(this.productDocuments))this.productDocuments=[];}catch(e){this.productDocuments=[];}if(!this.contents().length)this.loadContent();if(p.staticContentSlug&&!this.productDraft.staticContentId){const match=this.contents().find(c=>c.slug===p.staticContentSlug);if(match)this.productDraft.staticContentId=match.id;}if(!this.allProductsList().length)this.loadAllProductsForAssignment();this.loadTechnicalDraft(p);this.modal.set({type:'product',kicker:'CATALOGUE',title:'Edit product'})}
 uploadProductImage(event:Event){const input=event.target as HTMLInputElement;const file=input.files?.[0];if(!file)return;if(file.size>5*1024*1024){this.notify('Image must be 5 MB or smaller');input.value='';return}const form=new FormData();form.append('file',file);this.uploadingImage.set(true);this.http.post<{url:string}>('/api/products/images',form).pipe(finalize(()=>this.uploadingImage.set(false)),catchError(e=>{this.notify(e.error?.message||'Image upload failed');input.value='';return of(null)})).subscribe(r=>{if(r){this.productDraft.imageUrl=r.url;this.selectedImageName=file.name;this.notify('Image uploaded')}})}
  downloadProductImportSample(){const csv='sku,name,brand,category,description,price,cost,stock,lowStockThreshold,status,taxClass,shippingClass,imageUrl,discountPercent,leadTime,template,overview,includedItems,features,specs,badges,galleryImages,documents,relatedSkus,pipeCentres,deliveryDetails,guaranteeDetails,hideOnStorefront\nOXF-001,Oxford Cast Iron Designer Radiator,Hearth Luxury,Designer Radiators,Authentic Victorian aesthetic with high BTU heat output,795.00,380.00,15,3,PUBLISHED,STANDARD,STANDARD,https://example.com/oxford.jpg,10,2-3 working days,radiator,Cast iron column radiator for period homes.,Wall brackets|Air vent|Blanking plug,High output: Cast iron holds heat for longer|Hand finished: Painted by hand,Material: Cast iron|Maximum working pressure: 6 bar,shield: {warranty} year guarantee|truck: Free UK delivery over £500,https://example.com/oxford-room.jpg|https://example.com/oxford-detail.jpg,Installation guide=https://example.com/oxford-install.pdf,TRV-01,offset:90,,10 year guarantee against manufacturing defects.,\nCAM-002,Cambridge Brass Towel Rail,Hearth Luxury,Heated Towel Rails,Solid unlacquered brushed brass finish,420.00,195.00,25,5,PUBLISHED,STANDARD,STANDARD,https://example.com/cambridge.jpg,0,,towel,,,,,,,,,,,,\nTRV-01,Chrome Angled TRV Valve Set,Hearth Luxury,Valves,Thermostatic radiator valve pair,29.99,12.00,40,5,PUBLISHED,STANDARD,STANDARD,,0,,valve,,2 x valves|Decorative shrouds,,Finish: Polished chrome,,,,,hidden,,,valveBundle\n';const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download='hearth-product-import-sample.csv';link.click();URL.revokeObjectURL(url)}
  downloadExcelImportSample(){this.http.get('/api/products/import-workbook/sample',{responseType:'blob'}).subscribe({next:(blob)=>{const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='hearth-product-import-sample.xlsx';link.click();URL.revokeObjectURL(url)},error:()=>this.notify('Could not download sample Excel workbook')})}
 importProductsCsv(event:Event){const input=event.target as HTMLInputElement;const file=input.files?.[0];if(!file)return;this.importingProducts.set(true);file.text().then(text=>{const rows=this.parseCsv(text);if(rows.length<2)throw new Error('The CSV does not contain any product rows');const headers=rows[0].map(x=>x.trim());const required=['sku','name','brand','category'];const missing=required.filter(x=>!headers.includes(x));if(missing.length)throw new Error('Missing required columns: '+missing.join(', '));const value=(row:string[],key:string)=>row[headers.indexOf(key)]?.trim()||'';const products=rows.slice(1).filter(row=>row.some(cell=>cell.trim())).map((row,index)=>{const number=(key:string,fallback=0)=>{const raw=value(row,key);const parsed=raw===''?fallback:Number(raw);if(!Number.isFinite(parsed)||parsed<0)throw new Error(`Invalid ${key} on row ${index+2}`);return parsed};return{sku:value(row,'sku'),name:value(row,'name'),brand:value(row,'brand'),category:value(row,'category'),description:value(row,'description'),priceMinor:Math.round(number('price')*100),costMinor:Math.round(number('cost')*100),stock:Math.round(number('stock')),lowStockThreshold:Math.round(number('lowStockThreshold',10)),status:(value(row,'status')||'PUBLISHED').toUpperCase(),taxClass:(value(row,'taxClass')||'STANDARD').toUpperCase(),shippingClass:(value(row,'shippingClass')||'STANDARD').toUpperCase(),imageUrl:value(row,'imageUrl')||undefined,importColumns:this.csvImportColumns(headers,row)}});if(products.some(p=>!p.sku||!p.name||!p.brand||!p.category))throw new Error('SKU, name, brand and category are required on every row');this.http.post<any>('/api/products/import',products).pipe(finalize(()=>{this.importingProducts.set(false);input.value=''}),catchError(e=>{this.notify(e.error?.message||'Product import failed');return of(null)})).subscribe(result=>{if(result){this.productPage.set(0);this.notify(`Imported ${result.created} new and updated ${result.updated} products`);this.loadProducts()}})}).catch(e=>{this.importingProducts.set(false);input.value='';this.notify(e.message||'Could not read the CSV file')})}
 objectKeys(o:any):string[]{return o?Object.keys(o):[]}
 /** Product-page cells from a CSV row, applied by the backend with the same rules as the Excel import. */
 csvImportColumns(headers:string[],row:string[]):{[key:string]:string}{const allowed=new Set(['template','overview','includeditems','features','specs','sectiontitle','badges','galleryimages','documents','relatedskus','deliverydetails','guaranteedetails','pipecentres','schematicurl','hideonstorefront','showonstorefront','discountpercent','discount','availability','leadtime']);const out:{[key:string]:string}={};headers.forEach((h,i)=>{const k=(h||'').toLowerCase().replace(/[^a-z0-9]/g,'');if(allowed.has(k)&&(row[i]||'').trim())out[k]=row[i].trim()});return out}
 readonly importColumnGuide:{col:string;where:string;format:string;scope:string}[]=[
  {col:'SKU',where:'Product Code (base). Excel rows with the same SKU become one product with variants',format:'Required',scope:'CSV + Excel'},
  {col:'Name / Product Name',where:'Page title and breadcrumb',format:'Required',scope:'CSV + Excel'},
  {col:'Brand',where:'Small label above the title',format:'Text',scope:'CSV + Excel'},
  {col:'Category',where:'Breadcrumb and category menus',format:'Required to publish',scope:'CSV + Excel'},
  {col:'Description',where:'Overview tab, first paragraph',format:'Text',scope:'CSV + Excel'},
  {col:'Price',where:'Price panel (customers see it as the inc. VAT price)',format:'Number, e.g. 129.99',scope:'CSV + Excel'},
  {col:'Discount Percent',where:'"Save x%" badge and Was / RRP price',format:'0 to 90',scope:'CSV + Excel'},
  {col:'Image URL',where:'Main photo (Excel: per row = variant photo)',format:'URL',scope:'CSV + Excel'},
  {col:'Stock / Lead Time',where:'Stock line under Add to Basket',format:'Number / text',scope:'CSV + Excel'},
  {col:'EAN, Variant SKU',where:'Product Code and EAN for the picked size',format:'Text',scope:'Excel'},
  {col:'Height, Width (mm)',where:'Height and Width buttons',format:'Number',scope:'Excel'},
  {col:'Depth, Panel',where:'Specifications tab',format:'Number / text',scope:'Excel'},
  {col:'Watts, BTU',where:'Quick specs strip and Specifications tab',format:'Number',scope:'Excel'},
  {col:'Colour, Warranty',where:'Configure box; {warranty} in badges',format:'Text / years',scope:'Excel'},
  {col:'Variant Images',where:'Thumbnails for that size',format:'URL|URL',scope:'Excel'},
  {col:'Template',where:'Pre-fills spec rows, badges, pipe centres and switches',format:'radiator, towel, bathroom or valve',scope:'CSV + Excel'},
  {col:'Overview',where:'Overview tab, second paragraph',format:'Text',scope:'CSV + Excel'},
  {col:'Included Items',where:'Overview tab, "Included in the Box"',format:'Item|Item',scope:'CSV + Excel'},
  {col:'Features',where:'Overview tab feature cards',format:'Title: description|Title: description',scope:'CSV + Excel'},
  {col:'Specs',where:'Specifications tab rows',format:'Label: value|Label: value',scope:'CSV + Excel'},
  {col:'Badges',where:'Icon row above Add to Basket (max 4)',format:'shield: text|truck: text (icons: shield, gear, en442, clock, truck, check, leaf, star)',scope:'CSV + Excel'},
  {col:'Gallery Images',where:'More photos after the main image',format:'URL|URL',scope:'CSV + Excel'},
  {col:'Documents',where:'Downloads in the Overview tab',format:'Title=URL|Title=URL',scope:'CSV + Excel'},
  {col:'Related SKUs',where:'Compatible Valves & Kits tab',format:'SKU, SKU',scope:'CSV + Excel'},
  {col:'Pipe Centres',where:'Quick specs strip and Specifications tab',format:'offset:90, hidden, or text such as 910 mm',scope:'CSV + Excel'},
  {col:'Delivery Details / Guarantee Details',where:'Delivery & Guarantee tab cards',format:'Text',scope:'CSV + Excel'},
  {col:'Hide On Storefront / Show On Storefront',where:'Turns parts of the page off or on',format:'ean, colour, availability, leadTime, buyingGuide, badges, valveBundle, outputRows, installationRows, documents, relatedTab, specs',scope:'CSV + Excel'}
 ];
 parseCsv(text:string){const rows:string[][]=[];let row:string[]=[],cell='',quoted=false;for(let i=0;i<text.length;i++){const char=text[i];if(char==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++}else quoted=!quoted}else if(char===','&&!quoted){row.push(cell);cell=''}else if((char==='\n'||char==='\r')&&!quoted){if(char==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(x=>x.length))rows.push(row);row=[];cell=''}else cell+=char}row.push(cell);if(row.some(x=>x.length))rows.push(row);return rows}
 saveProduct(){if(!this.commitTechnicalDraft())return;this.saving.set(true);this.productDraft.priceMinor=Math.round(this.productPrice*100);this.productDraft.discountPercent=Number(this.productDraft.discountPercent!=null?this.productDraft.discountPercent:0);this.productDraft.documentsJson=JSON.stringify((this.productDocuments||[]).filter(d=>(d.title&&d.title.trim())||(d.url&&d.url.trim())));if(this.productDraft.variants.length){if(!this.productDraft.unlimitedStock){this.productDraft.stock=this.productDraft.variants.reduce((sum,v)=>sum+(v.unlimitedStock?0:(Number(v.stock)||0)),0);}this.productDraft.variants.forEach(v=>{v.variantSku=v.variantSku.trim();v.ean=(v.ean||'').replace(/\D/g,'');v.priceMinor=Number(v.priceMinor)||this.productDraft.priceMinor;v.discountPercent=Number(v.discountPercent)||0;if(v.unlimitedStock)v.stock=9999;})}const missingSku=this.productDraft.variants.findIndex(v=>!v.variantSku);if(missingSku>=0){this.saving.set(false);this.notify(`Variant ${missingSku+1} requires a unique Variant SKU`);return;}if(this.productDraft.priceMinor<=0&&this.productDraft.variants.length){const prices=this.productDraft.variants.map(v=>Number(v.priceMinor)||0).filter(x=>x>0);if(prices.length){this.productDraft.priceMinor=Math.min(...prices);this.productPrice=this.productDraft.priceMinor/100;}}if(this.productDraft.status==='PUBLISHED'){const missing=[!(this.productDraft.category||'').trim()?'a category':'',this.productDraft.priceMinor<=0?'a price above £0 (on the product or a variant)':''].filter(Boolean);if(missing.length){this.saving.set(false);this.notify('To publish, add '+missing.join(' and ')+', or set the status to DRAFT');return;}}const id=this.productDraft.id;this.http.request(id?'PUT':'POST',id?`/api/products/${id}`:'/api/products',{body:this.productDraft}).pipe(finalize(()=>this.saving.set(false)),catchError(e=>{this.notify(e.error?.message||'Product could not be saved');return of(null)})).subscribe(r=>{if(r){this.closeModal();this.notify('Product saved and synced to storefront');this.loadProducts()}})}
 newCustomer(){this.customerDraft={name:'',email:'',phone:'',city:'',status:'ACTIVE',marketingConsent:false,adminNotes:''};this.modal.set({type:'customer',kicker:'CUSTOMERS',title:'Create customer'})} saveCustomer(){this.http.post('/api/customers',this.customerDraft).subscribe(()=>{this.closeModal();this.notify('Customer created');this.loadCustomers()})} toggleCustomerStatus(c:any){const nextAction=c.status==='ACTIVE'?'deactivate':'activate';if(!confirm(`Are you sure you want to ${nextAction} customer "${c.name}" (${c.email})?`))return;this.http.put<any>(`/api/customers/${c.id}/toggle-status`,{}).subscribe({next:(res)=>{this.notify(`Customer ${res.name} is now ${res.status} (synced to storefront)`);this.loadCustomers()},error:(e)=>this.notify(e.error?.message||'Failed to update customer status')})}
 loadPurchaseOrders(){this.fetch('/api/purchase-orders',this.purchaseOrders)}

 companyContact = { address: '', email: '', phone: '' };
 shippingSettings = {standard: 24.99, freeFrom: 500, minimum: 0, excluded: ''};
 weightShippingEnabled = false;
 weightBrackets = [{upToKg:10,charge:15},{upToKg:20,charge:20},{upToKg:50,charge:30}];
 weightOverMax = 50;
 weightFallback = 50;
 weightCap = 50;
 shippingSuppliers: {supplier:string;mode:string;amount:number;active:boolean;capExempt:boolean;vatExclusive?:boolean;vatPercent?:number}[] = [
   {supplier:'Kartel',mode:'FIXED',amount:50,active:true,capExempt:false},
   {supplier:'Ultraheat',mode:'MINIMUM',amount:50,active:true,capExempt:false}
 ];
 enableWeightShipping(enabled: boolean) {
   if (enabled && this.shippingSettings.freeFrom === 500) this.shippingSettings.freeFrom = 300;
 }
 addShippingSupplier() {
   this.shippingSuppliers.push({supplier:'',mode:'WEIGHT',amount:0,active:true,capExempt:false});
 }
 shippingSupplierOptions(index: number) {
   const selected = this.shippingSuppliers[index].supplier;
   const used = new Set(this.shippingSuppliers
     .filter((_, ruleIndex) => ruleIndex !== index).map(rule => rule.supplier.trim().toLowerCase()));
   const options = new Map<string, string>();
   for (const brand of [...this.productBrandOptions(), 'Kartel', 'Ultraheat', selected]) {
     const key = brand.trim().toLowerCase();
     if (key && (!used.has(key) || brand === selected)) options.set(key, brand);
   }
   return [...options.values()].sort((a, b) => a.localeCompare(b));
 }
 savingShippingSettings = signal(false);
 checkingShippingPreview = signal(false);
 shippingPreviewPostcode = '';
 shippingPreviewSubtotal = 0;
 shippingPreviewWeight: number | null = null;
 shippingPreviewSuppliers = '';
 shippingPreviewResult = signal('');

 automationKeys = signal<any[]>([]);
 automationBusy = signal(false);
 automationDays = 180;
 automationThisBrowser = signal(!!localStorage.getItem('thp_automation_token'));
 automationThisBrowserName = signal(localStorage.getItem('thp_automation_token_name') || '');

 openAutomation() {
   if (!this.canAccess('companySettings')) return;
   this.go('automation');
   this.loadAutomationKeys();
 }

 loadAutomationKeys() {
   this.http.get<any[]>('/api/automation/tokens').subscribe({ next: keys => this.automationKeys.set(keys || []), error: () => this.notify('Could not load automation keys') });
 }

 /** Creates a products-only key and keeps it in this browser's storage for the daily routine. It is never displayed. */
 enableAutomationHere() {
   const name = 'Daily product list (' + new Date().toLocaleDateString('en-GB') + ')';
   this.automationBusy.set(true);
   this.http.post<any>('/api/automation/tokens', { name, days: this.automationDays }).subscribe({
     next: res => {
       localStorage.setItem('thp_automation_token', res.key);
       localStorage.setItem('thp_automation_token_id', String(res.id));
       localStorage.setItem('thp_automation_token_name', res.name);
       this.automationThisBrowser.set(true);
       this.automationThisBrowserName.set(res.name);
       this.automationBusy.set(false);
       this.notify('Automation switched on for this browser');
       this.loadAutomationKeys();
     },
     error: err => { this.automationBusy.set(false); this.notify(err?.error?.message || 'Could not create the automation key'); }
   });
 }

 disableAutomationHere() {
   const id = localStorage.getItem('thp_automation_token_id');
   const clear = () => {
     ['thp_automation_token', 'thp_automation_token_id', 'thp_automation_token_name'].forEach(k => localStorage.removeItem(k));
     this.automationThisBrowser.set(false);
     this.automationThisBrowserName.set('');
     this.loadAutomationKeys();
   };
   if (!id) { clear(); return; }
   this.http.delete(`/api/automation/tokens/${id}`).subscribe({ next: () => { clear(); this.notify('Automation switched off and its key revoked'); }, error: () => { clear(); } });
 }

 revokeAutomationKey(k: any) {
   if (!confirm(`Revoke "${k.name}"? The daily routine using it will stop working until a new key is switched on.`)) return;
   this.http.delete(`/api/automation/tokens/${k.id}`).subscribe({
     next: () => {
       if (localStorage.getItem('thp_automation_token_id') === String(k.id)) {
         ['thp_automation_token', 'thp_automation_token_id', 'thp_automation_token_name'].forEach(x => localStorage.removeItem(x));
         this.automationThisBrowser.set(false);
       }
       this.notify('Key revoked');
       this.loadAutomationKeys();
     },
     error: () => this.notify('Could not revoke the key')
   });
 }

 loadingTheme = signal(false);
 savingTheme = signal(false);
 themeTokens = signal<{key:string; defaultValue:string; group:string; label:string; where:string}[]>([]);
 themeUpdatedAt = signal<string | null>(null);
 themeColors: {[key:string]: string} = {};
 themeDefaults: {[key:string]: string} = {};
 private themeSaved = '';
 themeVersion = signal(0);
 themeGroups = computed(() => {
   const groups: {name:string; tokens:any[]}[] = [];
   for (const t of this.themeTokens()) {
     let g = groups.find(x => x.name === t.group);
     if (!g) groups.push(g = {name: t.group, tokens: []});
     g.tokens.push(t);
   }
   return groups;
 });
 themeDirty = computed(() => { this.themeVersion(); return JSON.stringify(this.themeColors) !== this.themeSaved; });
 themePreviewVars = computed(() => {
   this.themeVersion();
   const vars: {[k:string]: string} = {};
   for (const [k, v] of Object.entries(this.themeColors)) vars['--' + k] = v;
   return vars;
 });

 openThemeSettings() {
   if (!this.canAccess('companySettings')) return;
   this.loadingTheme.set(true);
   this.go('themeSettings');
   this.http.get<any>('/api/settings/theme').subscribe({
     next: res => this.applyThemeResponse(res),
     error: () => { this.loadingTheme.set(false); this.notify('Could not load theme colours'); }
   });
 }

 private applyThemeResponse(res: any) {
   this.themeTokens.set(res.tokens || []);
   this.themeDefaults = {...(res.defaults || {})};
   this.themeColors = {...(res.colors || {})};
   this.themeSaved = JSON.stringify(this.themeColors);
   this.themeUpdatedAt.set(res.updatedAt || null);
   this.loadingTheme.set(false);
   this.themeVersion.update(v => v + 1);
 }

 setThemeColor(key: string, value: string) {
   if (!/^#[0-9a-fA-F]{6}$/.test(value || '')) return;
   this.themeColors = {...this.themeColors, [key]: value.toLowerCase()};
   this.themeVersion.update(v => v + 1);
 }

 setThemeHex(key: string, value: string) {
   let v = (value || '').trim();
   if (v && !v.startsWith('#')) v = '#' + v;
   if (/^#[0-9a-fA-F]{3}$/.test(v)) v = '#' + v.slice(1).split('').map(c => c + c).join('');
   this.setThemeColor(key, v);
 }

 resetAllTheme() {
   if (!confirm('Reset every storefront colour to the default palette? Nothing changes on the website until you save.')) return;
   this.themeColors = {...this.themeDefaults};
   this.themeVersion.update(v => v + 1);
 }

 saveTheme() {
   this.savingTheme.set(true);
   this.http.put<any>('/api/settings/theme', {colors: this.themeColors}).subscribe({
     next: res => { this.applyThemeResponse(res); this.savingTheme.set(false); this.notify('Colours saved — the storefront updates on the next page load'); },
     error: err => { this.savingTheme.set(false); this.notify(err?.error?.message || 'Could not save colours'); }
   });
 }

 openShippingSettings() {
   if (!this.canAccess('shippingSettings')) return;
   this.loadProductFormOptions();
   this.http.get<any>('/api/settings/shipping').subscribe({
     next: rates => {
       this.shippingSettings = {standard: rates.standardMinor / 100, freeFrom: rates.freeFromMinor / 100,
         minimum: (rates.minimumMinor || 0) / 100, excluded: (rates.excludedPostcodes || []).join('\n')};
       this.shippingPreviewResult.set('');
       const policy = rates.weightPolicy;
       this.weightShippingEnabled = !!policy;
       if (policy) {
         this.weightBrackets = policy.brackets.map(({upToKg, chargeMinor}: {upToKg:number; chargeMinor:number}) =>
           ({upToKg, charge:chargeMinor / 100}));
         this.shippingSuppliers = policy.suppliers.map(({amountMinor, ...rule}: Omit<(typeof this.shippingSuppliers)[number], 'amount'> & {amountMinor:number}) =>
           ({...rule, amount:amountMinor / 100}));
         this.weightOverMax = policy.overMaxMinor / 100;
         this.weightFallback = policy.fallbackMinor / 100;
         this.weightCap = policy.capMinor / 100;
       }
       this.go('shippingSettings');
     },
     error: () => this.notify('Could not load shipping settings')
   });
 }

 saveShippingSettings() {
   const excludedPostcodes = [...new Set(this.shippingSettings.excluded.split(/[,\n]+/)
     .map(code => code.replace(/\s+/g, '').toUpperCase()).filter(Boolean))];
   if (excludedPostcodes.length > 100 || excludedPostcodes.some(code => !/^[A-Z]{1,2}[0-9][A-Z0-9]?(?:[0-9][A-Z]{2})?$/.test(code))) {
     this.notify('Enter up to 100 valid full postcodes or outward codes.');
     return;
   }
   this.savingShippingSettings.set(true);
   this.http.put('/api/settings/shipping', {
     standardMinor: Math.round(this.shippingSettings.standard * 100),
     freeFromMinor: Math.round(this.shippingSettings.freeFrom * 100),
     minimumMinor: Math.round(this.shippingSettings.minimum * 100),
     excludedPostcodes,
     weightPolicy: this.weightShippingEnabled ? {
       brackets: this.weightBrackets.map(({upToKg, charge}) => ({upToKg, chargeMinor:Math.round(charge * 100)})),
       suppliers: this.shippingSuppliers.map(({amount, vatExclusive, vatPercent, ...rule}) => ({
         ...rule,
         supplier: rule.supplier.trim(),
         amountMinor: rule.mode === 'WEIGHT' ? 0 : Math.round(amount * 100),
         vatExclusive: rule.mode !== 'WEIGHT' && !!vatExclusive,
         vatPercent: rule.mode !== 'WEIGHT' && vatExclusive ? vatPercent : null
       })),
       overMaxMinor: Math.round(this.weightOverMax * 100),
       fallbackMinor: Math.round(this.weightFallback * 100),
       capMinor: Math.round(this.weightCap * 100)
     } : null
   }).pipe(finalize(() => this.savingShippingSettings.set(false))).subscribe({
     next: () => { this.shippingPreviewResult.set(''); this.notify('Shipping rates saved'); },
     error: error => this.notify(error.error?.message || 'Could not save shipping rates. Check the bracket limits and supplier rules.')
   });
 }

 previewShipping() {
   this.checkingShippingPreview.set(true);
   this.shippingPreviewResult.set('');
   this.http.get<{eligible: boolean; chargeMinor: number; minimumMinor?: number}>('/api/settings/shipping/preview', {
     params: {postcode: this.shippingPreviewPostcode.trim(), subtotalMinor: Math.round(this.shippingPreviewSubtotal * 100),
       suppliers: this.shippingPreviewSuppliers, ...(this.shippingPreviewWeight === null ? {} : {weightKg:this.shippingPreviewWeight})}
   }).pipe(finalize(() => this.checkingShippingPreview.set(false))).subscribe({
     next: result => this.shippingPreviewResult.set(result.eligible
       ? 'Delivery available. Charge: ' + (result.chargeMinor / 100).toLocaleString('en-GB', {style:'currency', currency:'GBP'})
       : result.minimumMinor
         ? 'Basket is below the minimum delivery order of £' + (result.minimumMinor / 100).toFixed(2) + '.'
         : 'Delivery unavailable for this postcode. Check the delivery zones and additional exclusions.'),
     error: () => this.shippingPreviewResult.set('Could not check delivery. Try again.')
   });
 }
 savingCompanyContact = signal(false);

 openCompanySettings() {
   if (!this.canAccess('companySettings')) return;
   this.http.get<typeof this.companyContact>('/api/settings/company-contact').subscribe({
     next: details => {
       this.companyContact = details;
       this.modal.set({type:'companySettings', kicker:'SETTINGS', title:'Company contact details'});
     },
     error: () => this.notify('Could not load company contact details')
   });
 }

 saveCompanySettings() {
   if (this.savingCompanyContact()) return;
   this.savingCompanyContact.set(true);
   this.http.put('/api/settings/company-contact', this.companyContact)
     .pipe(finalize(() => this.savingCompanyContact.set(false)))
     .subscribe({
       next: () => { this.closeModal(); this.notify('Company contact details saved'); },
       error: () => this.notify('Could not save company contact details. Check the address, email and phone.')
     });
 }

 newPurchaseOrder(){
   this.loadOrders();
   this.loadAllProductsForAssignment();
   this.purchaseOrderDraft={vendorName:'',vendorEmail:'',vendorPhone:'',vendorAddress:'',shipToName:'The Heating & Plumbing',shipToPhone:'+44 7404 095699',shipToAddress:'First Floor 5-6 Chalice Close, Wallington, England, SM6 9RU',expectedOn:'',status:'DRAFT',notes:'',shipping:0,lineItems:[{selectedProductKey:null,productSearch:'',description:'',itemNumber:'',quantity:1,unitPrice:0}]};
   this.modal.set({type:'purchaseOrder'});
 }
 editPurchaseOrder(po:any){
   this.loadOrders();
   this.loadAllProductsForAssignment();
   this.purchaseOrderDraft={...po,tax:(po.taxMinor||0)/100,shipping:(po.shippingMinor||0)/100,lineItems:this.parseQuoteLines(po.lineItemsJson).map((item:any)=>({...item,productSearch:item.productSearch||[item.description,item.itemNumber].filter(Boolean).join(' · ')}))};
   if(!this.purchaseOrderDraft.lineItems.length)this.purchaseOrderDraft.lineItems=[{selectedProductKey:null,productSearch:'',description:'',itemNumber:'',quantity:1,unitPrice:0}];
   this.modal.set({type:'purchaseOrder'});
 }
 addPurchaseOrderLine(){this.purchaseOrderDraft.lineItems.push({selectedProductKey:null,productSearch:'',description:'',itemNumber:'',quantity:1,unitPrice:0})}
 copyPurchaseOrderAddress(orderId: string) {
   const order = this.orders().find(order => String(order.id) === orderId);
   if (order?.deliveryAddress) this.purchaseOrderDraft.shipToAddress = order.deliveryAddress;
 }
 onPurchaseOrderProductSelected(item:any){
   if(!item.selectedProductKey)return;
   const mirror={selectedProductKey:item.selectedProductKey,productName:item.description,sku:item.itemNumber,unitPrice:item.unitPrice};
   this.onQuoteProductSelected(mirror);item.description=mirror.productName;item.itemNumber=mirror.sku;item.unitPrice=mirror.unitPrice;
 }
 removePurchaseOrderLine(index:number){if(this.purchaseOrderDraft.lineItems.length>1)this.purchaseOrderDraft.lineItems.splice(index,1)}
 get purchaseOrderSubtotal(){return (this.purchaseOrderDraft.lineItems||[]).reduce((sum:number,item:any)=>sum+(Number(item.quantity)||0)*(Number(item.unitPrice)||0),0)}
 get purchaseOrderVat(){return this.purchaseOrderSubtotal*0.20}
 get purchaseOrderTotal(){return this.purchaseOrderSubtotal+this.purchaseOrderVat+(Number(this.purchaseOrderDraft.shipping)||0)}
 savePurchaseOrder(){
   if(!this.purchaseOrderDraft.vendorName){this.notify('Vendor name is required');return}
   const subtotal=this.purchaseOrderSubtotal;
   const payload={...this.purchaseOrderDraft,vendorEmail:(this.purchaseOrderDraft.vendorEmail||'').trim(),lineItemsJson:JSON.stringify(this.purchaseOrderDraft.lineItems||[]),subtotalMinor:Math.round(subtotal*100),taxMinor:Math.round(this.purchaseOrderVat*100),shippingMinor:Math.round((Number(this.purchaseOrderDraft.shipping)||0)*100),totalMinor:Math.round(this.purchaseOrderTotal*100)};
   this.savingPurchaseOrder.set(true);
   const request$=payload.id?this.http.put<any>('/api/purchase-orders/'+payload.id,payload):this.http.post<any>('/api/purchase-orders',payload);
   request$.pipe(finalize(()=>this.savingPurchaseOrder.set(false))).subscribe({next:(saved)=>{this.closeModal();this.notify((payload.id?'Updated ':'Created ')+(saved.poNumber||'purchase order'));this.loadPurchaseOrders()},error:(e)=>this.notify(e.error?.message||'Could not save purchase order')});
 }
 viewPurchaseOrder(po:any){this.selectedPurchaseOrder=po;this.modal.set({type:'purchaseOrderDetails'})}
 sendPurchaseOrderEmail(po:any){if(!po?.id||!po.vendorEmail){this.notify('Add a vendor email before sending');return}if(!confirm(`Email ${po.poNumber} to ${po.vendorEmail}?`))return;this.http.post<any>(`/api/purchase-orders/${po.id}/send-email`,{email:po.vendorEmail}).subscribe({next:r=>this.notify(r.message||'Purchase order emailed'),error:e=>this.notify(e.error?.message||'Could not email purchase order')})}
 deletePurchaseOrder(po:any){if(confirm(`Delete purchase order ${po.poNumber}?`))this.http.delete('/api/purchase-orders/'+po.id).subscribe({next:()=>{this.notify('Purchase order deleted');this.loadPurchaseOrders()},error:(e)=>this.notify(e.error?.message||'Could not delete purchase order')})}

 newQuote(){
   this.quoteProductFilter.set('');
   this.quoteDraft = {
     customerName: '',
     customerEmail: '',
     customerAddress: '',
     companyEmail: '',
     status: 'DRAFT',
     expiresOn: new Date(Date.now() + 30*24*3600*1000).toISOString().split('T')[0],
     notes: '',
     lineItems: [
       { selectedProductKey: null, productSearch: '', productName: '', sku: '', quantity: 1, unitPrice: 0 }
     ]
   };
   this.loadAllProductsForAssignment();
   this.modal.set({ type: 'quote', kicker: 'SALES', title: 'New Quotation' });
 }

 editQuote(q: any){
   this.quoteProductFilter.set('');
   this.loadAllProductsForAssignment();
   let parsedLines: any[] = [];
   try {
     parsedLines = q.lineItemsJson ? JSON.parse(q.lineItemsJson) : [];
   } catch (e) {
     parsedLines = [];
   }
   if (!parsedLines.length) {
     parsedLines = [{ selectedProductKey: null, productSearch: '', productName: '', sku: '', quantity: 1, unitPrice: 0 }];
   }
   const list = this.allProductsList().length ? this.allProductsList() : this.products();
   const mappedLines = parsedLines.map((item: any) => {
     let matchedKey = item.selectedProductKey || null;
     if (!matchedKey && item.sku) {
       const p = list.find(prod => prod.sku === item.sku);
       if (p) {
         matchedKey = 'p_' + p.id;
       } else {
         for (const prod of list) {
           const v = (prod.variants || []).find(varItem => varItem.variantSku === item.sku || varItem.ean === item.sku);
           if (v) {
             matchedKey = 'v_' + prod.id + '_' + (v.variantSku || v.ean);
             break;
           }
         }
       }
     }
     return {
       ...item,
       selectedProductKey: matchedKey,
       productSearch: item.productSearch || [item.productName, item.sku].filter(Boolean).join(' · ')
     };
   });

   this.quoteDraft = {
     id: q.id,
     quoteNumber: q.quoteNumber,
     customerName: q.customerName || '',
     customerEmail: q.customerEmail || '',
     customerAddress: q.customerAddress || '',
     companyEmail: q.companyEmail || 'sales@theheatingandplumbing.com',
     status: q.status || 'DRAFT',
     expiresOn: q.expiresOn ? String(q.expiresOn).split('T')[0] : new Date(Date.now() + 30*24*3600*1000).toISOString().split('T')[0],
     notes: q.notes || '',
     lineItems: mappedLines
   };
   this.modal.set({ type: 'quote', kicker: 'SALES', title: 'Edit Quotation #' + q.quoteNumber });
 }

 addQuoteLine(){
   if (!this.quoteDraft.lineItems) this.quoteDraft.lineItems = [];
   this.quoteDraft.lineItems.push({ selectedProductKey: null, productSearch: '', productName: '', sku: '', quantity: 1, unitPrice: 0 });
 }

 onQuoteProductSelected(item: any){
   if (!item.selectedProductKey) return;
   const list = this.allProductsList().length ? this.allProductsList() : this.products();
   if (item.selectedProductKey.startsWith('v_')) {
     const afterV = item.selectedProductKey.substring(2);
     const firstUnderscore = afterV.indexOf('_');
     if (firstUnderscore !== -1) {
       const pId = Number(afterV.substring(0, firstUnderscore));
       const vSku = afterV.substring(firstUnderscore + 1);
       const prod = list.find(p => p.id === pId);
       if (prod) {
         const variant = (prod.variants || []).find(v => (v.variantSku || v.ean) === vSku);
         if (variant) {
           const spec = [variant.colour, (variant.heightMm && variant.widthMm) ? `${variant.heightMm}×${variant.widthMm}mm` : ''].filter(Boolean).join(', ');
           item.productName = `${prod.name}${spec ? ' (' + spec + ')' : ''}`;
           item.sku = variant.variantSku || prod.sku;
           item.unitPrice = (variant.priceMinor != null && variant.priceMinor > 0) ? (variant.priceMinor / 100) : ((prod.priceMinor || 0) / 100);
           return;
         }
       }
     }
   } else if (item.selectedProductKey.startsWith('p_')) {
     const pId = Number(item.selectedProductKey.replace('p_', ''));
     const prod = list.find(p => p.id === pId);
     if (prod) {
       item.productName = prod.name;
       item.sku = prod.sku;
       item.unitPrice = (prod.priceMinor || 0) / 100;
       return;
     }
   }
 }

 onQuoteProductDropdownChange(item: any){
   this.onQuoteProductSelected(item);
 }

 removeQuoteLine(idx: number){
   if (this.quoteDraft.lineItems && this.quoteDraft.lineItems.length > 1) {
     this.quoteDraft.lineItems.splice(idx, 1);
   }
 }

 onQuoteLineProductSelected(item: any){
   const found = this.products().find(p => p.name === item.productName || p.sku === item.productName);
   if (found) {
     item.productName = found.name;
     item.sku = found.sku;
     item.unitPrice = (found.priceMinor || 0) / 100;
   }
 }

 get quoteTotalCalculated(): number {
   if (!this.quoteDraft?.lineItems) return 0;
   const sub = this.quoteDraft.lineItems.reduce((acc: number, it: any) => acc + ((Number(it.quantity) || 0) * (Number(it.unitPrice) || 0)), 0);
   return sub * 1.20;
 }

 saveQuote(){
   if (!this.quoteDraft.customerName) {
     this.notify('Customer Name is required');
     return;
   }
   this.savingQuote.set(true);
   const subtotal = (this.quoteDraft.lineItems || []).reduce((acc: number, it: any) => acc + ((Number(it.quantity) || 0) * (Number(it.unitPrice) || 0)), 0);
   const tax = subtotal * 0.20;
   const total = subtotal + tax;

   const payload: any = {
     customerName: this.quoteDraft.customerName,
     customerEmail: (this.quoteDraft.customerEmail || '').trim(),
     customerAddress: this.quoteDraft.customerAddress || '',
     companyEmail: this.quoteDraft.companyEmail || '',
     status: this.quoteDraft.status || 'DRAFT',
     expiresOn: this.quoteDraft.expiresOn || null,
     notes: this.quoteDraft.notes || '',
     lineItemsJson: JSON.stringify(this.quoteDraft.lineItems || []),
     subtotalMinor: Math.round(subtotal * 100),
     taxMinor: Math.round(tax * 100),
     totalMinor: Math.round(total * 100)
   };

   const isEdit = !!this.quoteDraft.id;
   const request$ = isEdit
     ? this.http.put<any>('/api/quotations/' + this.quoteDraft.id, payload)
     : this.http.post<any>('/api/quotations', payload);

   request$.pipe(
     finalize(() => this.savingQuote.set(false))
   ).subscribe({
     next: (saved) => {
       this.closeModal();
       this.notify(isEdit ? ('Quotation ' + (saved.quoteNumber || '') + ' updated successfully') : ('Quotation ' + saved.quoteNumber + ' created successfully'));
       this.loadQuotes();
     },
     error: (e) => this.notify(e.error?.message || 'Error saving quotation')
   });
 }


viewQuoteDetails(q: any){
  this.selectedQuoteDetails = q;
  this.modal.set({ type: 'quoteDetails', kicker: 'FORMAL ESTIMATE', title: 'Quotation ' + q.quoteNumber });
}

downloadQuotePdf(q: any){
  this.selectedQuoteDetails = q;
  this.modal.set({ type: 'quoteDetails', kicker: 'FORMAL ESTIMATE', title: 'Quotation ' + q.quoteNumber });
  setTimeout(() => {
    window.print();
  }, 350);
}

sendQuoteEmail(q: any){
  if (!q || !q.id) return;
  const targetEmail = q.customerEmail || 'the customer';
  if (!confirm(`Send quotation ${q.quoteNumber || ('#' + q.id)} to ${targetEmail}?`)) return;
  this.sendingQuoteEmail.set(true);
  this.http.post<any>(`/api/quotations/${q.id}/send-email`, {}).subscribe({
    next: (res) => {
      this.sendingQuoteEmail.set(false);
      this.notify(res?.message || `Quotation successfully sent to ${targetEmail}`);
      this.loadQuotes();
      if (this.selectedQuoteDetails && this.selectedQuoteDetails.id === q.id) {
        this.selectedQuoteDetails.status = 'SENT';
      }
    },
    error: (err) => {
      this.sendingQuoteEmail.set(false);
      this.notify(err.error?.message || 'Failed to email quotation');
    }
  });
}


deleteQuote(q: any){
  if (confirm(`Delete quotation ${q.quoteNumber} for ${q.customerName}?`)) {
    this.http.delete(`/api/quotations/${q.id}`).subscribe({
      next: () => {
        this.notify('Quotation deleted');
        this.loadQuotes();
      },
      error: (e) => this.notify(e.error?.message || 'Failed to delete quote')
    });
  }
}

parseQuoteLines(json?: string): any[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

printDocument(){
  window.print();
}

loadBrands(){
  this.loadingBrands.set(true);
  this.http.get<any[]>('/api/products/brands').pipe(
    finalize(() => this.loadingBrands.set(false)),
    catchError(() => of([]))
  ).subscribe(list => {
    this.brands.set(list || []);
  });
}

toggleBrandProductsStatus(brand: string, active: boolean){
  this.http.post<any>(`/api/products/brands/${encodeURIComponent(brand)}/toggle-status?active=${active}`, {}).subscribe({
    next: (res) => {
      this.notify(`${active ? 'Activated' : 'Deactivated'} ${res.count} products for ${brand}`);
      this.loadBrands();
      this.loadProducts();
    },
    error: (e) => this.notify(e.error?.message || 'Failed to update brand products status')
  });
}

onVariantStockChange(){
  if (this.productDraft.variants?.length && !this.productDraft.unlimitedStock) {
    this.productDraft.stock = this.productDraft.variants.reduce((acc, v) => acc + (v.unlimitedStock ? 0 : (Number(v.stock) || 0)), 0);
  }
}

onStaticGuideSelected(){
  if (this.productDraft.staticContentId) {
    const found = this.contents().find(c => c.id === this.productDraft.staticContentId);
    if (found) {
      this.productDraft.staticContentSlug = found.slug;
    }
  } else {
    this.productDraft.staticContentSlug = '';
  }
}

openMediaPicker(targetType: string, variant?: any, category?: string){
  this.mediaPickerTarget = { type: targetType, variant: variant };
  this.mediaPickerCategory = category || (this.navMenuDraft?.category || '');
  this.mediaPickerCategoryFilter.set(this.mediaPickerCategory ? 'CURRENT' : 'ALL');
  this.mediaPickerSearch = '';
  this.loadMediaGallery();
  this.loadAllProductsForAssignment();
  this.mediaPickerActive.set(true);
}

closeMediaPicker(){
  this.mediaPickerActive.set(false);
  this.mediaPickerTarget = null;
  this.mediaPickerCategory = '';
}

applyMediaPicker(url: string){
  if (this.mediaPickerTarget?.type === 'product') {
    this.productDraft.imageUrl = url;
    this.notify('Product image selected');
  } else if (this.mediaPickerTarget?.type === 'variant' && this.mediaPickerTarget?.variant) {
    const v = this.mediaPickerTarget.variant;
    if (!v.imageUrl) {
      v.imageUrl = url;
    } else if (!v.imageUrlsJson) {
      v.imageUrlsJson = url;
    } else {
      v.imageUrlsJson = v.imageUrlsJson + ', ' + url;
    }
    this.notify('Variant image selected');
  } else if (this.mediaPickerTarget?.type === 'company') {
    this.companyDraft.logoUrl = url;
    this.notify('Company logo selected');
  } else if (this.mediaPickerTarget?.type === 'navCategory') {
    this.navMenuDraft.imageUrl = url;
    this.notify('Category featured image selected');
  } else if (this.mediaPickerTarget?.type === 'subcategory' && this.mediaPickerTarget?.variant) {
    this.mediaPickerTarget.variant.imageUrl = url;
    this.notify('Subcategory image selected');
  } else if (this.mediaPickerTarget?.type === 'navPromo') {
    if (!this.navMenuDraft.featuredPromo) this.navMenuDraft.featuredPromo = { tag: "", title: "", subtitle: "", cta: "", imageUrl: "" };
    this.navMenuDraft.featuredPromo.imageUrl = url;
    this.notify("Promo image selected");
  } else if (this.mediaPickerTarget?.type === 'banner') {
    this.bannerDraft.imageUrl = url;
    this.notify('Banner image selected');
  } else if (this.mediaPickerTarget?.type === 'productGallery') {
    if (!this.productTechnicalData.gallery.includes(url)) this.productTechnicalData.gallery.push(url);
    this.notify('Added to product gallery');
  } else if (this.mediaPickerTarget?.type === 'technicalSchematic') {
    this.productTechnicalData.schematic.imageUrl = url;
    this.notify('Existing schematic image selected');
  }
  this.closeMediaPicker();
}

uploadMediaPickerImage(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  if (file.size > 10 * 1024 * 1024) {
    this.notify('Image must be 10 MB or smaller');
    input.value = '';
    return;
  }
  const form = new FormData();
  form.append('file', file);
  this.uploadingPickerImage.set(true);
  this.http.post<{url: string; filename: string}>('/api/products/images', form).pipe(
    finalize(() => {
      this.uploadingPickerImage.set(false);
      input.value = '';
    }),
    catchError(e => {
      this.notify(e.error?.message || 'Image upload failed');
      return of(null);
    })
  ).subscribe(r => {
    if (r && r.url) {
      const cat = this.mediaPickerCategory || 'Bathrooms';
      const newEntry = {
        url: r.url,
        filename: file.name,
        assignedSku: file.name.replace(/\.[^/.]+$/, ''),
        category: cat,
        isNew: true
      };
      this.recentlyUploadedPickerImages.set([newEntry, ...this.recentlyUploadedPickerImages()]);
      this.uploadedMediaList.set([newEntry, ...this.uploadedMediaList()]);
      this.notify(`✓ Uploaded "${file.name}" to ${cat}! Showing first in list.`);
    }
  });
}

emptyCompany() {
  return {
    id: null,
    name: '',
    code: '',
    logoUrl: '',
    website: '',
    contactEmail: '',
    contactPhone: '',
    country: 'United Kingdom',
    description: '',
    status: 'ACTIVE',
    sortOrder: 1
  };
}

loadCompanies() {
  this.loadingCompanies.set(true);
  this.http.get<any[]>('/api/companies').pipe(
    finalize(() => this.loadingCompanies.set(false)),
    catchError(() => of([]))
  ).subscribe(list => {
    this.companyList.set(list || []);
  });
}

newCompany() {
  this.companyDraft = this.emptyCompany();
  this.modal.set({ type: 'company', kicker: 'MANUFACTURERS', title: 'Add Brand / Company' });
}

editCompany(c: any) {
  this.companyDraft = { ...c };
  this.modal.set({ type: 'company', kicker: 'MANUFACTURERS', title: 'Edit ' + c.name });
}

onCompanyNameChange() {
  if (this.companyDraft.name) {
    const autoCode = this.companyDraft.name.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (!this.companyDraft.code || this.companyDraft._autoGeneratedCode) {
      this.companyDraft.code = autoCode;
      this.companyDraft._autoGeneratedCode = true;
    }
  }
}

saveCompany() {
  const name = (this.companyDraft.name || '').trim();
  if (!name) {
    this.notify('Brand / Company Name is required');
    return;
  }
  let code = (this.companyDraft.code || '').trim();
  if (!code) {
    code = name.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (!code) code = 'BRAND' + Date.now();
  }
  this.savingCompany.set(true);
  const id = this.companyDraft.id;
  const payload = {
    id: id || null,
    name: name,
    code: code,
    logoUrl: this.companyDraft.logoUrl || '',
    website: this.companyDraft.website || '',
    contactEmail: this.companyDraft.contactEmail || '',
    contactPhone: this.companyDraft.contactPhone || '',
    country: this.companyDraft.country || 'United Kingdom',
    description: this.companyDraft.description || '',
    status: this.companyDraft.status || 'ACTIVE',
    sortOrder: this.companyDraft.sortOrder || 1
  };

  const req$ = id
    ? this.http.put<any>(`/api/companies/${id}`, payload)
    : this.http.post<any>('/api/companies', payload);

  req$.pipe(
    finalize(() => this.savingCompany.set(false)),
    catchError(e => {
      this.notify(e.error?.message || 'Failed to save brand');
      return of(null);
    })
  ).subscribe(res => {
    if (res) {
      this.closeModal();
      this.notify(id ? '✓ Brand updated successfully' : '✓ Brand created successfully');
      this.loadCompanies();
      this.loadBrands();
    }
  });
}

deleteCompany(c: any) {
  if (confirm(`Delete brand / company "${c.name}"?`)) {
    this.http.delete(`/api/companies/${c.id}`).subscribe({
      next: () => {
        this.notify('Brand deleted');
        this.loadCompanies();
        this.loadBrands();
      },
      error: (e) => this.notify(e.error?.message || 'Failed to delete brand')
    });
  }
}

toggleCompanyStatus(c: any) {
  const nextStatus = c.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
  this.http.put<any>(`/api/companies/${c.id}`, { ...c, status: nextStatus }).subscribe({
    next: () => {
      c.status = nextStatus;
      this.notify(`Brand status changed to ${nextStatus}`);
      this.loadCompanies();
    },
    error: (e) => this.notify(e.error?.message || 'Failed to update brand status')
  });
}

emptyReview() {
  return {
    id: null,
    author: '',
    authorEmail: '',
    role: 'Verified Customer',
    location: 'United Kingdom',
    rating: 5,
    title: '',
    comment: '',
    category: 'Designer Radiators',
    productSku: '',
    verified: true,
    status: 'APPROVED'
  };
}

newReview() {
  this.reviewDraft = this.emptyReview();
  this.modal.set({ type: 'review', kicker: 'STOREFRONT SOCIAL PROOF', title: 'Add Customer Review' });
}

editReview(r: any) {
  this.reviewDraft = { ...r };
  this.modal.set({ type: 'review', kicker: 'STOREFRONT SOCIAL PROOF', title: 'Edit Customer Review' });
}

saveReview() {
  if (!this.reviewDraft.author || !this.reviewDraft.title || !this.reviewDraft.comment) {
    this.notify('Author, Headline, and Comment are required');
    return;
  }
  this.savingReview.set(true);
  const id = this.reviewDraft.id;
  this.http.request(id ? 'PUT' : 'POST', id ? `/api/reviews/${id}` : '/api/reviews', { body: this.reviewDraft }).pipe(
    finalize(() => this.savingReview.set(false)),
    catchError(e => {
      this.notify(e.error?.message || 'Failed to save review');
      return of(null);
    })
  ).subscribe(res => {
    if (res) {
      this.closeModal();
      this.notify(id ? 'Review updated successfully' : 'Review added successfully');
      this.loadAdminReviews();
    }
  });
}

addDocToProduct() {
  this.productDocuments.push({ title: '', url: '' });
}

removeDocFromProduct(idx: number) {
  this.productDocuments.splice(idx, 1);
}

uploadDocFile(event: any, doc: { title: string; url: string }) {
  const file = event.target?.files?.[0];
  if (!file) return;
  this.uploadingDoc.set(true);
  const fd = new FormData();
  fd.append('file', file);
  this.http.post<any>('/api/content/upload-pdf', fd).pipe(
    finalize(() => this.uploadingDoc.set(false)),
    catchError(e => {
      this.notify(e.error?.message || 'Failed to upload PDF');
      return of(null);
    })
  ).subscribe(res => {
    if (res && res.url) {
      doc.url = res.url;
      if (!doc.title) {
        doc.title = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
      }
      this.notify('✓ PDF uploaded: ' + file.name);
    }
  });
}

// ---------------------------------------------------------------------------
// Product studio: technical content model (stored in technicalDataJson).
// version 2 = edited in the storefront-shaped editor. The storefront keeps its
// older automatic behaviour for products that have not been saved in it yet.
// ---------------------------------------------------------------------------
static readonly LEGACY_SPEC_ROWS:TechnicalSpecItem[]=[
  {label:'Maximum working pressure',value:'10.0 Bar (145 psi)'},
  {label:'Factory test pressure',value:'13.0 Bar (188 psi)'},
  {label:'Maximum operating water temp',value:'95°C'},
  {label:'Material specification',value:'Premium Grade Cold-Rolled Carbon Steel (BS EN 10130)'},
  {label:'Surface finish',value:'RAL 9016 Traffic White Electrostatically Powder Coated'},
  {label:'Tapping connections',value:'4 × 1/2" BSP Female Threaded Connections (Air Vent / Drain / Flow / Return)'},
  {label:'System compatibility',value:'Central heating systems: Combi, System Boilers, Heat Pumps, Open/Closed circuits'},
  {label:'Manufacturer guarantee',value:'10-Year Full Replacement Guarantee'}
];
static readonly LEGACY_BADGES:TechnicalBadge[]=[
  {icon:'shield',text:'Industry-leading {warranty} year guarantee'},
  {icon:'gear',text:'Superior 1.5mm steel'},
  {icon:'en442',text:'EN442 Certified for peace of mind'},
  {icon:'clock',text:'Quality assured - Tested to 10 bar'}
];
readonly psBadgeIcons=[{id:'shield',label:'Shield (guarantee)'},{id:'gear',label:'Gear (build quality)'},{id:'en442',label:'EN 442 mark'},{id:'clock',label:'Clock (tested / fast)'},{id:'truck',label:'Truck (delivery)'},{id:'check',label:'Tick'},{id:'leaf',label:'Leaf (efficiency)'},{id:'star',label:'Star'}];
readonly psDisplayOptions:{key:string;label:string;where:string}[]=[
  {key:'ean',label:'EAN / barcode',where:'Next to the product code'},
  {key:'colour',label:'Colour / finish',where:'Configure box, under the size buttons'},
  {key:'availability',label:'Availability',where:'Stock line under Add to Basket'},
  {key:'leadTime',label:'Lead time',where:'Stock line under Add to Basket'},
  {key:'buyingGuide',label:'Buying guide link',where:'Under the price'},
  {key:'badges',label:'Trust badges',where:'Icon row above Add to Basket'},
  {key:'valveBundle',label:'Matching valves offer',where:'Box under the configurator'},
  {key:'outputRows',label:'Heat output (BTU / Watts)',where:'Quick specs strip and Specifications tab'},
  {key:'installationRows',label:'Wall-to-pipe and projection rows',where:'Specifications tab (calculated from panel and depth)'},
  {key:'documents',label:'Downloads (PDF documents)',where:'Overview tab'},
  {key:'relatedTab',label:'Compatible valves & kits tab',where:'Product tabs'}
];
readonly psTabs=[{id:'overview',label:'Overview & Highlights'},{id:'specs',label:'Technical Specifications'},{id:'diagram',label:'Dimensions & Schematic'},{id:'delivery',label:'Delivery & Guarantee'},{id:'valves',label:'Compatible Valves & Kits'},{id:'reviews',label:'Customer Reviews'}];
readonly psAvailabilityCodes=['IN_STOCK','LEAD TIME','AVAILABLE_TO_ORDER','MADE_TO_ORDER','BACKORDER'];
psTab=signal('overview');
psActive=signal('');
psVariantIndex=signal(0);
psActiveImage=signal('');
psPreviewOpen=signal(true);
psGalleryUrl='';
psRelatedSearch='';

defaultDisplay():{[key:string]:boolean}{
  return {ean:true,colour:true,availability:true,leadTime:true,buyingGuide:true,badges:true,valveBundle:false,outputRows:true,installationRows:false,documents:true,relatedTab:true};
}

emptyTechnicalData(): ProductTechnicalData {
  return {version:2,display:this.defaultDisplay(),badges:[],gallery:[],pipeCentres:{mode:'hidden',offsetMm:90,text:''},
    enabled:true,template:'custom',sectionTitle:'Technical specifications',overview:'',deliveryDetails:'',guaranteeDetails:'',relatedSkus:'',includedItems:[],features:[],specs:[],
    dimensions:{height:'',width:'',depth:'',pipeCentres:''},schematic:{imageUrl:'',displayWidth:900,displayHeight:600,alt:'Product dimensional drawing',caption:''}};
}

/** Reads technicalDataJson into the editor. Older products are converted so that
 *  every value the storefront currently shows for them is visible (and editable) here. */
loadTechnicalDraft(p:Product|null){
  let parsed:any=null;
  try{parsed=p?.technicalDataJson?JSON.parse(p.technicalDataJson):null;}catch{parsed=null;}
  if(!parsed||typeof parsed!=='object')parsed=null;
  const base=this.emptyTechnicalData();
  if(!p||!p.id){
    // New product: start from the radiator template so the page is complete by default.
    this.productTechnicalData=base;this.productTechnicalData.template='radiator';this.applyTechnicalTemplate(true);
  } else if(parsed&&(parsed.version||0)>=2){
    this.productTechnicalData={...base,...parsed,
      display:{...this.defaultDisplay(),...(parsed.display||{})},
      badges:Array.isArray(parsed.badges)?parsed.badges:[],gallery:Array.isArray(parsed.gallery)?parsed.gallery:[],
      pipeCentres:{...base.pipeCentres,...(parsed.pipeCentres||{})},
      dimensions:{...base.dimensions,...(parsed.dimensions||{})},schematic:{...base.schematic,...(parsed.schematic||{})},
      specs:Array.isArray(parsed.specs)?parsed.specs:[],includedItems:Array.isArray(parsed.includedItems)?parsed.includedItems:[],features:Array.isArray(parsed.features)?parsed.features:[]};
  } else {
    this.productTechnicalData=this.migrateLegacyTechnicalData(parsed,p);
  }
  this.psTab.set('overview');this.psActive.set('');this.psVariantIndex.set(0);this.psActiveImage.set('');this.psGalleryUrl='';
  this.templateCreatorOpen.set(false);this.technicalTemplateName='';
}

migrateLegacyTechnicalData(parsed:any,p:Product):ProductTechnicalData{
  const td=this.emptyTechnicalData();
  const old=parsed||{};
  Object.assign(td,{template:old.template||'radiator',sectionTitle:old.sectionTitle||'Technical specifications',overview:old.overview||'',
    deliveryDetails:old.deliveryDetails||'',guaranteeDetails:old.guaranteeDetails||'',relatedSkus:old.relatedSkus||'',
    includedItems:Array.isArray(old.includedItems)?old.includedItems:[],features:Array.isArray(old.features)?old.features:[],
    schematic:{...td.schematic,...(old.schematic||{})},showGeneratedSchematic:!!old.showGeneratedSchematic});
  const legacyEnabled=!!old.enabled;
  td.specs=legacyEnabled?(Array.isArray(old.specs)?old.specs.map((x:any)=>({label:x.label||'',value:x.value||''})):[]):App.LEGACY_SPEC_ROWS.map(x=>({...x}));
  // Height/width/depth now come from the variants only; keep any typed value that variants do not cover.
  const dims=old.dimensions||{};const vs=p.variants||[];
  if(dims.height&&!vs.some(v=>v.heightMm))td.specs.push({label:'Height',value:dims.height});
  if(dims.width&&!vs.some(v=>v.widthMm))td.specs.push({label:'Width',value:dims.width});
  if(dims.depth&&!vs.some(v=>v.depthMm))td.specs.push({label:'Depth',value:dims.depth});
  td.pipeCentres=dims.pipeCentres?{mode:'fixed',offsetMm:90,text:dims.pipeCentres}:{mode:'offset',offsetMm:90,text:''};
  td.badges=App.LEGACY_BADGES.map(b=>({...b}));
  const cat=p.category||'';
  td.display={...this.defaultDisplay(),
    valveBundle:cat.includes('Radiator')||cat.includes('Heating')||cat.includes('Towel'),
    installationRows:!legacyEnabled,ean:true};
  td.enabled=true;
  td.autoGallery=true;
  td.version=2;
  return td;
}

loadTechnicalTemplates():TechnicalTemplate[]{
  const radiatorBadges=App.LEGACY_BADGES;
  const towelBadges=[{icon:'shield',text:'{warranty} year guarantee'},{icon:'check',text:'Fast, even towel drying'},{icon:'clock',text:'Pressure tested before dispatch'}];
  const valveBadges=[{icon:'shield',text:'{warranty} year guarantee'},{icon:'check',text:'Fits standard 15mm pipework'}];
  const none={height:'',width:'',depth:'',pipeCentres:''};
  const defaults:TechnicalTemplate[]=[
    {id:'radiator',name:'Radiator',specs:App.LEGACY_SPEC_ROWS,dimensions:none,badges:radiatorBadges,pipeCentres:{mode:'offset',offsetMm:90,text:''},display:{valveBundle:true,outputRows:true,installationRows:true,relatedTab:true}},
    {id:'towel',name:'Towel radiator',specs:[{label:'Material',value:'Steel'},{label:'Finish',value:'Powder coated'},{label:'Connections',value:'½″ BSP'},{label:'Fuel type',value:'Central heating'},{label:'Maximum working pressure',value:'10 bar'},{label:'Guarantee',value:'5 years'}],dimensions:none,badges:towelBadges,pipeCentres:{mode:'offset',offsetMm:50,text:''},display:{valveBundle:true,outputRows:true,installationRows:false,relatedTab:true}},
    {id:'bathroom',name:'Bathroom product',specs:[{label:'Material',value:''},{label:'Finish',value:''},{label:'Installation type',value:''},{label:'Waste included',value:''},{label:'Guarantee',value:''}],dimensions:none,badges:[{icon:'shield',text:'{warranty} year guarantee'},{icon:'truck',text:'Tracked UK delivery'}],pipeCentres:{mode:'hidden',offsetMm:90,text:''},display:{valveBundle:false,outputRows:false,installationRows:false,relatedTab:false}},
    {id:'valve',name:'Valve / accessory',specs:[{label:'Material',value:'Brass'},{label:'Finish',value:''},{label:'Connection size',value:'½″ BSP'},{label:'Valve type',value:''},{label:'Guarantee',value:''}],dimensions:none,badges:valveBadges,pipeCentres:{mode:'hidden',offsetMm:90,text:''},display:{valveBundle:false,outputRows:false,installationRows:false,relatedTab:false}}
  ];
  try{const saved=JSON.parse(localStorage.getItem('thp_technical_templates')||'[]');return defaults.concat(Array.isArray(saved)?saved:[])}catch{return defaults}
}

saveCurrentTechnicalTemplate(){
  const name=this.technicalTemplateName.trim();if(!name)return;
  const custom=this.technicalTemplates().filter(t=>t.id.startsWith('custom-'));
  const d=this.productTechnicalData.display;
  const template:TechnicalTemplate={id:'custom-'+Date.now(),name,specs:this.productTechnicalData.specs.map(s=>({label:s.label,value:s.value})),dimensions:{...this.productTechnicalData.dimensions},
    badges:this.productTechnicalData.badges.map(b=>({...b})),pipeCentres:{...this.productTechnicalData.pipeCentres},
    display:{valveBundle:!!d['valveBundle'],outputRows:!!d['outputRows'],installationRows:!!d['installationRows'],relatedTab:!!d['relatedTab']}};
  const updated=[...this.technicalTemplates(),template];this.technicalTemplates.set(updated);localStorage.setItem('thp_technical_templates',JSON.stringify([...custom,template]));this.productTechnicalData.template=template.id;this.technicalTemplateName='';this.templateCreatorOpen.set(false);this.notify('Template saved. Pick it for future products to pre-fill specs and badges.');
}
isCustomTechnicalTemplate(){return(this.productTechnicalData.template||'').startsWith('custom-')}
deleteCurrentTechnicalTemplate(){
  if(!this.isCustomTechnicalTemplate()||!confirm('Delete this reusable technical template?'))return;
  const id=this.productTechnicalData.template;const updated=this.technicalTemplates().filter(t=>t.id!==id);this.technicalTemplates.set(updated);localStorage.setItem('thp_technical_templates',JSON.stringify(updated.filter(t=>t.id.startsWith('custom-'))));this.productTechnicalData.template='custom';this.notify('Technical template deleted');
}

/** Pre-fills spec rows, badges, pipe-centre rule and section switches from the chosen template. */
applyTechnicalTemplate(silent=false) {
  const td=this.productTechnicalData;
  if(td.template==='custom')return;
  const template=this.technicalTemplates().find(t=>t.id===td.template);if(!template)return;
  const hasContent=td.specs.some(x=>(x.value||'').trim())||td.badges.length>0;
  if(!silent&&hasContent&&!confirm(`Replace this product's specification rows and badges with the "${template.name}" template?`))return;
  td.specs=template.specs.map(x=>({label:x.label,value:x.value||''}));
  td.badges=(template.badges||[]).map(b=>({...b}));
  if(template.pipeCentres)td.pipeCentres={...template.pipeCentres};
  td.display={...td.display,...(template.display||{})};
}

addTechnicalSpec(){this.productTechnicalData.specs.push({label:'',value:''})}
removeTechnicalSpec(index:number){this.productTechnicalData.specs.splice(index,1)}
moveItem(list:any[],index:number,delta:number){const to=index+delta;if(to<0||to>=list.length)return;const [x]=list.splice(index,1);list.splice(to,0,x)}

/** Writes the editor state back into productDraft.technicalDataJson (called on save). */
commitTechnicalDraft():boolean{
  const td=this.productTechnicalData;
  td.version=2;
  td.specs=td.specs.filter(x=>(x.label||'').trim()||(x.value||'').trim()).map(x=>({label:(x.label||'').trim(),value:(x.value||'').trim()}));
  td.includedItems=td.includedItems.map(x=>(x||'').trim()).filter(Boolean);
  td.features=td.features.filter(f=>(f.title||'').trim()||(f.description||'').trim());
  td.badges=td.badges.filter(b=>(b.text||'').trim());
  td.gallery=td.gallery.map(x=>(x||'').trim()).filter(Boolean);
  td.productAvailability=this.productDraft.availability||'';
  td.productLeadTime=this.productDraft.leadTime||'';
  const json=JSON.stringify(td);
  if(json.length>16000){this.notify(`Product content is too long to save (${json.length} of 16,000 characters). Shorten the overview, features or spec rows.`);return false}
  this.productDraft.technicalDataJson=json;
  return true;
}

// ---- Live preview helpers (mirror the storefront product page) ----------
psShow(key:string){return this.productTechnicalData.display?.[key]!==false}
psFocus(area:string){this.psActive.set(area)}
psGoTo(area:string,tab?:string){
  this.psActive.set(area);
  if(tab)this.psTab.set(tab);
  setTimeout(()=>{const el=document.getElementById('ps-f-'+area);if(!el)return;el.scrollIntoView({behavior:'smooth',block:'center'});el.classList.remove('ps-flash');void el.offsetWidth;el.classList.add('ps-flash');const input=el.querySelector('input,select,textarea') as HTMLElement|null;input?.focus({preventScroll:true});},30);
}
psVariant():ProductVariant|null{const vs=this.productDraft.variants||[];return vs[this.psVariantIndex()]||vs[0]||null}
psHeights():number[]{return Array.from(new Set((this.productDraft.variants||[]).map(v=>Number(v.heightMm)).filter(x=>x>0))).sort((a,b)=>a-b)}
psWidths():number[]{const h=this.psVariant()?.heightMm;const vs=(this.productDraft.variants||[]).filter(v=>!h||Number(v.heightMm)===Number(h));return Array.from(new Set(vs.map(v=>Number(v.widthMm)).filter(x=>x>0))).sort((a,b)=>a-b)}
psChoose(height:number|null,width:number|null){
  const vs=this.productDraft.variants||[];const cur=this.psVariant();
  const h=height??(cur?.heightMm!=null?Number(cur.heightMm):null);const w=width??(cur?.widthMm!=null?Number(cur.widthMm):null);
  let i=vs.findIndex(v=>(h==null||Number(v.heightMm)===h)&&(w==null||Number(v.widthMm)===w));
  if(i<0)i=vs.findIndex(v=>h==null||Number(v.heightMm)===h);
  if(i>=0){this.psVariantIndex.set(i);this.psActiveImage.set('')}
}
psSelectVariant(i:number){this.psVariantIndex.set(i);this.psActiveImage.set('')}
psPrice():number{const v=this.psVariant();const minor=v&&Number(v.priceMinor)>0?Number(v.priceMinor):Math.round((Number(this.productPrice)||0)*100);return minor/100}
psDiscount():number{const v=this.psVariant();const d=v&&v.discountPercent!=null&&v.discountPercent!==('' as any)?Number(v.discountPercent):Number(this.productDraft.discountPercent);return Number.isFinite(d)?d:0}
psWas():number{const d=this.psDiscount();const p=this.psPrice();if(!d||d<=0||d>=100)return p;return Math.round(p/(1-d/100))}
psSku(){return this.psVariant()?.variantSku||this.productDraft.sku||'—'}
psEan(){return(this.psVariant()?.ean||'').trim()}
psColour(){return(this.psVariant()?.colour||'').trim()}
psPanel(){return(this.psVariant()?.panel||'').trim()}
psWarranty(){const v=this.psVariant();return v?.warrantyYears?String(v.warrantyYears):''}
psPipeCentres():string{const r=this.productTechnicalData.pipeCentres;if(!r||r.mode==='hidden')return'';if(r.mode==='fixed')return r.text||'';const w=Number(this.psVariant()?.widthMm)||0;if(!w)return'';const off=Number(r.offsetMm)||0;return `${w-off} mm (or ${w} mm with bottom tapping)`}
psBadgeText(b:TechnicalBadge){return(b.text||'').replace(/\{warranty\}/g,this.psWarranty())}
psBadges():TechnicalBadge[]{const w=this.psWarranty();return this.productTechnicalData.badges.filter(b=>(b.text||'').trim()&&(w||!(b.text||'').includes('{warranty}')))}
psInStock(){const v=this.psVariant();if(v)return !!v.unlimitedStock||Number(v.stock)>0;return !!this.productDraft.unlimitedStock||Number(this.productDraft.stock)>0}
psAvailabilityLabel(code?:string){const c=(code||'').toUpperCase().replace(/\s+/g,'_');const map:{[k:string]:string}={IN_STOCK:'In stock, ready to dispatch',LEAD_TIME:'Made to order (lead time applies)',AVAILABLE_TO_ORDER:'Available to order',MADE_TO_ORDER:'Made to order',BACKORDER:'On back order'};return map[c]||(code||'')}
psAvailability(){const a=this.psVariant()?.availability||this.productDraft.availability||'';return(!this.psInStock()&&a.toUpperCase()==='IN_STOCK')?'':a}
psLeadTime(){return(this.psVariant()?.leadTime||this.productDraft.leadTime||'').trim()}
psGallery():string[]{
  const list:string[]=[];const add=(u?:string|null)=>{const x=(u||'').trim();if(x&&!list.includes(x))list.push(x)};
  add(this.productDraft.imageUrl);this.productTechnicalData.gallery.forEach(add);
  const v=this.psVariant();if(v){add(v.imageUrl);this.psExtraImages(v).forEach(add)}
  add(this.productTechnicalData.schematic?.imageUrl);
  return list;
}
psExtraImages(v:ProductVariant):string[]{const raw=(v.imageUrlsJson||'').trim();if(!raw)return[];try{const j=JSON.parse(raw);if(Array.isArray(j))return j.map(String).filter(Boolean)}catch{}return raw.split(',').map(x=>x.trim()).filter(Boolean)}
psHeroImage(){const g=this.psGallery();const a=this.psActiveImage();return a&&g.includes(a)?a:(this.psVariant()?.imageUrl||g[0]||'')}
psGuide(){const id=this.productDraft.staticContentId;return id==null?null:this.contents().find(c=>String(c.id)===String(id))||null}
psDocs(){return(this.productDocuments||[]).filter(d=>(d.title||'').trim()||(d.url||'').trim())}
psRelatedSkus():string[]{return(this.productTechnicalData.relatedSkus||'').split(',').map(x=>x.trim()).filter(Boolean)}
psRelatedProduct(sku:string){const s=sku.toUpperCase();return this.allProductsList().find((p:any)=>(p.sku||'').toUpperCase()===s)||this.products().find(p=>(p.sku||'').toUpperCase()===s)||null}
psRelatedOptions(){const q=this.psRelatedSearch.trim().toLowerCase();if(q.length<2)return[];const taken=this.psRelatedSkus().map(x=>x.toUpperCase());return this.allProductsList().filter((p:any)=>p.sku&&p.sku!==this.productDraft.sku&&!taken.includes(p.sku.toUpperCase())&&((p.sku||'').toLowerCase().includes(q)||(p.name||'').toLowerCase().includes(q))).slice(0,8)}
psAddRelated(sku:string){const list=this.psRelatedSkus();if(!list.includes(sku))list.push(sku);this.productTechnicalData.relatedSkus=list.join(', ');this.psRelatedSearch=''}
psRemoveRelated(sku:string){this.productTechnicalData.relatedSkus=this.psRelatedSkus().filter(x=>x!==sku).join(', ')}
psAddGalleryUrl(){const u=this.psGalleryUrl.trim();if(!u)return;if(!this.productTechnicalData.gallery.includes(u))this.productTechnicalData.gallery.push(u);this.psGalleryUrl=''}
uploadGalleryImage(event:Event){
  const input=event.target as HTMLInputElement;const files=Array.from(input.files||[]);if(!files.length)return;
  const tooBig=files.find(f=>f.size>5*1024*1024);if(tooBig){this.notify(`${tooBig.name} is larger than 5 MB`);input.value='';return}
  this.uploadingImage.set(true);
  forkJoin(files.map(f=>{const form=new FormData();form.append('file',f);return this.http.post<{url:string}>('/api/products/images',form).pipe(catchError(()=>of(null)))}))
    .pipe(finalize(()=>{this.uploadingImage.set(false);input.value=''}))
    .subscribe(results=>{const urls=results.filter(r=>r?.url).map(r=>r!.url);urls.forEach(u=>{if(!this.productTechnicalData.gallery.includes(u))this.productTechnicalData.gallery.push(u)});this.notify(urls.length===files.length?`Added ${urls.length} gallery image(s)`:`Added ${urls.length} of ${files.length} images; some uploads failed`)});
}
psSpecPreviewRows():{label:string;value:string;auto:boolean;key?:string}[]{
  const v=this.psVariant();const rows:{label:string;value:string;auto:boolean;key?:string}[]=[];
  rows.push({label:'Manufacturer / Brand',value:this.productDraft.brand||'—',auto:true,key:'brand'});
  rows.push({label:'Product Code / SKU',value:this.psSku(),auto:true,key:'variants'});
  if(this.psShow('ean')&&this.psEan())rows.push({label:'Barcode (EAN-13)',value:this.psEan(),auto:true,key:'variants'});
  if(this.psPanel())rows.push({label:'Radiator Type / Convector Panel',value:this.psPanel(),auto:true,key:'variants'});
  if(v?.heightMm)rows.push({label:'Height (H)',value:v.heightMm+' mm',auto:true,key:'variants'});
  if(v?.widthMm)rows.push({label:'Width / Length (L)',value:v.widthMm+' mm',auto:true,key:'variants'});
  if(v?.depthMm)rows.push({label:'Depth / Projection',value:v.depthMm+' mm',auto:true,key:'variants'});
  if(this.psPipeCentres())rows.push({label:'Pipe Centres',value:this.psPipeCentres(),auto:true,key:'pipe'});
  if(this.psShow('installationRows')){rows.push({label:'Wall to Pipe Centres',value:this.psWallToPipe(),auto:true,key:'display'});if(v?.depthMm)rows.push({label:'Wall to Front Face Projection',value:(Number(v.depthMm)+35)+' mm',auto:true,key:'display'})}
  if(this.psShow('outputRows')&&Number(v?.watts)>0){rows.push({label:'Thermal Output (@ ΔT 50°C)',value:`${Number(v!.watts).toLocaleString()} Watts (${Number(v!.btu||0).toLocaleString()} BTU/hr)`,auto:true,key:'variants'})}
  if(this.productTechnicalData.enabled)this.productTechnicalData.specs.filter(s=>(s.label||'').trim()&&(s.value||'').trim()).forEach(s=>rows.push({label:s.label,value:s.value,auto:false,key:'specs'}));
  return rows;
}
psWallToPipe(){const panel=this.psPanel().toLowerCase();if(panel.includes('11')||panel.includes('single convector')||panel.includes('sf'))return'43 – 58 mm';if(panel.includes('21')||panel.includes('hf'))return'65 – 80 mm';if(panel.includes('22')||panel.includes('df')||panel.includes('double convector'))return'73 – 88 mm';return'50 – 70 mm'}
psCompleteness():{label:string;done:boolean;area:string;tab?:string}[]{
  const td=this.productTechnicalData;const d=this.productDraft;
  return [
    {label:'Product name',done:!!(d.name||'').trim(),area:'name'},
    {label:'Main image',done:!!(d.imageUrl||'').trim(),area:'gallery'},
    {label:'Price',done:this.psPrice()>0,area:'price'},
    {label:'Category',done:!!(d.category||'').trim(),area:'category'},
    {label:'Description',done:!!(d.description||'').trim(),area:'description',tab:'overview'},
    {label:'Variant sizes',done:(d.variants||[]).some(v=>v.heightMm&&v.widthMm),area:'variants'},
    {label:'Key features',done:td.features.some(f=>(f.title||'').trim()),area:'features',tab:'overview'},
    {label:'Spec rows',done:td.specs.some(s=>(s.value||'').trim()),area:'specs',tab:'specs'}
  ];
}

uploadTechnicalImage(event:Event){
  const input=event.target as HTMLInputElement;const file=input.files?.[0];if(!file)return;
  if(file.size>8*1024*1024){this.notify('Schematic image must be 8 MB or smaller');input.value='';return}
  const form=new FormData();form.append('file',file);this.uploadingTechnicalImage.set(true);
  this.http.post<{url:string}>('/api/products/images',form).pipe(finalize(()=>this.uploadingTechnicalImage.set(false)),catchError(e=>{this.notify(e.error?.message||'Schematic upload failed');return of(null)})).subscribe(r=>{if(r?.url){this.productTechnicalData.schematic.imageUrl=r.url;this.notify('Schematic image uploaded')}});
}

openSendOrderModal(o: any){
  this.selectedOrderForUpdate = o;
  this.orderCustomerNote = `Your order #${o.orderNumber} is confirmed and tracked under courier reference ${o.trackingNumber || 'DPD Express'}.`;
  this.modal.set({ type: 'sendCustomerOrder', kicker: 'COMMERCE DISPATCH', title: 'Send Fulfilment Update' });
}

confirmSendOrderUpdate(){
  if (!this.selectedOrderForUpdate) return;
  this.sendingCustomerNotification.set(true);
  this.http.post<any>(`/api/orders/${this.selectedOrderForUpdate.id}/send-customer-update`, {
    note: this.orderCustomerNote
  }).pipe(
    finalize(() => this.sendingCustomerNotification.set(false))
  ).subscribe({
    next: (r) => {
      this.closeModal();
      this.notify(r?.message || 'Fulfilment update email dispatched to customer');
    },
    error: (e) => this.notify(e.error?.message || 'Failed to send customer email')
  });
}

openSendInquiryModal(inq: any){
  this.selectedInquiryForUpdate = inq;
  this.inquiryCustomerMessage = inq.resolutionNotes || `Thank you for contacting THP Customer Support. Your inquiry ticket #${inq.ticketNumber || inq.id} has been reviewed by our technical team.`;
  this.modal.set({ type: 'sendCustomerInquiry', kicker: 'CUSTOMER SERVICE', title: 'Send Customer Response' });
}

confirmSendInquiryResponse(){
  if (!this.selectedInquiryForUpdate) return;
  this.sendingCustomerNotification.set(true);
  this.http.post<any>(`/api/inquiries/${this.selectedInquiryForUpdate.id}/send-customer-response`, {
    response: this.inquiryCustomerMessage
  }).pipe(
    finalize(() => this.sendingCustomerNotification.set(false))
  ).subscribe({
    next: (r) => {
      this.closeModal();
      this.notify(r?.message || 'Resolution email dispatched to customer');
      this.loadInquiries();
    },
    error: (e) => this.notify(e.error?.message || 'Failed to send customer email')
  });
}

downloadReportCsv(){
  const rows = [
    ['Metric', 'Value', 'Notes'],
    ['Gross Revenue', `£${((this.dashboardData()?.revenueMinor||0)/100).toFixed(2)}`, 'All channels combined'],
    ['Online Orders Placed', String(this.dashboardData()?.orders || this.orders().length), 'Storefront checkouts'],
    ['Active Formal Estimates', String(this.quotes().length), 'Trade & B2B quotations'],
    ['Total Registered Customers', String(this.dashboardData()?.customers || 0), 'Active user accounts'],
    ['Low Stock Items', String(this.dashboardData()?.lowStock || 0), 'Below warehouse threshold'],
    ['Payment / Processing Exceptions', String(this.dashboardData()?.paymentExceptions || 0), 'Needs attention'],
    ['Fixed VAT Rate', '20.0%', 'UK Standard VAT applicable on all product lines']
  ];
  const csvContent = 'data:text/csv;charset=utf-8,' + rows.map(e => e.map(x => `"${x.replace(/"/g, '""')}"`).join(',')).join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `THP-Operational-Report-${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  this.notify('Operational report CSV downloaded');
}

exportMediaManifestCsv(){
  const media = this.bulkImageResults().length ? this.bulkImageResults() : this.sampleMediaImages;
  const rows = [
    ['Filename', 'Image URL', 'Assigned Product ID', 'Status'],
    ...media.map((m: any) => [
      m.filename || 'Product Asset',
      m.url || m,
      m.assignedProductId ? String(m.assignedProductId) : 'Unassigned',
      m.assignedProductId ? 'ASSIGNED' : 'UNASSIGNED'
    ])
  ];
  const csvContent = 'data:text/csv;charset=utf-8,' + rows.map(e => e.map(x => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `THP-Media-Manifest-${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  this.notify('Media manifest CSV downloaded');
}
 newOrder(){this.notify('Manual order workflow is ready for line-item integration')}
 selectedStockProduct():Product|undefined{const list=this.allProductsList().length?this.allProductsList():this.products();return list.find(p=>p.id===this.stockDraft.productId)}
 onStockProductChange(productId:number|null){this.stockDraft.productId=productId;const p=this.selectedStockProduct();this.stockDraft.variantId=p?.variants?.length===1?p.variants[0].id:null;this.stockDraft.variantSku=p?.variants?.length===1?p.variants[0].variantSku:null}
 openStock(productId?:number){this.loadAllProductsForAssignment();if(!this.products().length)this.loadProducts();const list=this.allProductsList().length?this.allProductsList():this.products();const targetId=productId||list[0]?.id;const target=list.find(p=>p.id===targetId);this.stockDraft={productId:targetId,variantId:target?.variants?.length===1?target.variants[0].id:null,variantSku:target?.variants?.length===1?target.variants[0].variantSku:null,type:'ADD',quantity:1,warehouse:'Main Warehouse',reason:'Stock receipt',reference:''};this.modal.set({type:'stock',kicker:'INVENTORY',title:'Record stock movement'})} saveStock(){if(!this.stockDraft.productId){this.notify('Please select a product');return}const p=this.selectedStockProduct();if((p?.variants?.length||0)>1&&!this.stockDraft.variantId){this.notify('Please select the exact colour / variant to adjust');return}const v=p?.variants?.find(x=>x.id===this.stockDraft.variantId);this.stockDraft.variantSku=v?.variantSku||null;if(!this.stockDraft.quantity||this.stockDraft.quantity<=0){this.notify('Quantity must be greater than 0');return}if(!this.stockDraft.reason||!this.stockDraft.reason.trim()){this.notify('Reason / note is required');return}this.saving.set(true);this.http.post<any>(`/api/inventory/${this.stockDraft.productId}/adjust`,this.stockDraft).pipe(finalize(()=>this.saving.set(false)),catchError(e=>{this.notify(e.error?.message||'Stock adjustment failed');return of(null)})).subscribe(r=>{if(r){this.closeModal();this.notify(`✓ Stock updated: now ${r.afterQuantity} units (synced to storefront)`);this.loadProducts();this.loadAllProductsForAssignment();this.loadInventory()}})} filteredInventoryProducts(){const list=this.allProductsList().length?this.allProductsList():this.products();const q=this.inventorySearch.toLowerCase().trim();return list.filter(p=>{if(this.onlyLowStock&&p.stock>(p.lowStockThreshold||5))return false;if(!q)return true;return(p.name&&p.name.toLowerCase().includes(q))||(p.sku&&p.sku.toLowerCase().includes(q))})}
 newContent(){this.contentEditorTab='editor';this.contentDraft={id:null,title:'',slug:'',type:'PAGE',status:'PUBLISHED',seoTitle:'',body:'',pdfUrl:'',pdfFilename:''};this.modal.set({type:'content',kicker:'STOREFRONT CRM',title:'Create New Page'})}
 editContent(c:any){this.contentEditorTab='editor';this.contentDraft={...c};this.modal.set({type:'content',kicker:'STOREFRONT CRM',title:'Edit '+c.title})}
 previewCmsHtml(c:any){this.modal.set({type:'htmlViewer',kicker:'CRM HTML VIEWER',title:c.title,data:c})}
 insertTag(tag:string){let s='';switch(tag){case 'b':s='<b>Bold text</b>';break;case 'i':s='<i>Italic text</i>';break;case 'h3':s='<h3>Section Heading</h3>';break;case 'p':s='<p>New paragraph text...</p>';break;case 'ul':s='<ul>\n  <li>Bullet point 1</li>\n  <li>Bullet point 2</li>\n</ul>';break;case 'quote':s='<blockquote>Important policy notice...</blockquote>';break;case 'table':s='<table border="1">\n  <tr><th>Specification</th><th>Detail</th></tr>\n  <tr><td>Company</td><td>DIGNITREE LTD</td></tr>\n</table>';break;case 'link':s='<a href="mailto:sales@theheatingandplumbing.com">sales@theheatingandplumbing.com</a>';break;}this.contentDraft.body=(this.contentDraft.body||'')+(this.contentDraft.body?'\n\n':'')+s}
 uploadCmsPdf(event:any){const file=event.target?.files?.[0];if(!file)return;if(!file.name.toLowerCase().endsWith('.pdf')&&file.type!=='application/pdf'){this.notify('Please upload a valid PDF document (.pdf)');return}this.uploadingPdf.set(true);const fd=new FormData();fd.append('file',file);this.http.post<any>('/api/content/upload-pdf',fd).pipe(finalize(()=>this.uploadingPdf.set(false)),catchError(e=>{this.notify(e.error?.message||'Failed to upload PDF');return of(null)})).subscribe(res=>{if(res&&res.url){this.contentDraft.pdfUrl=res.url;this.contentDraft.pdfFilename=res.filename||res.originalFilename||file.name;this.notify('✓ PDF uploaded & synced to Storefront successfully!')}})}
 removeCmsPdf(){this.contentDraft.pdfUrl='';this.contentDraft.pdfFilename='';this.notify('PDF attachment removed (save to apply changes)')}
 renderCmsHtml(body?:string):SafeHtml{if(!body)return this.sanitizer.bypassSecurityTrustHtml('<p class="muted">No content provided yet.</p>');let html=body.trim();if(!html.includes('<p>')&&!html.includes('<div>')&&!html.includes('<h3>')&&!html.includes('<table>')&&!html.includes('<br')){html=html.split('\n\n').map(p=>{if(p.startsWith('# '))return `<h1>${p.substring(2)}</h1>`;if(p.startsWith('## '))return `<h2>${p.substring(3)}</h2>`;if(p.startsWith('### '))return `<h3>${p.substring(4)}</h3>`;if(p.startsWith('- ')||p.startsWith('* ')){const items=p.split('\n').map(li=>`<li>${li.replace(/^[-*]\s*/,'')}</li>`).join('');return `<ul>${items}</ul>`}return `<p>${p.replace(/\n/g,'<br>')}</p>`}).join('')}return this.sanitizer.bypassSecurityTrustHtml(html)}
 saveContent(){if(!this.contentDraft.title||!this.contentDraft.slug){this.notify('Title and Slug are required');return}this.saving.set(true);const id=this.contentDraft.id;this.http.request(id?'PUT':'POST',id?`/api/content/${id}`:'/api/content',{body:this.contentDraft}).pipe(finalize(()=>this.saving.set(false)),catchError(e=>{this.notify(e.error?.message||'Failed to save page');return of(null)})).subscribe(r=>{if(r){this.closeModal();this.notify(id?'Page updated & synced to storefront':'Page created & synced to storefront');this.loadContent()}})}
 deleteContent(c:any){if(confirm(`Are you sure you want to delete "${c.title}"?`)){this.http.delete(`/api/content/${c.id}`).subscribe({next:()=>{this.notify('Page deleted');this.loadContent()},error:()=>this.notify('Failed to delete page')})}}
 toggleContentStatus(c:any){const nextStatus=c.status==='PUBLISHED'?'DRAFT':'PUBLISHED';this.http.put(`/api/content/${c.id}`,{...c,status:nextStatus}).subscribe({next:()=>{this.notify(`Status changed to ${nextStatus}`);this.loadContent()},error:()=>this.notify('Failed to update status')})}
 loadPromotions(){this.fetch('/api/promotions',this.promotions)}
 newPromotion(){this.promoDraft={code:'',label:'',discountType:'PERCENT',discountValue:10,minBasketMinor:0,active:true};this.promoMinBasket=0;this.modal.set({type:'promotion',kicker:'MARKETING',title:'Add Promotion Coupon'})}
 editPromotion(p:any){this.promoDraft={...p};this.promoMinBasket=p.minBasketMinor?p.minBasketMinor/100:0;this.modal.set({type:'promotion',kicker:'MARKETING',title:'Edit Promotion Coupon'})}
 savePromotion(){this.promoDraft.minBasketMinor=Math.round(this.promoMinBasket*100);this.saving.set(true);const id=this.promoDraft.id;this.http.request(id?'PUT':'POST',id?`/api/promotions/${id}`:'/api/promotions',{body:this.promoDraft}).pipe(finalize(()=>this.saving.set(false)),catchError(e=>{this.notify(e.error?.message||'Could not save promotion');return of(null)})).subscribe(r=>{if(r){this.closeModal();this.notify('Promotion saved & synced to storefront');this.loadPromotions()}})}
 togglePromotionActive(p:any){p.active=!p.active;this.http.put(`/api/promotions/${p.id}`,p).subscribe(()=>{this.notify(p.active?'Promotion activated':'Promotion paused');this.loadPromotions()})}
 syncAllPromotions(){this.promotions().forEach(p=>this.http.put(`/api/promotions/${p.id}`,p).subscribe());this.notify('All promotions synced to storefront')}
 loadInquiries(){const url=(this.inquiryFilter&&this.inquiryFilter!=='UNVERIFIED')?`/api/inquiries?status=${encodeURIComponent(this.inquiryFilter)}`:'/api/inquiries';this.fetch(url,this.inquiries)}
 filteredInquiries(){let list=this.inquiries();if(this.inquiryFilter==='UNVERIFIED'){list=list.filter(i=>i.hasOrderNumber&&!i.orderVerified);}const q=this.inquirySearch.toLowerCase().trim();if(!q)return list;return list.filter(i=>{const matchText=[i.ticketNumber,i.id,i.name,i.customerName,i.email,i.customerEmail,i.orderNumber,i.productName,i.message,i.resolutionNotes,i.category].filter(Boolean).join(' ').toLowerCase();return matchText.includes(q);})}
 openInquiryModal(inq:any){this.selectedInquiry.set(inq);this.inquiryResolutionNote=inq.resolutionNotes||'';this.inquiryDetailStatus=inq.status||'CONTACTED';this.modal.set({type:'inquiryDetails',kicker:'CUSTOMER CARE TICKET',title:inq.ticketNumber?`Ticket #${inq.ticketNumber}`:`Inquiry #${inq.id}`})}
 saveInquiryResolution(){const inq=this.selectedInquiry();if(!inq)return;this.saving.set(true);this.http.put(`/api/inquiries/${inq.id}/status`,{status:this.inquiryDetailStatus,resolutionNotes:this.inquiryResolutionNote,notes:this.inquiryResolutionNote}).pipe(finalize(()=>this.saving.set(false)),catchError(e=>{this.notify(e.error?.message||'Failed to update ticket');return of(null)})).subscribe(res=>{if(res){inq.status=this.inquiryDetailStatus;inq.resolutionNotes=this.inquiryResolutionNote;this.closeModal();this.notify('Ticket updated & resolution notes synced to customer');this.loadInquiries()}})}
 quickRejectInquiry(inq:any){const defaultReason=inq.hasOrderNumber&&!inq.orderVerified?`Rejected: Order #${inq.orderNumber} not found in store database. Valid order confirmation required.`:'Inquiry rejected - unverified customer purchase or invalid inquiry.';const reason=prompt(`Reason for rejecting ticket #${inq.ticketNumber||inq.id}:`,defaultReason);if(reason===null)return;this.http.put(`/api/inquiries/${inq.id}/status`,{status:'REJECTED',notes:reason,resolutionNotes:reason}).subscribe({next:()=>{inq.status='REJECTED';inq.resolutionNotes=reason;this.notify('✕ Ticket rejected and customer notified');this.loadInquiries()},error:()=>this.notify('Could not reject ticket')})}
 rejectInquiryAsUnverified(){const inq=this.selectedInquiry();if(!inq)return;this.inquiryDetailStatus='REJECTED';this.inquiryResolutionNote=`Rejected: Order reference #${inq.orderNumber||''} not found in store database. Valid order confirmation required for technical claims.`;this.saveInquiryResolution()}
 onThumbError(event:any){event.target.src='data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 24 24" fill="%23f1f5f9" stroke="%2394a3b8" stroke-width="1.5"><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>';}
 isImage(url?:string):boolean{if(!url)return false;return/\.(jpeg|jpg|png|webp|gif)$/i.test(url)||url.startsWith('data:image/')}
 updateInquiryStatus(inq:any,status:string){this.http.put(`/api/inquiries/${inq.id}/status`,{status}).subscribe(()=>{inq.status=status;this.notify(`Inquiry updated to ${status}`)})}
 openDispatchModal(o:any){this.orderDraft={...o,carrier:o.carrier||'DPD Express Tracked 24',warehouse:o.warehouse||'Main Warehouse Leeds'};this.modal.set({type:'dispatchOrder',kicker:'FULFILMENT',title:'Dispatch Consignment'})}
 saveDispatch(){this.saving.set(true);this.http.put(`/api/orders/${this.orderDraft.id}`,this.orderDraft).pipe(finalize(()=>this.saving.set(false)),catchError(e=>{this.notify(e.error?.message||'Could not update order');return of(null)})).subscribe(saved=>{if(saved){this.closeModal();this.notify('Order updated & pushed to storefront tracking');this.loadOrders()}})}
 closeModal(){this.modal.set(null)} notify(msg:string){this.toast.set(msg);setTimeout(()=>this.toast.set(''),3000)}
 @HostListener('document:keydown',['$event']) onKeyboardShortcut(event:KeyboardEvent){if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'){event.preventDefault();this.focusGlobalSearch()}if(event.key==='Escape')this.closeHeaderMenus()}
 focusGlobalSearch(){this.notificationsOpen.set(false);this.profileOpen.set(false);this.searchOpen.set(true);setTimeout(()=>this.globalSearchInput?.nativeElement.focus())}
 queueGlobalSearch(){this.searchOpen.set(true);if(this.searchTimer)clearTimeout(this.searchTimer);if(!this.globalSearch.trim()){this.searchResults.set([]);return}this.searchTimer=setTimeout(()=>this.runGlobalSearch(),250)}
 runGlobalSearch(){const term=this.globalSearch.trim();if(!term){this.searchResults.set([]);return}this.searching.set(true);const safe=encodeURIComponent(term);forkJoin({products:this.http.get<any>(`/api/products?q=${safe}&size=6`).pipe(catchError(()=>of({content:[]}))),customers:this.http.get<any>(`/api/customers?q=${safe}`).pipe(catchError(()=>of({content:[]}))),orders:this.http.get<any[]>('/api/orders').pipe(catchError(()=>of([]))),quotes:this.http.get<any[]>('/api/quotations').pipe(catchError(()=>of([])))}).pipe(finalize(()=>this.searching.set(false))).subscribe(data=>{const needle=term.toLowerCase();const results:any[]=[];(data.products.content||[]).slice(0,4).forEach((p:any)=>results.push({type:'Product',icon:'▧',title:p.name,subtitle:`${p.sku} · ${p.category||'Uncategorised'}`,view:'products'}));(data.customers.content||[]).slice(0,4).forEach((c:any)=>results.push({type:'Customer',icon:'♙',title:c.name,subtitle:c.email,view:'customers'}));data.orders.filter((o:any)=>`${o.orderNumber} ${o.customerName} ${o.customerEmail}`.toLowerCase().includes(needle)).slice(0,3).forEach((o:any)=>results.push({type:'Order',icon:'▣',title:o.orderNumber,subtitle:`${o.customerName} · ${this.pretty(o.orderStatus)}`,view:'orders'}));data.quotes.filter((q:any)=>`${q.quoteNumber} ${q.customerName} ${q.customerEmail}`.toLowerCase().includes(needle)).slice(0,3).forEach((q:any)=>results.push({type:'Quote',icon:'▤',title:q.quoteNumber,subtitle:`${q.customerName} · ${this.pretty(q.status)}`,view:'quotes'}));this.searchResults.set(results.slice(0,8))})}
 searchAll(){if(!this.globalSearch.trim())return;if(this.searchResults().length)this.openSearchResult(this.searchResults()[0]);else this.runGlobalSearch()}
 openSearchResult(result:any){const term=this.globalSearch;this.go(result.view as View);if(result.view==='products'){this.query=term;this.loadProducts()}if(result.view==='customers'){this.query=term;this.loadCustomers()}this.searchOpen.set(false)}
 clearGlobalSearch(){this.globalSearch='';this.searchResults.set([]);this.searchOpen.set(false);this.globalSearchInput?.nativeElement.focus()}
 toggleNotifications(){this.profileOpen.set(false);this.searchOpen.set(false);this.notificationsOpen.update(v=>!v)} toggleProfile(){this.notificationsOpen.set(false);this.searchOpen.set(false);this.profileOpen.update(v=>!v)} markNotificationsRead(){this.unreadNotifications.set(false)} openNotification(view:View){this.unreadNotifications.set(false);this.notificationsOpen.set(false);this.go(view)} goFromProfile(view:View){this.profileOpen.set(false);this.go(view)} closeHeaderMenus(){this.searchOpen.set(false);this.notificationsOpen.set(false);this.profileOpen.set(false)}
 pretty(v:string){return (v||'').replaceAll('_',' ').toLowerCase().replace(/\b\w/g,c=>c.toUpperCase())} auditEntityName(a:any){return a.entityType==='ADMIN_USER'?(a.actor||a.entityId||'—'):(a.entityId||'—')} pageNumbers(current:number,total:number){const start=Math.max(0,Math.min(current-2,total-5));return Array.from({length:Math.min(5,total)},(_,i)=>start+i)} customerInitials(n:string){return n.split(' ').map(x=>x[0]).join('').slice(0,2)} stockPercent(v:number){return Math.min(100,Math.max(8,v*2))}
 

  navMenus = signal<any[]>([]);
  loadingNavMenus = signal<boolean>(false);
  savingNavMenu = signal<boolean>(false);
  navMenuDraftTab: 'general' | 'filters' | 'columns' | 'promo' = 'general';
  navMenuDraft: any = this.emptyNavMenu();

  emptyNavMenu() {
    return {
      id: null,
      menuId: "",
      title: "",
      category: "",
      icon: "🛁",
      badge: "",
      imageUrl: "",
      description: "",
      sortOrder: 1,
      status: "PUBLISHED",
      filterOptions: {
        showPriceFilter: true,
        showAvailabilityFilter: true,
        showBrandFilter: true,
        showColourFilter: true,
        showBtuFilter: false,
        showPanelTypeFilter: false,
        showHeightFilter: false,
        showFuelTypeFilter: false,
        subcategories: [],
        customFilters: []
      },
      columns: [
        {
          title: "Featured Collection",
          items: [{ label: "", query: "", category: "", badge: "" }]
        }
      ],
      featuredPromo: {
        tag: "EXCLUSIVE RANGE",
        title: "",
        subtitle: "",
        cta: "Explore Collection →",
        category: "",
        query: "",
        imageUrl: ""
      }
    };
  }

  countMenuLinks(m: any): number {
    if (!m.columns || !Array.isArray(m.columns)) return 0;
    return m.columns.reduce((acc: number, col: any) => acc + (col.items ? col.items.length : 0), 0);
  }

  loadNavigationMenus() {
    this.loadingNavMenus.set(true);
    this.http.get<any[]>("/api/navigation").pipe(
      catchError(() => this.http.get<any[]>("/api/cms/navigation").pipe(catchError(() => of([])))),
      finalize(() => this.loadingNavMenus.set(false))
    ).subscribe(list => {
      const source = Array.isArray(list) && list.length ? list : this.getSeedNavigationMenus();
      const parsed = source.filter((m: any) => m && (m.title || m.category)).map((m: any) => {
        let filterOptions = {
          showPriceFilter: true,
          showAvailabilityFilter: true,
          showBrandFilter: true,
          showColourFilter: true,
          showBtuFilter: false,
          showPanelTypeFilter: false,
          showHeightFilter: false,
          showFuelTypeFilter: false,
          subcategoryHeading: "Categories & Types",
          subcategories: [],
          customFilters: []
        };
        let columns: any[] = [];
        let featuredPromo: any = { tag: "", title: "", subtitle: "", cta: "", imageUrl: "" };
        try {
          if (m.filterOptionsJson) filterOptions = { ...filterOptions, ...JSON.parse(m.filterOptionsJson) };
          else if (m.filterOptions) filterOptions = { ...filterOptions, ...m.filterOptions };
        } catch(e) {}
        try {
          if (m.columnsJson) columns = JSON.parse(m.columnsJson);
          else if (Array.isArray(m.columns)) columns = m.columns;
        } catch(e) {}
        try {
          if (m.featuredPromoJson) featuredPromo = { ...featuredPromo, ...JSON.parse(m.featuredPromoJson) };
          else if (m.featuredPromo) featuredPromo = { ...featuredPromo, ...m.featuredPromo };
        } catch(e) {}
        let img = m.imageUrl || '';
        if (img.startsWith('/api/product-images/')) {
          img = img.replace('/api/product-images/', '/product-images/');
        }
        return {
          ...m,
          imageUrl: img,
          filterOptions,
          columns: Array.isArray(columns) ? columns : [],
          featuredPromo: featuredPromo || {}
        };
      });
      this.navMenus.set(parsed);
    });
  }

  getSeedNavigationMenus(): any[] {
    return [
      {
        id: 65,
        menuId: 'bathroom-suites',
        title: 'Bathroom Suites',
        category: 'Bathrooms',
        icon: '🛁',
        badge: '',
        imageUrl: '/product-images/2a19631f-69b4-404a-8fa2-49cdc0dbed53.jpg',
        description: 'Transform your bathroom with luxury heated towel warmers, mirror radiators, dual fuel all-season heating kits, and precision chrome & black valves.',
        sortOrder: 1,
        status: 'PUBLISHED',
        filterOptions: {
          showPriceFilter: true,
          showAvailabilityFilter: true,
          showBrandFilter: true,
          showColourFilter: true,
          showBtuFilter: false,
          showPanelTypeFilter: false,
          showHeightFilter: false,
          showFuelTypeFilter: false,
          subcategories: [
            { label: 'Alex Multi-Rail Heated Warmer', query: 'Alex', imageUrl: '/product-images/2a19631f-69b4-404a-8fa2-49cdc0dbed53.jpg', badge: 'BESTSELLER' },
            { label: 'Rolo-Mirror Integrated Radiators', query: 'Rolo-Mirror', imageUrl: '/product-images/fc274807-bc10-4063-b29c-c8bde1f7dd00.png', badge: 'WITH MIRROR' },
            { label: 'Dual Fuel Conversion Kits', query: 'Dual Fuel', imageUrl: '/product-images/65301fc2-1bf1-4cff-b046-589de5422312.jpg', badge: 'ALL-SEASON' },
            { label: 'Retro Period Warmers', query: 'Retro', imageUrl: '/product-images/0c7612a1-4309-4372-9466-c61cf478f0af.jpg', badge: 'VINTAGE' },
            { label: 'All Bathroom Towel Rails', query: 'Heated Towel Rails', imageUrl: '/product-images/2a19631f-69b4-404a-8fa2-49cdc0dbed53.jpg' }
          ]
        },
        columns: [
          {
            title: 'Designer Heated Rails',
            items: [
              { label: 'Alex Multi-Rail Heated Warmer', query: 'Alex', badge: 'BESTSELLER' },
              { label: 'Dexter Contemporary Rails', query: 'Dexter', badge: 'POPULAR' },
              { label: 'Easy Slimline Compact Rails', query: 'Easy', badge: 'SPACE SAVER' },
              { label: 'Fiona Elegant Towel Rails', query: 'Fiona' },
              { label: 'All Bathroom Towel Rails', category: 'Heated Towel Rails' }
            ]
          },
          {
            title: 'Luxury & Period Warmers',
            items: [
              { label: 'Retro Traditional Heated Rails', query: 'Retro', badge: 'PERIOD' },
              { label: 'Salisbury Heritage Towel Rails', query: 'Salisbury' },
              { label: 'Quadrus Bold Statement Rails', query: 'Quadrus' },
              { label: 'Vivo & Zig Zag Architectural Rails', query: 'Zig Zag', badge: 'DESIGNER' },
              { label: 'Crystal Architectural Rails', query: 'Crystal' }
            ]
          },
          {
            title: 'Bathroom Radiators & Dual Fuel',
            items: [
              { label: 'Rolo-Mirror Integrated Radiators', query: 'Rolo-Mirror', badge: 'WITH MIRROR' },
              { label: 'Warp S & T Bold Warmers', query: 'Warp' },
              { label: 'Dual Fuel Conversion Kits', query: 'Dual Fuel', badge: 'ALL-SEASON' },
              { label: 'Thermostatic Chrome & Black TRVs', query: 'Corner' },
              { label: 'Complete Bathroom Heating Collection', category: 'Bathrooms' }
            ]
          }
        ],
        featuredPromo: {
          tag: 'LUXURY BATHROOM HEATING',
          title: 'Alex Multi-Rail Towel Warmer',
          subtitle: 'Engineered for rapid towel drying, high thermal output, and durable corrosion-resistant finish.',
          cta: 'Explore Bathroom Warmers →',
          category: 'Bathrooms',
          query: 'Alex',
          imageUrl: '/product-images/2a19631f-69b4-404a-8fa2-49cdc0dbed53.jpg'
        }
      },
      {
        id: 66,
        menuId: 'radiators',
        title: 'Radiators',
        category: 'Radiators',
        icon: '🔥',
        badge: '',
        imageUrl: '/product-images/610be977-0784-40d1-a857-edc5e78bc884.png',
        description: 'Discover our extensive collection of high-efficiency convector radiators, column radiators, and designer flat panels engineered to keep British homes warm.',
        sortOrder: 2,
        status: 'PUBLISHED',
        filterOptions: {
          showPriceFilter: true,
          showAvailabilityFilter: true,
          showBrandFilter: true,
          showColourFilter: true,
          showBtuFilter: true,
          showPanelTypeFilter: true,
          showHeightFilter: true,
          showFuelTypeFilter: false,
          subcategories: [
            { label: 'Type 22 Double Convector (DF)', query: 'DF', imageUrl: '/product-images/610be977-0784-40d1-a857-edc5e78bc884.png', badge: 'BESTSELLER' },
            { label: 'Type 11 Single Convector (SF)', query: 'SF', imageUrl: '/product-images/610be977-0784-40d1-a857-edc5e78bc884.png', badge: 'SLIMLINE' },
            { label: 'Type 21 Double-Single (HF)', query: 'HF', imageUrl: '/product-images/610be977-0784-40d1-a857-edc5e78bc884.png' },
            { label: 'Compact 6 DS (Multi-Port)', query: 'DS', imageUrl: '/product-images/610be977-0784-40d1-a857-edc5e78bc884.png' },
            { label: 'Compact 6 TS (Triple Panel)', query: 'TS', imageUrl: '/product-images/610be977-0784-40d1-a857-edc5e78bc884.png' },
            { label: 'Colorado Column Radiators', query: 'Colorado', imageUrl: '/product-images/fc274807-bc10-4063-b29c-c8bde1f7dd00.png', badge: 'TRADITIONAL' },
            { label: 'Bergamo Sectional Radiators', query: 'Bergamo', imageUrl: '/product-images/56dd11ba-f583-4cc8-8918-66dc45078c3b.jpg' }
          ]
        },
        columns: [
          {
            title: 'Convector Panel Types',
            items: [
              { label: 'Type 22 Double Convector (DF)', query: 'DF', badge: 'BESTSELLER' },
              { label: 'Type 11 Single Convector (SF)', query: 'SF', badge: 'SLIMLINE' },
              { label: 'Type 21 Double-Single (HF)', query: 'HF' },
              { label: 'Compact 6 DS (Multi-Port Double)', query: 'DS', badge: '6-TAPPING' },
              { label: 'Compact 6 TS (Triple High Output)', query: 'TS', badge: 'TYPE 33' },
              { label: 'Compact 6 QS (Quad Maximum Density)', query: 'QS', badge: 'TYPE 44' },
              { label: 'All Convector Radiators', category: 'Radiators' }
            ]
          },
          {
            title: 'Designer & Column Radiators',
            items: [
              { label: 'Colorado Multi-Column Radiators', query: 'Colorado', badge: 'BESTSELLER' },
              { label: 'Bergamo Sectional Radiators', query: 'Bergamo' },
              { label: 'Forte Double & Single Panels', query: 'Forte', badge: 'MODERN' },
              { label: 'Angus Architectural Radiators', query: 'Angus' },
              { label: 'Hex Geometric Statement Radiators', query: 'Hex', badge: 'LUXURY' },
              { label: 'Nemo & Ribbon Designer Series', query: 'Nemo' }
            ]
          },
          {
            title: 'Heights & Sizing',
            items: [
              { label: '300mm & 400mm Low-Level Radiators', query: '300' },
              { label: '500mm & 600mm Standard Height', query: '600' },
              { label: '700mm High Output Panels', query: '700' },
              { label: '1800mm Tall Vertical Radiators', query: '1800' },
              { label: 'All Radiator Collections', category: 'Radiators' }
            ]
          }
        ],
        featuredPromo: {
          tag: 'BENCHMARK PERFORMANCE',
          title: 'Compact 4 DF Horizontal Radiator',
          subtitle: 'High output double convector panel radiator with factory-fitted top grilles and 10-year warranty.',
          cta: 'Shop Compact 4 Series →',
          category: 'Radiators',
          query: 'DF',
          imageUrl: '/product-images/610be977-0784-40d1-a857-edc5e78bc884.png'
        }
      },
      {
        id: 67,
        menuId: 'towel-rails',
        title: 'Heated Towel Rails',
        category: 'Heated Towel Rails',
        icon: '🛁',
        badge: '',
        imageUrl: '/product-images/2a19631f-69b4-404a-8fa2-49cdc0dbed53.jpg',
        description: 'Enhance your bathroom with our premium heated towel rails and ladder warmers. Designed for optimal heat output, cozy warm towels, and corrosion-resistant finishes.',
        sortOrder: 3,
        status: 'PUBLISHED',
        filterOptions: {
          showPriceFilter: true,
          showAvailabilityFilter: true,
          showBrandFilter: true,
          showColourFilter: true,
          showBtuFilter: true,
          showPanelTypeFilter: false,
          showHeightFilter: true,
          showFuelTypeFilter: true,
          subcategories: [
            { label: 'Alex Classic Multi-Rail', query: 'Alex', imageUrl: '/product-images/2a19631f-69b4-404a-8fa2-49cdc0dbed53.jpg', badge: 'POPULAR' },
            { label: 'Easy Slimline Compact', query: 'Easy', imageUrl: '/product-images/56dd11ba-f583-4cc8-8918-66dc45078c3b.jpg' },
            { label: 'Fiona Pristine Rails', query: 'Fiona', imageUrl: '/product-images/2a19631f-69b4-404a-8fa2-49cdc0dbed53.jpg' },
            { label: 'Dexter Modern Warmers', query: 'Dexter', imageUrl: '/product-images/2a19631f-69b4-404a-8fa2-49cdc0dbed53.jpg' },
            { label: 'Zig Zag Statement Rails', query: 'Zig Zag', imageUrl: '/product-images/0c7612a1-4309-4372-9466-c61cf478f0af.jpg' },
            { label: 'Retro Period Rails', query: 'Retro', imageUrl: '/product-images/0c7612a1-4309-4372-9466-c61cf478f0af.jpg' }
          ]
        },
        columns: [
          {
            title: 'Ladder & Bathroom Rails',
            items: [
              { label: 'Alex Classic Multi-Rail Warmers', query: 'Alex', badge: 'POPULAR' },
              { label: 'Easy Slimline Compact Rails', query: 'Easy', badge: 'SLIMLINE' },
              { label: 'Fiona Pristine Ladder Rails', query: 'Fiona' },
              { label: 'Crystal Architectural Rails', query: 'Crystal' },
              { label: 'All Heated Towel Rails', category: 'Heated Towel Rails' }
            ]
          },
          {
            title: 'Designer & Architectural Rails',
            items: [
              { label: 'Dexter Contemporary Towel Rails', query: 'Dexter', badge: 'MODERN' },
              { label: 'Zig Zag Architectural Rails', query: 'Zig Zag', badge: 'DESIGNER' },
              { label: 'Vivo Clean-Line Warmers', query: 'Vivo' },
              { label: 'Quadrus Bold Square Profile', query: 'Quadrus' },
              { label: 'Michelle & Jade Curved Rails', query: 'Michelle' }
            ]
          },
          {
            title: 'Heritage & Towel Sizes',
            items: [
              { label: 'Retro Period Towel Warmers', query: 'Retro', badge: 'PERIOD' },
              { label: 'Salisbury Luxury Period Rails', query: 'Salisbury' },
              { label: 'Warp S & T Bold Warmers', query: 'Warp' },
              { label: 'Compact 600mm - 860mm Rails', query: '800' },
              { label: 'Tall 1200mm - 1800mm Rails', query: '1600' }
            ]
          }
        ],
        featuredPromo: {
          tag: 'BATHROOM LUXURY',
          title: 'Alex Heated Ladder Towel Rail',
          subtitle: 'Pristine Traffic White multi-rail ladder warmer engineered for rapid towel drying and ambient warmth.',
          cta: 'Explore Towel Rails →',
          category: 'Heated Towel Rails',
          query: 'Alex',
          imageUrl: '/product-images/2a19631f-69b4-404a-8fa2-49cdc0dbed53.jpg'
        }
      },
      {
        id: 68,
        menuId: 'electric-heating',
        title: 'Electric Heating',
        category: 'Electric Heating',
        icon: '⚡',
        badge: '',
        imageUrl: '/product-images/fc274807-bc10-4063-b29c-c8bde1f7dd00.png',
        description: 'Smart electric radiators, pre-filled electric towel warmers, and digital WiFi heating elements providing precision temperature control and energy efficiency.',
        sortOrder: 4,
        status: 'PUBLISHED',
        filterOptions: {
          showPriceFilter: true,
          showAvailabilityFilter: true,
          showBrandFilter: true,
          showColourFilter: true,
          showBtuFilter: true,
          showPanelTypeFilter: false,
          showHeightFilter: true,
          showFuelTypeFilter: false,
          subcategories: [
            { label: 'Colorado WiFi Smart Radiators', query: 'Colorado', imageUrl: '/product-images/fc274807-bc10-4063-b29c-c8bde1f7dd00.png', badge: 'SMART APP' },
            { label: 'Alex One Electric Towel Rails', query: 'Alex One', imageUrl: '/product-images/2a19631f-69b4-404a-8fa2-49cdc0dbed53.jpg', badge: 'PRE-FILLED' },
            { label: 'KTX-4 Smart WiFi Elements', query: 'KTX', imageUrl: '/product-images/65301fc2-1bf1-4cff-b046-589de5422312.jpg' },
            { label: 'MOA Digital Elements', query: 'MOA', imageUrl: '/product-images/65301fc2-1bf1-4cff-b046-589de5422312.jpg' },
            { label: 'Terma SS1 Split Probes', query: 'Probe', imageUrl: '/product-images/65301fc2-1bf1-4cff-b046-589de5422312.jpg' }
          ]
        },
        columns: [
          {
            title: 'Smart Electric Radiators',
            items: [
              { label: 'Colorado WiFi Smart Electric Radiators', query: 'Colorado', badge: 'WIFI APP' },
              { label: 'Bergamo WiFi Digital Convectors', query: 'Bergamo', badge: 'DIGITAL TIMER' },
              { label: 'Rolo-Room E Smart Radiators', query: 'Rolo-Room', badge: 'BLUETOOTH' },
              { label: 'Warp Room E Electric Panels', query: 'Warp' },
              { label: 'All Electric Heating', category: 'Electric Heating' }
            ]
          },
          {
            title: 'Electric Heated Towel Rails',
            items: [
              { label: 'Alex One Factory Electric Rails', query: 'Alex One', badge: 'PRE-FILLED' },
              { label: 'Dexter E Electric Designer Rails', query: 'Dexter E' },
              { label: 'Easy One Compact Electric Warmers', query: 'Easy One' },
              { label: 'Leo E Pre-Filled Electric Rails', query: 'Leo E' },
              { label: 'Zig Zag Electric Statement Rails', query: 'Zig Zag' }
            ]
          },
          {
            title: 'Heating Elements & Probes',
            items: [
              { label: 'KTX-4 Blue WiFi Smart Elements', query: 'KTX', badge: 'SMART WIFI' },
              { label: 'MOA & MOA Blue Digital Elements', query: 'MOA' },
              { label: 'MEG Thermostatic Element Range', query: 'MEG' },
              { label: 'Terma SS1 Smart Split Probes (120W-2000W)', query: 'Probe', badge: 'RAPID HEAT' }
            ]
          }
        ],
        featuredPromo: {
          tag: 'SMART HEATING EFFICIENCY',
          title: 'Colorado WiFi Smart Electric Radiator',
          subtitle: 'Precision WiFi app control, 7-day digital scheduling, and high thermal retention ceramic column core.',
          cta: 'Shop Electric Heating →',
          category: 'Electric Heating',
          query: 'Colorado',
          imageUrl: '/product-images/fc274807-bc10-4063-b29c-c8bde1f7dd00.png'
        }
      },
      {
        id: 69,
        menuId: 'valves',
        title: 'Valves & Accessories',
        category: 'Valves & Accessories',
        icon: '⚙',
        badge: '',
        imageUrl: '/product-images/65301fc2-1bf1-4cff-b046-589de5422312.jpg',
        description: 'Precision thermostatic radiator valves (TRVs), 50mm twin valve sets, solid brass pipe finishing sleeves, and dual fuel conversion kits.',
        sortOrder: 5,
        status: 'PUBLISHED',
        filterOptions: {
          showPriceFilter: true,
          showAvailabilityFilter: true,
          showBrandFilter: true,
          showColourFilter: true,
          showBtuFilter: false,
          showPanelTypeFilter: false,
          showHeightFilter: false,
          showFuelTypeFilter: false,
          subcategories: [
            { label: 'Corner 3-Axis TRV Sets', query: 'Corner', imageUrl: '/product-images/65301fc2-1bf1-4cff-b046-589de5422312.jpg', badge: 'BESTSELLER' },
            { label: 'Traditional Vintage TRVs', query: 'Traditional', imageUrl: '/product-images/65301fc2-1bf1-4cff-b046-589de5422312.jpg' },
            { label: '50mm Twin Valve Sets', query: 'Twins', imageUrl: '/product-images/65301fc2-1bf1-4cff-b046-589de5422312.jpg' },
            { label: 'Solid Brass Pipe Sleeves', query: 'Pipe Masking', imageUrl: '/product-images/65301fc2-1bf1-4cff-b046-589de5422312.jpg' },
            { label: 'Dual Fuel T-Piece Kits', query: 'T-Piece', imageUrl: '/product-images/65301fc2-1bf1-4cff-b046-589de5422312.jpg' }
          ]
        },
        columns: [
          {
            title: 'Precision TRV Valves',
            items: [
              { label: 'Cylindrical 3-Axis Corner TRVs', query: 'Cylindrical', badge: '3-AXIS BESTSELLER' },
              { label: 'Traditional Vintage TRV Sets', query: 'Traditional', badge: 'ANTIQUE' },
              { label: 'Vario Twins 50mm Integrated Sets', query: 'Twins', badge: '50MM PIPING' },
              { label: 'Vario Vision Architectural TRVs', query: 'Vision' },
              { label: 'All Radiator Valves', category: 'Valves & Accessories' }
            ]
          },
          {
            title: 'Pipe Finishing & Sleeves',
            items: [
              { label: 'Solid Brass Pipe Masking Sleeves', query: 'Pipe Masking', badge: 'MATCHING SLEEVES' },
              { label: 'Polished Chrome Pipe Shrouds', query: 'Chrome' },
              { label: 'Matt Textured Black Pipe Finishing', query: 'Black' },
              { label: 'Antique Brass & Copper Sleeves', query: 'Brass' }
            ]
          },
          {
            title: 'Dual Fuel & Components',
            items: [
              { label: 'Dual Fuel T-Piece Adapters', query: 'T-Piece', badge: 'ALL-SEASON' },
              { label: 'Vario Integra TRV with Integrated T-Piece', query: 'Integra' },
              { label: 'Heavy Duty Wall Fixing Brackets', query: 'Accessory' },
              { label: 'Heating Element Controllers', query: 'Element' }
            ]
          }
        ],
        featuredPromo: {
          tag: 'ARCHITECTURAL FINISH',
          title: 'TRV Corner 3-Axis Valve Set',
          subtitle: 'Precision thermostatic radiator valve set positioning the sensor parallel to the wall for a sleek profile.',
          cta: 'Browse Valves & Kits →',
          category: 'Valves & Accessories',
          query: 'Corner',
          imageUrl: '/product-images/65301fc2-1bf1-4cff-b046-589de5422312.jpg'
        }
      },
      {
        id: 70,
        menuId: 'sale',
        title: 'SALE',
        category: 'SALE',
        icon: '🏷',
        badge: 'HOT',
        imageUrl: '/product-images/610be977-0784-40d1-a857-edc5e78bc884.png',
        description: 'Unbeatable seasonal deals with up to 40% off clearance radiators, heated towel rails, and ex-display heating sets.',
        sortOrder: 6,
        status: 'PUBLISHED',
        filterOptions: {
          showPriceFilter: true,
          showAvailabilityFilter: true,
          showBrandFilter: true,
          showColourFilter: true,
          showBtuFilter: true,
          showPanelTypeFilter: true,
          showHeightFilter: true,
          showFuelTypeFilter: false,
          subcategories: [
            { label: 'Convector Radiator Deals', query: 'DF', imageUrl: '/product-images/610be977-0784-40d1-a857-edc5e78bc884.png', badge: 'UP TO 40% OFF' },
            { label: 'Colorado Column Reductions', query: 'Colorado', imageUrl: '/product-images/fc274807-bc10-4063-b29c-c8bde1f7dd00.png', badge: 'SAVE 20%' },
            { label: 'Towel Rail Clearance', query: 'Alex', imageUrl: '/product-images/2a19631f-69b4-404a-8fa2-49cdc0dbed53.jpg' },
            { label: 'TRV Valve Deals', query: 'Cylindrical', imageUrl: '/product-images/65301fc2-1bf1-4cff-b046-589de5422312.jpg' },
            { label: 'Under £150 Specials', query: 'Compact', imageUrl: '/product-images/610be977-0784-40d1-a857-edc5e78bc884.png' }
          ]
        },
        columns: [
          {
            title: 'Clearance Radiators',
            items: [
              { label: 'Convector Radiator Special Deals', query: 'DF', badge: 'UP TO 40% OFF' },
              { label: 'Colorado Column Radiator Reductions', query: 'Colorado' },
              { label: 'All Sale Radiators', category: 'Radiators' }
            ]
          },
          {
            title: 'Towel Rail & Valve Offers',
            items: [
              { label: 'Ladder Towel Warmer Clearance', query: 'Alex', badge: 'PRICE DROP' },
              { label: 'Designer TRV Valve Set Deals', query: 'Cylindrical' },
              { label: 'All Sale Items', category: 'SALE' }
            ]
          },
          {
            title: 'Exclusive Promotions',
            items: [
              { label: 'Under £150 Heating Specials', query: 'Compact' },
              { label: 'Electric Heating Clearance', query: 'Electric' },
              { label: 'Full Overstock Clearance', category: 'SALE' }
            ]
          }
        ],
        featuredPromo: {
          tag: 'SEASONAL CLEARANCE',
          title: 'Up To 40% Off Radiators & Rails',
          subtitle: 'Factory-direct overstock discounts on premium British and European central heating and towel warmers.',
          cta: 'Shop All Sale Items →',
          category: 'SALE',
          imageUrl: '/product-images/610be977-0784-40d1-a857-edc5e78bc884.png'
        }
      }
    ];
  }

  newNavMenu() {
    this.navMenuDraft = this.emptyNavMenu();
    this.navMenuDraft.sortOrder = (this.navMenus().length
      ? Math.max(...this.navMenus().map((m: any) => Number(m.sortOrder) || 0))
      : 0) + 1;
    this.navMenuDraftTab = "general";
    this.modal.set({
      title: "Add New Storefront Navigation Menu",
      kicker: "HEADER & MEGA-MENU CONFIGURATION",
      type: "navMenu"
    });
  }

  editNavMenu(m: any) {
    this.navMenuDraft = JSON.parse(JSON.stringify(m));
    if (!this.navMenuDraft.filterOptions) {
      this.navMenuDraft.filterOptions = {
        showPriceFilter: true,
        showAvailabilityFilter: true,
        showBrandFilter: true,
        showColourFilter: true,
        showBtuFilter: false,
        showPanelTypeFilter: false,
        showHeightFilter: false,
        showFuelTypeFilter: false,
        subcategories: [],
        customFilters: []
      };
    }
    if (!this.navMenuDraft.filterOptions.subcategories) {
      this.navMenuDraft.filterOptions.subcategories = [];
    }
    if (!this.navMenuDraft.filterOptions.customFilters) {
      this.navMenuDraft.filterOptions.customFilters = [];
    }
    if (!Array.isArray(this.navMenuDraft.columns)) {
      this.navMenuDraft.columns = [];
    }
    if (!this.navMenuDraft.featuredPromo) {
      this.navMenuDraft.featuredPromo = { tag: "", title: "", subtitle: "", cta: "", imageUrl: "" };
    }
    this.navMenuDraftTab = "general";
    this.modal.set({
      title: `Edit Menu: ${m.title}`,
      kicker: "HEADER & MEGA-MENU CONFIGURATION",
      type: "navMenu"
    });
  }

  toggleNavMenuStatus(m: any) {
    if (!m) return;
    const oldStatus = m.status;
    const updatedStatus = oldStatus === "PUBLISHED" ? "DRAFT" : "PUBLISHED";
    m.status = updatedStatus;

    if (m.id) {
      this.http.post<any>(`/api/navigation/${m.id}/toggle-status`, {}).subscribe({
        next: (res) => {
          if (res && res.status) m.status = res.status;
          this.notify(`Menu "${m.title}" switched to ${m.status}`);
        },
        error: () => {
          const payload = {
            id: m.id,
            status: updatedStatus,
            title: m.title,
            menuId: m.menuId,
            category: m.category,
            sortOrder: m.sortOrder || 1
          };
          this.http.put<any>(`/api/navigation/${m.id}`, payload).subscribe({
            next: (res) => {
              if (res && res.status) m.status = res.status;
              this.notify(`Menu "${m.title}" switched to ${m.status}`);
            },
            error: (err) => {
              m.status = oldStatus;
              this.notify(err.error?.message || err.message || "Failed to update status");
            }
          });
        }
      });
    } else {
      let target = this.navMenus().find(x => x.menuId === m.menuId && x.id);
      if (target) {
        m.id = target.id;
        this.toggleNavMenuStatus(m);
      } else {
        this.navMenuDraft = JSON.parse(JSON.stringify(m));
        this.navMenuDraft.status = updatedStatus;
        this.saveNavMenu();
      }
    }
  }

  saveNavMenu() {
    if (!this.navMenuDraft.title || !this.navMenuDraft.title.trim()) {
      this.notify("Please provide a menu title");
      return;
    }
    if (!this.navMenuDraft.category || !this.navMenuDraft.category.trim()) {
      this.navMenuDraft.category = this.navMenuDraft.title.trim();
    }
    if (!this.navMenuDraft.menuId || !this.navMenuDraft.menuId.trim()) {
      this.navMenuDraft.menuId = this.navMenuDraft.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    }

    if (this.navMenuDraft.filterOptions?.customFilters) {
      this.navMenuDraft.filterOptions.customFilters = this.navMenuDraft.filterOptions.customFilters
        .filter((cfg: any) => cfg.name && cfg.name.trim())
        .map((cfg: any) => ({
          name: cfg.name.trim(),
          optionsStr: cfg.optionsStr || '',
          options: (cfg.optionsStr || '').split(',').map((s: string) => s.trim()).filter(Boolean)
        }));
    }

    // Clean columns array
    const cleanColumns = Array.isArray(this.navMenuDraft.columns)
      ? this.navMenuDraft.columns.map((col: any) => ({
          title: col.title || '',
          items: Array.isArray(col.items)
            ? col.items.map((it: any) => ({
                label: it.label || '',
                query: it.query || '',
                category: it.category || '',
                badge: it.badge || ''
              }))
            : []
        }))
      : [];

    this.savingNavMenu.set(true);
    let targetId = this.navMenuDraft.id;
    if (!targetId) {
      const match = this.navMenus().find(x => x.menuId === this.navMenuDraft.menuId && x.id);
      if (match) targetId = match.id;
    }

    const payload = {
      id: targetId || null,
      menuId: this.navMenuDraft.menuId,
      title: this.navMenuDraft.title,
      category: this.navMenuDraft.category,
      imageUrl: this.navMenuDraft.imageUrl || "",
      icon: this.navMenuDraft.icon || "",
      badge: this.navMenuDraft.badge || "",
      description: this.navMenuDraft.description || "",
      sortOrder: this.navMenuDraft.sortOrder || 1,
      status: this.navMenuDraft.status || "PUBLISHED",
      filterOptionsJson: JSON.stringify(this.navMenuDraft.filterOptions || {}),
      columnsJson: JSON.stringify(cleanColumns),
      featuredPromoJson: JSON.stringify(this.navMenuDraft.featuredPromo || {})
    };

    const req$ = targetId
      ? this.http.put<any>(`/api/navigation/${targetId}`, payload)
      : this.http.post<any>("/api/navigation", payload);

    req$.pipe(finalize(() => this.savingNavMenu.set(false))).subscribe({
      next: () => {
        this.notify("✓ Navigation menu & dynamic filters saved and synced!");
        this.closeModal();
        this.loadNavigationMenus();
      },
      error: err => {
        this.notify(err.error?.message || err.message || "Failed to save navigation menu");
      }
    });
  }

  isFirstNavMenu(m: any): boolean {
    const list = this.navMenus();
    if (!list.length) return true;
    return (list[0].id && list[0].id === m.id) || (list[0].menuId && list[0].menuId === m.menuId);
  }

  isLastNavMenu(m: any): boolean {
    const list = this.navMenus();
    if (!list.length) return true;
    const last = list[list.length - 1];
    return (last.id && last.id === m.id) || (last.menuId && last.menuId === m.menuId);
  }

  moveNavMenuUp(m: any) {
    if (this.isFirstNavMenu(m)) return;
    const previous = this.navMenus().map(item => ({...item}));
    this.swapNavMenusLocally(m, -1);
    this.persistNavMenuOrder(previous, `Moved "${m.title}" up in priority`);
  }

  moveNavMenuDown(m: any) {
    if (this.isLastNavMenu(m)) return;
    const previous = this.navMenus().map(item => ({...item}));
    this.swapNavMenusLocally(m, 1);
    this.persistNavMenuOrder(previous, `Moved "${m.title}" down in priority`);
  }

  persistNavMenuOrder(previous: any[], successMessage: string) {
    const payload = this.navMenus()
      .filter(item => item.id)
      .map((item, index) => ({id: item.id, sortOrder: index + 1}));
    this.http.post<any[]>('/api/navigation/reorder', payload).subscribe({
      next: res => {
        if (Array.isArray(res) && res.length) this.loadNavigationMenus();
        this.notify(`✓ ${successMessage}`);
      },
      error: err => {
        this.navMenus.set(previous);
        this.notify(err.error?.message || 'Could not change navigation priority');
      }
    });
  }

  swapNavMenusLocally(m: any, direction: number) {
    const list = [...this.navMenus()];
    const idx = list.findIndex(x => (x.id && x.id === m.id) || (x.menuId && x.menuId === m.menuId));
    if (idx < 0) return;
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= list.length) return;
    const temp = list[idx];
    list[idx] = list[targetIdx];
    list[targetIdx] = temp;
    list.forEach((item, i) => { item.sortOrder = i + 1; });
    this.navMenus.set(list);
  }

  deleteNavMenu(m: any) {
    if (!confirm(`Are you sure you want to delete navigation menu "${m.title}"?`)) return;
    // Remove locally right away for instantaneous response
    const currentList = this.navMenus().filter(x => (m.id ? x.id !== m.id : x.menuId !== m.menuId));
    currentList.forEach((item, i) => { item.sortOrder = i + 1; });
    this.navMenus.set(currentList);

    if (m.id) {
      this.http.delete(`/api/navigation/${m.id}`).subscribe({
        next: () => {
          this.notify(`✓ Deleted menu "${m.title}"`);
          this.loadNavigationMenus();
        },
        error: (err) => {
          this.notify(err.error?.message || "Failed to delete menu on server");
          this.loadNavigationMenus();
        }
      });
    } else {
      this.notify(`✓ Removed menu "${m.title}"`);
    }
  }

  resetNavMenuDefaults() {
    if (confirm("Reset navigation menus to standard 6 British heating departments (Bathroom Suites, Radiators, Heated Towel Rails, Electric Heating, Valves & Accessories, SALE)? Custom edits will be overwritten.")) {
      this.loadingNavMenus.set(true);
      const defaults = this.getSeedNavigationMenus();
      this.http.post<any[]>("/api/navigation/reset-defaults", {}).pipe(
        catchError(() => of(defaults)),
        finalize(() => this.loadingNavMenus.set(false))
      ).subscribe({
        next: (res) => {
          this.navMenus.set(Array.isArray(res) && res.length ? res : defaults);
          this.notify("✓ Navigation reset to default heating departments!");
        }
      });
    }
  }

  addSubcategoryItem() {
    if (!this.navMenuDraft.filterOptions) return;
    if (!this.navMenuDraft.filterOptions.subcategories) {
      this.navMenuDraft.filterOptions.subcategories = [];
    }
    this.navMenuDraft.filterOptions.subcategories.push({
      label: "",
      query: "",
      imageUrl: "",
      badge: ""
    });
  }

  removeSubcategoryItem(index: number) {
    if (this.navMenuDraft.filterOptions?.subcategories) {
      this.navMenuDraft.filterOptions.subcategories.splice(index, 1);
      this.navMenuDraft.filterOptions.subcategories = [...this.navMenuDraft.filterOptions.subcategories];
    }
  }

  addCustomFilterGroup() {
    if (!this.navMenuDraft.filterOptions) return;
    if (!this.navMenuDraft.filterOptions.customFilters) {
      this.navMenuDraft.filterOptions.customFilters = [];
    }
    this.navMenuDraft.filterOptions.customFilters.push({
      name: "",
      optionsStr: ""
    });
    this.navMenuDraft.filterOptions.customFilters = [...this.navMenuDraft.filterOptions.customFilters];
  }

  removeCustomFilterGroup(index: number) {
    if (this.navMenuDraft.filterOptions?.customFilters) {
      this.navMenuDraft.filterOptions.customFilters.splice(index, 1);
      this.navMenuDraft.filterOptions.customFilters = [...this.navMenuDraft.filterOptions.customFilters];
    }
  }

  addColumn() {
    if (!this.navMenuDraft.columns) this.navMenuDraft.columns = [];
    this.navMenuDraft.columns.push({
      title: "New Column",
      items: [{ label: "", query: "", category: "", badge: "" }]
    });
    this.navMenuDraft.columns = [...this.navMenuDraft.columns];
  }

  removeColumn(colIndex: number) {
    if (this.navMenuDraft.columns) {
      this.navMenuDraft.columns.splice(colIndex, 1);
      this.navMenuDraft.columns = [...this.navMenuDraft.columns];
    }
  }

  addColumnItem(colIndex: number) {
    if (this.navMenuDraft.columns?.[colIndex]) {
      if (!this.navMenuDraft.columns[colIndex].items) {
        this.navMenuDraft.columns[colIndex].items = [];
      }
      this.navMenuDraft.columns[colIndex].items.push({ label: "", query: "", category: "", badge: "" });
      this.navMenuDraft.columns[colIndex].items = [...this.navMenuDraft.columns[colIndex].items];
      this.navMenuDraft.columns = [...this.navMenuDraft.columns];
    }
  }

  removeColumnItem(colIndex: number, itemIndex: number) {
    if (this.navMenuDraft.columns?.[colIndex]?.items) {
      this.navMenuDraft.columns[colIndex].items.splice(itemIndex, 1);
      this.navMenuDraft.columns[colIndex].items = [...this.navMenuDraft.columns[colIndex].items];
      this.navMenuDraft.columns = [...this.navMenuDraft.columns];
    }
  }

  emptyBlog(): AdminBlogPost {
    return {
      slug: '',
      title: '',
      excerpt: '',
      content: '',
      coverImage: '',
      category: 'Buying Guides',
      tags: 'Heating, Radiators, Advice',
      author: 'THP Heating Specialist',
      publishedAt: 'Today',
      status: 'PUBLISHED',
      readTimeMinutes: 5
    };
  }

  loadBlogs() {
    this.loadingBlogs.set(true);
    this.http.get<AdminBlogPost[]>('/api/admin/blogs').pipe(
      finalize(() => this.loadingBlogs.set(false)),
      catchError(e => {
        this.notify(e.error?.message || 'Could not load blogs from admin backend');
        return of([]);
      })
    ).subscribe(list => {
      this.blogs.set(list || []);
    });
  }

  adminBlogCategories = computed(() => {
    const list = this.blogs();
    const set = new Set<string>();
    list.forEach(b => { if (b.category) set.add(b.category.trim()); });
    return Array.from(set);
  });

  filteredAdminBlogs = computed(() => {
    const all = this.blogs();
    const q = this.blogSearchQuery.toLowerCase().trim();
    const cat = this.blogCategoryFilter;
    const stat = this.blogStatusFilter;
    return all.filter(b => {
      const matchQ = !q || (b.title && b.title.toLowerCase().includes(q)) || (b.tags && b.tags.toLowerCase().includes(q)) || (b.category && b.category.toLowerCase().includes(q));
      const matchCat = !cat || (b.category && b.category.toLowerCase() === cat.toLowerCase());
      const matchStat = !stat || (b.status === stat);
      return matchQ && matchCat && matchStat;
    });
  });

  newBlog() {
    this.blogDraft = this.emptyBlog();
    this.modal.set({ type: 'blog', kicker: 'CONTENT & GUIDES', title: 'New Blog Article' });
  }

  editBlog(b: AdminBlogPost) {
    this.blogDraft = { ...b };
    this.modal.set({ type: 'blog', kicker: 'CONTENT & GUIDES', title: 'Edit Blog Article' });
  }

  autoGenerateSlug() {
    if (!this.blogDraft.id && this.blogDraft.title) {
      this.blogDraft.slug = this.blogDraft.title
        .toLowerCase()
        .replace(/[^\w\s-]/g, '')
        .trim()
        .replace(/\s+/g, '-');
    }
  }

  saveBlog() {
    if (!this.blogDraft.title || !this.blogDraft.slug) {
      this.notify('Title and Slug are required');
      return;
    }
    this.savingBlog.set(true);
    const id = this.blogDraft.id;
    this.http.request(id ? 'PUT' : 'POST', id ? `/api/admin/blogs/${id}` : '/api/admin/blogs', { body: this.blogDraft }).pipe(
      finalize(() => this.savingBlog.set(false)),
      catchError(e => {
        this.notify(e.error?.message || 'Failed to save blog');
        return of(null);
      })
    ).subscribe(r => {
      if (r) {
        this.closeModal();
        this.notify(id ? 'Article updated & synced to storefront' : 'Article created & synced to storefront');
        this.loadBlogs();
      }
    });
  }

  toggleBlogStatus(b: AdminBlogPost) {
    const nextStatus = b.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
    const updated = { ...b, status: nextStatus };
    this.http.put(`/api/admin/blogs/${b.id}`, updated).subscribe({
      next: () => {
        this.notify(`Status changed to ${nextStatus} & synced to storefront`);
        this.loadBlogs();
      },
      error: (e) => this.notify(e.error?.message || 'Failed to update status')
    });
  }

  deleteBlog(b: AdminBlogPost) {
    if (confirm(`Delete article "${b.title}"? This will remove it from Admin and Storefront.`)) {
      this.http.delete(`/api/admin/blogs/${b.id}`).subscribe({
        next: () => {
          this.notify('Article deleted from admin & storefront');
          this.loadBlogs();
        },
        error: (e) => this.notify(e.error?.message || 'Failed to delete article')
      });
    }
  }

  syncAllBlogsToStorefront() {
    this.syncingAllBlogs.set(true);
    this.http.post<any>('/api/admin/blogs/sync-all', {}).pipe(
      finalize(() => this.syncingAllBlogs.set(false)),
      catchError(e => {
        this.notify(e.error?.message || 'Failed to sync blogs to storefront');
        return of(null);
      })
    ).subscribe(r => {
      if (r) {
        this.notify(`Storefront blog sync complete: ${r.synced} articles synced (${r.failed} failed)`);
        this.loadBlogs();
      }
    });
  }

  loadBanners() {
    this.loadingBanners.set(true);
    this.http.get<any[]>('/api/banners').pipe(
      finalize(() => this.loadingBanners.set(false)),
      catchError(e => {
        this.notify(e.error?.message || 'Could not load storefront banners');
        return of([]);
      })
    ).subscribe(res => {
      this.banners.set(res || []);
    });
  }

  newBanner(type: string = 'BANNER') {
    const list = this.banners();
    const nextOrder = (list.length ? Math.max(...list.map((b: any) => b.sortOrder || 0)) : 0) + 1;
    this.bannerDraft = {
      id: null,
      type: type,
      title: '',
      body: '',
      tag: type === 'CAMPAIGN_BANNER' ? 'DESIGN-LED HEATING' : '✦ BRITISH HEATING & LUXURY BATHROOMS · 2026',
      imageUrl: '',
      buttonText: type === 'CAMPAIGN_BANNER' ? 'Shop Collection →' : 'Explore Heating Range →',
      linkUrl: type === 'CAMPAIGN_BANNER' ? '/category/Radiators' : '#new-arrivals',
      sortOrder: nextOrder,
      status: 'PUBLISHED'
    };
    this.modal.set({
      type: 'banner',
      kicker: type === 'CAMPAIGN_BANNER' ? 'STOREFRONT SECOND CAMPAIGN BANNER' : 'STOREFRONT HERO SLIDER',
      title: type === 'CAMPAIGN_BANNER' ? 'Add Second Campaign Banner' : 'Add Storefront Top Banner'
    });
  }

  editBanner(b: any) {
    this.bannerDraft = { ...b, type: b.type || 'BANNER' };
    this.modal.set({
      type: 'banner',
      kicker: this.bannerDraft.type === 'CAMPAIGN_BANNER' ? 'STOREFRONT SECOND CAMPAIGN BANNER' : 'STOREFRONT HERO SLIDER',
      title: this.bannerDraft.type === 'CAMPAIGN_BANNER' ? 'Edit Second Campaign Banner' : 'Edit Storefront Top Banner'
    });
  }

  saveBanner() {
    if (!this.bannerDraft.title || !this.bannerDraft.title.trim()) {
      this.notify('Banner headline / title is required');
      return;
    }
    this.savingBanner.set(true);
    const id = this.bannerDraft.id;
    this.http.request(id ? 'PUT' : 'POST', id ? `/api/banners/${id}` : '/api/banners', { body: this.bannerDraft }).pipe(
      finalize(() => this.savingBanner.set(false)),
      catchError(e => {
        this.notify(e.error?.message || 'Could not save banner');
        return of(null);
      })
    ).subscribe(res => {
      if (res) {
        this.closeModal();
        this.notify(id ? '✓ Banner updated & synced to Storefront!' : '✓ New banner created & synced to Storefront!');
        this.loadBanners();
      }
    });
  }

  toggleBannerStatus(b: any) {
    if (!b.id) return;
    this.http.post<any>(`/api/banners/${b.id}/toggle-status`, {}).pipe(
      catchError(e => {
        this.notify(e.error?.message || 'Could not update status');
        return of(null);
      })
    ).subscribe(res => {
      if (res) {
        this.notify(`Banner is now ${res.status} (synced to storefront)`);
        this.loadBanners();
      }
    });
  }

  deleteBanner(b: any) {
    if (!b.id) return;
    if (!confirm(`Delete banner "${b.title}"? This will remove it from the Storefront hero slider.`)) return;
    this.http.delete<any>(`/api/banners/${b.id}`).pipe(
      catchError(e => {
        this.notify(e.error?.message || 'Could not delete banner');
        return of(null);
      })
    ).subscribe(() => {
      this.notify(`Deleted banner "${b.title}"`);
      this.loadBanners();
    });
  }

  syncAllBannersToStorefront() {
    this.syncingBanners.set(true);
    this.http.get<any[]>('/api/banners').pipe(
      finalize(() => this.syncingBanners.set(false)),
      catchError(e => {
        this.notify(e.error?.message || 'Sync failed');
        return of(null);
      })
    ).subscribe(res => {
      if (res) {
        this.banners.set(res);
        this.notify('⚡ All storefront banners & campaigns synced dynamically!');
      }
    });
  }

  // ==========================================
  // BANNER & MEDIA IMAGE CROPPING FUNCTIONALITY
  // ==========================================
  cropModalActive = signal<boolean>(false);
  croppingImage = signal<boolean>(false);
  cropAspectRatio: 'free' | '16:6' | '16:7' | '16:9' | '21:9' | '4:3' | '1:1' = '16:6';
  cropTargetType: 'banner' | 'navCategory' | 'navPromo' | 'subcategory' = 'banner';
  cropTargetItem: any = null;
  cropImageSrc: string = '';
  cropX = 0;
  cropY = 0;
  cropWidth = 320;
  cropHeight = 180;
  cropDisplayX = 0;
  cropDisplayY = 0;
  cropDisplayWidth = 0;
  cropDisplayHeight = 0;
  private cropNaturalWidth = 0;
  private cropNaturalHeight = 0;
  private isDraggingCrop: boolean = false;
  private dragStartX: number = 0;
  private dragStartY: number = 0;
  private cropStartX = 0;
  private cropStartY = 0;
  private cropStartWidth = 0;
  private cropStartHeight = 0;
  private cropAction: 'move'|'nw'|'ne'|'sw'|'se'|'n'|'s'|'e'|'w' = 'move';

  isVideoUrl(url?: string | null): boolean { return !!url && /\.(mp4|webm)(\?|#|$)/i.test(url); }
  isGifUrl(url?: string | null): boolean { return !!url && /\.gif(\?|#|$)/i.test(url); }
  uploadingBannerMedia = signal(false);
  bannerMediaProgress = signal(0);

  /** Videos and GIFs are uploaded as they are (cropping would flatten a GIF and can't apply to video). */
  onBannerMediaSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const isVideo = /^video\/(mp4|webm)$/.test(file.type) || /\.(mp4|webm)$/i.test(file.name);
    const isGif = file.type === 'image/gif' || /\.gif$/i.test(file.name);
    if (!isVideo && !isGif) { this.notify('Choose an MP4 or WebM video, or a GIF'); return; }
    const limit = isVideo ? 30 : 15;
    if (file.size > limit * 1024 * 1024) { this.notify(`${isVideo ? 'Videos' : 'GIFs'} can be up to ${limit} MB. This file is ${(file.size / 1024 / 1024).toFixed(1)} MB`); return; }
    const form = new FormData();
    form.append('file', file);
    this.uploadingBannerMedia.set(true);
    this.bannerMediaProgress.set(0);
    this.http.post<any>('/api/banners/media', form, { reportProgress: true, observe: 'events' }).subscribe({
      next: (ev: any) => {
        if (ev.type === 1 && ev.total) this.bannerMediaProgress.set(Math.round(100 * ev.loaded / ev.total));
        if (ev.type === 4) {
          this.bannerDraft.imageUrl = ev.body?.url || '';
          this.uploadingBannerMedia.set(false);
          this.notify(isVideo ? 'Video uploaded — save the banner to publish it' : 'GIF uploaded — save the banner to publish it');
        }
      },
      error: err => { this.uploadingBannerMedia.set(false); this.notify(err?.error?.message || 'Upload failed. Check the file and try again'); }
    });
  }

  onBannerFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      this.notify('Selected image must be under 15MB');
      input.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      if (dataUrl) {
        this.openCropModal(dataUrl, 'banner');
      }
      input.value = '';
    };
    reader.readAsDataURL(file);
  }

  cropExistingBanner() {
    if (!this.bannerDraft.imageUrl) return;
    this.openCropModal(this.bannerDraft.imageUrl, 'banner');
  }

  cropExistingNavImage() {
    if (!this.navMenuDraft.imageUrl) return;
    this.openCropModal(this.navMenuDraft.imageUrl, 'navCategory');
  }

  onNavCategoryFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      if (dataUrl) {
        this.openCropModal(dataUrl, 'navCategory');
      }
      input.value = '';
    };
    reader.readAsDataURL(file);
  }

  cropExistingNavPromo() {
    if (!this.navMenuDraft.featuredPromo?.imageUrl) return;
    this.openCropModal(this.navMenuDraft.featuredPromo.imageUrl, 'navPromo');
  }

  onNavPromoFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      if (dataUrl) {
        this.openCropModal(dataUrl, 'navPromo');
      }
      input.value = '';
    };
    reader.readAsDataURL(file);
  }

  cropExistingSubcategory(sub: any) {
    if (!sub?.imageUrl) return;
    this.openCropModal(sub.imageUrl, 'subcategory', sub);
  }

  onSubcategoryFileSelected(event: Event, sub: any) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      if (dataUrl) {
        this.openCropModal(dataUrl, 'subcategory', sub);
      }
      input.value = '';
    };
    reader.readAsDataURL(file);
  }

  openCropModal(src: string, targetType: 'banner' | 'navCategory' | 'navPromo' | 'subcategory' = 'banner', targetItem: any = null) {
    this.cropImageSrc = src;
    this.cropTargetType = targetType;
    this.cropTargetItem = targetItem;
    if (targetType === 'banner') {
      this.cropAspectRatio = this.bannerDraft.type === 'CAMPAIGN_BANNER' ? '16:9' : '16:6';
    } else if (targetType === 'subcategory') {
      this.cropAspectRatio = '1:1';
    } else if (targetType === 'navPromo') {
      this.cropAspectRatio = '16:9';
    } else {
      this.cropAspectRatio = '16:9';
    }
    this.cropModalActive.set(true);
    // Cached images can finish before Angular observes the load event. Initialise
    // again after the modal is rendered so existing images always get a centred box.
    setTimeout(() => {
      const img = document.querySelector('#banner-crop-viewport img') as HTMLImageElement | null;
      if (img?.complete && img.naturalWidth) this.initializeCropFromImage(img);
    }, 0);
  }

  closeCropModal() {
    this.cropModalActive.set(false);
    this.cropImageSrc = '';
    this.cropTargetItem = null;
  }

  setCropAspectRatio(ratio: 'free' | '16:6' | '16:7' | '16:9' | '21:9' | '4:3' | '1:1') {
    this.cropAspectRatio = ratio;
    this.resetCropTransform();
  }

  fitFullImage() {
    if (!this.cropDisplayWidth || !this.cropDisplayHeight) return;
    this.cropAspectRatio = 'free';
    this.cropX = this.cropDisplayX;
    this.cropY = this.cropDisplayY;
    this.cropWidth = this.cropDisplayWidth;
    this.cropHeight = this.cropDisplayHeight;
  }

  useFullOriginalWithoutCrop() {
    if (!this.cropImageSrc) return;
    if (this.cropImageSrc.startsWith('data:')) {
      this.croppingImage.set(true);
      fetch(this.cropImageSrc)
        .then(r => r.blob())
        .then(blob => {
          const file = new File([blob], `full-${Date.now()}.jpg`, { type: blob.type || 'image/jpeg' });
          const form = new FormData();
          form.append('file', file);
          this.http.post<{url: string}>('/api/products/images', form).pipe(
            finalize(() => this.croppingImage.set(false)),
            catchError(e => { this.notify(e.error?.message || 'Upload failed'); return of(null); })
          ).subscribe(res => {
            if (res?.url) {
              this.assignCroppedUrl(res.url);
            }
          });
        }).catch(() => {
          this.croppingImage.set(false);
          this.notify('Failed to process image');
        });
    } else {
      this.assignCroppedUrl(this.cropImageSrc);
    }
  }

  assignCroppedUrl(url: string) {
    if (this.cropTargetType === 'banner') {
      this.bannerDraft.imageUrl = url;
      this.notify('✓ Banner image assigned successfully!');
    } else if (this.cropTargetType === 'navCategory') {
      this.navMenuDraft.imageUrl = url;
      this.notify('✓ Category image assigned successfully!');
    } else if (this.cropTargetType === 'navPromo') {
      if (!this.navMenuDraft.featuredPromo) this.navMenuDraft.featuredPromo = {};
      this.navMenuDraft.featuredPromo.imageUrl = url;
      this.notify('✓ Mega-menu promo card image assigned!');
    } else if (this.cropTargetType === 'subcategory') {
      if (this.cropTargetItem) this.cropTargetItem.imageUrl = url;
      this.notify('✓ Subcategory thumbnail assigned!');
    }
    this.closeCropModal();
  }

  getCssAspectRatio(): string {
    switch (this.cropAspectRatio) {
      case 'free': return 'auto';
      case '16:6': return '16 / 6';
      case '16:7': return '16 / 7';
      case '16:9': return '16 / 9';
      case '21:9': return '21 / 9';
      case '4:3': return '4 / 3';
      case '1:1': return '1 / 1';
      default: return '16 / 6';
    }
  }

  getNumericAspectRatio(): number {
    switch (this.cropAspectRatio) {
      case 'free': return (this.cropWidth && this.cropHeight) ? (this.cropWidth / this.cropHeight) : (16 / 6);
      case '16:6': return 16 / 6;
      case '16:7': return 16 / 7;
      case '16:9': return 16 / 9;
      case '21:9': return 21 / 9;
      case '4:3': return 4 / 3;
      case '1:1': return 1 / 1;
      default: return 16 / 6;
    }
  }

  onCropImageLoaded(event: Event) {
    const img = event.target as HTMLImageElement;
    this.initializeCropFromImage(img);
  }

  private initializeCropFromImage(img: HTMLImageElement) {
    const viewport = document.getElementById('banner-crop-viewport');
    if (!viewport || !img.naturalWidth || !img.naturalHeight) return;
    this.cropNaturalWidth = img.naturalWidth;
    this.cropNaturalHeight = img.naturalHeight;
    const vw = viewport.clientWidth;
    const vh = viewport.clientHeight;
    const scale = Math.min(vw / img.naturalWidth, vh / img.naturalHeight);
    this.cropDisplayWidth = img.naturalWidth * scale;
    this.cropDisplayHeight = img.naturalHeight * scale;
    this.cropDisplayX = (vw - this.cropDisplayWidth) / 2;
    this.cropDisplayY = (vh - this.cropDisplayHeight) / 2;
    this.resetCropTransform();
  }

  onCropBoxMouseDown(e: MouseEvent, action: 'move'|'nw'|'ne'|'sw'|'se'|'n'|'s'|'e'|'w') {
    e.preventDefault();
    e.stopPropagation();
    this.isDraggingCrop = true;
    this.cropAction = action;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    this.cropStartX = this.cropX;
    this.cropStartY = this.cropY;
    this.cropStartWidth = this.cropWidth;
    this.cropStartHeight = this.cropHeight;
  }

  onCropMouseMove(e: MouseEvent) {
    if (!this.isDraggingCrop) return;
    const dx = e.clientX - this.dragStartX;
    const dy = e.clientY - this.dragStartY;
    const minSize = 48;
    const left = this.cropDisplayX;
    const top = this.cropDisplayY;
    const right = left + this.cropDisplayWidth;
    const bottom = top + this.cropDisplayHeight;
    if (this.cropAction === 'move') {
      this.cropX = Math.max(left, Math.min(right - this.cropWidth, this.cropStartX + dx));
      this.cropY = Math.max(top, Math.min(bottom - this.cropHeight, this.cropStartY + dy));
      return;
    }

    let x = this.cropStartX;
    let y = this.cropStartY;
    let w = this.cropStartWidth;
    let h = this.cropStartHeight;
    if (this.cropAction.includes('e')) w = Math.max(minSize, Math.min(right - x, this.cropStartWidth + dx));
    if (this.cropAction.includes('s')) h = Math.max(minSize, Math.min(bottom - y, this.cropStartHeight + dy));
    if (this.cropAction.includes('w')) { const nx = Math.max(left, Math.min(this.cropStartX + this.cropStartWidth - minSize, this.cropStartX + dx)); w = this.cropStartWidth + (this.cropStartX - nx); x = nx; }
    if (this.cropAction.includes('n')) { const ny = Math.max(top, Math.min(this.cropStartY + this.cropStartHeight - minSize, this.cropStartY + dy)); h = this.cropStartHeight + (this.cropStartY - ny); y = ny; }

    if (this.cropAspectRatio === 'free') {
      this.cropX = x;
      this.cropY = y;
      this.cropWidth = w;
      this.cropHeight = h;
      return;
    }

    const ratio = this.getNumericAspectRatio();
    if (this.cropAction === 'n' || this.cropAction === 's') w = h * ratio;
    else h = w / ratio;
    if (x + w > right) { w = right - x; h = w / ratio; }
    if (y + h > bottom) { h = bottom - y; w = h * ratio; }
    if (this.cropAction.includes('w')) x = Math.max(left, this.cropStartX + this.cropStartWidth - w);
    if (this.cropAction.includes('n')) y = Math.max(top, this.cropStartY + this.cropStartHeight - h);
    this.cropX = x; this.cropY = y; this.cropWidth = w; this.cropHeight = h;
  }

  onCropMouseUp() {
    this.isDraggingCrop = false;
  }

  resetCropTransform() {
    if (!this.cropDisplayWidth || !this.cropDisplayHeight) return;
    if (this.cropAspectRatio === 'free') {
      this.cropWidth = this.cropDisplayWidth;
      this.cropHeight = this.cropDisplayHeight;
      this.cropX = this.cropDisplayX;
      this.cropY = this.cropDisplayY;
      return;
    }
    const ratio = this.getNumericAspectRatio();
    let height = this.cropTargetType === 'banner' ? this.cropDisplayHeight : this.cropDisplayHeight * 0.82;
    let width = height * ratio;
    if (width > this.cropDisplayWidth) {
      width = this.cropDisplayWidth;
      height = width / ratio;
    }
    if (this.cropTargetType !== 'banner' && height > this.cropDisplayHeight * 0.82) {
      height = this.cropDisplayHeight * 0.82;
      width = height * ratio;
    }
    this.cropWidth = width;
    this.cropHeight = height;
    this.cropX = this.cropDisplayX + (this.cropDisplayWidth - width) / 2;
    this.cropY = this.cropDisplayY + (this.cropDisplayHeight - height) / 2;
  }

  getCropOutputLabel() {
    if (this.cropAspectRatio === 'free') {
      const scale = this.cropDisplayWidth ? this.cropNaturalWidth / this.cropDisplayWidth : 1;
      return `${Math.max(1, Math.round(this.cropWidth * scale))}×${Math.max(1, Math.round(this.cropHeight * scale))}`;
    }
    let width = 1920;
    if (this.cropAspectRatio === '16:9') width = 1600;
    else if (this.cropAspectRatio === '4:3') width = 1200;
    else if (this.cropAspectRatio === '1:1') width = 1000;
    return `${width}×${Math.round(width / this.getNumericAspectRatio())}`;
  }

  getCropFormatDescription() {
    if (this.cropAspectRatio === 'free') return 'Custom freeform framing (unlocked top-to-bottom)';
    if (this.cropTargetType === 'banner') return this.bannerDraft.type === 'CAMPAIGN_BANNER' ? 'Campaign card · 16:9 · 1600×900' : 'Desktop hero · 16:6 · 1920×720';
    if (this.cropTargetType === 'subcategory') return 'Subcategory tile · square · 1000×1000';
    if (this.cropTargetType === 'navPromo') return 'Mega-menu promotion · 16:9 · 1600×900';
    return 'Navigation category · 16:9 · 1600×900';
  }

  applyCropAndUpload() {
    const viewport = document.getElementById('banner-crop-viewport');
    if (!viewport || !this.cropImageSrc) return;
    this.croppingImage.set(true);

    let targetWidth = 1920;
    let targetHeight = 720;
    if (this.cropAspectRatio === 'free') {
      const selectedRatio = Math.max(0.2, (this.cropWidth || 1) / (this.cropHeight || 1));
      if (selectedRatio >= 2) targetWidth = 1920;
      else if (selectedRatio >= 1.4) targetWidth = 1600;
      else if (selectedRatio >= 0.9) targetWidth = 1200;
      else targetWidth = 1000;
      targetHeight = Math.round(targetWidth / selectedRatio);
    } else {
      if (this.cropAspectRatio === '16:9') {
        targetWidth = 1600;
      } else if (this.cropAspectRatio === '4:3') {
        targetWidth = 1200;
      } else if (this.cropAspectRatio === '1:1') {
        targetWidth = 1000;
      }
      targetHeight = Math.round(targetWidth / this.getNumericAspectRatio());
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      this.croppingImage.set(false);
      return;
    }

    const img = new Image();
    const isDataUrl = this.cropImageSrc.startsWith('data:');
    if (!isDataUrl) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      const sourceScaleX = img.naturalWidth / this.cropDisplayWidth;
      const sourceScaleY = img.naturalHeight / this.cropDisplayHeight;
      const sourceX = Math.max(0, (this.cropX - this.cropDisplayX) * sourceScaleX);
      const sourceY = Math.max(0, (this.cropY - this.cropDisplayY) * sourceScaleY);
      const sourceWidth = Math.min(img.naturalWidth - sourceX, this.cropWidth * sourceScaleX);
      const sourceHeight = Math.min(img.naturalHeight - sourceY, this.cropHeight * sourceScaleY);
      ctx.drawImage(img, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, targetWidth, targetHeight);

      canvas.toBlob((blob) => {
        if (!blob) {
          this.croppingImage.set(false);
          this.notify('Failed to generate cropped image');
          return;
        }

        const file = new File([blob], `crop-${Date.now()}.jpg`, { type: 'image/jpeg' });
        const form = new FormData();
        form.append('file', file);

        this.http.post<{url: string; filename: string}>('/api/products/images', form).pipe(
          finalize(() => this.croppingImage.set(false)),
          catchError(err => {
            this.notify(err.error?.message || 'Crop upload failed');
            return of(null);
          })
        ).subscribe(res => {
          if (res && res.url) {
            this.assignCroppedUrl(res.url);
          }
        });
      }, 'image/jpeg', 0.92);
    };
    img.onerror = () => {
      this.croppingImage.set(false);
      this.notify('Could not load image for cropping');
    };
    if (!isDataUrl && this.cropImageSrc.startsWith('http')) {
      const sep = this.cropImageSrc.includes('?') ? '&' : '?';
      img.src = this.cropImageSrc + sep + '_cb=' + Date.now();
    } else {
      img.src = this.cropImageSrc;
    }
  }

 newCategoryMode=false;
 productCategoryOptions(){const set=new Set<string>();const add=(c:any)=>{const v=String(c||'').trim();if(v)set.add(v)};for(const p of (this.allProductsList().length?this.allProductsList():this.products()))add(p.category);for(const m of this.navMenus()){add(m.category);for(const sub of m?.filterOptions?.subcategories||[])add(typeof sub==='string'?sub:sub?.name)}add(this.productDraft?.category);return Array.from(set).sort((a,b)=>a.localeCompare(b))}
 productBrandOptions(){const set=new Set<string>();for(const b of [...this.companyList(),...this.brands()]){const v=String(b?.name||b?.brand||'').trim();if(v)set.add(v)}for(const p of (this.allProductsList().length?this.allProductsList():this.products())){const v=String(p.brand||'').trim();if(v)set.add(v)}return Array.from(set).sort((a,b)=>a.localeCompare(b))}
 onProductCategorySelect(value:string){if(value==='__new__'){this.newCategoryMode=true;this.productDraft.category='';return}this.newCategoryMode=false;this.productDraft.category=value}
 loadProductFormOptions(){if(!this.allProductsList().length)this.loadAllProductsForAssignment();if(!this.navMenus().length)this.loadNavigationMenus();if(!this.brands().length)this.loadBrands()}
 suggestVariantSku(){const base=(this.productDraft.sku||'').trim();if(!base)return'';const used=new Set(this.productDraft.variants.map(v=>(v.variantSku||'').trim().toLowerCase()));let n=this.productDraft.variants.length+1;while(used.has(`${base}-${n}`.toLowerCase()))n++;return`${base}-${n}`}
 private emptyProduct():Product{return{sku:'',name:'',brand:'',category:'',description:'',priceMinor:0,costMinor:0,stock:0,lowStockThreshold:5,discountPercent:0,status:'PUBLISHED',taxClass:'STANDARD',shippingClass:'STANDARD',variants:[]}}
}

bootstrapApplication(App,{providers:[provideHttpClient(withInterceptors([authInterceptor]))]}).catch(console.error);
