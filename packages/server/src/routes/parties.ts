import { Hono } from "hono";
import { db } from "../db";
import { parties, partyVersions } from "../db/schema";
import { eq, desc, and, max } from "drizzle-orm";

export const partyRoutes = new Hono();

// GET / - List all parties ordered by updatedAt desc
partyRoutes.get("/", async (c) => {
  const allParties = await db
    .select()
    .from(parties)
    .orderBy(desc(parties.updatedAt));

  // For each party, fetch the latest version to get snapshot
  const results = await Promise.all(
    allParties.map(async (party) => {
      const [latestVersion] = await db
        .select()
        .from(partyVersions)
        .where(eq(partyVersions.partyId, party.id))
        .orderBy(desc(partyVersions.versionNumber))
        .limit(1);

      return {
        ...party,
        latestVersion: latestVersion?.versionNumber ?? 0,
        snapshot: latestVersion?.snapshot ?? [],
      };
    })
  );

  return c.json(results);
});

// POST / - Create party with initial version
partyRoutes.post("/", async (c) => {
  const body = await c.req.json<{ name: string; snapshot: unknown }>();

  if (!body.name || !body.snapshot) {
    return c.json({ error: "name and snapshot are required" }, 400);
  }

  const [party] = await db
    .insert(parties)
    .values({ name: body.name })
    .returning();

  const [version] = await db
    .insert(partyVersions)
    .values({
      partyId: party.id,
      versionNumber: 1,
      message: "Initial version",
      snapshot: body.snapshot,
    })
    .returning();

  return c.json({ ...party, currentVersion: version }, 201);
});

// GET /:id - Get party with latest version snapshot
partyRoutes.get("/:id", async (c) => {
  const id = parseInt(c.req.param("id"), 10);
  if (Number.isNaN(id)) {
    return c.json({ error: "Invalid ID" }, 400);
  }

  const [party] = await db
    .select()
    .from(parties)
    .where(eq(parties.id, id))
    .limit(1);

  if (!party) {
    return c.json({ error: "Party not found" }, 404);
  }

  // Get latest version
  const [latestVersion] = await db
    .select()
    .from(partyVersions)
    .where(eq(partyVersions.partyId, id))
    .orderBy(desc(partyVersions.versionNumber))
    .limit(1);

  return c.json({ ...party, currentVersion: latestVersion ?? null });
});

// PUT /:id - Save new version
partyRoutes.put("/:id", async (c) => {
  const id = parseInt(c.req.param("id"), 10);
  if (Number.isNaN(id)) {
    return c.json({ error: "Invalid ID" }, 400);
  }

  const body = await c.req.json<{ snapshot: unknown; message?: string }>();
  if (!body.snapshot) {
    return c.json({ error: "snapshot is required" }, 400);
  }

  // Get current max version number
  const [latest] = await db
    .select({ maxVersion: max(partyVersions.versionNumber) })
    .from(partyVersions)
    .where(eq(partyVersions.partyId, id));

  const nextVersion = (latest?.maxVersion ?? 0) + 1;

  const [version] = await db
    .insert(partyVersions)
    .values({
      partyId: id,
      versionNumber: nextVersion,
      message: body.message ?? null,
      snapshot: body.snapshot,
    })
    .returning();

  // Update party's updatedAt
  await db
    .update(parties)
    .set({ updatedAt: new Date() })
    .where(eq(parties.id, id));

  return c.json(version);
});

// GET /:id/history - List all versions
partyRoutes.get("/:id/history", async (c) => {
  const id = parseInt(c.req.param("id"), 10);
  if (Number.isNaN(id)) {
    return c.json({ error: "Invalid ID" }, 400);
  }

  const versions = await db
    .select({
      id: partyVersions.id,
      versionNumber: partyVersions.versionNumber,
      message: partyVersions.message,
      createdAt: partyVersions.createdAt,
    })
    .from(partyVersions)
    .where(eq(partyVersions.partyId, id))
    .orderBy(desc(partyVersions.versionNumber));

  return c.json(versions);
});

// GET /:id/versions/:vn - Get specific version
partyRoutes.get("/:id/versions/:vn", async (c) => {
  const id = parseInt(c.req.param("id"), 10);
  const vn = parseInt(c.req.param("vn"), 10);

  if (Number.isNaN(id) || Number.isNaN(vn)) {
    return c.json({ error: "Invalid parameters" }, 400);
  }

  const [version] = await db
    .select()
    .from(partyVersions)
    .where(
      and(
        eq(partyVersions.partyId, id),
        eq(partyVersions.versionNumber, vn)
      )
    )
    .limit(1);

  if (!version) {
    return c.json({ error: "Version not found" }, 404);
  }

  return c.json(version);
});

// POST /:id/revert/:vn - Revert to a specific version (creates new version with that snapshot)
partyRoutes.post("/:id/revert/:vn", async (c) => {
  const id = parseInt(c.req.param("id"), 10);
  const vn = parseInt(c.req.param("vn"), 10);

  if (Number.isNaN(id) || Number.isNaN(vn)) {
    return c.json({ error: "Invalid parameters" }, 400);
  }

  // Get the version to revert to
  const [targetVersion] = await db
    .select()
    .from(partyVersions)
    .where(
      and(
        eq(partyVersions.partyId, id),
        eq(partyVersions.versionNumber, vn)
      )
    )
    .limit(1);

  if (!targetVersion) {
    return c.json({ error: "Version not found" }, 404);
  }

  // Get current max version number
  const [latest] = await db
    .select({ maxVersion: max(partyVersions.versionNumber) })
    .from(partyVersions)
    .where(eq(partyVersions.partyId, id));

  const nextVersion = (latest?.maxVersion ?? 0) + 1;

  const [newVersion] = await db
    .insert(partyVersions)
    .values({
      partyId: id,
      versionNumber: nextVersion,
      message: `Reverted to version ${vn}`,
      snapshot: targetVersion.snapshot,
    })
    .returning();

  // Update party's updatedAt
  await db
    .update(parties)
    .set({ updatedAt: new Date() })
    .where(eq(parties.id, id));

  return c.json(newVersion);
});

// DELETE /:id - Delete party (cascade deletes versions)
partyRoutes.delete("/:id", async (c) => {
  const id = parseInt(c.req.param("id"), 10);
  if (Number.isNaN(id)) {
    return c.json({ error: "Invalid ID" }, 400);
  }

  const [deleted] = await db
    .delete(parties)
    .where(eq(parties.id, id))
    .returning();

  if (!deleted) {
    return c.json({ error: "Party not found" }, 404);
  }

  return c.json({ message: "Party deleted", id: deleted.id });
});
