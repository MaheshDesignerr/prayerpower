# Church Finance Management System – Setup & Deployment Guide

This project works **immediately in Demo Mode** (stored in your browser) and connects to **Google Sheets + Google Drive + Google Auth** when deployed.

---

## Step 1: Set Up Google Sheets & Apps Script Backend

1. Create a new Google Sheet (e.g., `Church Finance Database`).
2. Click **Extensions → Apps Script**.
3. Delete any default code and paste the entire contents of `apps-script/Code.gs`.
4. Click **Save** (`Ctrl+S`), then select `setupDatabase` from the function dropdown and click **Run**.
   - Grant the requested permissions (Google Sheets & Google Drive).
   - This automatically creates all tabs (`Income`, `Expenses`, `Transfers`, `Donors`, `Users`, `Settings`, `AuditLog`) and a `Church_Finance_Receipts` folder in Google Drive.
5. Open the **`Users`** tab in your Google Sheet and add the email addresses and roles (`Admin`, `Accountant`, or `Viewer`) of your pastor, treasurer, and committee members.
6. In Apps Script, click **Deploy → New deployment**:
   - Type: **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone** (security is enforced via Google Sign-In ID Token + `Users` sheet)
7. Copy the **Web app URL** (`https://script.google.com/macros/s/.../exec`).

---

## Step 2: Host Frontend on GitHub Pages

1. Push all root files (`index.html`, `styles.css`, `app.js`, `manifest.json`, `sw.js`, `icon.svg`) to a GitHub repository.
2. Go to **Repository Settings → Pages**.
3. Set Source to **Deploy from a branch** → `main` → `/ (root)` and click **Save**.
4. Your app will be live at `https://<your-username>.github.io/<repo-name>/`.

---

## Step 3: Set Up Google Sign-In (OAuth Client ID)

1. Go to [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services → Credentials**.
2. Create an **OAuth 2.0 Client ID** (Application type: **Web application**).
3. Under **Authorized JavaScript origins**, add your GitHub Pages URL:
   - `https://<your-username>.github.io`
4. Copy the **Client ID**.

---

## Step 4: Connect & Install on iPhone, Android, and Laptop

1. Open your GitHub Pages URL on your **iPhone (Safari)**, **Android (Chrome)**, or **Laptop**.
2. Go to **Settings & Sync**:
   - Paste your **Google Apps Script Web App URL**
   - Paste your **Google OAuth Client ID**
   - Click **Save & Connect**, then click **Sign in with Google**.
3. **Install as an App (Optional):**
   - **iPhone (Safari):** Tap **Share** → **Add to Home Screen**.
   - **Android (Chrome):** Tap **⋮** → **Install App**.
   - 
