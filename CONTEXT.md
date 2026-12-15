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

## Relationships

- An **Owner** has many **Users**; each **User** has exactly one **Role**
- A **Bypass** is done by one **User** and recorded on that session's transaction

## Flagged ambiguities

- "staff" meant both kiosk PIN users and the Staff dashboard role. Resolved: everyone is a **User**; Staff is only a **Role**.
