# DataCanvas

> **Your Data. Your Canvas.** — A full-stack SQL analytics workspace for importing datasets, running live SQL queries, building interactive visualizations, and exporting automated PDF reports.

## Key Features

- **Overview Dashboard:** Centralized workspace summary displaying dataset metrics, recent activity, and quick navigation.
- **CSV Import & Dataset Management:** Upload CSV files, inspect row/column schemas, and manage workspace tables.
- **SQL Editor & Query History:** Write and execute SQL queries against imported datasets, save reusable queries, and re-run past executions from query history.
- **Global Workspace Search:** Debounced, abort-safe search across datasets and saved queries directly from the top navigation bar.
- **Interactive Visualizations:** Build and customize Bar, Line, and Pie charts from dataset columns or SQL query outputs.
- **Automated Report Builder & PDF Export:** Automatically calculate numeric summary statistics (average, median, minimum, maximum), detect key insights, customize report sections, and export print-ready PDF reports with embedded SVG charts.
- **User Authentication & Profile Management:** Session-based authentication with profile editing and password security controls.

## Tech Stack

- **Frontend:** React, Vite, React Router, Tailwind CSS, Recharts, Lucide Icons
- **Backend:** Node.js, Express, REST APIs
- **Database:** SQL / Relational Storage

## Project Structure

```text
datacanvas/
├── src/
│   ├── components/      # Topbar, Sidebar, reusable UI elements
│   ├── context/         # AuthContext for session state
│   ├── pages/           # Overview, SQL Editor, Datasets, Import, History, Saved Queries, Visualizations, Report Builder, Profile
│   └── utils/           # reportAnalyzer and helper utilities
├── server/              # Express backend, API routes, and database connection
└── README.md
## Screenshots

### Authentication & Overview Dashboard
![DataCanvas Overview](screenshots/overview.png)
![DataCanvas Query Activity](screenshots/dashboard-activity.png)

### SQL Editor & Query Results
![DataCanvas SQL Editor](screenshots/sql-editor.png)
![DataCanvas Query Results](screenshots/query-results.png)

### Automated Data Analysis Report (PDF Export)
![DataCanvas Report Summary](screenshots/report-summary.png)
![DataCanvas Report Charts](screenshots/report-charts.png)

**[Watch the DataCanvas Walkthrough on LinkedIn](https://lnkd.in/p/dpjX_8fp)**