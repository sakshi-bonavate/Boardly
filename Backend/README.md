# Boardly Backend

Express + MongoDB + Socket.IO backend for Boardly (SRS COL-WEB-2026-132).

## Setup
1. `npm install`
2. Copy `.env.example` to `.env` and fill in values (never commit `.env`)
3. `npm run dev`

## REST API
| Method | Route | Role needed |
|---|---|---|
| POST | /api/auth/register | public |
| POST | /api/auth/login | public |
| GET | /api/auth/me | logged in |
| POST | /api/rooms | logged in |
| GET | /api/rooms | logged in |
| POST | /api/rooms/join | logged in (body: code) |
| GET | /api/rooms/:id | viewer |
| PATCH | /api/rooms/:id/members/:userId | owner |
| DELETE | /api/rooms/:id/members/:userId | owner |
| GET | /api/rooms/:id/board | viewer |
| POST | /api/rooms/:id/elements | editor |
| PATCH | /api/rooms/:id/elements/:elId | editor |
| DELETE | /api/rooms/:id/elements/:elId | editor |

Auth header: `Authorization: Bearer <token>`

## Socket.IO
Connect with `io(url, { auth: { token } })`.

| Event | Direction | Who | Saved |
|---|---|---|---|
| room:join (roomId, ack) | client -> server | any member | no |
| stroke:live | both | editors | no |
| element:add / update / delete | client -> server | editors | yes |
| element:added / updated / deleted | server -> clients | all | n/a |
| cursor:move / cursor | both | all | no |
| cursor:left | server -> clients | all | no |
| presence | server -> clients | all | no |
