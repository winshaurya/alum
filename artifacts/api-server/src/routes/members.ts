import { Router, type IRouter } from "express";

const router: IRouter = Router();

const SCRIPT_URL = process.env.GOOGLE_SCRIPT_URL ?? "";

function notConfigured(res: any) {
  res.json({ error: "GOOGLE_SCRIPT_URL not configured yet." });
}

// GET /api/members
router.get("/members", async (req, res) => {
  if (!SCRIPT_URL) { notConfigured(res); return; }
  try {
    const url = new URL(SCRIPT_URL);
    url.searchParams.set("action", "list");
    if (req.query.search) url.searchParams.set("search", String(req.query.search));
    const upstream = await fetch(url.toString(), { redirect: "follow" });
    const data = await upstream.json();
    res.json(data);
  } catch (err) {
    req.log.error({ err }, "members list failed");
    res.status(500).json({ error: "Failed to fetch members" });
  }
});

// GET /api/members/stats
router.get("/members/stats", async (req, res) => {
  if (!SCRIPT_URL) { res.json({ total: 0, lifeMembers: 0, annualMembers: 0, todayCount: 0 }); return; }
  try {
    const url = new URL(SCRIPT_URL);
    url.searchParams.set("action", "stats");
    const upstream = await fetch(url.toString(), { redirect: "follow" });
    const data = await upstream.json();
    res.json(data);
  } catch (err) {
    req.log.error({ err }, "stats failed");
    res.status(500).json({ error: "Failed to get stats" });
  }
});

// POST /api/members
router.post("/members", async (req, res) => {
  if (!SCRIPT_URL) { res.status(503).json({ error: "GOOGLE_SCRIPT_URL not configured." }); return; }
  try {
    const upstream = await fetch(SCRIPT_URL, {
      method: "POST",
      redirect: "follow",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req.body),
    });
    const data = await upstream.json() as { result: string; row?: number; error?: string };
    if (data.result === "success") {
      res.status(201).json({ ...req.body, rowIndex: data.row ?? -1 });
    } else {
      res.status(500).json({ error: data.error ?? "Unknown error from Google Sheets" });
    }
  } catch (err) {
    req.log.error({ err }, "member create failed");
    res.status(500).json({ error: "Failed to save member" });
  }
});

export default router;
