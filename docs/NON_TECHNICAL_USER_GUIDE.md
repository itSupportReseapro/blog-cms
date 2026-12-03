# Blog CMS User Guide

## Welcome

This guide is for people who prepare blog posts, maintain public website information, review activity, or manage who can use the CMS. The app is like a shared newsroom desk: the dashboard is the work queue, the blog editor is the writing desk, and the page editors are labeled folders for information visitors see on the public website.

The code establishes the available screens and actions. Your organization may set local approval rules, publishing permissions, or schedules outside the app; ask your team lead if you are unsure. Saving a change in this CMS sends it to a connected service. The code cannot guarantee when another public website will display it.

<details><summary>Click to view Mermaid source code</summary>

```mermaid
flowchart TD
  Login["Sign in"] --> Workspace["Choose the website workspace"]
  Workspace --> Home["Open the dashboard"]
  Home --> Blogs["Write, update, schedule, or publish a blog"]
  Home --> Pages["Maintain website information pages"]
  Home --> Team["Manage team access"]
  Home --> Review["Review blog statuses and activity"]
  Blogs --> Save["Save the change"]
  Pages --> Save
  Team --> Save
  Save --> Check["Check the confirmation and updated list"]
  Check --> Home
  Home --> SignOut["Sign out when finished"]
```

</details>

## 1. What the system does

The Blog CMS helps your team prepare and organize blog content for one of several website workspaces. Think of a blog post as a document moving through a filing cabinet: you can keep it as a draft, publish it, or set a future publishing time. Categories and location fields act like labels so people can find and organize the content later.

The CMS also has forms for your website’s About Us, Contact Us, Privacy Policy, and Terms & Conditions pages. A user with the right access can update those details. The User and Role area helps administrators give team members access to a workspace.

### Common content stages

- **Created:** A record exists but may not be ready to publish.
- **Draft:** Work is saved for later editing.
- **Scheduled:** A future date and time have been entered. The CMS screen records the schedule; actual automatic publishing depends on the connected service.
- **Published:** The post is marked as published in the CMS.
- **Unpublished:** The post has been taken out of the published state.
- **Deleted:** The table can show a deleted status. Confirm your organization’s recovery policy before treating a record as permanently removed.

These are application labels, not a substitute for your organization’s editorial approval policy. Always follow your team’s review requirements before publishing.

## 2. Quick navigation cheat sheet

After login, choose a workspace when asked. The main sidebar contains Dashboard, Activity Log, Blogs, About Us, Contact Us, Privacy Policy, and Term & Condition. The table includes a **Create Blog** action. Your profile picture in the top-right opens account options. **Switch CMS** changes the website workspace.

| Feature | How to get there | URL route |
|---|---|---|
| Sign in | Open the app and use the login screen | `/login` |
| Create an account | Login screen → Sign Up link | `/signup` |
| Request password help | Login screen → Forgot Password | `/forgot-password` |
| Verify a code | Follow the account verification link | `/verify-otp` |
| Reset password | Follow the reset link from your email | `/reset-password` |
| Choose a website workspace | After login, or top bar → Switch CMS | `/choose-cms` |
| Dashboard | Sidebar → Dashboard | `/blog/dashboard` |
| Activity Log | Sidebar → Activity Log | `/blog/activity-log` |
| Blogs list | Sidebar → Blogs | `/blog/blogs` |
| Create a blog | Sidebar → Blogs → Create Blog button | `/blog/blogs/create` |
| Edit a blog | Sidebar → Blogs → row actions → Edit | `/blog/blogs/{id}/edit` |
| About Us | Sidebar → About Us | `/blog/about-us` |
| Contact Us | Sidebar → Contact Us | `/blog/contact-us` |
| Privacy Policy | Sidebar → Privacy Policy | `/blog/privacy-policy` |
| Terms & Conditions | Sidebar → Term & Condition | `/blog/term-and-condition` |
| User and Role | Navigate to `/blog/user-and-role` when your account has access | `/blog/user-and-role` |
| Profile details | Top-right profile picture → Details | Overlay on current page |
| Edit profile | Top-right profile picture → Details → Edit | Overlay on current page |
| Change password | Top-right profile picture → Details → Reset Password | Overlay on current page |
| Legacy create blog page | Direct route; current sidebar uses the Blogs list flow | `/blog/create-blog` |
| Activity post create/edit routes | Available as routes; exact menu entry depends on current application configuration | `/blog/activity-log/create`, `/blog/activity-log/edit/{id}` |

