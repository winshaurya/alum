import { Router, type IRouter } from "express";

const router: IRouter = Router();

const BIN_ID = process.env.JSONBIN_BIN_ID ?? "";
const API_KEY = process.env.JSONBIN_API_KEY ?? "";
const BIN_URL = `https://api.jsonbin.io/v3/b/${BIN_ID}`;

function notConfigured(res: any) {
  res.status(503).json({ error: "JSONBIN_BIN_ID or JSONBIN_API_KEY not configured." });
}

/** Read the full bin — returns the array stored as the record */
async function readBin(): Promise<any[]> {
  const resp = await fetch(BIN_URL, {
    headers: {
      "X-Master-Key": API_KEY,
      "X-Bin-Meta": "false", // skip metadata wrapper — returns record directly
    },
  });
  if (!resp.ok) throw new Error(`JSONBin read failed: ${resp.status}`);
  // With X-Bin-Meta: false the body IS the record
  return resp.json() as Promise<any[]>;
}

/** Overwrite the bin with a new array (versioning off so we don't accumulate versions) */
async function writeBin(data: any[]): Promise<void> {
  const resp = await fetch(BIN_URL, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      "X-Master-Key": API_KEY,
      "X-Bin-Versioning": "false",
    },
    body: JSON.stringify(data),
  });
  if (!resp.ok) throw new Error(`JSONBin write failed: ${resp.status}`);
}

// ── GET /api/members ────────────────────────────────────────
router.get("/members", async (req, res) => {
  if (!BIN_ID || !API_KEY) { notConfigured(res); return; }
  try {
    const members = await readBin();
    const search = req.query.search ? String(req.query.search).toLowerCase() : "";
    const result = search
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
  if (!BIN_ID || !API_KEY) { res.json({ total: 0, lifeMembers: 0, annualMembers: 0, todayCount: 0 }); return; }
  try {
    const members = await readBin();
    const today = new Date().toISOString().slice(0, 10); // "YYYY-MM-DD"

    let lifeMembers = 0, annualMembers = 0, todayCount = 0;
    for (const m of members) {
      const mt = (m.membershipType ?? "").toLowerCase();
      if (mt === "life")   lifeMembers++;
      if (mt === "annual") annualMembers++;
      const sa = (m.submittedAt ?? "").slice(0, 10);
      if (sa === today) todayCount++;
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
    const members = await readBin();

    const newMember = {
      ...req.body,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      submittedAt: new Date().toISOString(),
      rowIndex: members.length + 1, // 1-based, for UI compat
    };

    members.push(newMember);
    await writeBin(members);

    res.status(201).json(newMember);
  } catch (err) {
    req.log.error({ err }, "member create failed");
    res.status(500).json({ error: "Failed to save member" });
  }
});

export default router;
