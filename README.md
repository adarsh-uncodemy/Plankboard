# Plankboard

**A real-time Kanban project board built with the MERN stack.**

Plankboard lets teams organise work into boards, lists and cards, move tasks with drag-and-drop, plan with due dates and a timeline view, and see every change live as teammates make it.

![Node](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white)
![Socket.io](https://img.shields.io/badge/Socket.io-4-010101?logo=socket.io)
![License](https://img.shields.io/badge/license-MIT-blue)

---

## Table of contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Project structure](#project-structure)
- [API overview](#api-overview)
- [Deployment](#deployment)
- [Known limitations](#known-limitations)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

## Features

- **Landing page** with feature overview and sign-up call to action
- **Authentication**: sign up and log in with email and password, JWT sessions, bcrypt-hashed passwords
- **Boards, lists and cards**: new boards start with *To do*, *In progress* and *Done*
- **Drag-and-drop**: move cards within and between lists, with the order saved on the server
- **Team collaboration**: invite registered users to a board by email
- **Due dates and labels**: start and due dates, colour-coded labels, overdue highlighting
- **Timeline (Gantt) view**: cards with dates shown as bars on a time axis
- **Activity log**: a history of who created, moved, updated or deleted what
- **Real-time sync**: Socket.io pushes changes to everyone viewing the board
- **Dark mode**: follows the system theme by default and remembers your choice
- **Responsive design**: tuned for mobile, tablet and desktop

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, React Router, Vite, plain CSS (custom properties for theming) |
| Backend | Node.js, Express |
| Database | MongoDB with Mongoose |
| Real-time | Socket.io |
| Auth | JSON Web Tokens, bcryptjs |

## Architecture

```
Browser (React, :5173)
   |  REST: /api/*  (Authorization: Bearer <JWT>)
   |  WebSocket: /socket.io
   v
Vite dev proxy  ->  Express + Socket.io (:5000)  ->  MongoDB
```

When a board changes, the server writes an activity entry and emits `board:changed` to that board's Socket.io room. Connected clients respond by refetching the board, so every user sees the same state.

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org) 18 or newer
- A MongoDB database: a local [Community Server](https://www.mongodb.com/try/download/community) or a free [Atlas](https://www.mongodb.com/atlas) cluster

### 1. Clone and install

```bash
git clone <your-repo-url> plankboard
cd plankboard

cd server && npm install
cd ../client && npm install
```

### 2. Configure the server

```bash
cd server
cp .env.example .env      # Windows: copy .env.example .env
```

Open `.env` and set `MONGO_URI` and a long random `JWT_SECRET` (see [Environment variables](#environment-variables)).

### 3. Enable the WebSocket proxy (development)

In `client/vite.config.js`, make sure the proxy forwards Socket.io as well as the API, otherwise live updates will not work in development:

```js
server: {
  proxy: {
    '/api': 'http://localhost:5000',
    '/socket.io': { target: 'http://localhost:5000', ws: true }
  }
}
```

### 4. Run

Use two terminals:

```bash
# Terminal 1: API on http://localhost:5000
cd server && npm run dev

# Terminal 2: web app on http://localhost:5173
cd client && npm run dev
```

Open <http://localhost:5173>, create an account and make your first board.

**Trying real-time collaboration:** sign up a second user in a private window, invite them to your board by email, and move a card in one window.

## Environment variables

Defined in `server/.env`:

| Variable | Description | Example |
|---|---|---|
| `PORT` | Port the API listens on | `5000` |
| `MONGO_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/kanban` |
| `JWT_SECRET` | Secret used to sign tokens. Use a long random value | `a-long-random-string` |
| `CLIENT_URL` | Allowed origin for CORS and Socket.io | `http://localhost:5173` |

Never commit `.env`. Add `.env` and `node_modules` to `.gitignore`.

## Project structure

```
plankboard/
├── server/
│   ├── index.js          # Models, auth, REST routes, Socket.io
│   ├── package.json
│   └── .env.example
└── client/
    ├── index.html
    ├── vite.config.js
    └── src/
        ├── main.jsx      # App entry, router
        ├── App.jsx       # Routes, auth state, theme, Landing, Auth, Dashboard
        ├── Board.jsx     # Board view, card modal, timeline, activity log
        ├── api.js        # Fetch wrapper that attaches the JWT
        └── styles.css    # Design tokens, layout, responsive rules
```

## API overview

All routes except sign up and log in require `Authorization: Bearer <token>`.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/signup` | Create an account |
| POST | `/api/auth/login` | Log in and receive a token |
| GET | `/api/auth/me` | Current user |
| GET | `/api/boards` | Boards you belong to |
| POST | `/api/boards` | Create a board with default lists |
| GET | `/api/boards/:id` | Board with lists, cards and recent activity |
| POST | `/api/boards/:id/invite` | Add a registered user by email |
| POST | `/api/lists` | Create a list |
| POST | `/api/cards` | Create a card |
| PUT | `/api/cards/:id` | Update or move a card (`list`, `index`) |
| DELETE | `/api/cards/:id` | Delete a card |

**Socket.io:** the client emits `join` with a board id; the server emits `board:changed` to that room.

## Deployment

In development Vite proxies requests to the API. For production, the simplest setup is to let Express serve the built frontend from a single URL.

1. Build the client: `cd client && npm run build`
2. In `server/index.js`, after the API routes and before `mongoose.connect`, add:

   ```js
   import path from 'path';
   app.use(express.static(path.resolve('../client/dist')));
   app.get('*', (req, res) => res.sendFile(path.resolve('../client/dist/index.html')));
   ```

3. Use MongoDB Atlas for the database.
4. Deploy the `server` folder to a Node host (for example Render or Railway) and set `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL` (your live URL) and `PORT`.

Start the server from the `server` directory so the relative paths resolve correctly.

## Known limitations

- HTML5 drag-and-drop does not work on touch screens. On mobile, open a card to edit it. A touch-friendly library such as `@hello-pangea/dnd` can be added.
- Invitations work only for users who already have an account.
- There is no password reset, board or list rename/delete, or role-based permissions yet.
- The project has no automated tests yet.

## Roadmap

- [ ] Touch-friendly drag-and-drop
- [ ] Rename, delete and reorder lists; rename and delete boards
- [ ] Card assignees in the interface
- [ ] Member roles (owner, editor, viewer)
- [ ] Email invitations and password reset
- [ ] Input validation, rate limiting and automated tests

## Contributing

Contributions are welcome.

1. Fork the repository and create a branch: `git checkout -b feature/my-change`
2. Make your changes and test them locally
3. Commit with a clear message and open a pull request describing what changed and why

