# Technical Workflow and Architecture

## Scope and evidence

This document describes the current frontend source in `blog-cms-UI`. It is source-derived, not a live-system contract test. API paths, headers, payload fields, state behavior, and fallback rules below are read from the client. Backend schema constraints, database engines, queue/worker topology, external vendor integrations, deployment topology, runtime status codes, and actual service responses are not included in this frontend repository and are marked **not evidenced**. No WebSocket or SSE client was found in the application code.

## 1. High-level system architecture

### Request pathway

1. The browser requests an App Router route. `app/layout.js` installs the global `AuthProvider` and snackbar host; route groups distinguish public auth pages from protected application pages.
2. `/` chooses `/login` or `/choose-cms` based on `useAuth()`. The protected route-group layout waits for authentication and redirects unauthenticated users to `/login`. The blog dashboard layout also requires a selected CMS workspace and redirects to `/choose-cms` otherwise.
3. Client pages and feature components use React state, contexts, hooks, and localStorage. `AuthContext` owns the session view; `TableContext` supplies shared table defaults; `useBlog`, content hooks, and page-local state own feature data. The selected blog application key/ID is in browser localStorage.
4. Service modules call configured external APIs directly from the browser. There is no application API route or server-side BFF in the scanned route tree. `proxy.js` currently returns `NextResponse.next()` and does not perform authentication or proxying.
5. `lib/authAxios.js` sends cookie credentials and a bearer access token when readable. Auth and CMS API clients attempt token refresh after applicable `401`/`403` responses; the auth client additionally recognizes token-expiry messages. Retries happen once per request. CMS environment and app key choose the CMS service base URL.
6. The auth service, Blog CMS service, location service, and upload service are external systems. The frontend does not define their internal microservice boundaries, persistence layer, event bus, queues, workers, or database.
7. API responses are normalized into client models and rendered. Errors are generally converted to a user message, snackbar, empty-state result, or null. There is no client-side WebSocket/SSE lifecycle visible in the source.

<details><summary>Click to view Mermaid source code</summary>

```mermaid
flowchart TD
  Browser["Browser and Next.js App Router"] --> RootLayout["Root layout: AuthProvider and snackbar"]
  RootLayout --> PublicRoutes["Public auth routes"]
  RootLayout --> ProtectedGate["Protected layout: authentication check"]
  ProtectedGate --> WorkspaceGate["Blog layout: selected CMS workspace check"]
  WorkspaceGate --> Pages["Feature pages and reusable components"]
  Pages --> State["React state, AuthContext, TableContext, hooks, localStorage"]
  State --> Services["Service modules"]
  Services --> AuthAPI["Central auth API"]
  Services --> CMSAPI["Blog CMS API"]
  Services --> LocationAPI["Location API"]
  Services --> UploadAPI["Upload API"]
  AuthAPI --> AuthData["Auth service persistence: implementation not in repository"]
  CMSAPI --> CMSData["CMS persistence: implementation not in repository"]
  LocationAPI --> LocationData["Location persistence: implementation not in repository"]
  UploadAPI --> MediaData["Media storage: implementation not in repository"]
  CMSAPI -. "Queue or worker not evidenced" .-> Queue["Unknown asynchronous processing"]
  AuthAPI -. "External provider details not evidenced" .-> External["Unknown external systems"]
  Services -->|"Normalized response or handled error"| State
  State -->|"Render, feedback, navigation"| Pages
```

</details>

### Runtime configuration and shared bindings

- `NEXT_PUBLIC_ENV` selects development, test, or production service URL maps. The CMS config also supports app-specific overrides for Pubmanu, Scholar Hangout, and Swastyarekha.
- `lib/blogAppContext.js` stores the selected app key, app ID, and selection flag in localStorage. Defaults are source-defined and can be overridden by environment variables.
- The shared Axios client is configured from generic API environment variables. CMS-specific request URLs use `getCmsBaseUrl()` directly; location and upload use their dedicated URLs.
- Auth cookies are read client-side under names such as `blog_cms_token`, `accessToken`, and refresh-token variants. Authenticated calls include `Authorization: Bearer <token>` when a readable access token is available; the auth client also sets `withCredentials: true`.
- `proxy.js` is a pass-through. Route protection in this source is a client-side redirect and does not by itself prove backend authorization.

## 2. Global module route and technical binding matrix

