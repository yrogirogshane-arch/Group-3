# EquipTrack: A Web-Based Equipment Borrowing and Return Monitoring System for the College of Technology, CTU Danao

## Setup
1. Create a free project at supabase.com.
2. SQL Editor: paste and run `supabase/schema.sql`.
3. Authentication > Providers > Email: turn OFF "Confirm email" while developing.
4. Copy `.env.example` to `.env` and fill in the Project URL and anon key (Project Settings > API).
5. `npm install` then `npm run dev`
6. Register an account, then run the `update profiles set role = 'admin' ...` line at the bottom of schema.sql (with your email).

tests