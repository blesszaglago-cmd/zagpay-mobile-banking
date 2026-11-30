# Working as a group

Every member can clone the public repository or download its current ZIP. Run `npm ci` and `npm run dev` from the root. A ZIP is a snapshot. Download it again to receive changes, or use Git and `git pull`.

The `frontend/` directory contains the web application. The `backend/` directory contains the deployed API source, SQL migrations and tests. Start with the root README rather than opening a source file in the browser.

## Editing

1. Create a branch for a feature or fix.
2. Make the change in the relevant frontend or backend module.
3. Run `npm run check` and `npm run build`.
4. Push the branch and open a pull request. Include the behaviour you changed and the checks you ran.

Install packages with exact versions and commit the updated root lockfile. Do not commit `node_modules`, build output, private account credentials or local environment files.

## Shared data

Two computers using the checked-in public configuration connect to the same Zagpay database. Each member should use their own confirmed account. A sign-in session controls which customer's records they can see.

While email delivery is blocked, use privately supplied review access or have the project maintainer add a confirmed coursework user in Supabase Authentication. Create the payment PIN through the app. Do not use an actual bank password or payment PIN for test accounts.

Frontend work needs no database administrator access. Only maintainers should link the Supabase CLI, apply migrations or deploy the Edge Function. A frontend edit does not require redeploying SQL.

## Running on phones

Use an HTTPS deployment for camera and passkey testing. For basic layout and account testing on the same Wi-Fi, open the development computer's LAN address on port 3000. The computer must remain running and its firewall must permit that connection.

Never copy server keys into a phone browser or frontend environment variable. The public project URL and publishable key are sufficient for the client.
