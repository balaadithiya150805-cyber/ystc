
# YSTC

## Saving reports to Google Drive

The Attendance and Students & Fees reports are sent through the `save-google-drive` Supabase Edge Function. Configure the Apps Script shared secret as a Supabase Function secret; do not expose it through a `VITE_` variable or browser code:

```sh
supabase secrets set GOOGLE_DRIVE_SECRET=your-shared-secret
supabase functions deploy save-google-drive
```

The signed-in app user must also have a valid Supabase session for the function call.
