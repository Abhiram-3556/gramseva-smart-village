# GramSeva — Smart Village Problem Reporting & Waste Management

**GramSeva** is a civic-tech web application designed to connect village residents, waste collection drivers, and Gram Panchayat officers on a single platform for faster issue resolution and transparent waste management.

🔗 **Live App:** [GramSeva on Cloud Run](https://ais-pre-4twazi6pz4ablbi32jvid7-54541865145.asia-southeast1.run.app/)

## Key Features
- **Report Village Problems:** Citizens can report road, water, drainage, streetlight, and garbage issues with photo attachments and GPS coordinates.
- **Complaint Tracking:** Generates a unique Complaint ID so residents can monitor progress (*Pending*, *In Progress*, *Resolved*) and dashboard metrics.
- **Live Garbage Vehicle Tracking:** Displays collection schedules and real-time driver GPS updates on Google Maps.
- **Role-Based Portals:** Dedicated workflows for Citizens, Drivers (live GPS duty portal), and Panchayat Officers (Admin console).
- **Multilingual Support:** Built-in **English** and **Kannada (ಕನ್ನಡ)** language toggle.

## Tech Stack
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Motion, Lucide React, `@vis.gl/react-google-maps`
- **Backend & Real-Time:** Node.js, Express, WebSockets (`ws`)
- **Database:** PostgreSQL (`pg`) with Drizzle ORM
- **Authentication & Services:** Firebase / Firebase Admin, Google Gemini SDK (`@google/genai`)
- **Hosting:** Google Cloud Run (`asia-southeast1`)

## Project Structure
```text
├── server.ts            # Express & WebSocket backend entry point
├── package.json         # Dependencies and scripts
├── .env.example         # Required environment variable template
└── src/
    ├── App.tsx          # Main application views and routing
    ├── types.ts         # TypeScript interfaces for complaints & tracking
    ├── components/      # UI components (forms, maps, dashboards)
    ├── db/              # PostgreSQL connection and Drizzle ORM schema
    ├── i18n/            # English & Kannada translations
    ├── middleware/      # Authentication & session verification
    ├── lib/             # Client utilities and service integrations
    └── utils/           # Helper functions
