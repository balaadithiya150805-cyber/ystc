# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.

## Optional Google Sheets history mirror

Supabase remains the source of truth. Successful student, attendance, and fee changes made in the app are mirrored to one Google Sheets tab named `Records`. If the Sheets sync fails, the Supabase save remains successful and the user is notified.

### Configure Google and Supabase

1. In Google Cloud Console, create or select a project, enable the Google Sheets API, and create a service account with a JSON key.
2. Create a spreadsheet and share it with the service account's `client_email` as an Editor. Keep this JSON key private; never put it in `.env`, frontend code, or source control.
3. In Supabase Dashboard, open **Edge Functions → Secrets** and add:
   - `GOOGLE_SERVICE_ACCOUNT_JSON`: the full contents of the service account JSON file.
   - `GOOGLE_SHEETS_SPREADSHEET_ID`: the ID from the spreadsheet URL.
4. From the project folder, authenticate and deploy the Edge Function:
   ```powershell
   npx supabase login
   npx supabase link --project-ref your-project-ref
   npx supabase functions deploy sync-google-sheets
   ```
   JWT verification is enabled in `supabase/config.toml`.
5. In the app, an Admin opens **Admin Panel → Sync Existing History** once to copy the current students, attendance, and fees, including historical months. This replaces cell contents in the sheet's `Records` tab; use that tab only for this integration. The tab is created automatically if it does not exist.

After the initial copy, future successful app saves update the corresponding sheet row. Staff still need the appropriate Google sharing permission to open the spreadsheet directly. Changes made outside this app are not automatically mirrored.