## 3. Step-by-step walkthroughs

### 3.1 Sign in and choose a workspace

**Purpose:** Open the CMS for the website you need to manage.

1. Go to `/login`.
2. Enter your email and password.
3. Select **Login**.
4. If sign-in succeeds, choose the website workspace shown on screen, such as Pubmanu, Scholar Hangout, or Swastyarekha.
5. Select the workspace card’s **Open CMS** action.
6. The dashboard opens. The top bar includes **Switch CMS** if you need a different workspace.

If you cannot sign in, check the email and password and use the password-help option. If you still cannot enter, contact your administrator.

### 3.2 Create an account, recover access, and reset a password

**Create account:** On Login, choose **Sign Up**, fill in the requested personal/contact details and password, then submit. Some fields may be optional. The screen displays a message if the connected service rejects the request.

**Forgot password:** On Login, choose **Forgot Password**, enter the account email, and submit. Follow the instructions sent to your email. The application includes a verification-code screen and a reset-password screen; availability of these steps depends on your organization’s configured authentication service.

**Verify code:** Open `/verify-otp`, enter the requested email and code, and submit. If the code is rejected or expired, request another through the password-recovery flow.

**Reset password:** Open the reset link and enter the new password as prompted. Submit and return to Login. The exact password rules are provided by the service or shown on the screen.

### 3.3 Dashboard and blog list

**Purpose:** See blog records and take actions based on their status.

1. In the sidebar, choose **Dashboard** or **Blogs**. Both open the blog table.
2. Use the **Status** selector above the table to show all posts or one status such as published, scheduled, draft, created, unpublished, or deleted.
3. Use the search box to find a record. Table tools can include sorting, filters, pagination, and export.
4. Read the row’s blog title, author, created/updated dates, and status badge. The available columns can depend on table configuration.
5. Open a row’s action menu to see actions that apply to its current status. The menu may include Details, Edit, Publish, Unpublish, Draft, Schedule, Delete, or Rollback.
6. Choose an action and follow any confirmation or schedule dialog.
7. After a successful change, the table refreshes and a confirmation message may appear.

If the table is blank, check that you selected the correct website workspace and status. A blank table can also mean the connected service did not return data.

### 3.4 Create a blog

**Purpose:** Prepare a new post for review, later, or publication.

1. Choose **Blogs** in the sidebar.
2. Select **Create Blog** above the list.
3. On the first step, enter **Blog Title**. You can leave **Blog Slug** blank to form a web address from the title, or enter a custom one. When you leave the field, it is formatted for a URL.
4. Enter the subtitle if needed.
5. Select a cover image using **Blog Cover Image**. The screen states JPEG, SVG, and WEBP formats and a 2 MB maximum. Wait for the upload success message.
6. In **Content Classification**, choose a Group first, then Category, then Subcategory. Changing a parent selection clears dependent selections. Some option menus allow you to add an item.
7. In **Location Classification**, choose Country, then State, District, and City as needed. Search is available in these menus. Changing a parent clears lower-level selections.
8. Select **Next** to open the writing step.
9. Type or paste your content in the editor. Use the formatting toolbar for headings, emphasis, lists, links, images, tables, and other available formatting. Editor image uploads display a progress or result message.
10. Choose one of the following: **Save as draft** to continue later, **Schedule** to choose a future date and time, or **Publish** to mark it published now.
11. If you schedule it, review the date/time shown in the schedule dialog before saving.
12. After the success message, the app returns to the Blogs list when that action requests navigation.

