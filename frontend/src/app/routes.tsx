import { createBrowserRouter } from "react-router";
import { Layout } from "./components/Layout";
import { Home } from "./pages/Home";
import { Detect } from "./pages/Detect";
import { Takedown } from "./pages/Takedown";
import { Legal } from "./pages/Legal";
import { GuestScan } from "./pages/GuestScan";
import { Onboard } from "./pages/Onboard";
import { Evidence } from "./pages/Evidence";
import { Dashboard } from "./pages/Dashboard";
import { AuthPage } from "./pages/AuthPage";
import { CasePage } from "./pages/CasePage";
import { AgentChat } from "./pages/AgentChat";

export const router = createBrowserRouter([
  {
    path: "/",
    Component: Layout,
    children: [
      { index: true, Component: Home },
      { path: "scan", Component: GuestScan },
      { path: "onboard", Component: Onboard },
      { path: "detect", Component: Detect },
      { path: "evidence", Component: Evidence },
      { path: "dashboard", Component: Dashboard },
      { path: "takedown", Component: Takedown },
      { path: "legal", Component: Legal },
      { path: "auth", Component: AuthPage },
      { path: "case/:id", Component: CasePage },
      { path: "agent", Component: AgentChat },
    ],
  },
]);

// Forces TS server to re-evaluate imports