In the route column, route-group names such as `(protected)` and `(public)` are omitted because they do not appear in the URL.

| Module | Primary route(s) | Core component files | API endpoints | State stores/hooks |
|---|---|---|---|---|
| Root redirect and CMS selection | `/`, `/choose-cms` | `app/page.js`, `app/(protected)/choose-cms/page.js` | No feature API on selection; selected app saved locally | `useAuth`, `blogAppContext` localStorage |
| Login and session | `/login` | `app/(public)/login/page.js`, `context/AuthContext.js`, `hooks/useAuth.js` | `POST /auth/login` fallback `POST /login`; `GET /users/{id}/profiles`; refresh/logout endpoints | `AuthContext`, auth cookies |
| Registration | `/signup` | `app/(public)/signup/page.js`, `services/auth.service.js` | `POST /auth/register`, fallback `/register` | Page-local form state |
| Forgot password | `/forgot-password` | `app/(public)/forgot-password/page.js` | `POST /auth/forgot-password`, fallback `/forgot-password` | Page-local state |
| OTP verification | `/verify-otp` | `app/(public)/verify-otp/page.js` | `POST /auth/verify-otp`, fallback `/verify-otp`; may be unavailable | Page-local state |
| Password reset | `/reset-password` | `app/(public)/reset-password/page.js` | `POST /auth/reset-password`, fallback `/reset-password` | Page-local state and reset token from flow |
| Dashboard/blog listing | `/blog/dashboard`, `/blog/blogs` | `app/(protected)/blog/dashboard/page.js`, `app/(protected)/blog/blogs/page.js`, `components/blogs-table/BlogsTable.js` | `GET /getBlog/{appId}` or `/getBlogByStatus/{appId}/{status}`, `GET /getBlogById/{id}`, `PUT /putBlog/{id}`, `DELETE /deleteBlog/{id}` | `useBlog`, component state, `TableContext`, selected workspace |
| Create/edit blog | `/blog/blogs/create`, `/blog/blogs/{id}/edit`, legacy `/blog/create-blog` | `components/create-blog/create-blog.js`, `CreateBlogStepOne.js`, `CreateBlogStepTwo.js`, `ApiDropdownField.js` | `POST /postBlog`, `PUT /putBlog/{id}`, GET by ID, dropdown/lookups, location GET/POST, `POST /api/upload` | Form/dropdown component state, `useBlogApp`, rich editor hooks |
| Activity log | `/blog/activity-log` | `app/(protected)/blog/activity-log/page.js`, `components/universal-table/UniversalTable.js` | `GET /activity-logs?company_id=…&app_key=…` | Page-local state, table state |
| Activity-log create/edit paths | `/blog/activity-log/create`, `/blog/activity-log/edit/{id}` | Route pages and `app/(protected)/blog/activity-log/components/index.js` | Source feature name says “Post”; exact backend binding not evidenced in inspected service scan | Route-local component state |
| About Us | `/blog/about-us` | `app/(protected)/blog/about-us/page.js`, `hooks/about-us/use-about-us.js` | GET/POST/PUT About Us, mission/vision, values; `POST /api/upload` | Hook state, localStorage resource IDs, rich editor |
| Contact Us | `/blog/contact-us` | `app/(protected)/blog/contact-us/page.js`, `hooks/contact-us/use-contact-us.js` | GET/POST/PUT Contact Us | Page state, hook state, localStorage record ID |
| Privacy Policy | `/blog/privacy-policy` | `app/(protected)/blog/privacy-policy/page.js`, `hooks/privacy-policy/use-privacy-policy.js` | GET/POST/PUT Privacy Policy | Page state, hook state, localStorage resource ID, rich editor |
| Terms & Conditions | `/blog/term-and-condition` | `app/(protected)/blog/term-and-condition/page.js`, `hooks/term-and-condition/use-term-and-condition.js` | GET/POST/PUT Terms & Conditions | Page state, hook state, localStorage resource ID, rich editor |
| User and role assignment | `/blog/user-and-role` | `app/(protected)/blog/user-and-role/page.js`, `components/AddUserForm/AddUserForm.js`, user modals | Users, company users, app assignment, role list, profile, upload endpoints | Page-local user/role/form state; `AuthContext` |
| User profile/password | Navbar overlay, no distinct route | `components/layout/Navbar.js`, user panels and password modal | `GET/PUT /users/{id}/profiles`, `PUT /change-password`, `POST /auth/logout` fallback `/logout` | `AuthContext`, modal-local state |
| Permission primitives | No standalone route found | `components/Can.js`, `hooks/useRole.js`, `hooks/useRoles.js`, `hooks/usePermissions.js` | Role/permission services exist; screen binding not found | User permissions from auth context/JWT; hooks |
| Shared editor/table/layout | Embedded in feature routes | `components/pdp-rich-editor-2/`, `components/pdp-table/`, `components/universal-table/`, `components/layout/` | Editor image upload delegates to upload service | Editor hooks, TableContext, table component state |