If you leave with unsaved changes, the app asks whether to save a draft, leave without saving, or cancel. Your organization may require someone else to review a post before publication.

### 3.5 Edit, schedule, publish, unpublish, or delete a blog

1. Open **Blogs** and find the post. Use the status selector or search box.
2. Open its row action menu.
3. Choose **Edit** to change title, slug, classification, location, cover, schedule, or body. On the editor, use **Update** to save.
4. Choose **Publish** or **Unpublish** to change the status, if offered for that row. Check the resulting status badge and success message.
5. Choose **Schedule** to set a future date and time. Review the schedule displayed for the post. If the editor offers **Publish Immediately**, use it only when you intend to remove the schedule and publish now.
6. Choose **Delete** only according to your team’s retention policy. Confirm the action if a confirmation dialog appears, then check the updated row/list.
7. A deleted row may have a **Rollback** action. Ask an administrator before using rollback if your team has a specific recovery procedure.

The front end sends status changes to the connected service. The app source cannot confirm that a scheduled post will publish on time or that the public website has refreshed; check the public site or ask your system administrator when timing matters.

### 3.6 Activity Log

**Purpose:** Review available records of actions by users.

1. Choose **Activity Log** in the sidebar.
2. The table shows available serial number, date and time, user, email, action, and section information.
3. Use **Search activity logs** to find text. Use table filters, sorting, page controls, or export where available.
4. Select **Create Blog** in the table toolbar to start a post.

If the table is empty, the activity service may have no entries or may not be available for this environment. Contact your administrator before concluding that no activity occurred.

### 3.7 About Us

**Purpose:** Maintain the website’s introductory information and its mission, vision, and values sections.

1. Choose **About Us** in the sidebar.
2. Select a tab: **About Us**, **Mission and Vision**, or **Our Values**.
3. Enter the title and other text fields shown on that tab. Use the rich-text area for longer descriptions.
4. To add an image or icon, select its image field/attachment control and choose a file. Wait for the upload message.
5. Select **Save**. A success message appears if the save request succeeds.
6. **Clear All** resets the form shown on screen. It is not an undo button for a previous save; after clearing, do not save unless you intend to replace the stored content with blank fields.

The Our Values tab contains four numbered value items. Fill the items your organization wants to show.

### 3.8 Contact Us

**Purpose:** Maintain contact information shown on the public website.

1. Choose **Contact Us** in the sidebar.
2. Review and update Title, Description, Phone, Map URL, E-mail Address, and Address.
3. Select **Save** and wait for the form to finish saving.
4. A successful save reloads the saved contact record into the form.
5. Select **Clear All** to clear the current form fields. Saving after that may replace the connected record, so use it carefully.

### 3.9 Privacy Policy

**Purpose:** Maintain the website privacy notice.

1. Choose **Privacy Policy** in the sidebar.
2. Enter the policy **Title**.
3. Write or format the policy in the rich-text editor.
4. Select **Save** and wait for the success message.
5. Select **Clear All** only if you intend to clear the on-screen form. Do not save cleared fields unless you mean to replace the policy.

### 3.10 Terms & Conditions

**Purpose:** Maintain the terms that apply to visitors of the website.

1. Choose **Term & Condition** in the sidebar.
2. Enter the title and write the terms in the rich-text editor.
3. Select **Save** and wait for the success message.
4. Use **Clear All** carefully; it clears the form, and a subsequent save may replace the saved terms.

### 3.11 User and Role

**Purpose:** Give company users access to this website workspace and assign an available role.

