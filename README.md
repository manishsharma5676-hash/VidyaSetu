# VidyaSetu Student Portal

Student registration portal with compressed document uploads (Aadhaar Card & Student Fee Card), public status check, protected admin dashboard, and a free-tier storage guide.

## Local Setup (VS Code)

### Requirements
- **Node.js** v18 or newer (`node -v` to check)
- **VS Code**
- **Git** (if cloning from GitHub)

### Steps to Run Locally
1. Open the project folder in **VS Code**.
2. Open the integrated terminal (`Ctrl + ~` or `Terminal → New Terminal`).
3. Install dependencies:
   ```bash
   npm install
   ```
4. *(Optional)* Copy `.env.example` to `.env` and set a fixed admin password:
   ```env
   ADMIN_PASSCODE=your-strong-password-here
   ```
   If you leave `ADMIN_PASSCODE` empty, opening **Admin Panel** for the first time will let you create a password right inside the browser.
5. Start the development server (frontend + Express backend together):
   ```bash
   npm run dev
   ```
6. Open your browser at:
   ```
   http://localhost:3000
   ```

### Production Build Check
```bash
npm run lint
npm run build
npm start
```

## Project Structure

```text
vidyasetu/
├── server.ts                  # Express backend, API routes, auth & file storage
├── index.html                 # HTML entry point & Google Fonts
├── package.json               # Scripts & dependencies
├── tsconfig.json              # TypeScript config
├── vite.config.ts             # Vite config
├── .env.example               # Example environment variables
├── .gitignore                 # Ignores node_modules, dist, .env, data/, server.js
├── data/                      # Auto-created on first run (git-ignored)
│   ├── students.json          # Saved student records & fee status
│   ├── admin.json             # Salted scrypt hash of first-run admin password
│   └── uploads/               # Private compressed Aadhaar & Fee Card images
└── src/
    ├── main.tsx               # React entry point
    ├── App.tsx                # Top bar navigation & view switching
    ├── index.css              # Tailwind CSS v4 theme & base styles
    ├── types.ts               # Shared TypeScript interfaces
    ├── constants.ts           # States list, formatters, safe CSV escaping
    ├── utils/
    │   ├── api.ts             # Frontend API helpers & Bearer auth calls
    │   └── imageCompress.ts   # Browser canvas image compression
    └── components/
        ├── RegistrationForm.tsx   # Full student form + document upload + receipt
        ├── StatusCheck.tsx        # Public status lookup (ID + Mobile No)
        ├── AdminDashboard.tsx     # Protected admin panel, KPIs, CSV, doc preview
        └── SetupGuide.tsx         # Free storage & architecture guide
```

## Free Upgrade Checklist (Before Public Launch)
1. **Database & Images:** Currently data is saved locally in `data/students.json` and `data/uploads/`. When deploying publicly, switch storage in `server.ts` to a free cloud option such as **Supabase** (PostgreSQL + Storage), **MongoDB Atlas + Cloudinary**, or **Google Sheets + Drive**.
2. **Admin Password:** Set `ADMIN_PASSCODE` in your hosting provider's environment variables.
3. **Privacy / Backups:** Keep `data/` out of GitHub (already listed in `.gitignore`). Use **Export CSV** in Admin Panel regularly for backups.
4. **Online Payment Gateway (Optional):** Currently fees are marked **Paid / Pending** manually by the admin after verifying the uploaded Fee Card. You can integrate Razorpay/UPI links later if you want automated online payments.
