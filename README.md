# FastAPI + React CRUD with Token Authentication

This project is an end-to-end CRUD system with:

- FastAPI backend
- React frontend
- JWT token-based authentication
- Admin panel
- Last login tracking
- Current time and previous login display after login

## Project Structure

```text
FastAPI-CURD-React/
├── backend/
│   ├── app/
│   │   ├── auth.py
│   │   ├── database.py
│   │   ├── main.py
│   │   ├── models.py
│   │   └── schemas.py
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── api.js
    │   ├── App.jsx
    │   ├── main.jsx
    │   └── styles.css
    ├── index.html
    ├── package.json
    └── vite.config.js
```

## Backend Setup

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Backend runs on `http://127.0.0.1:8000`.

## Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Frontend runs on `http://localhost:5173`.

## Run with Docker (Recommended)

From project root:

```bash
docker compose up --build
```

Services:

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:8000`

Default admin account in Docker:

- Email: `admin@example.com`
- Password: `Admin123!ChangeMe`

Change those values in [docker-compose.yml](docker-compose.yml) before using this anywhere beyond local development.

Stop containers:

```bash
docker compose down
```

Reset all data (including SQLite volume):

```bash
docker compose down -v
```

## How to Use

1. Register a user.
2. Login with same credentials.
3. On login, dashboard shows:
   - Current time
   - Last login time (or first login)
4. Create, update, delete your own items.
5. Login as admin to open the admin panel and manage users, roles, and all items.