## 3. Module-by-module technical breakdown

### 3.1 Route entry, authentication and workspace selection

**Pathway.** `app/page.js` uses `useAuth()` and redirects to `/choose-cms` if authenticated or `/login` otherwise. Public forms call `services/auth.service.js`. `AuthContext` stores normalized user/session state and persists session information through `lib/authTokens.js`. `app/(protected)/layout.js` waits for the auth loading state, then routes unauthenticated users to `/login`. Within the blog route layout, `DashboardLayout` redirects to `/choose-cms` when no app is selected. Selecting a CMS calls `setCurrentBlogAppKey()` and routes to `/blog/dashboard`.

**HTTP contracts visible in source.** Auth calls use the environment-specific centralized auth base URL. Login is `POST /auth/login` with `{ email, password }`, falling back to `/login` only for `404`/`405`. Registration is `POST /auth/register` with normalized identity/contact/address fields and conditional fallback to `/register` for a specific server error message. Forgot password and OTP use `{ email }` and `{ email, otp }`. Reset password uses `{ token, newPassword }`. Refresh sends a refresh token; logout sends `{ refreshToken }` when readable. Profile reads/writes use `/users/{id}/profiles`; password change is `PUT /change-password` with `{ current_password, new_password }`.

**Headers and errors.** `authAxios` uses credentials and adds a bearer token from cookies. A `401`, `403`, or recognized token-expiry message triggers one refresh attempt; refresh tries configured and legacy endpoints. For most auth forms errors become `{ error, message }`; login throws a message, defaulting to “Invalid credentials.” A logout API failure still completes local logout. Exact backend response schemas are flexible in the client, which searches nested `data`, token, and user variants.

**Events and segregation.** No WebSocket/SSE. Responsibilities: route guards and redirects; auth form validation/UI; token normalization/refresh; workspace persistence; profile and password overlays.

<details><summary>Click to view Mermaid source code</summary>

```mermaid
flowchart TD
  Start["Open application"] --> Session["AuthContext reads session cookies"]
  Session --> Authenticated{"Authenticated?"}
  Authenticated -->|"No"| Login["Login form"]
  Login --> AuthAPI["POST auth login endpoint"]
  AuthAPI -->|"Success"| Store["Normalize user and preserve auth cookies"]
  AuthAPI -->|"Failure"| LoginError["Show login error"]
  Store --> Choose["Choose CMS workspace"]
  Authenticated -->|"Yes"| Choose
  Choose --> Persist["Store selected app key and ID"]
  Persist --> Dashboard["Open protected blog dashboard"]
  Dashboard --> Gate{"Session and workspace valid?"}
  Gate -->|"No session"| Login
  Gate -->|"No workspace"| Choose
  Gate -->|"Yes"| App["Render feature page"]
```

</details>

### 3.2 Blog listing and lifecycle actions

**Pathway.** Dashboard and Blogs routes render `BlogsTable`. It loads through `useBlog()` → `fetchBlogs()` and maps flexible server fields into display rows. The selected workspace determines `app_id` in the listing path. Status filter selects `all`, `published`, `scheduled`, `draft`, `created`, `unpublished`, or `deleted`. Row actions are conditional on status; handlers update `blog_status` using `PUT /putBlog/{id}`, refetch, and display a snackbar. Blog detail/edit may fetch `GET /getBlogById/{id}`. Deletion is represented as a status transition in the table action configuration; the service also exposes `DELETE /deleteBlog/{id}`, but UI action behavior should be followed from its current handler rather than assuming both are used interchangeably.

