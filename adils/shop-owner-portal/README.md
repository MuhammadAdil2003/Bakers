# BakeCraft Shop Owner Portal

Standalone React/Vite app for shop owner registration, application status, sign-in, and owner-scoped shop management.

## Run locally

1. Start the backend from `backend/` with `npm run dev`.
2. From this folder, install dependencies with `npm install`.
3. Run `npm run dev`; the portal is served at `http://localhost:5174`.
4. To point it at another backend, set `VITE_API_URL` to the backend origin before starting Vite.

The registration endpoint is `/api/v1/shop-owner/register`. New owner accounts are always created as pending. After approval, owners can manage only their own products and order items, view date-filtered sales and best-seller reports, read and reply to their product reviews, edit their shop profile, and change their password. Every owner operation is scoped to the authenticated shop. OTP and email delivery are not enabled. Password recovery is unavailable until an email or SMS delivery channel is configured.

## Verify

- `npm run lint` type-checks the portal.
- `npm run build` creates the production build in `dist/`.
