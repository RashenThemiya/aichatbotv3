const express = require("express");

const { canAccessCompany } = require("../middleware/auth");
const SaleRequest = require("../models/SaleRequest");

const router = express.Router({ mergeParams: true });

router.use(canAccessCompany);

router.get("/", async (req, res) => {
  try {
    const companyId = req.params.companyId;
    const status = String(req.query.status || "").trim();
    const search = String(req.query.search || "").trim();

    const filter = { companyId };
    if (status) filter.status = status;

    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [
        { customerName: regex },
        { customerPhone: regex },
        { customerEmail: regex },
        { requestedItem: regex },
        { sessionId: regex },
      ];
    }

    const sales = await SaleRequest.find(filter).sort({ createdAt: -1 });
    res.json(sales);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch("/:saleId/status", async (req, res) => {
  try {
    const { saleId, companyId } = req.params;
    const status = String(req.body.status || "").trim();
    const allowedStatuses = ["new", "contacted", "confirmed", "completed", "cancelled"];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ error: "Invalid sale status" });
    }

    const sale = await SaleRequest.findOne({ _id: saleId, companyId });
    if (!sale) {
      return res.status(404).json({ error: "Sale request not found" });
    }

    sale.status = status;
    await sale.save();

    res.json(sale);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