**Contracts.** Listing: `GET /getBlog/{appId}` for all or `GET /getBlogByStatus/{appId}/{encodedStatus}`; query `{ page, limit, _ts }`, headers `Cache-Control: no-cache`, `Pragma: no-cache`. The client recognizes arrays in `data`, `data.data`, `blogs`, `result`, or a direct array; pagination uses `page`, `limit`, `total`, `totalPages` with defaults. Update body for status actions includes at least `blog_status` and active `status`; schedule actions may include `scheduled_at`. Exact response DTO is not fixed; success false is raised as an error.

**Errors/events/segregation.** `404` for get-by-ID becomes `null`; list errors become an empty data result with `success:false` and error text; mutation errors become thrown messages and snackbars. No realtime events; UI refetches after mutations. Listing separates row normalization, status filtering, action eligibility, details/schedule modals, and table rendering.

<details><summary>Click to view Mermaid source code</summary>

```mermaid
sequenceDiagram
  participant U as User
  participant P as BlogsTable page component
  participant H as useBlog hook
  participant S as Blog service
  participant A as CMS API
  U->>P: Open blogs or dashboard
  P->>H: Load selected status and page
  H->>S: fetchBlogs(appId, status, page, limit)
  S->>A: GET list endpoint with no-cache headers
  A-->>S: Blog collection and optional pagination fields
  S-->>H: Normalized collection or error result
  H-->>P: Rows and loading state
  P-->>U: Table, filters, status badges, row actions
  U->>P: Choose lifecycle action
  P->>S: PUT blog status payload
  S->>A: PUT /putBlog/{id}
  A-->>S: Mutation result
  S-->>P: Success or error
  P->>H: Refetch current listing after success
```

</details>

### 3.3 Blog create, edit, schedule and editor

**Pathway.** Route pages mount `CreateBlog` with optional `blogId`. Step one (`CreateBlogStepOne`) captures title, slug, subtitle, cover, group/category/subcategory, country/state/district/city. Step two (`CreateBlogStepTwo`) hosts `RichEditor`. `create-blog.js` owns form and dropdown state, selected app ID, dirty navigation guard, upload callbacks, schedule modal, payload construction, and save routing. Edit loads `getBlogById`, resolves saved lookup IDs/labels and dependent location lists, converts HTML to editor document, and restores status/timestamps.

**API contracts.** Create: `POST /postBlog`; edit: `PUT /putBlog/{id}`; read: `GET /getBlogById/{id}` with no-cache headers and timestamp query. Payload includes `app_id`, `user_id:null`, `cluster_id`, `category_id`, `sub_category_id`, `blog_title`, HTML `description`, `time_to_read`, `blog_status`, `carousel_status`, `view_count`, `img_1`, `img_2`, `obj_1` through `obj_5`, and `status`; `scheduled_at` is included for scheduled status and `published_at` when present. New records include normalized `slug`, author, and created-by fields; edits preserve original author/creator and supply updated-by. Slug edits may invoke a separate `PUT /putBlog/{id}` body `{ slug }`. No response schema beyond flexible saved slug/id extraction is guaranteed.

Dropdowns use `GET /getBlogDropdownOptions?field=…&app_id=…` and parent IDs when supported. Groups/categories/subcategories have lookup endpoint fallbacks and optional ID scans; location choices use `GET` against configured country/state/district/city URLs with parent query candidates. New location/group/category items use POST to corresponding service endpoints. Image uploads use multipart `POST {uploadBase}/api/upload`, fields `file`, `app_id`, `user_id`, `created_by`, `last_modified_by`, and header `X-Upload-Domain`; response URL is selected from canonical/friendly/url alternatives.

**Failure handling.** Missing title blocks submission with a snackbar. Read-by-ID `404` becomes null. Dropdown errors show a snackbar; upload failures are surfaced and submission is not silently treated as success. Service errors prefer backend `message`, then network/error text. Dirty navigation triggers an unsaved-changes modal; the browser beforeunload hook also warns. Schedule timestamps are serialized with timezone helpers; persistence and worker execution are backend concerns not proven here.

**Events and segregation.** No realtime client. Step-one metadata and lookup selection; step-two document editing and conversion; upload; draft/publish/schedule mutation; guarded navigation; status/time formatting are separate responsibilities. `pdp-rich-editor-2` has its own command, history, selection, table, equation, toolbar, and modal modules.

<details><summary>Click to view Mermaid source code</summary>

