# QuickPic

Photobooth fleet software: kiosks at venues, run and monetized by one owner from a dashboard.

## Language

**Owner**:
The account that owns the booths. Every other user belongs to one owner.
_Avoid_: vendor, tenant

**User**:
A person on the owner's team. Has an email to sign in to the dashboard, a User ID, a PIN for the booth, a Role, and a Bypass switch.
_Avoid_: member, staff entry, account

**User ID**:
The short name a user is known by on booths and in reports, unique per owner.

**PIN**:
Six digits a user types on any of the owner's booths.

**Role**:
A name and the set of dashboard pages its users may open. Admin is built in, opens every page and can't be changed. Every other role, Staff included, is the owner's to add, edit and delete.

**Bypass**:
Starting a booth session without paying, by typing a PIN whose user has the Bypass switch on.
_Avoid_: free session, skip payment

**General price**:
The price list an owner sets once. Every booth sells at it, unless it has a price of its own or leaves the price to a user.

**Cash**:
What a guest paid a user, typed on the booth after the user's PIN. It is income, unlike a Bypass. The owner can correct a mistyped amount; the first one stays on record.
_Avoid_: manual price

**Strip**:
The finished 2x6 picture a guest takes home. One copy is one strip.

**Sheet**:
One 4x6 piece of printer paper. It holds two strips or one 4x6 photo, so an odd number of strips leaves one spare.
_Avoid_: page, cut

**Failed print**:
A session whose strips never came out of the printer. Staff print it again without charge, or the guest collects it: see **Pickup**.

**Pickup**:
A **Failed print** that waits for its guest. The guest types its eight-digit **Pickup code** on any of the owner's paid booths and gets the strips there, once. It lasts 30 days, or as long as the photos are kept if that is shorter. At a private event it works for a day, on the event's own booth only.
_Avoid_: voucher, claim, refund

**Pickup code**:
The eight digits of a **Pickup**, shown on the booth and on the guest's photo page. They follow from the session, so a booth without internet can show them too.

**Reprint**:
Extra prints of a session that already printed. Paid by QRIS or in **Cash**, or done by **Bypass**.

**Troubleshoot**:
Checks a booth over, fixes the common problems by itself, and gives a person steps for the rest, so nobody has to wait for support. Staff open it on the booth. The owner opens it in the dashboard for any booth: the booth answers once no guest uses it.
_Avoid_: diagnostics, support mode, remote control

**Prints per roll**:
How many **Sheets** a full roll has. The booth counts the sheets it prints since staff last tapped **Paper changed** and warns before the roll is empty. 0 turns the count off. The printer reports when it is out of paper, but the way the booth prints doesn't tell how much is left.
_Avoid_: ribbon count

**Smart pick**:
A booth setting that marks the sharpest photo on the photo-pick screen and can fill the strip with the sharpest ones in one tap. It looks at sharpness only, not at faces or poses. Off by default; the guest can always choose for themselves.
_Avoid_: best shot, AI pick, auto-select

**Then & now**:
A booth setting. The guest holds an old photo, on paper or on a phone, up to the camera and takes the same pose again with that photo faintly over the camera's picture. Both go on the strip. The old photo is one of the session's photos, so it is stored, shown and deleted like the others. Off by default.
_Avoid_: recreate mode, ghost

**Pass**:
What a paired booth shows the server to get its screens. It counts for 30 days, and the booth gets a new one by itself every day. Without a pass, `/booth` is only the pairing screen.
_Avoid_: licence, token

**Sample**:
What a copy of the booth makes on somebody else's server: it seems to work, but SAMPLE stands across every photo of the strip.
_Avoid_: decoy, demo (the demo is QuickPic without Firebase settings)

## Relationships

- An **Owner** has many **Users**; each **User** has exactly one **Role**
- A **Bypass** is done by one **User** and recorded on that session's transaction
- **Cash** is taken by one **User** and recorded on that session's transaction, or on one of its own when typed after the session
- A **Sheet** holds two **Strips**
- Printing a **Failed print** again is not a **Reprint**: it is free and not a **Bypass**
- A **Pickup** belongs to the booth that owes it. Collecting it moves it to the booth that printed it

## Flagged ambiguities

- "staff" meant both kiosk PIN users and the Staff dashboard role. Resolved: everyone is a **User**; Staff is only a **Role**.
- "photobooth" and "photobox" are the same machine. Resolved: the dashboard says photobox; the public website also says photobooth, the word people search for.
- "the website" meant everything Vercel serves. Resolved: it is only the public pages at `/` and `/id`; the dashboard and the booth screens are the app.
