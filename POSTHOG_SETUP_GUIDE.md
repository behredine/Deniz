# Connecting Your Free PostHog Analytics Dashboard

Deniz is equipped with a complete, privacy-respecting telemetry system that tracks:
- **Unique App Installs & First Launches** (`app_installed`, `app_opened`)
- **Active Feature Usage & Retention** (`reader`, `ai_tutor`, `notebook`, `quiz`, `audio`, `library`)
- **Document Formats Studied** (`pdf`, `epub`, `docx`, `txt` counts — zero content/titles tracked)
- **Error & Crash Diagnostics** (`app_error` with sanitized error messages)
- **Website Download Clicks** (`download_button_clicked`)

---

## 🚀 2-Minute Quick Setup

### Step 1: Create a Free PostHog Account
1. Go to [https://us.posthog.com/signup](https://us.posthog.com/signup) (or [https://eu.posthog.com/signup](https://eu.posthog.com/signup)).
2. PostHog offers **1,000,000 free events every month** with no credit card required.
3. Create a project named **Deniz**.

### Step 2: Copy Your Project API Key
1. In PostHog, go to **Settings → Project Settings**.
2. Copy your **Project API Key** (it starts with `phc_...`).

### Step 3: Connect It to the App & Website
Add your key to the `.env` file in the app and website folders:

**In `c:\Users\Behrudin\Desktop\Deniz\app\.env`:**
```env
VITE_POSTHOG_API_KEY=phc_your_actual_key_here
VITE_POSTHOG_HOST=https://us.i.posthog.com
```

**In `C:\Users\Behrudin\Documents\antigravity\delightful-franklin\.env`:**
```env
VITE_POSTHOG_API_KEY=phc_your_actual_key_here
VITE_POSTHOG_HOST=https://us.i.posthog.com
```

---

## 📊 Prebuilt PostHog Dashboards You Can Create in 1 Click
Once events start flowing, you can view:
1. **Active Users (DAU / MAU)**: Unique `distinct_id` count over time.
2. **Feature Popularity Bar Chart**: Breakdown of `feature_used` grouped by `feature` (`reader`, `ai_tutor`, `notebook`, `quiz`).
3. **Document Breakdown Pie Chart**: Breakdown of `document_imported` grouped by `format` (`pdf` vs `epub` vs `docx`).
4. **Funnel Analysis**: `app_installed` → `document_imported` → `notebook_exported`.
5. **Crash Diagnostic Feed**: Live feed of `app_error` events showing what issues users encounter.

---

## 🛡️ User Privacy & Ethical Compliance
- **Zero Personal Data**: Deniz never transmits document titles, file contents, study notes, or API keys.
- **Anonymous Distinct IDs**: Every device generates a random UUID (`deniz_anon_...`).
- **Opt-Out Control**: Users can toggle off telemetry at any time in **Settings → Privacy → Share Anonymous Usage Analytics**.