```mermaid
flowchart TD
  Route["Create or edit blog route"] --> Load{"Editing existing blog?"}
  Load -->|"Yes"| GetBlog["GET blog and restore metadata and content"]
  Load -->|"No"| Form["Initialize empty form"]
  GetBlog --> Step1["Step 1: title, slug, cover, classifications"]
  Form --> Step1
  Step1 --> Lookups["Load dependent lookups and locations"]
  Step1 --> Next["Continue to content editor"]
  Next --> Editor["Step 2: edit rich content and upload inline media"]
  Editor --> Decision{"Save as draft, publish, or schedule?"}
  Decision -->|"Draft"| Draft["Set blog_status to draft"]
  Decision -->|"Publish"| Publish["Set blog_status to published"]
  Decision -->|"Schedule"| Scheduled["Set status and scheduled_at"]
  Draft --> Save["POST new blog or PUT existing blog"]
  Publish --> Save
  Scheduled --> Save
  Save --> Result{"Request successful?"}
  Result -->|"No"| Error["Show error and preserve form state"]
  Result -->|"Yes"| Feedback["Show confirmation and optionally return to blogs"]
```

</details>

### 3.4 Activity log

`/blog/activity-log` calls `getActivityLogs()` on mount and maps flexible timestamp, actor, email, action, and resource keys into `UniversalTable`. Request: `GET /activity-logs` with query `company_id`, `app_key`, and optional parameters; auth client adds credentials/token. Columns are serial, date/time, user, email, action, and section; table supplies search, filters, pagination, and export. A `404`/`405` is intentionally returned as an empty list with `unavailable:true`; other API/network failures also result in an empty display from page-level catch, so empty does not prove there are no events. No polling or socket subscription is present.

<details><summary>Click to view Mermaid source code</summary>

```mermaid
sequenceDiagram
  participant U as User
  participant P as Activity log page
  participant S as User service
  participant A as Auth API
  U->>P: Open activity log
  P->>S: getActivityLogs()
  S->>A: GET /activity-logs with app and company context
  A-->>S: Event array or error
  S-->>P: Normalized list, unavailable marker, or error result
  P-->>U: Searchable, filterable, paged table or empty state
```

</details>

### 3.5 About Us, Contact Us, Privacy Policy, Terms

These modules write public-facing site content through CMS APIs. The content is edited in the CMS; public rendering belongs to a separate consumer and is not shown by these routes.

| Module | Read | Create | Update | Body shape visible in source |
|---|---|---|---|---|
| About Us main | `GET /getAboutUs/{appId}` | `POST /postAboutUs` | `PUT /putAboutUs/{id}` | `heading`, `sub_heading`, HTML `description`, `img`, `app_id`, `status`, creator and legacy `obj_*` fields on create |
| Mission and Vision | `GET /getAboutUsMissionAndVision/{appId}` | `POST /postAboutUsMissionAndVision` | `PUT /putAboutUsMissionAndVision/{id}` | `heading_1`, `description_1`, `img_1`, `heading_2`, `description_2`, `img_2`, plus create metadata |
| Our Values | `GET /getAboutUsOurValues/{appId}` | `POST /postAboutUsOurValues` | `PUT /putAboutUsOurValues/{id}` | `heading`, `sub_heading`, and four numbered title/description/icon fields, plus create metadata |
| Contact Us | `GET /getContactUsById/{id}` | `POST /postContactUs/{appId}` | `PUT /putContactUs/{id}` | `heading`, `description`, `phone_no`, `email`, `address`, `map_url`, `logo_url`, status and create metadata |
| Privacy Policy | `GET /getPrivacyPolicyById/{id}` | `POST /postPrivacyPolicy` | `PUT /putPrivacyPolicy/{id}` | `title`, HTML `description`; create adds app/user/status/legacy fields |
| Terms & Conditions | `GET /getTermAndConditionById/{id}` | `POST /postTermAndCondition` | `PUT /putTermAndCondition/{id}` | `title`, HTML `description`; create adds app/user/status/legacy fields |

The content hooks translate HTML to/from the rich editor document model, track loading/error/record IDs, and persist discovered resource IDs in localStorage. About Us loads three entities concurrently and saves them concurrently. Contact Us tries the remembered ID and configured resource ID. Privacy/Terms use their local remembered IDs or configured defaults. GET requests add `Cache-Control: no-cache`, `Pragma: no-cache`, and `_ts`; `404` resolves to null so the page may show an empty form. Save errors prefer server messages and trigger error snackbars; successful pages show confirmations. Upload uses the shared multipart contract described above. “Clear All” resets the client form state; it is not itself a server delete request. No live preview, queue, worker, or realtime update is evidenced.

