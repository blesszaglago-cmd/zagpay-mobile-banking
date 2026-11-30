# Working as a group

Use Node.js 24. Clone or download the latest source, open the folder containing `package.json`, then run `npm ci` and `npm run dev`.

Each group member can sign up immediately and use their own saved customer account. An admin account is configured separately. Public signups cannot create admins.

The shared Supabase project supplies account data to every computer. Frontend contributors need only the public configuration already in the repository. They do not need server keys or database administrator access.

Create a branch for edits. Run `npm run check` and `npm run build` before pushing a pull request. Describe the resulting behaviour and the checks you ran.

Do not commit passwords, payment PINs, server keys, private environment files or generated build output. Do not reset the shared database for a UI change.

For a phone on the same Wi-Fi, open the development computer's LAN address on port 3000. Keep the computer running and permit the local connection through its firewall. A hosted deployment can follow later.
