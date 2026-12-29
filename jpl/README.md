# Cricket Auction

React and Firebase app for managing a cricket player auction.

## Run locally

```sh
npm install
npm run dev
```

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

The app allows public reads of player and team details. Writes require an active
user profile with the `admin` or `super_admin` role. Users can read only their
own profile; roles cannot be changed by the client. Team owner email addresses and player contact numbers are stored separately
in the admin-only `teamPrivate` and `playerPrivate` collections.

## Managing players and teams

Sign in as an active admin and use the Add player and Add team links on the
admin dashboard. Add players before creating teams so each team can select an
available icon player. Existing player rows provide Edit and Delete actions.
Deletion is restricted to available, unassigned players; players connected to
a team or auction are protected.

Player entries require a name, age, contact number, player type (batsman,
bowler, or all-rounder), T-shirt size, and photo path. The opening bid is fixed
at 500 points; auction bids increase in 100-point increments. Contact numbers
are stored in `playerPrivate` and are not included in public player documents.

Team entries require a team name, owner name, one available icon player, and a
team photo path. Owner email is optional and stored privately. If the owner
plays, 5,000 points are deducted from the team's budget.

Each team starts with 50,000 points. The owner and free icon player each count
as one of the 8-10 roster slots. Icon players are assigned to one team and cost
no auction points.

### Local photo assets

The forms do not upload photos to Firebase Storage. Copy photo files into
`public/assets/players/` or `public/assets/teams/`, then enter the filename in
the matching form. For example, `aarav.jpg` is stored in Firestore as
`/assets/players/aarav.jpg`. Supported formats are JPG, PNG, WebP, and AVIF.

Run validation tests with `npm test`. Run lint and production build with
`npm run lint` and `npm run build`.

## Implementation status

Player and team entry forms and the initial Firestore access rules are in
place. Live bidding, auction controls, public live views, team roster
management, and reports are the next implementation steps.