<details><summary>Click to view Mermaid source code</summary>

```mermaid
flowchart TD
  Open["Open content page"] --> Load["Read saved resource ID or configured default"]
  Load --> Get["GET CMS content record"]
  Get --> Map["Map response fields and HTML into form/editor"]
  Map --> Edit["Edit text, rich content, tabs, or images"]
  Edit --> Upload{"Did operator choose a file?"}
  Upload -->|"Yes"| Media["Multipart upload and store returned URL"]
  Upload -->|"No"| SaveChoice["Choose Save or Clear All"]
  Media --> SaveChoice
  SaveChoice -->|"Clear All"| Reset["Reset local form fields"]
  SaveChoice -->|"Save"| Existing{"Known record ID?"}
  Existing -->|"Yes"| Put["PUT existing record"]
  Existing -->|"No"| Post["POST new record"]
  Put --> Feedback["Show success or error feedback"]
  Post --> Feedback
```

</details>

### 3.6 User and role assignment

**Pathway.** `/blog/user-and-role` loads app-assigned users (`GET /users/profiles`), company users (`GET /user-companies?company_id=…&is_active=1`), and app roles (`GET /roles` with scope/company context). It merges app users with unassigned company members, then renders a `UniversalTable`. Dialogs/forms create users, edit user fields, view details, assign a role, and confirm removal. New-user creation is a two-step operation: register with auth, then assign to app. Existing company users can be assigned. User profile images use shared upload service.

**Contracts.** `POST /apps/assign-user` body `{ user_id, company_id, app_id, role_id, created_by }`; `PUT`/`POST` profile mutations and role operations are defined in user service. Removal uses `DELETE /apps/remove-user` with body `{ user_id, company_id, app_id }`. The UI also calls profile lookup and roles list. Auth client provides bearer credentials, refresh behavior, and response messages. Errors generally return `{ error:true, message }`; a missing user API result shows an error snackbar. Detailed profile and registration payload fields are documented in the relevant service code; backend validation is not known. Role service has CRUD and role-permission binding endpoints, but there is no separate role editor route or permission-management screen found in the current UI.

**Events and segregation.** No realtime events. User list assembly; user form and upload; app assignment/role selection; profile details/edit; confirmation/removal; permission UI primitives are separate concerns.

<details><summary>Click to view Mermaid source code</summary>

```mermaid
flowchart TD
  Page["Open User and Role page"] --> Parallel["Load app users, company users, and roles"]
  Parallel --> Merge["Match user IDs and identify unassigned members"]
  Merge --> Table["Render user table with role badges and actions"]
  Table --> Action{"Choose action"}
  Action -->|"Add user"| Register["Register account"]
  Register --> Assign["Assign new user to app with role"]
  Action -->|"Assign role"| ExistingAssign["Assign company user and selected role"]
  Action -->|"Edit"| Update["Update user profile or app role"]
  Action -->|"Details"| Details["Show user details panel"]
  Action -->|"Remove"| Confirm["Confirm removal"]
  Confirm --> Remove["Remove user from this app"]
  Assign --> Refresh["Reload user table"]
  ExistingAssign --> Refresh
  Update --> Refresh
  Remove --> Refresh
  Details --> Table
  Refresh --> Table
```

</details>

### 3.7 Tables, rich editor, permissions and supporting services

- `UniversalTable`, `PdpTable`, and `ui-kit` table modules provide local sorting/filtering/pagination, column controls, export, and responsive rendering. Table state is component/context state, not a server database.
- Rich editor features are implemented in `components/pdp-rich-editor-2/`: document conversion, commands, history, selection DOM, math, tables, toolbar, popups, and image uploads. Save-time serialization depends on the consuming module.
- `components/Can.js` and `useRole.js` resolve permissions from current user role/permissions and support UI gating. These checks are client-side affordances; backend authorization must be enforced by service owners and is not established here.
- `services/role.service.js` and `permission.service.js` expose list/read/create/update/delete and role-permission operations. They are not currently linked to a standalone navigation route in the inspected source. API paths are under `/roles`, `/permissions`, and associated role-permission routes; inspect those services for exact mutation payloads before backend integration.
- There is no frontend queue client, event bus, WebSocket, or SSE implementation found. Any scheduled publishing execution, audit log generation, media processing, and persistence are responsibilities of external services unless separately demonstrated.

