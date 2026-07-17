import { Router, type IRouter } from "express";

const router: IRouter = Router();

const BIN_ID  = process.env.JSONBIN_BIN_ID  ?? "";
const API_KEY = process.env.JSONBIN_API_KEY ?? "";
const BIN_URL = `https://api.jsonbin.io/v3/b/${BIN_ID}`;

// JSONBin supports two key types:
//   Master Key  → X-Master-Key header (full account access)
//   Access Key  → X-Access-Key header (scoped access)
// We detect which to use by the key prefix; both start with $2a$ but
// Master Keys are generated under "Master Key" section. Since the user
// may supply either, we always send both headers — JSONBin ignores the
// one that doesn't match.
function authHeaders(): Record<string, string> {
  return {
    "X-Master-Key": API_KEY,
    "X-Access-Key": API_KEY,
  };
}

function notConfigured(res: any) {
  res.status(503).json({ error: "JSONBIN_BIN_ID or JSONBIN_API_KEY not configured." });
}

/**
 * JSONBin stores whatever JSON you PUT. The user seeded the bin as:
 *   { "registrations": [...] }
 * We normalise on read so both flat-array bins and wrapped bins work.
 */
function extractMembers(record: any): any[] {
  if (Array.isArray(record)) return record;
  if (record && Array.isArray(record.registrations)) return record.registrations;
  return [];
}

/** Read the full bin record */
async function readBin(): Promise<any> {
  const resp = await fetch(BIN_URL, {
    headers: {
      ...authHeaders(),
      "X-Bin-Meta": "false", // body = raw record, no metadata wrapper
    },
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`JSONBin read failed (${resp.status}): ${text}`);
  }
  return resp.json();
}

/** Overwrite the bin — preserves the original envelope shape */
async function writeBin(record: any): Promise<void> {
  const resp = await fetch(BIN_URL, {
    method: "PUT",
    headers: {
      ...authHeaders(),
      "Content-Type": "application/json",
      "X-Bin-Versioning": "false", // don't accumulate versions on free tier
    },
    body: JSON.stringify(record),
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`JSONBin write failed (${resp.status}): ${text}`);
  }
}

// ── GET /api/members ────────────────────────────────────────
router.get("/members", async (req, res) => {
  if (!BIN_ID || !API_KEY) { notConfigured(res); return; }
  try {
    const record  = await readBin();
    const members = extractMembers(record);
    const search  = req.query.search ? String(req.query.search).toLowerCase() : "";
    const result  = search
      ? members.filter(m =>
          Object.values(m).some(v => String(v ?? "").toLowerCase().includes(search))
        )
      : members;
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "members list failed");
    res.status(500).json({ error: "Failed to fetch members" });
  }
});

// ── GET /api/members/stats ─────────────────────────────────
router.get("/members/stats", async (req, res) => {
  if (!BIN_ID || !API_KEY) {
    res.json({ total: 0, lifeMembers: 0, annualMembers: 0, todayCount: 0 });
    return;
  }
  try {
    const record  = await readBin();
    const members = extractMembers(record);
    const today   = new Date().toISOString().slice(0, 10); // "YYYY-MM-DD"

    let lifeMembers = 0, annualMembers = 0, todayCount = 0;
    for (const m of members) {
      const mt = (m.membershipType ?? "").toLowerCase();
      if (mt.includes("life"))   lifeMembers++;
      if (mt.includes("annual")) annualMembers++;
      // submittedAt (ISO) or date field ("17-Jul-2026")
      const sa = m.submittedAt ?? m.date ?? "";
      if (sa.slice(0, 10) === today || sa.includes(today)) todayCount++;
    }

    res.json({ total: members.length, lifeMembers, annualMembers, todayCount });
  } catch (err) {
    req.log.error({ err }, "stats failed");
    res.status(500).json({ error: "Failed to get stats" });
  }
});

// ── POST /api/members ──────────────────────────────────────
router.post("/members", async (req, res) => {
  if (!BIN_ID || !API_KEY) { notConfigured(res); return; }
  try {
    const record  = await readBin();
    const members = extractMembers(record);

    const newMember = {
      ...req.body,
      id:          `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      submittedAt: new Date().toISOString(),
      rowIndex:    members.length + 1, // 1-based, for UI table compatibility
    };

    members.push(newMember);

    // Write back preserving envelope: if original was wrapped, keep the wrapper
    const updatedRecord = Array.isArray(record)
      ? members
      : { ...record, registrations: members };

    await writeBin(updatedRecord);
    res.status(201).json(newMember);
  } catch (err) {
    req.log.error({ err }, "member create failed");
    res.status(500).json({ error: "Failed to save member" });
  }
});

export default router;
