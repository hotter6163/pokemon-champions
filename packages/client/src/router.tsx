import { createBrowserRouter, Navigate } from "react-router";
import { Layout } from "./components/layout";
import { TeamBuilderPage } from "./pages/team-builder";
import { PartiesPage } from "./pages/parties";
import { PartyDetailPage } from "./pages/party-detail";
import { DamageCalcPage } from "./pages/damage";

export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <Navigate to="/team" replace /> },
      { path: "team", element: <TeamBuilderPage /> },
      { path: "parties", element: <PartiesPage /> },
      { path: "parties/:id", element: <PartyDetailPage /> },
      { path: "damage", element: <DamageCalcPage /> },
    ],
  },
]);