<details><summary>Click to view Mermaid source code</summary>

```mermaid
flowchart TD
  Feature["Feature page"] --> TableOrEditor["Shared table or rich editor"]
  TableOrEditor --> LocalState["Component or context state"]
  LocalState --> Permission["Optional client permission gate"]
  Permission --> Service["Domain service module"]
  Service --> API["Configured API client and endpoint"]
  API --> Response["Normalized data or error result"]
  Response --> LocalState
  Service -. "No real-time subscription found" .-> Realtime["WebSocket or SSE channel"]
  Service -. "No queue implementation found" .-> Queue["Queue or worker"]
```

</details>

## 4. End-to-end operational lifecycle

1. **Provision configuration:** install dependencies, configure `.env.local` from `.env.example`, select environment and service URLs, and configure CMS app IDs/keys. Source documents Node `>=20.9` and npm `>=10`.
2. **Authenticate:** user signs in through centralized auth. Auth response is normalized into user/session context and cookies. Token refresh is attempted on authentication failures where configured.
3. **Select workspace:** choose Pubmanu, Scholar Hangout, or Swastyarekha; key and ID are saved in localStorage and select the CMS API map.
4. **Load work areas:** dashboards/lists fetch blogs, activity logs, roles/users, or CMS page content. Client normalizers adapt supported response shapes. Empty results may also represent endpoint errors/unavailability; check loading/error feedback.
5. **Create or maintain content:** operator selects dependent classification and location options, optionally creates allowed options, writes article/blog content, uploads files, then saves draft, publishes, or schedules. Client calls external CMS/upload APIs.
6. **Maintain account/access:** administrators assign users to the app and roles, edit profile data, or change passwords. Permission gates help tailor the interface; server authorization remains authoritative.
7. **Report and review:** operators review dashboard/list status and activity log when available. Activity display is a read request, with no realtime refresh evidenced.
8. **External processing and storage:** service-side persistence, scheduled-job execution, queues, media storage internals, backups, and public-site delivery are outside this source tree. Confirm these operational controls with backend/service owners.
9. **Sign out:** profile menu calls auth logout, clears selected workspace and local auth context, then navigates to login even if API logout fails.

<details><summary>Click to view Mermaid source code</summary>

```mermaid
flowchart TD
  Setup["Configure environment and service URLs"] --> Login["Sign in or create account"]
  Login --> Session["Establish auth context and cookies"]
  Session --> Workspace["Select CMS workspace"]
  Workspace --> Load["Load dashboard, users, logs, or page content"]
  Load --> Work{"Operator task"}
  Work -->|"Manage blogs"| Blog["Create, edit, classify, upload, draft, publish, or schedule"]
  Work -->|"Manage site pages"| Pages["Edit About, Contact, Privacy, or Terms"]
  Work -->|"Manage access"| Users["Create users and assign roles"]
  Work -->|"Review"| Report["Inspect status tables and available activity log"]
  Blog --> Services["Send requests to external CMS and upload services"]
  Pages --> Services
  Users --> Services
  Report --> Services
  Services --> Backend["Backend storage and job execution outside this frontend repository"]
  Backend --> Load
  Load --> Logout["Sign out and clear local workspace selection"]
```

</details>

## Source landmarks

- Routing/layout: `app/`, `proxy.js`
- Auth/session: `context/AuthContext.js`, `hooks/useAuth.js`, `services/auth.service.js`, `lib/authAxios.js`, `lib/authTokens.js`
- Workspace context: `lib/blogAppContext.js`, `hooks/useBlogApp.js`
- Blog CRUD: `services/blog.service.js`, `services/cms/blog.js`, `components/blogs-table/`, `components/create-blog/`
- Content pages: `services/cms/content.js`, `hooks/{about-us,contact-us,privacy-policy,term-and-condition}/`
- User/roles: `services/user.service.js`, `services/role.service.js`, `services/permission.service.js`, `app/(protected)/blog/user-and-role/`
- Shared UI: `components/pdp-rich-editor-2/`, `components/universal-table/`, `components/pdp-table/`, `context/TableContext.js`
