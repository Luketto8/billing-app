# Next Ideas for app

# Combining QR + Telegram + Automation

## Scenario: hybrid workflow

- User scans a bill via phone camera.

- QR parsed → bill created as due next Month 15.

- User sends a Telegram message:

  - “Paid electricity”
  - n8n detects message, calls Supabase:
    - Finds active bill named “Electricity”
    - Marks it paid
    - Inserts an expense

- Dashboard updates automatically via subscription:

- Use Supabase’s realtime to update UI without reloading.

## Scenario: “Expense inbox”

- Bills or expenses created from Telegram go into an “inbox” state.

- User reviews them later via UI and confirms or edits.
