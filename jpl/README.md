# Cricket Auction

React and Firebase app for managing a cricket player auction.
test
## Run locally

```sh
npm install
npm run dev
```

## Public deployment

The GitHub Actions workflow builds this app and deploys it to GitHub Pages when
changes are pushed to `main` or `Production`. In the repository's **Settings >
Pages**, set **Build and deployment > Source** to **GitHub Actions**. The public
site will be available at <https://bhagate-akshay.github.io/jpl/>.

This deploys the frontend only. Firebase Authentication and Firestore must still
be configured for sign-in and live data to work.

## Firebase setup

Enable Email/Password sign-in in Firebase Authentication and create the
Firestore database for the project configured in `src/services/firebase.js`.

Deploy the Firestore rules:

```sh
firebase deploy --only firestore:rules --project cricket-auction-app-fbe99
```

Admin access uses the existing `users/{uid}` profile document. The UID must
match the Firebase Authentication UID, and the document must contain:

```json
{
  "active": true,
  "role": "super_admin"
}
```

The app allows public reads of player, team, and live auction details. Writes
require an active user profile with the `admin` or `super_admin` role. Users can
read only their own profile; roles cannot be changed by the client. Team owner
email addresses and player contact numbers are stored separately in the
admin-only `teamPrivate` and `playerPrivate` collections.

## Managing players and teams

Sign in as an active admin and use the Add player and Add team links on the
admin dashboard. Add players before creating teams so each team can select an
available icon player. Existing player rows provide Edit and Delete actions.
Deletion is restricted to available, unassigned players; players connected to
a team or auction are protected.

Player entries require a name, age, contact number, player type (batsman,
bowler, or all-rounder), T-shirt size, and photo path. The minimum player base
value and opening bid are 1,000 points; each later bid increases by 1,000
points. Contact numbers are stored in `playerPrivate` and are not included in
public player documents.

Team entries require a team name, one available icon player, and a team photo
path. Owner email is optional and stored privately. If the owner participates,
select an available player for the owner; that player is reserved from the
auction and 10,000 points are deducted from the team's budget.

Each team starts with 70,000 points. The free icon player always counts toward
the 8-9 roster slots; the owner counts when participating. Teams must reach at
least 8 players and may have at most 9. Icon and
participating owner players are assigned to one team and cannot be auctioned.

### Auction control

Active admins can run the auction at `/admin/auction`. The opening bid is 1,000
points and each new bid increases by 1,000. Admins record bids, sell the current
player to the leading team, or mark the player unsold. Admins can pause and
resume bidding. Finishing early marks the current and queued eligible players
unsold while preserving sold results. Resetting clears auction results,
restores team rosters and budgets, and returns auctioned players to available;
player/team records, photos, and icon/owner assignments are retained. The
Apply point updates action changes existing player base values and team budgets
and applies the 8-9 player roster limits while preserving existing spending,
rosters, player/team records, and auction progress. Bids reserve 1,000 points
for every player still needed to reach the 8-player minimum. The read-only live
board is available at `/auction/live` for display to teams and viewers. Team
details cannot be changed while an auction is running or paused.
Unsold players are not automatically re-auctioned. An auction may finish with
teams below the 8-player minimum; the control board highlights those
incomplete rosters.

### Local photo assets

The forms do not upload photos to Firebase Storage. Copy photo files into
`public/assets/players/` or `public/assets/teams/`, then enter the filename in
the matching form. For example, `aarav.jpg` is stored in Firestore as
`/assets/players/aarav.jpg`. Supported formats are JPG, PNG, WebP, and AVIF.

Run validation tests with `npm test`. Run lint and production build with
`npm run lint` and `npm run build`.

## Implementation status

Player and team entry forms, auction controls, a read-only public live board,
and Firestore access rules are in place. Team roster management and reports are
the next implementation steps.