1. Open `/blog/user-and-role`. If you cannot access it, ask an administrator to check your account permissions.
2. Review the users table. It shows a name, email, role badge, and last-active information when provided. Users who belong to the company but are not assigned to this CMS may appear as **Unassigned**.
3. To add a new person, choose the add-user button, complete the form, choose a role, and submit. The account must be registered and assigned to this workspace.
4. To assign an existing company user, open that row’s action menu, choose **Assign Role**, select the role, and confirm/save.
5. Choose **Details** to review a user. Choose **Edit** to change the fields provided by the form.
6. Choose **Remove** to remove a user from this app. Read the confirmation prompt before continuing.
7. Check the refreshed table for the new role or assignment.

Roles describe what a person can do. Your administrator decides which role fits each job. The current screen manages user assignments; separate role and permission setup screens are not exposed in the sidebar.

### 3.12 Profile, password, workspace switch, and sign out

1. Select your profile picture in the top-right corner.
2. Choose **Details** to view profile information, then **Edit** to update it. Save changes in the panel.
3. Choose **Reset Password** in the profile flow to open the password-change form. Enter your current password and new password as requested, then submit.
4. Choose **Switch CMS** in the top bar to select another website workspace.
5. Choose **Logout** in the profile details panel to sign out. The app returns to Login and clears the selected workspace for the next session.

## 4. A typical day

### Morning

- Sign in and confirm the right website workspace is selected.
- Review the Dashboard/Blogs list for scheduled and draft work.
- Check Activity Log if your organization uses it and the data is available.
- Confirm any planned posts with the editor or approver.

### Afternoon

- Create or update blog drafts, add classifications and locations, and upload approved images.
- Save work as drafts while it is still being reviewed.
- Update Contact Us or other website information only when you have approved copy.
- Assign users or roles only if this is part of your responsibilities.

### Evening

- Confirm important posts have the intended status and schedule.
- Reopen a record to make sure your changes are still shown.
- Check the public website when a publication is time-sensitive.
- Sign out, especially on a shared computer.

## 5. Common questions and troubleshooting

### I cannot sign in.

Check your email and password, then use **Forgot Password** if necessary. If the login screen reports a service or connection problem, contact your administrator.

### I do not see the website I need.

Choose **Switch CMS** and check the workspace cards. If it is missing, ask your administrator to confirm your access and the workspace configuration.

### The Blogs list is empty.

Check the selected workspace, status selector, and search text. Try returning the status to **All**. If it remains empty, the connected service may be unavailable or there may be no matching records.

### A category or location option is missing.

Choose its parent first (for example, Group before Category or Country before State). Try searching the dropdown if it supports search. If it is still missing, ask an administrator to update the available options.

### My cover image or editor image did not appear.

Wait for the upload confirmation. Check that the file type and size meet the screen’s stated limits. If the upload fails, choose the file again or contact support.

### I left the editor and lost changes.

The editor warns about unsaved changes when you navigate away. Choose **Save as draft** in the warning when you want to keep the work. If you reload or leave without saving, the unsaved form may be lost.

### Did the scheduled post publish automatically?

The editor lets you save a scheduled date and time, but automatic publication is handled by the connected service. Check the post’s status after the scheduled time and confirm on the public website. Contact your administrator if the status did not change.

### The page says saved, but I do not see the public-site change.

The CMS and public website may update at different times. Reopen the CMS entry to confirm it was saved, then reload the public page. If it remains wrong, send support the page name, title, and approximate save time.

### Activity Log has no entries.

The log service may not be available in the current environment. Ask an administrator whether activity tracking is enabled before assuming no actions were recorded.

### I cannot add, edit, or remove a user.

Your account may not have permission. Ask an administrator to check your role. If an error appears, share its text with support.

### What should I do before publishing?

Check the title, URL slug, classification, location, images, spelling, links, and publishing time. Follow your organization’s editorial approval process.

## Help

For access, missing options, or service errors, contact your CMS administrator or support team. Include the screen name, what you clicked, the time it happened, and the exact message shown. Do not include your password or verification code.
