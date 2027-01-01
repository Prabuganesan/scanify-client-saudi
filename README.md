# Scanify 2.0: Client Portal (kpmanish Client SPA)

Welcome to the **kpmanish Client Portal** frontend application for the **Scanify 2.0 Platform**. This repository hosts the standalone React single-page application built on **Vite**, **Tailwind CSS**, and **Vanilla Javascript / React**.

This app connects to the centralized Scanify 2.0 NestJS backend server to perform high-performance workspace, tag, document extraction, and semantic search queries.

---

## 🏗️ Folder Structure

```
kpmanish/
├── public/                 # Static public assets (favicons, system icons)
├── src/
│   ├── assets/             # Images and local SVGs
│   ├── components/         # Reusable layouts (Header, Sidebar, AppLayout)
│   ├── context/            # AuthContext (JWT session syncing)
│   ├── pages/              # Portal pages (Dashboard, Workspaces, Tags, Trash, EmailProcessor)
│   ├── services/           # Axios API service configurations
│   ├── App.jsx             # Main routing hub
│   └── main.jsx            # Application mount entrypoint
├── tailwind.config.js      # Custom styling variables
└── vite.config.js          # Fast build configurations
```

---

## 🚀 Local Development Setup

### 1. Prerequisites
Ensure you have the following installed:
* **Node.js** (v22 or higher required)
* **npm** package manager

### 2. Installation
Install project dependencies:
```bash
npm install
```

### 3. API Connection Configuration
Create a `.env` file at the root of the repository to connect the client portal to your local NestJS backend:
```env
VITE_API_URL=http://localhost:2000
```

### 4. Run Development Server
Spin up the fast Vite dev server locally:
```bash
npm run dev
```
Open **[http://localhost:5173](http://localhost:5173)** to view the client portal interface.

---

## 📦 Production Build & Deployment

Since the client applications are served white-labeled dynamically by the core backend server, we have provided a single command to automate compiling and syncing:

### Run Automated Deploy Script
Simply run the following command at the root of the `kpmanish` directory:
```bash
npm run deploy
```

#### What this script does:
1. Compiles and optimizes your static assets into the `/dist` directory via Vite.
2. Cleans the target `/public/kpmanish/` folder inside the core NestJS server.
3. Automatically copies all built static assets directly into the dynamic NestJS path.

Once deployed, standard authenticated users belonging to the kpmanish client organization will be dynamically redirected to `/kpmanish` and served this build instantly!
