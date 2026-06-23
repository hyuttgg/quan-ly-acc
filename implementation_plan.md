# Blox Fruits Account Management System Implementation Plan

This plan details the implementation of a multi-tier account monitoring system. It allows Roblox players running executors in virtual environments (e.g., UGPhone, VMOS, VSPhone) to securely stream game progress, item inventory, and screenshots to a central web dashboard.

---

## Technical Architecture

```mermaid
graph TD
    subgraph Client / Emulator Environment
        Lua[Lua Client Script] -->|Local HTTP POST| PyGateway[Python Gateway]
        PyGateway -->|Screenshot| Screen[Screen Capture]
    end

    subgraph Server Cloud
        PyGateway -->|REST API + JWT + Image Upload| NodeBackend[Node.js Backend Express]
        NodeBackend -->|ORM / Mongoose| MongoDB[(MongoDB Atlas)]
        NodeBackend -->|Serve Images & Screenshots| WebDashboard[React Frontend Vite]
    end

    classDef env fill:#1e1e24,stroke:#3a3a4a,stroke-width:2px,color:#fff;
    classDef cloud fill:#0d1117,stroke:#30363d,stroke-width:2px,color:#fff;
    class Client / Emulator Environment env;
    class Server Cloud cloud;
```

---

## User Review Required

> [!IMPORTANT]
> **Database Configuration**
> - We will use the provided **MongoDB Atlas** database connection string as the primary data store. All accounts, status updates, item collections, and server logs will be stored there.
> - We do not need a separate MySQL setup unless you explicitly want to run a local MySQL service (using MongoDB is simpler and works out-of-the-box).

> [!TIP]
> **Tailwind CSS version**
> - For the React frontend, we will install and configure **Tailwind CSS v4** which provides excellent performance and modern build pipelines directly in Vite without a large configurations overhead.

> [!WARNING]
> **Python Screenshot Capture**
> - The Python gateway uses `pyautogui` to capture screenshots. This requires the emulator/virtual machine window to be visible or running in a graphical session.
> - We will implement a graceful fallback to `Pillow` or mock screenshot generation if display capture is blocked, preventing the gateway from crashing.

---

## Open Questions

- Do you have a specific port or domain where you plan to host the backend and frontend, or should they default to `localhost:5000` (backend) and `localhost:5173` (frontend)?
- Would you like the register endpoint of the backend to be open, or protected by an admin code (e.g. `ADMIN_REGISTRATION_CODE`) so unauthorized users cannot create dashboard access?

---

## Proposed Changes

### 1. Client & Gateway Component

#### [NEW] [client.lua](file:///d:/Users/khanh/Desktop/quản lý acc/client.lua)
- A Roblox Lua script designed to run inside game executors.
- Grabs local character data (username, display name, level, Beli, fragments, fruits, swords, fighting styles, materials, and active sea) every 10 seconds.
- Sends the payload to the local Python gateway using `request()` or `http_request()`.

#### [NEW] [gateway.py](file:///d:/Users/khanh/Desktop/quản lý acc/gateway.py)
- Flask server running locally on `localhost:5000` (or `5001`).
- Endpoint `/data` (POST) processes JSON data from the Lua executor.
- Utilizes `pyautogui` / `PIL.ImageGrab` to capture the screen, saving it as `screen.png`.
- Uploads the parsed game stats and the screenshot file to the remote Node.js Backend API.
- Reads configuration (Backend URL, Gateway Secret API Key) from a local `.env` file.

---

### 2. Node.js Backend

#### [NEW] [package.json](file:///d:/Users/khanh/Desktop/quản lý acc/backend/package.json)
- Lists dependency definitions: `express`, `mongoose`, `cors`, `helmet`, `jsonwebtoken`, `bcryptjs`, `multer`, `dotenv`, `express-rate-limit`.

#### [NEW] [.env](file:///d:/Users/khanh/Desktop/quản lý acc/backend/.env)
- Environment variables: `MONGODB_URI` (configured with the provided connection string), `JWT_SECRET`, `GATEWAY_SECRET_KEY`, `PORT` (default 5000).

#### [NEW] [server.js](file:///d:/Users/khanh/Desktop/quản lý acc/backend/server.js)
- Server bootstrapper connecting to MongoDB.
- Configures middleware: Helmet (security), CORS, rate limiter, static image server (serving the user's `ảnh` directory and `public/uploads` for screenshots).

#### [NEW] [models](file:///d:/Users/khanh/Desktop/quản lý acc/backend/models)
- **User Schema**: Web dashboard user accounts (username, password hash, role).
- **RobloxAccount Schema**: Main document for Blox Fruits progress snapshots (stats, lists of swords, accessories, materials, logs history, online timing, status).
- **Log Schema**: Log events detailing leveling up, item drops, and game milestones.

#### [NEW] [routes](file:///d:/Users/khanh/Desktop/quản lý acc/backend/routes)
- **Auth Routes**: `/api/auth/register`, `/api/auth/login`, `/api/auth/refresh`.
- **Account Routes**: `/api/accounts` (GET accounts list, GET single account details), `/api/accounts/update` (POST from Python gateway with API key verification, supports multipart uploads for screenshots).

---

### 3. Frontend Dashboard (React + Vite + Tailwind CSS)

#### [NEW] [Vite Initializer](file:///d:/Users/khanh/Desktop/quản lý acc/frontend)
- React SPA with TypeScript.

#### [NEW] [i18n configuration](file:///d:/Users/khanh/Desktop/quản lý acc/frontend/src/i18n.ts)
- `react-i18next` bundle supporting translations for Dashboard titles, level, Beli, fragments, item types, etc., in Vietnamese and English.

#### [NEW] [App.tsx](file:///d:/Users/khanh/Desktop/quản lý acc/frontend/src/App.tsx)
- Router defining layout structures: Login, Register, Protected Dashboard view, and Detailed Roblox Account view.

#### [NEW] [components](file:///d:/Users/khanh/Desktop/quản lý acc/frontend/src/components)
- **GlassCard**: Sleek glassmorphic container with Tailwind background-blur and gradient borders.
- **ThreeDCard**: Interaction wrapper using Framer Motion to create a 3D tilt effect on item cards.
- **AccountGrid**: Shows accounts in grid cards with indicators (Online/Offline) and key stats.
- **ItemViewer**: Categories tabs (Swords, Fighting Styles, Accessories, Materials, Guns) using local image files.

---

## Verification Plan

### Automated Tests
- Script validation using standard Node execution and API queries via Postman/cURL.
- Database connection tests for MongoDB Atlas.

### Manual Verification
1. Run local Node backend and confirm MongoDB connection is successful.
2. Launch Python Gateway and run mock data generation scripts to simulate Lua client updates.
3. Confirm screenshots are captured and transferred to the backend successfully.
4. Verify the React Frontend updates in real-time, displays items, and renders the layout responsively on both desktop and mobile views.
5. Test multi-language localization switches.
