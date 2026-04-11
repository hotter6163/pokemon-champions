import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { pokemonRoutes } from "./routes/pokemon";
import { itemRoutes } from "./routes/items";
import { typeRoutes } from "./routes/types";
import { partyRoutes } from "./routes/parties";
import { damageRoutes } from "./routes/damage";

const app = new Hono();

app.use(
  "*",
  cors({
    origin: ["http://localhost:5173"],
    allowMethods: ["GET", "POST", "PUT", "DELETE"],
  })
);

app.route("/api/pokemon", pokemonRoutes);
app.route("/api/items", itemRoutes);
app.route("/api/types", typeRoutes);
app.route("/api/parties", partyRoutes);
app.route("/api/damage", damageRoutes);

serve({ fetch: app.fetch, port: 3001 }, (info) => {
  console.log(`Server running on http://localhost:${info.port}`);
});
