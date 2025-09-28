const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const multer = require("multer");
const app = express();
const PORT = process.env.PORT || 5000;
const path = require("path");

app.use(cors());
app.use(express.json());

// ✅ Use environment variable (set in Railway → Variables)
const mongoURI = process.env.MONGO_URI;  

console.log("🔍 Connecting to MongoDB at:", mongoURI);

const connectWithRetry = async () => {
  try {
    console.log("⏳ Attempting MongoDB connection...");
    await mongoose.connect(mongoURI, {
      dbName: "Billing_system",  // ✅ ensures correct DB is used
      serverSelectionTimeoutMS: 30000,
      socketTimeoutMS: 45000,
    });
    console.log("✅ Connected to MongoDB");
  } catch (err) {
    console.error("❌ MongoDB connection failed. Retrying in 5 seconds...");
    setTimeout(connectWithRetry, 5000);
  }
};

connectWithRetry();

// ==================== Counter Schema ====================
const BranchTransferCounter = mongoose.models.BranchTransferCounter || mongoose.model(
  'BranchTransferCounter',
  
  new mongoose.Schema({
    _id: { type: String, required: true },   // e.g. transfer_document_<orgId>
    sequence_value: { type: Number, default: 0 },
    last_used: { type: Date, default: Date.now },
    organization_id: { type: mongoose.Schema.Types.ObjectId, required: true },
    organization_name: { type: String, required: true },
    doc_type: { type: String, default: 'TRANSFER' }
  }, { versionKey: false, timestamps: true }),
  'counters'
);

const UserSchema = new mongoose.Schema({
  username: String,
  password: String,
  role: String,
  organization_id: mongoose.Schema.Types.ObjectId,
  organization_name: String,
  branch_id: mongoose.Schema.Types.ObjectId,    // 👈 add this
  branch_name: String 
});

const User = mongoose.model("User", UserSchema, "login"); 

const OrganizationSchema = new mongoose.Schema({
  organization_name: { type: String, required: true },
  Admin_name: { type: String, required: true },  // Changed from Admin_name
  address: {
    street: String,
    city: String,
    state: String,
    zip: String,
    country: { type: String, default: "India" }
  },
  Phone_number: { type: String, required: true },  // Changed from Phone_number
  Email: { type: String, required: true },        // Changed from Email
  Gst_no: String,                                 // Changed from Gst_no
  Website_link: String,                           // Changed from Website_link
  instagram_link: String,
  twitter_link: String,
  status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' }
}, { collection: "organizations" });

const Organization = mongoose.model("Organization", OrganizationSchema, "organizations");

const PartySchema = new mongoose.Schema(
  {
    name: { type: String, required: true },              // remove global unique:true
    contact_name: { type: String, required: true },
    status: { type: String, enum: ["Active", "Inactive"], default: "Active" },

    // NEW: organization fields (both required)
    organization_id: { type: mongoose.Schema.Types.ObjectId, required: true },
    organization_name: { type: String, required: true },
  },
  {
    collection: "party_master",
    versionKey: false,
    timestamps: true,
  }
)

const Party = mongoose.model("party_master", PartySchema);

// Schema Definitions
const CategorySchema = new mongoose.Schema({
  name: { type: String, required: true },
  organization_id: { 
    type: mongoose.Schema.Types.ObjectId, 
    required: true,
    ref: 'Organization' // Optional if you have an Organization model
  },
  organization_name: { type: String, required: true },
  status: { type: String, enum: ["Active", "Inactive"], default: "Active" },
  description: String
}, { versionKey: false });

const TypeSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  description: String,
  organization_id: { type: String, required: true },
  organization_name: { type: String, required: true },
  status: { type: String, enum: ["Active", "Inactive"], default: "Active" } 
}, { versionKey: false }); // ✅ Disables __v field

// const SizeSchema = new mongoose.Schema({
//   name: { type: String, required: true, unique: true },
//   description: String
// }, { versionKey: false }); // ✅ Disables __v field

// const ColorSchema = new mongoose.Schema({
//   name: { type: String, required: true, unique: true },
//   code: String // For hex color codes if needed
// }, { versionKey: false }); // ✅ Disables __v field

const SalesRepSchema = new mongoose.Schema({
  rep_id: { type: String, required: true },
  name: { type: String, required: true },
  role: { type: [String], required: true },
  remarks: { type: String },
  branch_id: { type: mongoose.Schema.Types.ObjectId, ref: "Branch" }, // 🔑 NEW
  branch_name: { type: String }, // 🔑 NEW
  organization_id: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true },
  organization_name: { type: String, required: true },
  status: { type: String, enum: ["Active", "Inactive"], default: "Active" }
}, { versionKey: false }); 

SalesRepSchema.index({ rep_id: 1, organization_id: 1 }, { unique: true });

const SalesRep = mongoose.model("SalesRep", SalesRepSchema, "sales_rep_master");

const OnHandQtySchema = new mongoose.Schema({
  product_id: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
  product_name: { type: String, required: true },
  qty: { type: Number, required: true, default: 0 },

  organization_id: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true },
  organization_name: { type: String, required: true },

  branch_id: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", default: null },
  branch_name: { type: String, default: null },

  created_at: { type: Date, default: Date.now }
}, { versionKey: false });

// ✅ Unique per product + org + branch
OnHandQtySchema.index(
  { product_id: 1, organization_id: 1, branch_id: 1 },
  { unique: true }
);

const OnHandQty = mongoose.model("OnHandQty", OnHandQtySchema, "on_hand_qty");

// Create a new collection for maintaining the barcode counter
const CounterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  organization_id: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true },
  sequence_value: { type: Number, default: 0 }
}, { versionKey: false }); 

const Counter = mongoose.model('Counter', CounterSchema);

const StockInCounterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  sequence_value: { type: Number, default: 0 },
  last_used: { type: Date },
  organization_id: { type: mongoose.Schema.Types.ObjectId, required: true },
  organization_name: { type: String, required: true }
}, { versionKey: false });

const StockInCounter = mongoose.model("StockInCounter", StockInCounterSchema);

async function getNextSalesOrderNumber() {
  const counter = await Counter.findByIdAndUpdate(
    'sales_order',
    { $inc: { sequence_value: 1 } },
    { new: true, upsert: true }
  );
  return `SO_${String(counter.sequence_value).padStart(5, '0')}`;
}

// Function to generate next SR bill number
async function getNextSRBillNumber() {
  const counter = await Counter.findByIdAndUpdate(
    'sr_bill',
    { $inc: { sequence_value: 1 } },
    { new: true, upsert: true }
  );
  return `SR_${String(counter.sequence_value).padStart(4, '0')}`;
}

async function initializeStockCounter() {
  const counterExists = await StockInCounter.findById("stock_document");
  if (!counterExists) {
    await StockInCounter.create({ _id: "stock_document", sequence_value: 0 });
  }
}

initializeStockCounter();

async function getNextSequenceValue(sequenceName) {
  const counter = await Counter.findByIdAndUpdate(
    sequenceName,
    { $inc: { sequence_value: 1 } },
    { new: true, upsert: true }
  );
  return counter.sequence_value;
}// First, update the SalesCounter schema to match StockInCounter

const SalesCounterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  sequence_value: { type: Number, default: 0 },
  last_used: { type: Date }
}, { versionKey: false });

const SalesCounter = mongoose.model('SalesCounter', SalesCounterSchema);

// Initialize function for sales counter
async function initializeSalesCounter() {
  try {
    const counter = await SalesCounter.findById('sales_document');
    if (!counter) {
      await SalesCounter.create({
        _id: 'sales_document',
        sequence_value: 100000, // Start from 100000 instead of 0
        last_used: new Date()
      });
      console.log("✅ Sales Counter initialized");
    }
  } catch (error) {
    console.error("❌ Error initializing sales counter:", error);
  }
}

// Call this when your server starts
initializeSalesCounter();

async function getNextSalesDocumentNumber(organizationName) {
  try {
    const counterId = `sales_document_${organizationName}`;
    
    // Find and increment the counter for this specific organization and branch
    const counter = await SalesCounter.findOneAndUpdate(
      { _id: counterId },
      { 
        $inc: { sequence_value: 1 },
        $set: { last_used: new Date() }
      },
      { new: true, upsert: true }
    );

    // Add 100000 to the counter value for display
    const displayValue = counter.sequence_value + 100000;
    const orgPrefix = organizationName.substring(0, 3).toUpperCase();
    
    return `SO_${orgPrefix}_${String(displayValue).padStart(6, '0')}`;
  } catch (error) {
    console.error("Error generating sales document number:", error);
    throw new Error("Failed to generate sales document number");
  }
}

// Also update the peek function to match
async function peekNextSalesDocumentNumber(organizationName) {
  try {
    const counterId = `sales_document_${organizationName}`;
    const counter = await SalesCounter.findOne({ _id: counterId });
    
    // Use the same logic as getNextSalesDocumentNumber
    const nextValue = (counter?.sequence_value || 0) + 100000 + 1;
    
    const orgPrefix = organizationName.substring(0, 3).toUpperCase();
    return `SO_${orgPrefix}_${String(nextValue).padStart(6, '0')}`;
  } catch (error) {
    console.error("Error peeking next sales document number:", error);
    return "SO_ORG_100001"; // Fallback
  }
}

// Run this once to reset all sales counters to 0
async function resetSalesCounters() {
  try {
    await SalesCounter.updateMany(
      {},
      { $set: { sequence_value: 0 } }
    );
    console.log("✅ All sales counters reset to start from 0");
  } catch (error) {
    console.error("❌ Error resetting sales counters:", error);
  }
}

// Call this function once
// resetSalesCounters();

/**
 * Consume a specific provided doc number:
 * - If it's exactly the "next", we advance the counter to that seq.
 * - If counter already >= seq => the docNo was used: return { ok:false } (409).
 * - If counter is behind, we "catch up" to seq atomically using $max.
 */
async function consumeProvidedDocNo(orgId, orgName, providedDocNo, docType = 'TRANSFER') {
  const seq = parseSeqFromDocNo(providedDocNo);
  if (!seq) return { ok: false, message: 'Invalid document number format' };

  const _id = `transfer_document_${orgId}`;
  const updated = await Counter.findOneAndUpdate(
    { _id },
    {
      $setOnInsert: { organization_id: orgId, organization_name: orgName, doc_type: docType },
      $max: { sequence_value: seq },               // move forward up to provided seq
      $set: { last_used: new Date() }
    },
    { new: true, upsert: true }
  );

  if (updated.sequence_value > seq) {
    // Someone already consumed seq (or beyond) -> duplicate attempt
    return { ok: false, message: 'Document number already used' };
  }
  // If sequence_value == seq, we're good (consumed this number)
  // If sequence_value < seq, $max moved it up to seq (also consumed)
  return { ok: true };
}

/* =========================
   NEW: BranchTransferMaster
   ========================= */
const BranchTransferMaster = mongoose.models.BranchTransferMaster || mongoose.model(
  'BranchTransferMaster',
  new mongoose.Schema({
    date: { type: Date, default: Date.now },
    document_no: { type: String, required: true },

    description: { type: String, default: '' },
    status: { type: String, enum: ['draft', 'complete'], default: 'draft' },

    organization_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
    organization_name: { type: String, required: true },

    from_branch_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true },
    from_branch_name: { type: String, required: true },

    to_branch_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true },
    to_branch_name: { type: String, required: true },

    created_at: { type: Date, default: Date.now }
  }, { versionKey: false, timestamps: true })
    .index({ organization_id: 1, document_no: 1 }, { unique: true }),
  'branch_transfer_master'
);

/* =========================
   NEW: BranchTransferItem
   ========================= */
const BranchTransferItem = mongoose.models.BranchTransferItem || mongoose.model(
  'BranchTransferItem',
  new mongoose.Schema({
    document_no: { type: String, required: true },
    date: { type: Date, default: Date.now },

    product_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    product_name: { type: String, required: true },

    category_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    category_name: { type: String, required: true },

    type_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Type', required: true },
    type_name: { type: String, required: true },

    party_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Party' },
    party_name: { type: String, default: 'N/A' },

    quantity: { type: Number, required: true },

    organization_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
    organization_name: { type: String, required: true },

    from_branch_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true },
    from_branch_name: { type: String, required: true },

    to_branch_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true },
    to_branch_name: { type: String, required: true },

    created_at: { type: Date, default: Date.now }
  }, { versionKey: false, timestamps: true })
    .index({ organization_id: 1, document_no: 1 }),
  'branch_transfer_items'
);

/* =========================
   Helpers: next document no
   ========================= */
function pad6(n) {
  return String(n).padStart(6, '0');
}

function formattDocNo(orgName, seq) {
  // Always start at 100001
  const base = 100000;
  return `BT_${orgName}_${String(base + seq).slice(-6)}`;
}

async function consumeNextDocNo(orgId, orgName, docType = 'TRANSFER') {
  const _id = `transfer_document_${orgId}`;
  const c = await Counter.findOneAndUpdate(
    { _id },
    { 
      $inc: { sequence_value: 1 }, 
      $set: { last_used: new Date(), organization_id: orgId, organization_name: orgName, doc_type: docType } 
    },
    { new: true, upsert: true }
  );

  // force sequence_value back into "relative count" mode
  const relativeSeq = c.sequence_value > 100000 ? c.sequence_value - 100000 : c.sequence_value;
  return formattDocNo(orgName, relativeSeq);
}

async function peekNextDocNo(orgId, orgName, docType = 'TRANSFER') {
  const _id = `transfer_document_${orgId}`;
  const c = await Counter.findById(_id);
  const nextSeq = ((c?.sequence_value || 0) % 100000) + 1;
  return formattDocNo(orgName, nextSeq);
}

function parseSeqFromDocNo(docNo) {
  // Accepts formats like BT_NesaBurkha_000123 (grabs trailing digits)
  const m = String(docNo).match(/(\d+)$/
  );
  return m ? parseInt(m[1], 10) : null;
}

/* =====================================================
   APIs: Branch Transfers (list, details, next-doc, post)
   ===================================================== */

// List for grid
app.get('/api/branch-transfers', async (req, res) => {
  try {
    const { organization_id } = req.query;
    if (!organization_id || !mongoose.Types.ObjectId.isValid(organization_id)) {
      return res.status(400).json({ message: 'Valid organization_id is required' });
    }
    const rows = await BranchTransferMaster.find({ organization_id })
      .select('date document_no status description from_branch_name to_branch_name')
      .sort({ date: -1, createdAt: -1 });
    res.json(rows);
  } catch (e) {
    console.error('Error listing transfers:', e);
    res.status(500).json({ message: 'Server error' });
  }
});

// Details for modal
app.get('/api/branch-transfers/details/:document_no', async (req, res) => {
  try {
    const { organization_id } = req.query;
    const { document_no } = req.params;
    if (!organization_id || !mongoose.Types.ObjectId.isValid(organization_id)) {
      return res.status(400).json({ message: 'Valid organization_id is required' });
    }
    const master = await BranchTransferMaster.findOne({ organization_id, document_no });
    if (!master) return res.status(404).json({ message: 'Transfer not found' });

    const items = await BranchTransferItem.find({ organization_id, document_no })
      .select('product_name quantity price total_amount');

    res.json({ master, items });
  } catch (e) {
    console.error('Error fetching details:', e);
    res.status(500).json({ message: 'Server error' });
  }
});

// Next document number (peek/consume)
app.get('/api/branch-transfers/next-document', async (req, res) => {
  try {
    const { organization_id, organization_name, doc_type = 'TRANSFER', mode = 'peek' } = req.query;
    if (!organization_id || !mongoose.Types.ObjectId.isValid(organization_id)) {
      return res.status(400).json({ message: 'Valid organization_id is required' });
    }
    if (!organization_name) {
      return res.status(400).json({ message: 'organization_name is required' });
    }
    const nextDocumentNo = (mode === 'consume')
      ? await consumeNextDocNo(organization_id, organization_name, doc_type)
      : await peekNextDocNo(organization_id, organization_name, doc_type);

    res.json({ nextDocumentNo });
  } catch (e) {
    console.error('Error getting next doc no:', e);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create / Complete transfer
app.post('/api/branch-transfers', async (req, res) => {
  const payload = req.body;
  try {
    const {
      document_no, date, description, status,
      from_branch_id, from_branch_name,
      to_branch_id, to_branch_name,
      organization_id, organization_name,
      products = []
    } = payload;

    if (!organization_id || !mongoose.Types.ObjectId.isValid(organization_id)) {
      return res.status(400).json({ message: 'Valid organization_id is required' });
    }
    if (!from_branch_id || !to_branch_id) {
      return res.status(400).json({ message: 'Both from_branch_id and to_branch_id are required' });
    }
    if (String(from_branch_id) === String(to_branch_id)) {
      return res.status(400).json({ message: 'From Branch and To Branch cannot be the same' });
    }
    if (!products.length) {
      return res.status(400).json({ message: 'At least one product is required' });
    }
    for (const it of products) {
      if (!it.product_id || !it.category_id || !it.type_id || it.quantity <= 0) {
        return res.status(400).json({ message: 'Invalid product line (id/type/category/quantity required)' });
      }
    }

    // Confirm/assign document number (and CONSUME it)
    let docNo = document_no;
    if (docNo) {
      const consumed = await consumeProvidedDocNo(organization_id, organization_name, docNo, 'TRANSFER');
      if (!consumed.ok) {
        // Suggest the next one so UI can refresh
        const suggest = await peekNextDocNo(organization_id, organization_name, 'TRANSFER');
        return res.status(409).json({
          message: consumed.message || 'Document number conflict',
          next_suggested: suggest
        });
      }
    } else {
      docNo = await consumeNextDocNo(organization_id, organization_name, 'TRANSFER');
    }

    // Read current on-hand for all items at FROM branch
    const wantedIds = products.map(p => new mongoose.Types.ObjectId(p.product_id));
    const onhand = await OnHandQty.find({
      organization_id,
      branch_id: from_branch_id,
      product_id: { $in: wantedIds }
    });
    const availMap = new Map(onhand.map(r => [String(r.product_id), r.qty]));

    for (const p of products) {
      const avail = availMap.get(String(p.product_id)) || 0;
      if (p.quantity > avail) {
        return res.status(400).json({
          message: `Quantity for ${p.product_name} exceeds available quantity in ${from_branch_name} (${avail})`
        });
      }
    }

    // Attempt transaction if possible
    let session = null;
    const canTxn = !!mongoose.connection?.client?.s?.options?.replicaSet;
    try {
      if (canTxn) {
        session = await mongoose.startSession();
        session.startTransaction();
      }

      const masterDoc = await BranchTransferMaster.create([{
        date,
        document_no: docNo,
        description: description || '',
        status: status || 'complete',
        organization_id,
        organization_name,
        from_branch_id,
        from_branch_name,
        to_branch_id,
        to_branch_name
      }], { session });
      const master = masterDoc[0];

      const itemsPayload = products.map(p => ({
        document_no: docNo,
        date,
        product_id: p.product_id,
        product_name: p.product_name,
        category_id: p.category_id,
        category_name: p.category_name,
        type_id: p.type_id,
        type_name: p.type_name,
        party_id: p.party_id || null,
        party_name: p.party_name || 'N/A',
        quantity: p.quantity,
        organization_id,
        organization_name,
        from_branch_id,
        from_branch_name,
        to_branch_id,
        to_branch_name
      }));
      await BranchTransferItem.insertMany(itemsPayload, { session });

      // Update on-hand: minus from, plus to
      for (const p of products) {
        await OnHandQty.findOneAndUpdate(
          { organization_id, branch_id: from_branch_id, product_id: p.product_id },
          {
            $setOnInsert: {
              organization_name,
              branch_name: from_branch_name,
              product_name: p.product_name
            },
            $inc: { qty: -Math.abs(p.quantity) },
            $set: { updated_at: new Date() }
          },
          { upsert: true, new: true, session }
        );

        await OnHandQty.findOneAndUpdate(
          { organization_id, branch_id: to_branch_id, product_id: p.product_id },
          {
            $setOnInsert: {
              organization_name,
              branch_name: to_branch_name,
              product_name: p.product_name
            },
            $inc: { qty: Math.abs(p.quantity) },
            $set: { updated_at: new Date() }
          },
          { upsert: true, new: true, session }
        );
      }

      if (session) {
        await session.commitTransaction();
        session.endSession();
      }
      return res.json({ success: true, document_no: docNo, masterId: master._id });

    } catch (txErr) {
      if (session) { try { await session.abortTransaction(); session.endSession(); } catch (_e) {} }
      console.error('Transfer write error:', txErr);
      return res.status(500).json({ message: 'Server error', details: txErr.message });
    }
  } catch (e) {
    console.error('Error creating transfer:', e);
    res.status(500).json({ message: 'Server error', details: e.message });
  }
});

/* =====================================================
   API: On-hand quantities for a given branch (for your UI)
   ===================================================== */
app.get('/api/onhand-quantities', async (req, res) => {
  try {
    const { organization_id, branch_id } = req.query;
    if (!organization_id || !mongoose.Types.ObjectId.isValid(organization_id)) {
      return res.status(400).json({ message: 'Valid organization_id is required' });
    }
    if (!branch_id || !mongoose.Types.ObjectId.isValid(branch_id)) {
      return res.status(400).json({ message: 'Valid branch_id is required' });
    }
    const rows = await OnHandQty.find({ organization_id, branch_id })
      .select('product_id product_name qty')
      .lean();
    res.json(rows.map(r => ({ product_id: r.product_id, product_name: r.product_name, quantity: r.qty })));
  } catch (e) {
    console.error('Error fetching on-hand quantities:', e);
    res.status(500).json({ message: 'Server error' });
  }
});

/* =====================================================
   APIs: Product search (separate, for type-ahead)
   Returns denormalized names for category/type/party
   ===================================================== */

// Text search
app.get('/api/products/search', async (req, res) => {
  try {
    const { organization_id, q = '' } = req.query;
    if (!organization_id || !mongoose.Types.ObjectId.isValid(organization_id)) {
      return res.status(400).json({ message: 'Valid organization_id is required' });
    }

    const cond = {
      organization_id: new mongoose.Types.ObjectId(organization_id),
      status: 'Active'
    };
    if (q.trim()) {
      cond.$or = [
        { product_name: { $regex: q.trim(), $options: 'i' } },
        { bar_code: { $regex: q.trim(), $options: 'i' } }
      ];
    }

    // Lean + small projection for speed
    const docs = await Product.find(cond, { product_name: 1, price: 1, bar_code: 1, category_id: 1, type_id: 1, party_id: 1 })
      .limit(50).lean();

    // Enrich names (category/type/party) — minimal extra queries using a cache map
    const catIds = [...new Set(docs.map(d => String(d.category_id)).filter(Boolean))];
    const typeIds = [...new Set(docs.map(d => String(d.type_id)).filter(Boolean))];
    const partyIds = [...new Set(docs.map(d => String(d.party_id)).filter(Boolean))];

    const [cats, types, parties] = await Promise.all([
      Category.find({ _id: { $in: catIds } }, { name: 1 }).lean(),
      Type.find({ _id: { $in: typeIds } }, { name: 1 }).lean(),
      Party.find({ _id: { $in: partyIds } }, { name: 1 }).lean()
    ]);

    const catMap = new Map(cats.map(c => [String(c._id), c.name]));
    const typeMap = new Map(types.map(t => [String(t._id), t.name]));
    const partyMap = new Map(parties.map(p => [String(p._id), p.name]));

    const result = docs.map(d => ({
      _id: d._id,
      product_name: d.product_name,
      price: d.price || 0,
      bar_code: d.bar_code || '',
      category_id: d.category_id || null,
      category_name: d.category_id ? (catMap.get(String(d.category_id)) || 'N/A') : 'N/A',
      type_id: d.type_id || null,
      type_name: d.type_id ? (typeMap.get(String(d.type_id)) || 'N/A') : 'N/A',
      party_id: d.party_id || null,
      party_name: d.party_id ? (partyMap.get(String(d.party_id)) || 'N/A') : 'N/A'
    }));

    res.json(result);
  } catch (e) {
    console.error('Error searching products:', e);
    res.status(500).json({ message: 'Server error' });
  }
});

// Optional: barcode lookup (fast path)
app.get('/api/products/by-barcode', async (req, res) => {
  try {
    const { organization_id, bar_code } = req.query;
    if (!organization_id || !mongoose.Types.ObjectId.isValid(organization_id)) {
      return res.status(400).json({ message: 'Valid organization_id is required' });
    }
    if (!bar_code) return res.status(400).json({ message: 'bar_code is required' });

    const d = await Product.findOne(
      { organization_id, bar_code, status: 'Active' },
      { product_name: 1, price: 1, bar_code: 1, category_id: 1, type_id: 1, party_id: 1 }
    ).lean();
    if (!d) return res.status(404).json({ message: 'Product not found' });

    const [cat, type, party] = await Promise.all([
      d.category_id ? Category.findById(d.category_id, { name: 1 }).lean() : null,
      d.type_id ? Type.findById(d.type_id, { name: 1 }).lean() : null,
      d.party_id ? Party.findById(d.party_id, { name: 1 }).lean() : null,
    ]);

    res.json({
      _id: d._id,
      product_name: d.product_name,
      price: d.price || 0,
      bar_code: d.bar_code || '',
      category_id: d.category_id || null,
      category_name: cat?.name || 'N/A',
      type_id: d.type_id || null,
      type_name: type?.name || 'N/A',
      party_id: d.party_id || null,
      party_name: party?.name || 'N/A'
    });
  } catch (e) {
    console.error('Error barcode lookup:', e);
    res.status(500).json({ message: 'Server error' });
  }
});

app.get("/api/productss", async (req, res) => {
  try {
    const { organizationId, branchId } = req.query; // Change to organizationId
    console.log("Fetching products for organization:", organizationId);

    if (!organizationId) {
      return res.status(400).json({ message: "organizationId is required" });
    }

    const orgFilter = mongoose.Types.ObjectId.isValid(organizationId) 
      ? { organization_id: new mongoose.Types.ObjectId(organizationId) }
      : { organization_id: organizationId };

    const products = await Product.find(orgFilter)
      .populate("category_id", "name")
      .populate("type_id", "name")
      .populate("party_id", "name")
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json(products);
  } catch (error) {
    console.error("Error fetching products:", error);
    res.status(500).json({ message: "Error fetching products", error: error.message });
  }
});

app.get('/api/categoriesss', async (req, res) => {
  try {
    const { organizationId, branchId } = req.query;

    if (!organizationId || !branchId) {
      return res.status(400).json({ message: "OrganizationId and BranchId are required" });
    }

    const categories = await Category.find({
      organization_id: new mongoose.Types.ObjectId(organizationId),
      branch_id: new mongoose.Types.ObjectId(branchId)
    }).lean();

    res.status(200).json(categories);
  } catch (error) {
    console.error("❌ Error fetching categories:", error);
    res.status(500).json({ message: "Error fetching categories" });
  }
});


app.get("/api/categoriess", async (req, res) => {
  try {
    const { organizationId } = req.query; // Change to organizationId
    
    if (!organizationId) {
      return res.status(400).json({ message: "Organization ID is required" });
    }

    if (!mongoose.Types.ObjectId.isValid(organizationId)) {
      return res.status(400).json({ message: "Invalid organization ID format" });
    }

    const categories = await Category.find({ 
      organization_id: new mongoose.Types.ObjectId(organizationId) 
    }).lean();
    
    res.status(200).json(categories);
  } catch (error) {
    console.error("Error fetching categories:", error);
    res.status(500).json({ message: "Error fetching categories" });
  }
});

app.get("/api/typess", async (req, res) => {
  try {
    const { organizationId } = req.query; // Change from headers to query
    if (!organizationId) {
      return res.status(400).json({ message: "organizationId is required" });
    }

    const types = await Type.find({ organization_id: organizationId }).lean();
    res.status(200).json(types);
  } catch (error) {
    console.error("Error fetching types:", error);
    res.status(500).json({ message: "Error fetching types" });
  }
});

app.get("/api/partiess", async (req, res) => {
  try {
    const { organizationId } = req.query; // Change from orgId to organizationId
    if (!organizationId) return res.status(400).json({ message: "organizationId is required" });

    const parties = await Party.find({ organization_id: organizationId }).sort({ name: 1 });
    res.status(200).json(parties);
  } catch (error) {
    console.error("Error fetching parties:", error);
    res.status(500).json({ message: "Error fetching parties" });
  }
});

app.get("/api/sales_repss", async (req, res) => {
  try {
    const { organizationId, branchId } = req.query;
    
    if (!organizationId || !branchId) {
      return res.status(400).json({ message: "Organization ID and Branch ID are required" });
    }

    const salesReps = await SalesRep.find({
      organization_id: organizationId,
      branch_id: branchId
    }).lean();

    const cashiers = salesReps.filter(rep => rep.role.includes("cashier"));
    const reps = salesReps.filter(rep => rep.role.includes("rep"));

    res.status(200).json({ cashiers, reps });
  } catch (error) {
    console.error("Error fetching sales reps:", error);
    res.status(500).json({ message: "Error fetching sales reps", error: error.message });
  }
});

// Update this endpoint to use query parameters instead of URL parameters
app.get("/api/onhandqty/:productId", async (req, res) => {
  try {
    const { productId } = req.params;
    const { organizationId, branchId } = req.query;
    
    if (!organizationId || !branchId) {
      return res.status(400).json({ message: "Organization ID and Branch ID are required" });
    }

    const stock = await OnHandQty.findOne({
      product_id: new mongoose.Types.ObjectId(productId),
      organization_id: new mongoose.Types.ObjectId(organizationId),
      branch_id: new mongoose.Types.ObjectId(branchId)
    });
    
    if (!stock) {
      return res.status(404).json({ message: "Stock not found", qty: 0 });
    }
    
    res.json({ qty: stock.qty });
  } catch (error) {
    console.error("Error fetching stock:", error);
    res.status(500).json({ message: "Error fetching stock", error: error.message });
  }
});

app.get("/api/sales_reps", async (req, res) => {
  console.log("Fetching sales reps...");
  try {
    const salesReps = await SalesRep.find().lean();

    // 🔹 Filter sales reps with "cashier" role
    const cashiers = salesReps.filter(rep => rep.role.includes("cashier"));

    // 🔹 Filter sales reps with "rep" role
    const reps = salesReps.filter(rep => rep.role.includes("rep"));

    console.log("Cashiers:", cashiers);
    console.log("Sales Reps:", reps);

    res.status(200).json({ cashiers, reps });

  } catch (error) {
    console.error("Error fetching sales reps:", error);
    res.status(500).json({ message: "Error fetching sales reps", error: error.message });
  }
});

app.get('/api/sales/completed', async (req, res) => {
  try {
    let { fromDate, toDate, organizationId, branchId } = req.query;

    if (!fromDate || !toDate || fromDate.trim() === '' || toDate.trim() === '') {
      return res.status(400).json({ message: "Both fromDate and toDate must be valid dates." });
    }

    if (!organizationId || !branchId) {
      return res.status(400).json({ message: "OrganizationId and BranchId are required" });
    }

    const start = new Date(fromDate);
    const end = new Date(toDate);
    end.setHours(23, 59, 59, 999);

    // ✅ Fetch sales only for logged in org + branch
    const sales = await SalesMaster.find({
      status: "complete",
      date: { $gte: start, $lte: end },
      organization_id: new mongoose.Types.ObjectId(organizationId),
      branch_id: new mongoose.Types.ObjectId(branchId)
    }).lean();

    if (sales.length === 0) {
      return res.status(404).json({ message: "No sales found for the selected date range." });
    }
    
    let paymentTotals = { cash: 0, card: 0, gpay: 0 };
    let gstPaymentBreakdown = { "5%": { cash: 0, card: 0, gpay: 0 }, "18%": { cash: 0, card: 0, gpay: 0 } };
    
    // Process each sale
    for (const sale of sales) {
      console.log(`Processing Sale: ${sale.document_no}`);
      console.log(`Payment Method: ${sale.payment_method}`);
      console.log(`Grand Total: ${sale.grand_total}`);
      
      // Ensure grand_total is a number
      const grandTotal = Number(sale.grand_total);
      
      // Find related sales items
      const salesItems = await SalesItems.find({ document_no: sale.document_no }).lean();
      
      // Check if we have payment breakdown in salesItems
      let hasPaymentData = false;
      let itemTotals = {
        cash: 0,
        card: 0,
        gpay: 0
      };
      
      // Sum up amounts from salesitems
      salesItems.forEach(item => {
        const gstRate = `${Number(item.gst_rate)}%`;
        const cashAmount = Number(item.cash) || 0;
        const cardAmount = Number(item.card) || 0;
        const gpayAmount = Number(item.gpay) || 0;

        if (gstRate === "5%" || gstRate === "18%") {
          gstPaymentBreakdown[gstRate].cash += cashAmount;
          gstPaymentBreakdown[gstRate].card += cardAmount;
          gstPaymentBreakdown[gstRate].gpay += gpayAmount;
        }

        paymentTotals.cash += cashAmount;
        paymentTotals.card += cardAmount;
        paymentTotals.gpay += gpayAmount;
      
        if (item.cash && Number(item.cash) > 0) {
          itemTotals.cash += Number(item.cash);
          hasPaymentData = true;
        }
        if (item.card && Number(item.card) > 0) {
          itemTotals.card += Number(item.card);
          hasPaymentData = true;
        }
        if (item.gpay && Number(item.gpay) > 0) {
          itemTotals.gpay += Number(item.gpay);
          hasPaymentData = true;
        }
      });

      // Use salesItems payment data if available
      if (hasPaymentData) {
        paymentTotals.cash += itemTotals.cash;
        paymentTotals.card += itemTotals.card;
        paymentTotals.gpay += itemTotals.gpay;
        console.log("Using payment data from SalesItems:", itemTotals);
      } 
      // Otherwise fall back to SalesMaster payment_method
      else {
        const paymentMethod = sale.payment_method ? sale.payment_method.toString().trim() : "";
        
        if (paymentMethod === "Cash") {
          paymentTotals.cash += grandTotal;
        } else if (paymentMethod === "Card") {
          paymentTotals.card += grandTotal;
        } else if (paymentMethod === "GPay") {
          paymentTotals.gpay += grandTotal;
        } else if (paymentMethod.includes("+")) {
          // Split amount equally if multiple payment methods
          const methods = paymentMethod.split("+").map(m => m.trim());
          const splitAmount = grandTotal / methods.length;
          
          methods.forEach(method => {
            if (method === "Cash") {
              paymentTotals.cash += splitAmount;
            } else if (method === "Card") {
              paymentTotals.card += splitAmount;
            } else if (method === "GPay") {
              paymentTotals.gpay += splitAmount;
            }
          });
        } else {
          // Handle unknown payment method by assigning to "Other"
          console.log(`Unknown payment method: ${paymentMethod}, adding amount to Cash`);
          paymentTotals.cash += grandTotal; // Default to cash if unknown
        }
        console.log("Using payment data from SalesMaster:", { method: paymentMethod, amount: grandTotal });
      }
    }
    
    console.log("Final Payment Totals:", paymentTotals);
    
    // Ensure all values are numbers before formatting
    const cashTotal = Number(paymentTotals.cash) || 0;
    const cardTotal = Number(paymentTotals.card) || 0;
    const gpayTotal = Number(paymentTotals.gpay) || 0;
    const overallTotal = cashTotal + cardTotal + gpayTotal;
    
    // Prepare final summary for response
    const formattedSummary = [
      { method: "Cash", total: cashTotal },
      { method: "Card", total: cardTotal },
      { method: "GPay", total: gpayTotal },
      { method: "Total", total: overallTotal }
    ];
    
     // Initialize tax summary
     let gstSummary = {};

     for (const sale of sales) {
       const salesItems = await SalesItems.find({ document_no: sale.document_no }).lean();
 
       sale.sales_items = salesItems; // Attach items to sale
 
       salesItems.forEach(item => {
         const gstRate = Number(item.gst_rate);  // Fetch GST Rate
         const gstAmount = Number(item.gst_amt); // Fetch GST Amount
 
         // ✅ For SO_ Orders: Include ALL GST (no filtering)
    if (sale.document_no.startsWith("SO_")) {
      if (!gstSummary[gstRate]) {
        gstSummary[gstRate] = { gstAmount: 0 };
      }
      gstSummary[gstRate].gstAmount += gstAmount;
    }

    else if (sale.document_no.startsWith("SR_") && item.is_exchange === true) {
      if (!gstSummary[gstRate]) {
        gstSummary[gstRate] = { gstAmount: 0 };
      }
      gstSummary[gstRate].gstAmount += gstAmount;
    }
       });
     }
 
     const gstSummaryArray = Object.keys(gstSummary)
     .filter(rate => rate !== "0") // Exclude 0% GST
     .map(rate => ({
       gstRate: rate + '%',
       gstAmount: gstSummary[rate].gstAmount.toFixed(2),
       cgst: (gstSummary[rate].gstAmount / 2).toFixed(2),
       sgst: (gstSummary[rate].gstAmount / 2).toFixed(2),
     }));   
 
     const totalGST = {
       gstAmount: Object.values(gstSummary).reduce((sum, item) => sum + item.gstAmount, 0).toFixed(2),
       cgst: Object.values(gstSummary).reduce((sum, item) => sum + item.gstAmount / 2, 0).toFixed(2),
       sgst: Object.values(gstSummary).reduce((sum, item) => sum + item.gstAmount / 2, 0).toFixed(2)
     };
 
     const formattedGSTBreakdown = Object.keys(gstPaymentBreakdown).map(rate => ({
      gstRate: rate,
      cash: gstPaymentBreakdown[rate].cash.toFixed(2),
      card: gstPaymentBreakdown[rate].card.toFixed(2),
      gpay: gstPaymentBreakdown[rate].gpay.toFixed(2),
    }));
    
    res.status(200).json({
      sales,
      paymentMethodSummary: [
        { method: "Cash", total: paymentTotals.cash },
        { method: "Card", total: paymentTotals.card },
        { method: "GPay", total: paymentTotals.gpay },
        { method: "Total", total: paymentTotals.cash + paymentTotals.card + paymentTotals.gpay }
      ],
      gstPaymentBreakdown: formattedGSTBreakdown,
      gstSummary: gstSummaryArray,
      totalGST

    });
  } catch (error) {
    console.error("Error fetching sales report:", error);
    res.status(500).json({ message: "Error fetching sales report", error: error.message });
  }
});

// Add validation for organization name format
app.get("/api/sales/next-document", async (req, res) => {
  try {
    const organizationName = req.query.organizationName || req.headers.organizationname;
    
    if (!organizationName) {
      return res.status(400).json({ 
        message: "Organization name is required",
        details: "Provide organizationName as query parameter or organizationname header"
      });
    }

    // Optional: Validate organization name format
    if (typeof organizationName !== 'string' || organizationName.trim().length === 0) {
      return res.status(400).json({ 
        message: "Invalid organization name format" 
      });
    }

    const normalizedOrgName = organizationName.trim();
    const nextDocumentNo = await peekNextSalesDocumentNumber(normalizedOrgName);
    
    res.json({ 
      nextDocumentNo,
      organizationName: normalizedOrgName,
      success: true
    });
  } catch (error) {
    console.error("Error fetching next document number:", error);
    
    // More specific error handling
    if (error.name === 'OrganizationNotFoundError') {
      return res.status(404).json({ 
        message: "Organization not found",
        organizationName: organizationName
      });
    }
    
    res.status(500).json({ 
      message: "Error fetching document number", 
      error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
    });
  }
});

async function getNextDocumentNumber(organization_id, organization_name) {
  const counterId = `stock_document_${organization_id}`;
  const counter = await StockInCounter.findOneAndUpdate(
    { _id: counterId },
    {
      $inc: { sequence_value: 1 },
      $set: { last_used: new Date(), organization_id, organization_name }
    },
    { new: true, upsert: true }
  );
  return formatDocNo(counter.sequence_value);
}

app.get("/api/parties", async (req, res) => {
  try {
    const { orgId } = req.query;
    if (!orgId) return res.status(400).json({ message: "orgId is required" });

    const parties = await Party.find({ organization_id: orgId }).sort({ name: 1 });
    res.status(200).json(parties);
  } catch (error) {
    console.error("Error fetching parties:", error);
    res.status(500).json({ message: "Error fetching parties" });
  }
});                         

// 📌 POST: Add a new party
app.post("/api/parties", async (req, res) => {
  try {
    const { name, contact_name, organization_id, organization_name } = req.body;

    // Validation
    if (!name || !contact_name || !organization_id || !organization_name) {
      return res.status(400).json({ message: "All fields are required" });
    }

    // Make name unique within same organization
    const existingParty = await Party.findOne({ name, organization_id });
    if (existingParty) {
      return res.status(400).json({ field: "name", message: "Party name already exists" });
    }

    // ✅ include org fields when saving
    const newParty = new Party({
      name,
      contact_name,
      organization_id,
      organization_name,
    });

    await newParty.save();
    res.status(201).json({ message: "Party added successfully", party: newParty });
  } catch (error) {
    console.error("Error adding party:", error);
    res.status(500).json({ message: "Error adding party" });
  }
});

// 📌 PUT: Update an existing party
app.put("/api/parties/:id", async (req, res) => {
  try {
    const { name, contact_name, organization_id } = req.body;
    if (!name || !contact_name || !organization_id) {
      return res.status(400).json({ message: "All fields are required" });
    }

    // ensure we only update a party that belongs to this org
    const updatedParty = await Party.findOneAndUpdate(
      { _id: req.params.id, organization_id },
      { name, contact_name },
      { new: true, runValidators: true }
    );

    if (!updatedParty) return res.status(404).json({ message: "Party not found" });
    res.status(200).json({ message: "Party updated successfully", party: updatedParty });
  } catch (error) {
    console.error("Error updating party:", error);
    if (error?.code === 11000) {
      return res.status(400).json({ field: "name", message: "Party name already exists" });
    }
    res.status(500).json({ message: "Error updating party" });
  }
});

// 📌 TOGGLE: Activate or Deactivate a party
app.put("/api/parties/:id/toggle-status", async (req, res) => {
  try {
    const { organization_id } = req.body;
    if (!organization_id) {
      return res.status(400).json({ message: "organization_id is required" });
    }

    const party = await Party.findOne({ _id: req.params.id, organization_id });
    if (!party) return res.status(404).json({ message: "Party not found" });

    party.status = party.status === "Active" ? "Inactive" : "Active";
    await party.save();

    res.status(200).json({ message: `Party is now ${party.status}`, status: party.status });
  } catch (error) {
    console.error("Error toggling party status:", error);
    res.status(500).json({ message: "Error updating party status" });
  }
});

// Add this to your backend routes
app.get("/api/onhandqty/:productId/:organizationId/:branchId", async (req, res) => {
  try {
    const { productId, organizationId, branchId } = req.params;
    
    const stock = await OnHandQty.findOne({
      product_id: new mongoose.Types.ObjectId(productId),
      organization_id: new mongoose.Types.ObjectId(organizationId),
      branch_id: new mongoose.Types.ObjectId(branchId)
    });
    
    if (!stock) {
      return res.status(404).json({ message: "Stock not found", qty: 0 });
    }
    
    res.json({ qty: stock.qty });
  } catch (error) {
    console.error("Error fetching stock:", error);
    res.status(500).json({ message: "Error fetching stock", error: error.message });
  }
});

app.put("/api/onhandqty/:productId", async (req, res) => {
  try {
    const { qty } = req.body;

    const updatedQty = await OnHandQty.findOneAndUpdate(
      { product_id: req.params.productId },
      { qty },
      { new: true }
    );

    if (!updatedQty) {
      return res.status(404).json({ message: "Product not found in on_hand_qty" });
    }

    res.status(200).json({ message: "Stock updated", updatedQty });
  } catch (error) {
    console.error("Error updating stock:", error);
    res.status(500).json({ message: "Error updating stock" });
  }
});

// Update sale status
app.patch('/api/sales/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    const updatedSale = await SalesMaster.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    ).lean();

    if (!updatedSale) {
      return res.status(404).json({ message: 'Sale not found' });
    }

    res.status(200).json({
      message: 'Sale status updated successfully',
      sale: updatedSale
    });
  } catch (error) {
    console.error('Error updating sale status:', error);
    res.status(500).json({ message: 'Error updating sale status', error: error.message });
  }
});

// Handle sales return
app.patch('/api/sales/:id/return', async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const sale = await SalesMaster.findById(req.params.id).session(session);
    if (!sale) {
      return res.status(404).json({ message: 'Sale not found' });
    }

    if (sale.sales_return === 'yes') {
      return res.status(400).json({ message: 'Sale already returned' });
    }

    // Update sale return status
    sale.sales_return = 'yes';
    await sale.save({ session });

    // Get sale items
    const items = await SalesItems.find({ bill_no: sale._id }).session(session);

    // Return quantities to inventory
    for (const item of items) {
      await OnHandQty.findOneAndUpdate(
        { product_name: item.product_name },
        { $inc: { qty: item.qty } },
        { session }
      );
    }

    await session.commitTransaction();
    res.status(200).json({
      message: 'Sale returned successfully',
      sale: sale.toObject()
    });
  } catch (error) {
    await session.abortTransaction();
    console.error('Error returning sale:', error);
    res.status(500).json({ message: 'Error returning sale', error: error.message });
  } finally {
    session.endSession();
  }
});

// Get sales report
app.get('/api/sales/report/:startDate/:endDate', async (req, res) => {
  try {
    const { startDate, endDate } = req.params;
    
    const sales = await SalesMaster.find({
      date: {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      },
      status: 'complete',
      sales_return: 'no'
    }).lean();

    const totalSales = sales.length;
    const totalRevenue = sales.reduce((sum, sale) => sum + sale.bill_amount, 0);
    
    const paymentMethodSummary = sales.reduce((acc, sale) => {
      acc[sale.payment_method] = (acc[sale.payment_method] || 0) + sale.bill_amount;
      return acc;
    }, {});

    res.status(200).json({
      totalSales,
      totalRevenue,
      paymentMethodSummary,
      sales
    });
  } catch (error) {
    console.error('Error generating sales report:', error);
    res.status(500).json({ message: 'Error generating sales report', error: error.message });
  }
});

app.get("/api/onhandqty", async (req, res) => {
  console.log("Fetching on-hand quantity data...");

  try {
    const organizationId =
      req.query.organization_id ||
      req.query.organizationId ||
      req.header("x-organization-id");

    if (!organizationId) {
      return res.status(400).json({ message: "Organization ID is required" });
    }

    // Fetch records for this org
    const onHandQty = await OnHandQty.find({ organization_id: organizationId });

    const enrichedOnHandQty = await Promise.all(
      onHandQty.map(async (item) => {
        try {
          const enrichedItem = item.toObject();

          // ✅ include branch_id & branch_name directly from OnHandQty
          enrichedItem.branch_id = item.branch_id || null;
          enrichedItem.branch_name = item.branch_name || "No Branch";

          // ✅ resolve organization name
          if (item.organization_id) {
            const org = await Organization.findById(item.organization_id);
            enrichedItem.organization_name = org ? org.organization_name : "No Organization";
          } else {
            enrichedItem.organization_name = "No Organization";
          }

          // ✅ resolve product info
          const product = await Product.findById(item.product_id);
          if (product) {
            enrichedItem.price = product.price || 0;
            enrichedItem.bar_code = product.bar_code || '';
            enrichedItem.product_name = product.product_name || '';

            const nameParts = product.product_name?.split('-');
            enrichedItem.size = nameParts.length > 1 ? nameParts[nameParts.length - 1] : '';

            if (product.category_id) {
              const category = await Category.findById(product.category_id);
              enrichedItem.category_name = category ? category.name : 'Uncategorized';
            } else {
              enrichedItem.category_name = 'Uncategorized';
            }

            if (product.party_id) {
              const party = await Party.findById(product.party_id);
              enrichedItem.party_name = party ? party.name : 'No Party';
            } else {
              enrichedItem.party_name = 'No Party';
            }

            if (product.type_id) {
              const type = await Type.findById(product.type_id);
              enrichedItem.type_name = type ? type.name : 'No Type';
            } else {
              enrichedItem.type_name = 'No Type';
            }
          } else {
            enrichedItem.price = 0;
            enrichedItem.bar_code = '';
            enrichedItem.category_name = 'Product Not Found';
            enrichedItem.party_name = 'Product Not Found';
            enrichedItem.type_name = 'Product Not Found';
            enrichedItem.size = '';
          }

          return enrichedItem;
        } catch (itemError) {
          console.error(`Error processing item ${item._id}:`, itemError);
          return {
            ...item.toObject(),
            branch_id: item.branch_id || null,
            branch_name: item.branch_name || "No Branch",
            price: 0,
            bar_code: '',
            category_name: 'Error',
            party_name: 'Error',
            type_name: 'Error',
            size: ''
          };
        }
      })
    );

    res.status(200).json(enrichedOnHandQty);
  } catch (error) {
    console.error("Error fetching on-hand quantity:", error);
    res.status(500).json({ message: "Failed to fetch on-hand quantity", error: error.message });
  }
});

// Get stock items for a specific product
app.get("/api/stockitems/product/:productId", async (req, res) => {
  try {
    const productId = req.params.productId;
    
    // Find all stock items for this product ID
    const stockItems = await StockItem.find({ product_id: productId });
    
    res.status(200).json(stockItems);
  } catch (error) {
    console.error("Error fetching stock items for product:", error);
    res.status(500).json({ message: "Failed to fetch stock items", error: error.message });
  }
});

// Get sales items for a specific product
app.get("/api/salesitems/product/:productId", async (req, res) => {
  try {
    const productId = req.params.productId;
        
    // Use SalesItems (with an 's') as defined in your model
    const salesItems = await SalesItems.find({ product_id: productId });
        
    res.status(200).json(salesItems);
  } catch (error) {
    console.error("Error fetching sales items for product:", error);
    res.status(500).json({ message: "Failed to fetch sales items", error: error.message });
  }
});

app.get("/api/sales-reps", async (req, res) => {
  console.log("Fetching sales reps...");

  try {
        let organizationId =
      req.query.organization_id ||
      req.query.organizationId ||
      req.header("x-organization-id");

    if (!organizationId) {
      return res.status(400).json({ message: "Organization ID is required" });
    }

    // ✅ Cast to ObjectId if valid
    if (mongoose.Types.ObjectId.isValid(organizationId)) {
      organizationId = new mongoose.Types.ObjectId(organizationId);
    }

    const salesReps = await SalesRep.find({ organization_id: organizationId }).lean();

    res.status(200).json(salesReps);
  } catch (error) {
    console.error("Error fetching sales reps:", error);
    res.status(500).json({ message: "Error fetching sales reps", error: error.message });
  }
});

app.post("/api/sales-reps", async (req, res) => {
  try {
    let { rep_id, name, role, remarks, organization_id, organization_name, password, branch_id, branch_name } = req.body;
    role = Array.isArray(role) ? role : [];

    if (mongoose.Types.ObjectId.isValid(organization_id)) {
      organization_id = new mongoose.Types.ObjectId(organization_id);
    }
    if (mongoose.Types.ObjectId.isValid(branch_id)) {
      branch_id = new mongoose.Types.ObjectId(branch_id);
    }

    // custom duplicate check
    const existingRepID = await SalesRep.findOne({ rep_id, organization_id });
    if (existingRepID) {
      return res.status(400).json({ field: "rep_id", message: "Rep ID already exists in this Organization" });
    }
    const existingRepName = await SalesRep.findOne({ name, organization_id });
    if (existingRepName) {
      return res.status(400).json({ field: "name", message: "Sales Rep Name already exists in this Organization" });
    }

    const newSalesRep = new SalesRep({
      rep_id, name, role, remarks, branch_id, branch_name, organization_id, organization_name
    });
    await newSalesRep.save();

    const newUser = new User({
      username: name,                // 👈 use SalesRep name
      password,                      // 👈 make sure to include password from req.body
      role: "sales",
      organization_id,
      organization_name,
      branch_id,
      branch_name
    });
    await newUser.save();

    res.status(201).json({ message: "Sales Rep added successfully", salesRep: newSalesRep, user: newUser });

  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.rep_id) {
      return res.status(400).json({ field: "rep_id", message: "Rep ID already exists in this Organization" });
    }
    if (error.code === 11000 && error.keyPattern?.name) {
      return res.status(400).json({ field: "name", message: "Sales Rep Name already exists in this Organization" });
    }
    console.error("❌ Error adding sales rep:", error);
    res.status(500).json({ message: "Error adding sales rep", error: error.message });
  }
});

app.put("/api/sales-reps/:id", async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid Sales Rep ID format" });
    }

    // Inside PUT /api/sales-reps/:id
    const { rep_id, name, role, remarks, organization_id, organization_name, password, branch_id, branch_name } = req.body;

    // Cast org id
    let orgId = organization_id;
    if (mongoose.Types.ObjectId.isValid(orgId)) {
      orgId = new mongoose.Types.ObjectId(orgId);
    }

    // Duplicate check scoped by organization
    const existingRepById = await SalesRep.findOne({ rep_id, organization_id: orgId, _id: { $ne: req.params.id } });
    if (existingRepById) {
      return res.status(400).json({ field: "rep_id", message: "Sales Rep ID already exists in this Organization" });
    }

    const existingRepByName = await SalesRep.findOne({ name, organization_id: orgId, _id: { $ne: req.params.id } });
    if (existingRepByName) {
      return res.status(400).json({ field: "name", message: "Sales Rep Name already exists in this Organization" });
    }

    const updatedSalesRep = await SalesRep.findByIdAndUpdate(
      req.params.id,
      { rep_id, name, role, remarks, password, branch_id, branch_name },
      { new: true }
    );

    // Sync login user
    await User.findOneAndUpdate(
      { username: name, organization_id },   // 👈 match by rep name + org
      {
        username: name,                      // 👈 username = rep name
        password,                            // 👈 update password too
        role: "sales",
        organization_id,
        organization_name,
        branch_id,
        branch_name
      },
      { upsert: true }                       // create if not exists
    );

    if (!updatedSalesRep) {
      return res.status(404).json({ message: "Sales Rep not found" });
    }

    res.status(200).json({ message: "Sales Rep updated successfully", salesRep: updatedSalesRep });
  } catch (error) {
    console.error("Error updating sales rep:", error);
    res.status(500).json({ message: "Error updating sales rep", error: error.message });
  }
});

app.put("/api/sales-reps/:id/toggle-status", async (req, res) => {
  try {
    const salesRep = await SalesRep.findById(req.params.id);

    if (!salesRep) {
      return res.status(404).json({ message: "Sales Rep not found" });
    }

    // ✅ Toggle status between "Active" and "Inactive"
    const newStatus = salesRep.status === "Active" ? "Inactive" : "Active";

    // ✅ Save the updated status
    const updatedSalesRep = await SalesRep.findByIdAndUpdate(
      req.params.id,
      { status: newStatus },
      { new: true } // ✅ Returns updated document
    );

    res.status(200).json({
      message: `Sales Rep is now ${updatedSalesRep.status}`,
      status: updatedSalesRep.status,
    });
  } catch (error) {
    console.error("Error toggling sales rep status:", error);
    res.status(500).json({ message: "Error updating status", error: error.message });
  }
});

const branchSchema = new mongoose.Schema({
  branch_name: { type: String, required: true, trim: true },
  branch_address: { type: String, required: true, trim: true },
  organization_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  sales_rep_id: [{ type: mongoose.Schema.Types.ObjectId, ref: 'SalesRep' }],
  status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
  organization_name: String,
  sales_rep_names: [String],
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now }
});

branchSchema.pre('save', function(next) {
  this.updated_at = Date.now();
  next();
});

const Branch = mongoose.model('Branch', branchSchema, "branch"); // ✅ Create model

const ProductSchema = new mongoose.Schema({
  product_name: { type: String, required: true },
  bar_code: { type: String, unique: true },
  organization_id: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true },
  organization_name: { type: String, required: true },
  category_id: { type: mongoose.Schema.Types.ObjectId, ref: "Category", required: true },
  type_id: { type: mongoose.Schema.Types.ObjectId, ref: "Type", required: false },
  party_id: { type: mongoose.Schema.Types.ObjectId, ref: "party_master", required: true },
  price: { type: Number, required: true },
  gst: { type: Number, required: true, default: 0 },
  hsn_code: { type: String, required: true }, // Add HSN code field
  description: String,
  image: String,
  quantity: { type: Number, required: true, default: 0 },
  status: { type: String, enum: ["Active", "Inactive"], default: "Active" } 
}, { versionKey: false, timestamps: true });

const StockInSchema = new mongoose.Schema(
  {
    date: { type: Date, default: Date.now },
    document_no: { type: String, required: true },
    total_amount: { type: Number, required: true },
    description: { type: String },
    status: { type: String, enum: ["draft", "complete"], default: "draft" },
    payment_method: { type: String, enum: ["Cash", "Card", "GPay"], default: "Cash" },

    // ✅ Org info
    organization_id: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true },
    organization_name: { type: String, required: true },

    // ✅ Branch info
    branch_id: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", required: true },
    branch_name: { type: String, required: true },

    created_at: { type: Date, default: Date.now }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// ✅ Unique per organization & branch combo
StockInSchema.index({ organization_id: 1, branch_id: 1, document_no: 1 }, { unique: true });

const StockIn = mongoose.model("StockIn", StockInSchema, "stockin_master");

const StockItemsSchema = new mongoose.Schema(
  {
    document_no: { type: String, required: true },
    product_id: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    product_name: { type: String, required: true },
    category_id: { type: mongoose.Schema.Types.ObjectId, ref: "Category", required: true },
    category_name: { type: String, required: true },
    type_id: { type: mongoose.Schema.Types.ObjectId, ref: "Type" },
    type_name: { type: String },
    party_id: { type: mongoose.Schema.Types.ObjectId, ref: "Party" },
    party_name: { type: String },
    qty: { type: Number, required: true, min: 1 },
    price: { type: Number, required: true },
    total_amount: { type: Number, required: true },

    // ✅ Org info
    organization_id: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true },
    organization_name: { type: String, required: true },

    // ✅ Branch info
    branch_id: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", required: true },
    branch_name: { type: String, required: true },

    created_at: { type: Date, default: Date.now }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

const StockItem = mongoose.model("StockItem", StockItemsSchema, "stock_items");

const salesMasterSchema = new mongoose.Schema({
  document_no: { type: String, required: true, unique: true },
  date: { type: Date, required: true },
  description: { type: String, default: '' },
  cashier_id: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User',
    required: function() { return this.status === "complete"; }
  },
  cashier_name: { 
    type: String, 
    required: function() { return this.status === "complete"; } 
  },
  customer_name: { type: String, default: "" },
  customer_phone: { type: String, default: "" },
  status: { type: String, enum: ['draft', 'complete', 'cancelled'], default: 'draft' },
  grand_total: { 
    type: Number, 
    required: true,
    validate: {
      validator: function(value) {
        // Allow negative values for cancellations/returns
        if (this.status === 'cancelled' || this.sales_return === 'yes') {
          return true;
        }
        return value >= 0;
      },
      message: props => `Invalid grand total (${props.value}). Must be ≥ 0 unless cancelled.`
    }
  },
  sales_return: { type: String, enum: ['yes', 'no'], default: 'no' },
  payment_method: { type: [String], required: true },
  original_document_no: { type: String }, // For cancellations
  cancellation_reason: { type: String }, // For cancellations
  organization_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organization',
    required: true
  },
  organization_name: {
    type: String,
    required: true
  },
  branch_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Branch',
    required: true
  },
  branch_name: {
    type: String,
    required: true
  },
  created_at: { type: Date, default: Date.now }
});

const SalesMaster = mongoose.model('SalesMaster', salesMasterSchema);

// SalesItems Schema
const salesItemsSchema = new mongoose.Schema({
  document_no: {
    type: String,
    required: true
  },
  sales_bill_no: { type: String, required: false },
  sales_rep: {
    type: String,
    required: true
  },
  product_id: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    ref: 'Product'
  },
  product_name: {
    type: String,
    required: true
  },
  category_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category'
  },
  category_name: String,
  type_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Type'
  },
  type_name: String,
  party_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Party'
  },
  party_name: String,

  qty: { 
    type: Number, 
    required: true,
    validate: {
      validator: async function(value) {
        // ✅ Fetch related sale document
        const sale = await mongoose.model("SalesMaster").findOne({ document_no: this.document_no });
  
        // Allow any value for cancelled sales
        if (sale && sale.status === "cancelled") return true;

        // ✅ Allow qty = 0 for drafts
        if (sale && sale.status === "draft") return value >= 0;  
  
        // ✅ Ensure positive values for normal sales
        if (!this.is_return) return value >= 1;
  
        // ✅ Allow negative values if it's a return item
        return value < 0;
      },
      message: (props) => `Invalid quantity (${props.value}). Must be ≥ 1 for sales or < 0 for returns unless it's a draft.`,
    }
  },   

 // Fixed total_amount validation in salesItemsSchema
total_amount: {
  type: Number,
  required: true,
  validate: {
    validator: async function(value) {
      try {
        // Get the related SalesMaster document to check status
        const sale = await mongoose.model("SalesMaster").findOne({ 
          document_no: this.document_no 
        });
        
        // 1. Allow any value (including negative) for cancelled sales
        if (sale && sale.status === "cancelled") {
          return true;
        }
        
        // 2. For return items (is_return = true), must be negative
        if (this.is_return === true) {
          return value < 0;
        }
        
        // 3. For normal sales (is_return = false), must be positive or zero
        return value >= 0;
        
      } catch (error) {
        console.error('Validation error:', error);
        // If we can't fetch the sale document, allow the validation to pass
        // to avoid blocking legitimate operations
        return true;
      }
    },
    message: 'Invalid total_amount: returns must be negative, normal sales must be non-negative'
  }
},
  price: {
    type: Number,
    required: true,
    min: 0
  },
  gst_amt: {
    type: Number,
    default: 0,
    required: false
  },
  gst_rate: {
    type: Number,
    default: 0,
    required: false
  },
  is_return: { type: Boolean, default: false },  // ✅ New column to mark returns
  is_exchange: { type: Boolean, default: false }, // ✅ New column to mark exchanges
  cash: { type: Number, default: 0 }, // ✅ Cash payment amount
  card: { type: Number, default: 0 }, // ✅ Card payment amount
  gpay: { type: Number, default: 0 }, // ✅ GPay payment amount
  organization_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organization',
    required: true
  },
  organization_name: {
    type: String,
    required: true
  },
  branch_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Branch',
    required: true
  },
  branch_name: {
    type: String,
    required: true
  },
  created_at: {
    type: Date,
    default: Date.now
  }
});

const SalesItems = mongoose.model('SalesItems', salesItemsSchema);

const salesReturnSchema = new mongoose.Schema({
  document_no: { type: String, required: true, unique: true },
  date: { type: Date, required: true, default: Date.now },
  sales_bill_no: { type: String, required: true },
  cashier: { type: String, required: true },
  customer_name: { type: String, required: true },
  customer_phone: { type: String, required: true },
  grand_total: { type: Number, required: true, default: 0 },
  status: { type: String, enum: ["draft", "complete"], default: "draft" },
  created_at: { type: Date, default: Date.now }
}, { versionKey: false });

const SalesReturn = mongoose.model("SalesReturn", salesReturnSchema, "sales_return_master");

const salesReturnItemsSchema = new mongoose.Schema({
  document_no: { type: String, required: true },
  sales_rep: { type: String, required: true },
  product_id: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
  product_name: { type: String, required: true },
  qty: { type: Number, required: true, min: 1 },
  price: { type: Number, required: true, min: 0 },
  total_amount: { type: Number, required: true, min: 0 },
  created_at: { type: Date, default: Date.now }
}, { versionKey: false });

const SalesReturnItems = mongoose.model("SalesReturnItems", salesReturnItemsSchema, "sales_return_items");
// Models
const Category = mongoose.model("Category", CategorySchema, "category_master");
const Type = mongoose.model("Type", TypeSchema, "type_master");
// const Size = mongoose.model("Size", SizeSchema, "size_master");
// const Color = mongoose.model("Color", ColorSchema, "color_master");
const Product = mongoose.model("Product", ProductSchema, "product_master");

// Move the next-document route BEFORE the :id route
app.get("/api/sales/next-document", async (req, res) => {
  try {
    const docNo = await getNextSalesDocumentNumber();
    res.status(200).json({ docNo });
  } catch (error) {
    console.error("Error generating sales document number:", error);
    res.status(500).json({ message: "Error generating sales document number" });
  }
});

// 📌 Get Sales Reps (Cashiers)
app.get("/api/sales-reps", async (req, res) => {
  try {
    const cashiers = await SalesRep.find().lean();
    res.status(200).json(cashiers);
  } catch (error) {
    console.error("Error fetching sales reps:", error);
    res.status(500).json({ message: "Error fetching sales reps" });
  }
});

// In your backend route handler
app.post("/api/salesdraft/create/", async (req, res) => {
  try {
    console.log("📌 Creating New Sales Draft:", JSON.stringify(req.body, null, 2));

    let { 
      document_no, 
      date, 
      description, 
      cashier_id, 
      cashier_name, 
      customer_name, 
      customer_phone, 
      grand_total, 
      products, 
      organization_id,
      organization_name,
      branch_id,
      branch_name
    } = req.body;

    // ✅ Check if the only fields present are `document_no` and `date`
    const hasAdditionalFields = 
      (description && description.trim() !== "") ||
      (cashier_id && cashier_id.trim() !== "") ||
      (cashier_name && cashier_name.trim() !== "") ||
      (customer_name && customer_name.trim() !== "") ||
      (customer_phone && customer_phone.trim() !== "") ||
      (grand_total > 0) ||
      (products && products.length > 0);

    if (!hasAdditionalFields) {
      return res.status(400).json({ message: "⚠ Please enter at least one additional field to complete the draft." });
    }
    
    // ✅ Validate required organization and branch fields
    if (!organization_id || !organization_name || !branch_id || !branch_name) {
      return res.status(400).json({ 
        message: "Organization and branch information is required" 
      });
    }
    
    // ✅ Generate a new sales document number dynamically if not provided
    if (!document_no) {
      document_no = await getNextSalesDocumentNumber(organization_name, branch_name);
    }
     
    const newDraft = new SalesMaster({
      document_no,
      date: new Date(date),
      description: description || "",
      cashier_id: cashier_id ? new mongoose.Types.ObjectId(cashier_id) : null,
      cashier_name: cashier_name || "",
      customer_name: customer_name || "",
      customer_phone: customer_phone || "",
      status: "draft",
      grand_total: grand_total || 0,
      organization_id: new mongoose.Types.ObjectId(organization_id),
      organization_name: organization_name,
      branch_id: new mongoose.Types.ObjectId(branch_id),
      branch_name: branch_name,
      created_at: new Date(),
    });

    await newDraft.save();
    console.log("✅ New Sales Draft Created:", newDraft);

    if (products?.length > 0) {
      const validProducts = products.filter(product => product.product_id);
      const salesItems = validProducts.map(product => ({
        document_no,
        sales_rep: product.sales_rep,
        product_id: new mongoose.Types.ObjectId(product.product_id),
        product_name: product.product_name,
        category_id: product.category_id ? new mongoose.Types.ObjectId(product.category_id) : null,
        category_name: product.category_name,
        type_id: product.type_id ? new mongoose.Types.ObjectId(product.type_id) : null,
        type_name: product.type_name,
        party_id: product.party_id ? new mongoose.Types.ObjectId(product.party_id) : null,
        party_name: product.party_name,
        qty: product.qty !== undefined ? product.qty : 1,
        price: product.price || 0,
        total_amount: product.total || 0,
        organization_id: new mongoose.Types.ObjectId(organization_id),
        organization_name: organization_name,
        branch_id: new mongoose.Types.ObjectId(branch_id),
        branch_name: branch_name,
        created_at: new Date(),
      }));

      await SalesItems.insertMany(salesItems);
      console.log("✅ Sales Items Draft Created Successfully");
    }

    res.status(201).json({
      message: "New Sale Draft Created Successfully",
      sale: newDraft,
      document_no,
    });

  } catch (error) {
    console.error("❌ Error Creating Draft:", error);
    res.status(500).json({ message: "Error Creating Draft", error: error.message });
  }
});

// ✅ 2️⃣ UPDATE EXISTING DRAFT (For "Save Draft" Button)
app.put("/api/salesdraft/update/:document_no", async (req, res) => {
  try {
    const { document_no } = req.params;
    console.log(`📌 Updating Existing Sales Draft: ${document_no}`, JSON.stringify(req.body, null, 2));

    let { date, description, cashier_id, cashier_name, customer_name, customer_phone, grand_total, products, organization_id, organization_name, branch_id, branch_name } = req.body;

    const existingDraft = await SalesMaster.findOne({ document_no, status: "draft" });

    if (!existingDraft) {
      return res.status(404).json({ message: "Draft Not Found" });
    }

    // ✅ Update draft details
    existingDraft.date = new Date(date);
    existingDraft.description = description || "";
    existingDraft.cashier_id = cashier_id ? new mongoose.Types.ObjectId(cashier_id) : null;
    existingDraft.cashier_name = cashier_name || "";
    existingDraft.customer_name = customer_name || "";
    existingDraft.customer_phone = customer_phone || "";
    existingDraft.grand_total = grand_total || 0;
    existingDraft.updated_at = new Date();

    await existingDraft.save();
    console.log("✅ Sales Draft Updated:", existingDraft);

    // ✅ Delete old SalesItems and insert new ones
    await SalesItems.deleteMany({ document_no });

    if (products?.length > 0) {
      const validProducts = products.filter(product => product.product_id);
      const salesItems = validProducts.map(product => ({
        document_no,
        sales_rep: product.sales_rep,
        product_id: new mongoose.Types.ObjectId(product.product_id),
        product_name: product.product_name,
        category_id: product.category_id ? new mongoose.Types.ObjectId(product.category_id) : null,
        category_name: product.category_name,
        type_id: product.type_id ? new mongoose.Types.ObjectId(product.type_id) : null,
        type_name: product.type_name,
        party_id: product.party_id ? new mongoose.Types.ObjectId(product.party_id) : null,
        party_name: product.party_name,
        qty: product.qty,
        price: product.price || 0,
        total_amount: product.total || 0,
        organization_id: new mongoose.Types.ObjectId(organization_id),
        organization_name: organization_name,
        branch_id: new mongoose.Types.ObjectId(branch_id),
        branch_name: branch_name,
        created_at: new Date(),
      }));

      await SalesItems.insertMany(salesItems);
      console.log("✅ Sales Items Draft Updated Successfully");
    }

    res.status(200).json({
      message: "Sale Draft Updated Successfully",
      sale: existingDraft,
    });

  } catch (error) {
    console.error("❌ Error Updating Draft:", error);
    res.status(500).json({ message: "Error Updating Draft", error: error.message });
  }
});

app.get("/api/salesdraft", async (req, res) => {
  try {
    const { organization_id, branch_id } = req.query;
    
    const orgId = organization_id || req.session.organizationId;
    const brId = branch_id || req.session.branchId;

    if (!orgId || !brId) {
      return res.status(400).json({ 
        message: "Organization and branch information required" 
      });
    }

    let query = { 
      status: "draft",
      organization_id: orgId,
      branch_id: brId
    };

    if (organization_id) query.organization_id = organization_id;
    if (branch_id) query.branch_id = branch_id;

    const drafts = await SalesMaster.find(query);

    // ✅ Fetch products for each draft document
    const draftsWithProducts = await Promise.all(
      drafts.map(async (draft) => {
        const products = await SalesItems.find({ 
          document_no: draft.document_no,
          organization_id: orgId,
          branch_id: brId
        });
        
        return { ...draft.toObject(), products }; // ✅ Ensure products are included in response
      })
    );

    console.log("📌 Returning Drafts with Products:", JSON.stringify(draftsWithProducts, null, 2));

    res.status(200).json(draftsWithProducts);
  } catch (error) {
    console.error("❌ Error fetching drafts:", error);
    res.status(500).json({ message: "Error fetching drafts", error: error.message });
  }
});

// ✅ Update Draft Sale by Document Number
app.put("/api/salesdraft/:document_no", async (req, res) => {
  try {
    const { document_no } = req.params;
    const updatedData = req.body;

    const existingDraft = await SalesMaster.findOne({ document_no, status: "draft" });

    if (!existingDraft) {
      return res.status(404).json({ message: "Draft not found!" });
    }

    const updatedDraft = await SalesMaster.findOneAndUpdate(
      { document_no, status: "draft" },
      { ...updatedData, updated_at: new Date() },
      { new: true }
    );

    res.status(200).json({ message: "Draft updated successfully!", draft: updatedDraft });
  } catch (error) {
    console.error("Error updating draft:", error);
    res.status(500).json({ message: "Error updating draft", error: error.message });
  }
});

// ✅ Get a Single Draft Sale by Document Number
app.get("/api/salesdraft/:document_no", async (req, res) => {
  try {
    const { document_no } = req.params;
    const draft = await SalesMaster.findOne({ document_no, status: "draft" }).lean();

    if (!draft) {
      return res.status(404).json({ message: "Draft not found!" });
    }

    res.status(200).json(draft);
  } catch (error) {
    console.error("❌ Error fetching draft:", error);
    res.status(500).json({ message: "Error fetching draft", error: error.message });
  }
});

// ✅ Delete Draft Sale by Document Number
app.delete("/api/salesdraft/:document_no", async (req, res) => {
  try {
    const { document_no } = req.params;

    const deletedDraft = await SalesMaster.findOneAndDelete({ document_no, status: "draft" });

    if (!deletedDraft) {
      return res.status(404).json({ message: "Draft not found!" });
    }

    res.status(200).json({ message: "Draft deleted successfully!" });
  } catch (error) {
    console.error("❌ Error deleting draft:", error);
    res.status(500).json({ message: "Error deleting draft", error: error.message });
  }
});

app.post("/api/sales", async (req, res) => {
  try {
    console.log("📌 Incoming Sales Data:", JSON.stringify(req.body, null, 2));

    let { 
      document_no, 
      date, 
      description, 
      cashier_id, 
      cashier_name, 
      customer_name, 
      customer_phone, 
      status, 
      grand_total, 
      payment_method, 
      paymentAmounts,
      products,
      organization_id,
      organization_name,
      branch_id,
      branch_name 
    } = req.body;

    if (!document_no) {
      document_no = await getNextSalesDocumentNumber(organization_name, branch_name);
    }

    if (!organization_id || !branch_id) {
      // You might want to get these from the authenticated user's session
      organization_id = req.user.organization_id;
      organization_name = req.user.organization_name;
      branch_id = req.user.branch_id;
      branch_name = req.user.branch_name;
    }

    if (!cashier_name && cashier_id) {
      console.log("🔍 Fetching cashier_name for ID:", cashier_id);
      const cashier = await SalesRepMaster.findById(cashier_id);
      if (cashier) {
        cashier_name = cashier.name;
        console.log("✅ Cashier Name Retrieved:", cashier_name);
      } else {
        return res.status(400).json({ message: "Cashier not found in database." });
      }
    }
    
    // ✅ Validate that at least one field is filled
    if (
      !cashier_id &&
      !cashier_name &&
      !customer_name &&
      !customer_phone &&
      !description &&
      products.every(p => !p.product_id && p.enter_qty <= 1 && p.price <= 0)
    ) {
      return res.status(400).json({ message: "Please enter at least one field before saving." });
    }
    
     // ✅ Generate a new sales document number dynamically
     document_no = await getNextSalesDocumentNumber(organization_name, branch_name);

    // 1. First verify stock availability for all products
    for (const product of products) {
      const stockCheck = await OnHandQty.findOne({
        product_id: new mongoose.Types.ObjectId(product.product_id),
        organization_id: new mongoose.Types.ObjectId(organization_id),
        branch_id: new mongoose.Types.ObjectId(branch_id)
      });
      
      if (!stockCheck) {
        throw new Error(`Product not found in inventory: ${product.product_name}`);
      }
      
      if (stockCheck.qty < product.qty) {
        throw new Error(`Insufficient stock for product: ${product.product_name}. Available: ${stockCheck.qty}, Requested: ${product.qty}`);
      }
    }

    // 2. Create and save sales master
    const salesMaster = new SalesMaster({
      document_no,
      date: new Date(date),
      description: description || '',
      cashier_id: new mongoose.Types.ObjectId(cashier_id),
      cashier_name,
      customer_name,
      customer_phone,
      status: status || 'complete',
      grand_total,
      sales_return: "no", 
      payment_method,  
      organization_id: new mongoose.Types.ObjectId(organization_id),
      organization_name,
      branch_id: new mongoose.Types.ObjectId(branch_id),
      branch_name,
      created_at: new Date()
    });

    const savedSalesMaster = await salesMaster.save();
    console.log("✅ Sales Master saved:", savedSalesMaster);

    // Calculate total sales amount for proportional distribution
    const totalSalesAmount = products.reduce((total, product) => {
      const price = Number(product.price) || 0;
      const qty = Number(product.qty) || 1;
      return total + (price * qty);
    }, 0);

    // ✅ Initialize payment amounts
    const cashAmount = Number(paymentAmounts.Cash) || 0;
    const cardAmount = Number(paymentAmounts.Card) || 0;
    const gpayAmount = Number(paymentAmounts.GPay) || 0;
    
    console.log("Payment Amounts:", {
      Cash: cashAmount,
      Card: cardAmount,
      GPay: gpayAmount,
      Total: cashAmount + cardAmount + gpayAmount
    });

    // ✅ NEW: Initialize running totals to track distributed payments
    let totalDistributedCash = 0;
    let totalDistributedCard = 0;
    let totalDistributedGpay = 0;

    // Create sales items with distributed payment amounts
    const salesItems = products.map((product, index) => {
      const price = Number(product.price) || 0;
      const qty = Number(product.qty) || 1;
      const gstRate = price <= 1000 ? 5 : 12; // Match frontend logic

      // Calculate GST Amount per Unit
      const gstAmtPerUnit = parseFloat(((price * gstRate) / 100).toFixed(2));

      // Total GST Amount for the entire quantity
      const totalGstAmt = parseFloat((gstAmtPerUnit * qty).toFixed(2));

      // CGST & SGST (Equal Split)
      const cgst = parseFloat((totalGstAmt / 2).toFixed(2));
      const sgst = parseFloat((totalGstAmt / 2).toFixed(2));

      // Product total amount (Price * Qty)
      const productAmount = price * qty;
      
      // Calculate proportion of this product to the total sale
      const proportion = productAmount / totalSalesAmount;
      
      // ✅ IMPROVED: Calculate payment distribution with integer math
      let productCash, productCard, productGpay;
      
      // For all products except the last one, calculate proportionally
      if (index < products.length - 1) {
        productCash = Math.round(cashAmount * proportion * 100) / 100;
        productCard = Math.round(cardAmount * proportion * 100) / 100;
        productGpay = Math.round(gpayAmount * proportion * 100) / 100;
        
        // Update running totals
        totalDistributedCash += productCash;
        totalDistributedCard += productCard;
        totalDistributedGpay += productGpay;
      } else {
        // For the last product, use the remaining amount to ensure exact totals
        productCash = Math.round((cashAmount - totalDistributedCash) * 100) / 100;
        productCard = Math.round((cardAmount - totalDistributedCard) * 100) / 100;
        productGpay = Math.round((gpayAmount - totalDistributedGpay) * 100) / 100;
      }
      
      // ✅ Ensure all values are whole numbers (integers) by rounding to 0 decimal places
      productCash = Math.round(productCash);
      productCard = Math.round(productCard);
      productGpay = Math.round(productGpay);
      
      // Total Amount (Price * Qty + GST)
      const totalAmount = parseFloat((productAmount + totalGstAmt).toFixed(2));

      // ✅ Debugging logs
      console.log("Product Payment Distribution:", {
          product_name: product.product_name,
          price: price,
          qty: qty,
          productAmount: productAmount,
          proportion: proportion.toFixed(4),
          cashAmount: productCash,
          cardAmount: productCard,
          gpayAmount: productGpay,
          gstRate: gstRate,
          totalGstAmt: totalGstAmt,
          totalAmount: totalAmount
      }); 

      return {
        document_no,
        sales_rep: product.sales_rep,
        product_id: new mongoose.Types.ObjectId(product.product_id),
        product_name: product.product_name,
        category_id: product.category_id ? new mongoose.Types.ObjectId(product.category_id) : undefined,
        category_name: product.category_name,
        type_id: product.type_id ? new mongoose.Types.ObjectId(product.type_id) : undefined,
        type_name: product.type_name,
        party_id: product.party_id ? new mongoose.Types.ObjectId(product.party_id) : undefined,
        party_name: product.party_name,
        qty: product.qty,
        price: price,
        base_price: price,
        gst_rate: gstRate,
        gst_amt: totalGstAmt,
        cash: productCash,
        card: productCard, 
        gpay: productGpay, 
        total_amount: productAmount,
        organization_id: new mongoose.Types.ObjectId(organization_id),
        organization_name,
        branch_id: new mongoose.Types.ObjectId(branch_id),
        branch_name,
        created_at: new Date()
      };
    });    

    // 4. Save sales items
    const savedItems = await SalesItems.insertMany(salesItems);
    console.log("✅ Sales Items saved:", savedItems.length, "items");

    // 5. Update stock quantities
    const stockUpdatePromises = products.map(product => 
      OnHandQty.findOneAndUpdate(
        { 
          product_id: new mongoose.Types.ObjectId(product.product_id),
          organization_id: new mongoose.Types.ObjectId(organization_id),
          branch_id: new mongoose.Types.ObjectId(branch_id)
        },
        { $inc: { qty: -product.qty } },
        { new: true }
      )
    );

    const stockUpdateResults = await Promise.all(stockUpdatePromises);
    
    // Verify all stock updates were successful
    const failedUpdates = stockUpdateResults.filter(result => !result);
    if (failedUpdates.length > 0) {
      throw new Error('Failed to update stock quantities');
    }

    res.status(201).json({
      message: "Sale recorded successfully",
      sale: savedSalesMaster
    });

  } catch (error) {
    console.error("❌ Error recording sale:", error);
    
    // If error occurs after saving sales master, attempt to rollback
    if (error.message === 'Failed to update stock quantities') {
      try {
        await SalesMaster.deleteOne({ document_no });
        await SalesItems.deleteMany({ document_no });
        console.log("✅ Rollback completed successfully");
      } catch (rollbackError) {
        console.error("❌ Rollback failed:", rollbackError);
      }
    }

    res.status(500).json({ 
      message: "Error recording sale", 
      error: error.message 
    });
  }
});

app.get("/api/sales/check/:document_no", async (req, res) => {
  try {
    const { document_no } = req.params;
    const existingSale = await SalesMaster.findOne({ document_no });

    if (existingSale) {
      res.json({ exists: true });
    } else {
      res.json({ exists: false });
    }
  } catch (error) {
    console.error("❌ Error checking sale:", error);
    res.status(500).json({ message: "Error checking sale", error: error.message });
  }
});

app.put("/api/sales/update-payment/:document_no", async (req, res) => {
  const { document_no } = req.params;
  const { payment_method, paymentAmounts } = req.body;

  try {
    // Step 1: Find the sale by document_no in salesmaster table
    const saleMaster = await SalesMaster.findOne({ document_no });
    if (!saleMaster) {
      return res.status(404).json({ message: 'Sale not found in SalesMaster table' });
    }

    // Step 2: Ensure the total of payment amounts matches the grand total
    const totalPaid = paymentAmounts.Cash + paymentAmounts.Card + paymentAmounts.GPay;
    if (Math.abs(totalPaid - saleMaster.grand_total) > 0.01) {
      return res.status(400).json({
        message: `Payment amount mismatch! Total paid: ₹${totalPaid}, Grand total: ₹${saleMaster.grand_total}`
      });
    }

    // Step 3: Update payment method in salesmaster
    saleMaster.payment_method = payment_method;
    await saleMaster.save(); // Save the updated payment method in SalesMaster table

    // Step 4: Clear existing payment amounts in salesitems table
    await SalesItems.updateMany(
      { document_no },  // Match the sale items with the specific document_no
      { $set: { cash: 0, card: 0, gpay: 0 } }  // Reset payment amounts
    );

    // Step 5: Update the payment amounts for each sale item
    const saleItems = await SalesItems.find({ document_no }); // Find the sale items

    let totalPaidItems = 0;
    saleItems.forEach(item => {
      const totalItemAmount = item.price * item.qty;  // Calculate total for each product

      // Round to two decimal places
      if (payment_method.includes("Cash")) {
        item.cash = paymentAmounts.Cash ? parseFloat((totalItemAmount * (paymentAmounts.Cash / saleMaster.grand_total)).toFixed(2)) : 0;
      }
      if (payment_method.includes("Card")) {
        item.card = paymentAmounts.Card ? parseFloat((totalItemAmount * (paymentAmounts.Card / saleMaster.grand_total)).toFixed(2)) : 0;
      }
      if (payment_method.includes("GPay")) {
        item.gpay = paymentAmounts.GPay ? parseFloat((totalItemAmount * (paymentAmounts.GPay / saleMaster.grand_total)).toFixed(2)) : 0;
      }

      // Update the sale item with the new payment amounts
      totalPaidItems += item.cash + item.card + item.gpay;  // Accumulate total payment for validation
      item.save(); // Save the updated item
    });

    // Step 6: If total paid does not match the grand total, return an error
    if (Math.abs(totalPaidItems - saleMaster.grand_total) > 0.01) {
      return res.status(400).json({ message: 'Payment amount mismatch with grand total!' });
    }

    // Step 7: Respond with the updated sale details
    res.status(200).json({
      message: 'Payment method updated successfully',
      updatedSaleMaster: saleMaster,
      updatedSaleItems: saleItems
    });
  } catch (error) {
    console.error('Error updating payment method:', error);
    res.status(500).json({ message: 'Internal server error while updating payment method' });
  }
});

app.put("/api/sales/update/:document_no", async (req, res) => {
  try {
    const { document_no } = req.params;
    const {
      date, description, cashier_id, cashier_name, customer_name, customer_phone,
      grand_total, payment_method, products, organization_id, organization_name,
      branch_id, branch_name
    } = req.body;

    console.log(`Updating Sale for Document No: ${document_no}`);

    const previousItems = await SalesItems.find({ document_no }).select('product_id qty');
    console.log("Previous items:", previousItems);
    
    // ✅ Find and update the existing sale record
    const existingSale = await SalesMaster.findOneAndUpdate(
      { document_no },
      {
        date: new Date(date),
        description,
        cashier_id: new mongoose.Types.ObjectId(cashier_id),
        cashier_name,
        customer_name,
        customer_phone,
        status: "complete",
        grand_total,
        payment_method,
        organization_id: new mongoose.Types.ObjectId(organization_id),
        organization_name,
        branch_id: new mongoose.Types.ObjectId(branch_id),
        branch_name,
        updated_at: new Date()
      },
      { new: true } // Return updated document
    );

    if (!existingSale) {
      return res.status(404).json({ message: "Sale not found" });
    }

    console.log("✅ Sales Master updated:", existingSale);

    // ✅ Remove existing sales items
    await SalesItems.deleteMany({ document_no });

    // ✅ Insert new sales items
    const salesItems = products.map(product => ({
      document_no,
      sales_rep: product.sales_rep,
      product_id: new mongoose.Types.ObjectId(product.product_id),
      product_name: product.product_name,
      category_id: product.category_id ? new mongoose.Types.ObjectId(product.category_id) : undefined,
      category_name: product.category_name,
      type_id: product.type_id ? new mongoose.Types.ObjectId(product.type_id) : undefined,
      type_name: product.type_name,
      party_id: product.party_id ? new mongoose.Types.ObjectId(product.party_id) : undefined,
      party_name: product.party_name,
      qty: product.qty,
      price: product.price,
      gst_rate: product.gst_rate || 0,
      gst_amt: product.gst_amt || 0,
      cash: product.cash || 0,
      card: product.card || 0,
      gpay: product.gpay || 0,
      total_amount: product.total_amount,
      organization_id: new mongoose.Types.ObjectId(organization_id),
      organization_name,
      branch_id: new mongoose.Types.ObjectId(branch_id),
      branch_name,
      created_at: new Date()
    }));    

    await SalesItems.insertMany(salesItems);
    console.log("✅ Sales Items updated successfully!");

    const stockUpdatePromises = products.map(async (product) => {
      // Find previous quantity for this product
      const prevItem = previousItems.find(item => 
        item.product_id.toString() === product.product_id
      );
      
      const prevQty = prevItem ? prevItem.qty : 0;
      const qtyDifference = prevQty - product.qty;
      
      if (qtyDifference !== 0) {
        return OnHandQty.findOneAndUpdate(
          { 
            product_id: new mongoose.Types.ObjectId(product.product_id),
            organization_id: new mongoose.Types.ObjectId(organization_id),
            branch_id: new mongoose.Types.ObjectId(branch_id)
          },
          { $inc: { qty: qtyDifference } },
          { new: true, upsert: true } // Create if doesn't exist
        );
      }
    });

    await Promise.all(stockUpdatePromises);
    console.log("✅ Stock updated successfully!");

    res.status(200).json({ message: "Sale updated successfully", sale: existingSale });

  } catch (error) {
    console.error("❌ Error updating sale:", error);
    res.status(500).json({ message: "Error updating sale", error: error.message });
  }
});

const getNextSalesReturnDocNo = async () => {
  try {
    // ✅ Fetch last used sales return document number, sorting by document_no (not created_at)
    let lastSavedDoc = await SalesReturn.findOne({}, { document_no: 1 })
      .sort({ document_no: -1 }) // ✅ Sort by document_no in descending order
      .lean();

    let newDocNo;

    if (lastSavedDoc && lastSavedDoc.document_no) {
      const match = lastSavedDoc.document_no.match(/SR_(\d+)/);
      if (match) {
        const lastDocNo = parseInt(match[1], 10);
        newDocNo = `SR_${String(lastDocNo + 1).padStart(6, "0")}`;
      } else {
        console.error("❌ Error parsing last document number:", lastSavedDoc.document_no);
        newDocNo = "SR_100001"; // Fallback
      }
    } else {
      newDocNo = "SR_100001"; // First document number if none exist
    }

    console.log("✅ Generated New Sales Return Doc No:", newDocNo);
    return newDocNo;
  } catch (error) {
    console.error("❌ Error generating Sales Return Doc No:", error);
    return "SR_100001"; // Safe fallback
  }
};

app.get('/api/sales/:document_no', async (req, res) => {
  try {
    const sale = await SalesMaster.findOne({ document_no: req.params.document_no }).lean(); // ✅ Correct method

    if (!sale) {
      return res.status(404).json({ message: 'Sale not found' });
    }

    // Fetch sale items from SalesItems table
    const items = await SalesItems.find({ document_no: req.params.document_no }).lean();

    res.status(200).json({ ...sale, items });
  } catch (error) {
    console.error('Error fetching sale:', error);
    res.status(500).json({ message: 'Error fetching sale', error: error.message });
  }
});

app.get("/api/products", async (req, res) => {
  try {
    const { organization_id } = req.query;
    console.log("Fetching products for organization:", organization_id); // Debug

    if (!organization_id) {
      return res.status(400).json({ message: "organization_id is required" });
    }

    const orgFilter = mongoose.Types.ObjectId.isValid(organization_id) 
      ? { organization_id: new mongoose.Types.ObjectId(organization_id) }
      : { organization_id };

    const products = await Product.find(orgFilter)
      .populate("category_id", "name")
      .populate("type_id", "name")
      .populate("party_id", "name")
      .sort({ createdAt: -1 })
      .lean();

    console.log(`Found ${products.length} products for org ${organization_id}`); // Debug
    res.status(200).json(products);
  } catch (error) {
    console.error("Error fetching products:", error);
    res.status(500).json({ message: "Error fetching products", error: error.message });
  }
});

app.get("/api/products/active", async (req, res) => {
  try {
    const { organization_id } = req.query;

    if (!organization_id || !mongoose.Types.ObjectId.isValid(organization_id)) {
      return res.status(400).json({ message: "Valid organization_id is required" });
    }

    const activeProducts = await Product.find({ 
      status: "Active", 
      organization_id 
    })
      .populate("category_id", "name")
      .populate("type_id", "name")
      .populate("party_id", "name")
      .lean();

    console.log(`✅ Active products for org ${organization_id}:`, activeProducts);
    res.status(200).json(activeProducts);
  } catch (error) {
    console.error("❌ Error fetching active products:", error);
    res.status(500).json({ message: "Error fetching active products", error: error.message });
  }
});

app.get("/api/products/active/:organizationId/:branchId", async (req, res) => {
  try {
    const { organizationId, branchId } = req.params;
    
    // First get all stock records for this branch
    const stockQuantities = await OnHandQty.find({
      branch_id: branchId
    }).lean();

    // Extract product IDs that exist in this branch
    const productIdsInBranch = stockQuantities.map(stock => stock.product_id);

    // Now get only the products that exist in this branch AND belong to the organization
    const products = await Product.find({ 
      status: "Active",
      organization_id: organizationId,
      _id: { $in: productIdsInBranch } // Only products that exist in this branch
    }).populate('category_id type_id party_id').lean();

    // Create a map of product_id to quantity for faster lookup
    const stockMap = {};
    stockQuantities.forEach(stock => {
      stockMap[stock.product_id] = stock.qty;
    });

    // Add available quantity to each product
    const productsWithStock = products.map(product => {
      return {
        ...product,
        available_qty: stockMap[product._id] || 0
      };
    });

    res.status(200).json(productsWithStock);
  } catch (error) {
    console.error("❌ Error fetching active products:", error);
    res.status(500).json({ message: "Error fetching active products", error: error.message });
  }
});

// Get single product by ID
app.get("/api/products/:id", async (req, res) => {
  try {
    const product = await Product.findById(req.params.id)
      .populate("category_id", "name")
      .populate("type_id", "name")
      .populate("party_id", "name")
      .lean();
    
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }
    
    res.status(200).json(product);
  } catch (error) {
    console.error("Error fetching product:", error);
    res.status(500).json({ message: "Error fetching product" });
  }
});

app.use('/uploads', express.static('uploads'));

const storage = multer.diskStorage({
  destination: "uploads/", // ✅ Multer will automatically create the folder if it doesn't exist
  filename: function (req, file, cb) {
    cb(null, file.fieldname + "-" + Date.now() + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  fileFilter: function (req, file, cb) {
    if (!file.originalname.match(/\.(jpg|jpeg|png|gif)$/i)) {
      return cb(new Error("Only image files are allowed!"), false);
    }
    cb(null, true);
  }
});

app.post("/api/products", upload.single("image"), async (req, res) => {
  try {
    console.log("Received data:", req.body);
    
    const { organization_id, organization_name } = req.body;

    // Validate org id
    if (!mongoose.Types.ObjectId.isValid(organization_id)) {
      return res.status(400).json({ message: "Invalid organization_id" });
    }

    // Check if a product with the same name exists in the same organization
    const existingProduct = await Product.findOne({
      product_name: req.body.product_name,
      organization_id: req.body.organization_id
    });

    if (existingProduct) {
      return res.status(400).json({ field: "product_name", message: "Product name already exists in this organization" });
    }

    const party = await Party.findById(req.body.party_id);

    if (!party) {
      return res.status(400).json({ message: "Invalid party ID" });
    }
    
     // Generate barcode if not provided
     if (!req.body.bar_code) {
      const sequenceValue = await getNextSequenceValue('product_barcode');
      req.body.bar_code = `PI_${String(sequenceValue).padStart(4, '0')}`;
    }
    
    const sequenceValue = await getNextSequenceValue("product_barcode");
    const generatedBarcode = `PI_${String(sequenceValue).padStart(4, '0')}`;

    const price = parseFloat(req.body.price);
    let gst = 0;

    // ✅ GST calculation based on price
    if (price > 0 && price <= 1000) {
      gst = 5;
    } else if (price > 1000) {
      gst = 12;
    }

    const newProduct = new Product({
      ...req.body,
      gst,
      bar_code: generatedBarcode, 
      type_id: req.body.type_id || null, // ✅ Allow empty type_id
      image: req.file ? `/uploads/${req.file.filename}` : null,
      organization_id,         
      organization_name  
    });

    await newProduct.save();

    // ✅ Add new product to on_hand_qty table with initial qty: 0
    const newOnHandQty = new OnHandQty({
      product_id: newProduct._id,
      product_name: newProduct.product_name,
      qty: 0, // Default initial quantity
      organization_id: organization_id,   // ✅ Added organization ID
      organization_name: organization_name 
    }, { versionKey: false }); // ✅ Disables __v field

    await newOnHandQty.save();

   res.status(201).json({
      message: "Product added successfully",
      product: newProduct,
      onHandQty: newOnHandQty
    });

  } catch (error) {
    console.error("Error adding product:", error);
    res.status(500).json({ message: "Error adding product", error: error.message });
  }
});

app.get("/api/products/barcode/:bar_code", async (req, res) => {
  try {
    const product = await Product.findOne({ bar_code: req.params.bar_code });

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    res.json(product);
  } catch (error) {
    console.error("Error fetching product by barcode:", error);
    res.status(500).json({ message: "Error retrieving product" });
  }
});

app.put("/api/products/:id", upload.single("image"), async (req, res) => {
  try {
    console.log("Updating Product ID:", req.params.id);

    const prod = await Product.findById(req.params.id);
    if (!prod) return res.status(404).json({ message: "Product not found" });

    // Prevent duplicates in the same organization (excluding current product)
    const existingProduct = await Product.findOne({
      product_name: req.body.product_name,
      organization_id: prod.organization_id,
      _id: { $ne: req.params.id }
    });

    if (existingProduct) {
      return res.status(400).json({ field: "product_name", message: "Product name already exists in this organization" });
    }

    // Keep org values fixed
    if (req.body.organization_id && req.body.organization_id !== String(prod.organization_id)) {
      return res.status(400).json({ message: "organization_id cannot be changed" });
    }
    if (req.body.organization_name && req.body.organization_name !== prod.organization_name) {
      return res.status(400).json({ message: "organization_name cannot be changed" });
    }

    const updateData = {
      ...req.body,
      organization_id: prod.organization_id,
      organization_name: prod.organization_name
    };

    if (req.file) {
      updateData.image = `/uploads/${req.file.filename}`;
    }

    const updatedProduct = await Product.findByIdAndUpdate(req.params.id, updateData, { new: true })
      .populate("category_id", "name")
      .populate("type_id", "name")
      .populate("party_id", "name")
      .lean();

    res.status(200).json({ message: "Product updated successfully", product: updatedProduct });
  } catch (error) {
    console.error("Error updating product:", error);
    res.status(500).json({ message: "Error updating product", error: error.message });
  }
});

app.put("/api/products/:id/toggle-status", async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    // ✅ Toggle status between "Active" and "Inactive"
    const newStatus = product.status === "Active" ? "Inactive" : "Active";

    // ✅ Save the updated status
    const updatedProduct = await Product.findByIdAndUpdate(
      req.params.id,
      { status: newStatus },
      { new: true } // ✅ Returns updated document
    );

    res.status(200).json({
      message: `Product is now ${updatedProduct.status}`,
      status: updatedProduct.status,
    });
  } catch (error) {
    console.error("Error toggling product status:", error);
    res.status(500).json({ message: "Error updating status", error: error.message });
  }
});

// Updated /api/categories/active
app.get("/api/categories/active", async (req, res) => {
  try {
    const { organization_id } = req.query;

    if (!organization_id) {
      return res.status(400).json({ message: "organization_id is required" });
    }

    const orgFilter = mongoose.Types.ObjectId.isValid(organization_id)
      ? { organization_id: new mongoose.Types.ObjectId(organization_id) }
      : { organization_id };

    const activeCategories = await Category.find({ 
      status: "Active", 
      ...orgFilter
    }).lean();

    res.status(200).json(activeCategories);
  } catch (error) {
    console.error("Error fetching active categories:", error);
    res.status(500).json({ message: "Error fetching active categories", error: error.message });
  }
});

app.get("/api/parties/active", async (req, res) => {
  try {
    let { organization_id } = req.query;

    if (!organization_id) {
      return res.status(400).json({ message: "organization_id is required" });
    }

    if (mongoose.Types.ObjectId.isValid(organization_id)) {
      organization_id = new mongoose.Types.ObjectId(organization_id);
    }

    const activeParties = await Party.find({ 
      status: "Active", 
      organization_id
    }).lean();

    res.status(200).json(activeParties);
  } catch (error) {
    console.error("Error fetching active parties:", error);
    res.status(500).json({ message: "Error fetching active parties", error: error.message });
  }
});

// Get ACTIVE types for the org
app.get("/api/types/active", async (req, res) => {
  try {
    const { organization_id } = req.query;

    if (!organization_id || !mongoose.Types.ObjectId.isValid(organization_id)) {
      return res.status(400).json({ message: "Valid organization_id is required" });
    }

    const activeTypes = await Type.find({ 
      status: "Active", 
      organization_id 
    }).lean();

    res.status(200).json(activeTypes);
  } catch (error) {
    console.error("Error fetching active types:", error);
    res.status(500).json({ message: "Error fetching active types", error: error.message });
  }
});

// In your server-side code (app.js or routes)
app.get("/api/salesreps/active/:organizationId/:branchId", async (req, res) => {
  try {
    const { organizationId, branchId } = req.params;
    
    console.log("📡 SalesReps API called with:", { organizationId, branchId });
    
    const activeSalesReps = await SalesRep.find({ 
      status: "Active",
      organization_id: organizationId,
      branch_id: branchId
    }).lean();

    console.log("📊 Found sales reps:", activeSalesReps);

    const cashiers = activeSalesReps.filter(rep => rep.role && rep.role.includes("cashier"));
    const salesReps = activeSalesReps.filter(rep => rep.role && rep.role.includes("rep"));

    res.status(200).json({ 
      success: true,
      cashiers, 
      salesReps,
      count: activeSalesReps.length
    });
  } catch (error) {
    console.error("❌ Error fetching active sales reps:", error);
    res.status(500).json({ 
      success: false,
      message: "Error fetching active sales representatives", 
      error: error.message 
    });
  }
});

app.get("/api/stockin", async (req, res) => {
  try {
    const { organization_id } = req.query;

    if (!organization_id || !mongoose.Types.ObjectId.isValid(organization_id)) {
      return res.status(400).json({ message: "Valid organization_id is required" });
    }

    const stockinData = await StockIn.find(
      { organization_id },
      "date document_no status description organization_name branch_name"
    ).lean();

    res.status(200).json(stockinData);
  } catch (error) {
    console.error("Error fetching stockin data:", error);
    res.status(500).json({ message: "Error fetching stockin data" });
  }
});

// utils
const formatDocNo = (seq) => `ST_${String(100000 + seq).slice(-6)}`;

async function peekNextDocumentNumber(orgId, orgName) {
  const lastStock = await StockIn.findOne({ organization_id: orgId })
    .sort({ created_at: -1 })
    .lean();

  let lastSeq = 0;
  if (lastStock?.document_no) {
    const numPart = parseInt(lastStock.document_no.replace("ST_", ""), 10);
    if (!isNaN(numPart)) lastSeq = numPart - 100000;
  }

  const counterId = `stock_document_${orgId}`;
  let counter = await StockInCounter.findById(counterId);

  if (!counter) {
    // First time for this org → must save orgName as well
    counter = await StockInCounter.create({
      _id: counterId,
      sequence_value: lastSeq,
      organization_id: orgId,
      organization_name: orgName,   // ✅ fix
      last_used: new Date()
    });
  } else if (counter.sequence_value < lastSeq) {
    counter.sequence_value = lastSeq;
    counter.organization_name = orgName; // ✅ keep in sync
    counter.last_used = new Date();
    await counter.save();
  } else {
    counter.organization_name = orgName; // ✅ always available
    counter.last_used = new Date();
    await counter.save();
  }

  return `ST_${String(100000 + counter.sequence_value + 1).slice(-6)}`;
}

async function consumeNextDocumentNumber(orgId, orgName) {
  const counterId = `stock_document_${orgId}`;

  // 1. Try to increment if it already exists
  let counter = await StockInCounter.findOneAndUpdate(
    { _id: counterId },
    {
      $inc: { sequence_value: 1 },
      $set: { last_used: new Date(), organization_id: orgId, organization_name: orgName }
    },
    { new: true }
  );

  // 2. If not found, create fresh doc
  if (!counter) {
    counter = await StockInCounter.create({
      _id: counterId,
      sequence_value: 1, // start from 1 immediately
      organization_id: orgId,
      organization_name: orgName,
      last_used: new Date()
    });
  }

  return `ST_${String(100000 + counter.sequence_value).slice(-6)}`;
}

app.get("/api/stockin/next-document", async (req, res) => {
  try {
    const { organization_id, organization_name, mode = "peek" } = req.query;

    if (!organization_id || !mongoose.Types.ObjectId.isValid(organization_id)) {
      return res.status(400).json({ message: "Valid organization_id is required" });
    }
    if (!organization_name) {
      return res.status(400).json({ message: "organization_name is required" });
    }

    const fn = mode === "consume" ? consumeNextDocumentNumber : peekNextDocumentNumber;
    const nextDocumentNo = await fn(organization_id, organization_name);

    res.status(200).json({ nextDocumentNo });
  } catch (err) {
    console.error("❌ Error fetching next doc no:", err);
    res.status(500).json({ message: "Error fetching next document number" });
  }
});

// 📌 GET: Fetch single stockin entry by ID
app.get("/api/stockin/:id", async (req, res) => {
  try {
    const stockinItem = await StockIn.findById(req.params.id)
      .populate("product_id", "product_name")
      .populate("category_id", "name")
      .populate("type_id", "name")
      .lean();

    if (!stockinItem) {
      return res.status(404).json({ message: "Stockin entry not found" });
    }

    res.status(200).json(stockinItem);
  } catch (error) {
    console.error("Error fetching stockin item:", error);
    res.status(500).json({ message: "Error fetching stockin item" });
  }
});

app.post("/api/stockin", async (req, res) => {
  console.log("Incoming StockIn Data:", JSON.stringify(req.body, null, 2));

  const { organization_id, organization_name } = req.body;

  try {
    if (!organization_id || !mongoose.Types.ObjectId.isValid(organization_id)) {
      return res.status(400).json({ message: "Valid organization_id is required" });
    }
    if (!organization_name) {
      return res.status(400).json({ message: "organization_name is required" });
    }

    const { status, payment_method, description, products, grand_total } = req.body;

    if (!grand_total) {
      return res.status(400).json({ message: "Total amount is required" });
    }
    if (!products || !Array.isArray(products) || products.length === 0) {
      return res.status(400).json({ message: "At least one product is required." });
    }

    // ✅ Generate the final doc number (increment per org)
    const document_no = await consumeNextDocumentNumber(organization_id, organization_name);

    // ✅ Create StockIn master entry
    const newStockIn = new StockIn({
      document_no,
      date: new Date(),
      description,
      status,
      payment_method,
      total_amount: grand_total,
      organization_id,
      organization_name,
      branch_id: req.body.branch_id,
      branch_name: req.body.branch_name,
      created_at: new Date(),
    });

    await newStockIn.save();

    // ✅ Prepare StockItem rows
    const stockItemsData = [];
    for (const product of products) {
      const category = await Category.findOne({ name: product.category_name }).lean();
      const type = await Type.findOne({ name: product.type_name }).lean();
      const party = await Party.findOne({ name: product.party_name }).lean();

      if (!category) {
        return res.status(400).json({ message: "Invalid category details for some products." });
      }

      stockItemsData.push({
        document_no,
        product_id: product.product_id,
        product_name: product.product_name,
        category_id: category._id,
        category_name: product.category_name,
        type_id: type ? type._id : null,
        type_name: type ? product.type_name : null,
        party_id: party ? party._id : null,
        party_name: party ? product.party_name : null,
        price: product.price,
        qty: product.quantity,
        total_amount: product.total_amount,
        organization_id,
        organization_name,
        branch_id: req.body.branch_id,
        branch_name: req.body.branch_name,
        created_at: new Date(),
      });
    }

    if (stockItemsData.length === 0) {
      return res.status(400).json({ message: "No valid products found." });
    }

    await StockItem.insertMany(stockItemsData);

    // ✅ Update On-Hand Quantity if status is "complete"
    if (status === "complete") {
      for (const product of products) {
        await OnHandQty.findOneAndUpdate(
          {
            product_id: new mongoose.Types.ObjectId(product.product_id),
            product_name: product.product_name,
            organization_id: new mongoose.Types.ObjectId(organization_id),
            organization_name
          },
          {
            $inc: { qty: Number(product.quantity) },
            $set: {
              // Always update latest branch info
              branch_id: req.body.branch_id ? new mongoose.Types.ObjectId(req.body.branch_id) : null,
              branch_name: req.body.branch_name || null,
              updated_at: new Date()
            },
            $setOnInsert: {
              created_at: new Date()
            }
          },
          { new: true, upsert: true }
        );
      }
    }

    res.status(201).json({
      message: "Stock-In completed successfully",
      stock: newStockIn,
      stockItems: stockItemsData,
    });

  } catch (error) {
    console.error("❌ Error adding stock:", error);
    res.status(500).json({ message: "Internal Server Error", error: error.message });
  }
});

// 📌 PUT: Update stockin entry
app.put("/api/stockin/:id", async (req, res) => {
  try {
    const { status, product_id, quantity } = req.body;

    // ✅ Fetch the existing stock entry
    const existingStock = await StockIn.findById(req.params.id);
    if (!existingStock) {
      return res.status(404).json({ message: "Stock entry not found" });
    }

    const wasDraft = existingStock.status === "draft"; // Check if previous status was "draft"
    const isNowComplete = status === "  complete"; // Check if now marked as "complete"

    // ✅ Update the stock entry first
    const updatedStockIn = await StockIn.findByIdAndUpdate(req.params.id, req.body, { new: true })
      .populate("product_id", "product_name")
      .populate("category_id", "name")
      .populate("type_id", "name")
      .lean();

    if (!updatedStockIn) {
      return res.status(404).json({ message: "Stockin entry not found" });
    }

    // ✅ If transitioning from "draft" → "complete", update on_hand_qty
    if (wasDraft && isNowComplete) {
      const updatedOnHandQty = await OnHandQty.findOneAndUpdate(
        { product_id }, // Find the product in on_hand_qty
        { $inc: { qty: Number(quantity) } }, // Increment the quantity
        { new: true }
      );

      if (!updatedOnHandQty) {
        return res.status(404).json({
          message: "Product not found in on_hand_qty. Please ensure the product exists before adding stock.",
        });
      }

      return res.status(200).json({
        message: "Stock updated to complete & on_hand_qty increased",
        stock: updatedStockIn,
        updatedOnHandQty,
      });
    }

    // ✅ If the status remains the same or didn't change to "complete", just return the updated stock entry
    return res.status(200).json({
      message: "Stock updated successfully",
      stock: updatedStockIn,
    });

  } catch (error) {
    console.error("Error updating stockin:", error);
    return res.status(500).json({ message: "Error updating stockin" });
  }
});

// // Get all sizes
// app.get("/api/sizes", async (req, res) => {
//   try {
//     const sizes = await Size.find();
//     res.json(sizes);
//   } catch (error) {
//     res.status(500).json({ message: "Error fetching sizes" });
//   }
// });

// // Get all colors
// app.get("/api/colors", async (req, res) => {
//   try {
//     const colors = await Color.find();
//     res.json(colors);
//   } catch (error) {
//     res.status(500).json({ message: "Error fetching colors" });
//   }
// });

// ✅ Get all types for current organization
app.get("/api/types", async (req, res) => {
  try {
    const organizationId = req.headers['organization-id']; // Get from headers
    const types = await Type.find({ organization_id: organizationId }).lean();
    res.status(200).json(types);
  } catch (error) {
    console.error("Error fetching types:", error);
    res.status(500).json({ message: "Error fetching types" });
  }
});

// ✅ Add a new type with organization info
app.post("/api/types", async (req, res) => {
  try {
    const { name, organization_id, organization_name } = req.body;

    // Check if type already exists for this organization
    const existingType = await Type.findOne({ name, organization_id });
    if (existingType) {
      return res.status(400).json({ field: "name", message: "Type already exists" });
    }

    const newType = new Type({ 
      name,
      organization_id,
      organization_name,
      status: "Active"
    });
    await newType.save();

    res.status(201).json({ message: "Type added successfully", type: newType });
  } catch (error) {
    console.error("Error adding type:", error);
    res.status(500).json({ message: "Error adding type", error: error.message });
  }
});

// ✅ Update an existing type
app.put("/api/types/:id", async (req, res) => {
  try {
    const { name } = req.body;
    const updatedType = await Type.findByIdAndUpdate(
      req.params.id, 
      { name }, 
      { new: true }
    );

    if (!updatedType) {
      return res.status(404).json({ message: "Type not found" });
    }

    res.status(200).json({ message: "Type updated successfully", type: updatedType });
  } catch (error) {
    console.error("Error updating type:", error);
    res.status(500).json({ message: "Error updating type", error: error.message });
  }
});

app.put("/api/types/:id/toggle-status", async (req, res) => {
  try {
    const type = await Type.findById(req.params.id);

    if (!type) {
      return res.status(404).json({ message: "Type not found" });
    }

    // ✅ Toggle status between "Active" and "Inactive"
    const newStatus = type.status === "Active" ? "Inactive" : "Active";

    // ✅ Save the updated status
    const updatedType = await Type.findByIdAndUpdate(
      req.params.id,
      { status: newStatus },
      { new: true } // ✅ Returns updated document
    );

    res.status(200).json({
      message: `Type is now ${updatedType.status}`,
      status: updatedType.status,
    });
  } catch (error) {
    console.error("Error toggling type status:", error);
    res.status(500).json({ message: "Error updating status", error: error.message });
  }
});

app.get("/api/categories", async (req, res) => {
  try {
    const { organization_id } = req.query; // This is correct for query params
    
    // First check if organization_id exists
    if (!organization_id) {
      return res.status(400).json({ message: "Organization ID is required" });
    }

    // Check if organization_id is a valid ObjectId
    if (!mongoose.Types.ObjectId.isValid(organization_id)) {
      return res.status(400).json({ message: "Invalid organization ID format" });
    }

    const categories = await Category.find({ 
      organization_id: new mongoose.Types.ObjectId(organization_id) 
    }).lean();
    
    res.status(200).json(categories);
  } catch (error) {
    console.error("Error fetching categories:", error);
    res.status(500).json({ message: "Error fetching categories" });
  }
});

// ✅ Add a new category with organization info
app.post("/api/categories", async (req, res) => {
  try {
    const { name, organization_id, organization_name } = req.body;

    // Check if category already exists for this organization
    const existingCategory = await Category.findOne({ 
      name: { $regex: new RegExp(`^${name}$`, "i") }, // Case-insensitive check
      organization_id 
    });

    if (existingCategory) {
      return res.status(400).json({ message: "Category name already exists" });
    }

    const newCategory = new Category({ 
      name,
      organization_id,
      organization_name,
      status: "Active"
    });
    await newCategory.save();

    res.status(201).json({ message: "Category added successfully", category: newCategory });
  } catch (error) {
    console.error("Error adding category:", error);
    res.status(500).json({ message: "Error adding category", error: error.message });
  }
});

// ✅ Update an existing category
app.put("/api/categories/:id", async (req, res) => {
  try {
    const { name } = req.body;
    const updatedCategory = await Category.findByIdAndUpdate(
      req.params.id, 
      { name }, 
      { new: true }
    );

    if (!updatedCategory) {
      return res.status(404).json({ message: "Category not found" });
    }

    res.status(200).json({ message: "Category updated successfully", category: updatedCategory });
  } catch (error) {
    console.error("Error updating category:", error);
    res.status(500).json({ message: "Error updating category", error: error.message });
  }
});

// ✅ Toggle Active/Inactive Status API
app.put("/api/categories/:id/toggle-status", async (req, res) => {
  try {
    const category = await Category.findById(req.params.id);

    if (!category) {
      return res.status(404).json({ message: "Category not found" });
    }

    // ✅ Toggle status
    category.status = category.status === "Active" ? "Inactive" : "Active";
    await category.save();

    res.status(200).json({ message: `Category is now ${category.status}`, status: category.status });
  } catch (error) {
    console.error("Error toggling category status:", error);
    res.status(500).json({ message: "Error updating status", error: error.message });
  }
});


async function initializeSalesReturnCounter() {
  try {
    const counterExists = await SalesReturnCounter.findById("sales_return_document");
    if (!counterExists) {
      await SalesReturnCounter.create({ _id: "sales_return_document", sequence_value: 0 });
      console.log("✅ Sales Return Counter initialized");
    }
  } catch (error) {
    console.error("❌ Error initializing Sales Return counter:", error);
  }
}

// Call this function when the server starts
initializeSalesReturnCounter();

const SalesReturnCounterSchema = new mongoose.Schema({
  organizationId: { type: String, required: true },
  organizationName: { type: String, required: true }, // ✅ store name also
  branchId: { type: String }, 
  sequence_value: { type: Number, default: 0 },
  last_used: { type: Date, default: Date.now }
}, { versionKey: false });

SalesReturnCounterSchema.index({ organizationId: 1, branchId: 1 }, { unique: true });

const SalesReturnCounter = mongoose.model("SalesReturnCounter", SalesReturnCounterSchema);

// Peek endpoint (no increment)
app.get("/api/salesreturn/next-document", async (req, res) => {
  try {
    const { organizationId, organizationName, branchId } = req.query;
    if (!organizationId || !organizationName) {
      return res.status(400).json({ message: "organizationId and organizationName are required" });
    }

    let counter = await SalesReturnCounter.findOne({ organizationId, branchId });
    if (!counter) {
      counter = await SalesReturnCounter.create({ 
        organizationId, 
        organizationName, 
        branchId, 
        sequence_value: 0 
      });
    }

    const nextValue = counter.sequence_value + 1;
    const nextDocNo = `SR_${organizationName.toUpperCase()}_${String(100000 + nextValue)}`;

    res.status(200).json({ nextDocNo });
  } catch (error) {
    console.error("❌ Error fetching next doc no:", error);
    res.status(500).json({ message: "Error fetching next doc no" });
  }
});

// Reserve endpoint (increment on save/complete)
async function getNextSalesReturnDocumentNumber(organizationId, organizationName, branchId) {
  const counter = await SalesReturnCounter.findOneAndUpdate(
    { organizationId, branchId },
    { $inc: { sequence_value: 1 }, $set: { last_used: new Date(), organizationName } },
    { new: true, upsert: true }
  );

  return `SR_${organizationName.toUpperCase()}_${String(100000 + counter.sequence_value)}`;
}

app.post("/api/salesreturn/reserve-document", async (req, res) => {
  try {
    const { organizationId, organizationName, branchId } = req.body;
    if (!organizationId || !organizationName) {
      return res.status(400).json({ message: "organizationId and organizationName are required" });
    }

    const docNo = await getNextSalesReturnDocumentNumber(organizationId, organizationName, branchId);
    res.status(200).json({ docNo });
  } catch (error) {
    console.error("❌ Error reserving doc no:", error);
    res.status(500).json({ message: "Error reserving doc no" });
  }
});


app.get('/api/sales', async (req, res) => {
  try {
    const { organizationId, branchId } = req.query;
    
    if (!organizationId || !branchId) {
      return res.status(400).json({ message: 'Organization ID and Branch ID are required' });
    }

    // ✅ Filter for completed sales that have NOT been returned
    const statusFilter = {
      status: "complete",
      sales_return: "no", // ✅ Ensure sales_return is "no"
      organization_id: organizationId,
      branch_id: branchId
    };

    const sales = await SalesMaster.find(statusFilter)
    .sort({ created_at: -1 }) // Sort by latest created_at
    .lean();

  res.status(200).json(sales);
} catch (error) {
  console.error('❌ Error fetching sales:', error);
  res.status(500).json({ message: 'Error fetching sales', error: error.message });
}
});

app.post("/api/salesreturn/complete", async (req, res) => {
  try {
    console.log("📌 Processing Sales Return:", JSON.stringify(req.body, null, 2));

    // ✅ Get organization and branch from query parameters
    const { organizationId, branchId } = req.query;
    
    if (!organizationId || !branchId) {
      return res.status(400).json({ message: "❌ Organization ID and Branch ID are required." });
    }

    const document_no = await getNextSalesReturnDocumentNumber(
      organizationId,
      req.body.organization_name || "UnknownOrg",
      branchId
    );

    const {
      sales_bill_no,
      description,
      cashier_id,
      cashier_name,
      customer_name,
      customer_phone,
      grand_total,
      returnItems,
      exchangeItems,
      payment_method,
      paymentAmounts = {}, // ✅ Payment breakdown (Cash, Card, GPay)
    } = req.body;

    // ✅ Ensure `sales_bill_no` exists
    if (!sales_bill_no) {
      return res.status(400).json({ message: "❌ Sales bill number is required." });
    }

    // // ✅ Update existing SalesMaster to mark it as returned
    // const updatedSale = await SalesMaster.findOneAndUpdate(
    //   { document_no: sales_bill_no },
    //   { sales_return: "yes", sr_bill_no: document_no }, // ✅ Store the return doc number
    //   { new: true }
    // );

    // if (!updatedSale) {
    //   console.warn(`⚠️ No matching SalesMaster entry found for document_no: ${sales_bill_no}`);
    // } else {
    //   console.log(`✅ Updated SalesMaster (${sales_bill_no}) -> sales_return: "yes"`);
    // }

    const returnTotal = returnItems.reduce((sum, item) => sum + Math.abs(item.total_amount || 0), 0);
    const exchangeTotal = exchangeItems.reduce((sum, item) => sum + (item.total_amount || 0), 0);
    const amountDue = exchangeTotal - returnTotal;

    console.log("✅ Return Total:", returnTotal);
    console.log("✅ Exchange Total:", exchangeTotal);
    console.log("✅ Amount Due:", amountDue);

    const newSalesMaster = new SalesMaster({
      document_no,
      sales_bill_no,
      date: new Date(),
      description,
      cashier_id: new mongoose.Types.ObjectId(cashier_id),
      cashier_name,
      customer_name,
      customer_phone,
      status: "complete",
      grand_total: amountDue,
      payment_method: payment_method || "Unknown",
      sales_return: "yes",
      organization_id: new mongoose.Types.ObjectId(organizationId),
      organization_name: req.body.organization_name || "Unknown Organization",
      branch_id: new mongoose.Types.ObjectId(branchId),
      branch_name: req.body.branch_name || "Unknown Branch",
      created_at: new Date(),
    });

    await newSalesMaster.save();

    const calculateGST = (price, qty) => {
      if (!price || !qty) return { gstRate: 0, gstAmount: 0 };
      
      const gstRate = price <= 2500 ? 5 : 18; // ✅ GST rate logic
      const gstAmount = ((price * gstRate) / 100) * qty;
    
      return { gstRate, gstAmount };
    };
    
    const returnItemsData = returnItems.map((item) => {
      const price = item.price || 0;
      const qty = Math.abs(item.return_qty || item.qty || 0); // ✅ Ensure valid return qty
      
      const { gstRate, gstAmount } = calculateGST(price, qty);
    
      return {
        document_no,
        sales_bill_no,
        sales_rep: item.sales_rep || "Unknown",
        product_id: mongoose.isValidObjectId(item.product_id) ? new mongoose.Types.ObjectId(item.product_id) : null,
        product_name: item.product_name || "Unknown Product",
        category_id: mongoose.isValidObjectId(item.category_id) ? new mongoose.Types.ObjectId(item.category_id) : null,
        category_name: item.category || "Unknown",
        type_id: mongoose.isValidObjectId(item.type_id) ? new mongoose.Types.ObjectId(item.type_id) : null,
        type_name: item.type || "Unknown",
        party_id: mongoose.isValidObjectId(item.party_id) ? new mongoose.Types.ObjectId(item.party_id) : null,
        party_name: item.party|| "Unknown",
        qty: item.return_qty ? -Math.abs(item.return_qty) : -Math.abs(item.qty || 0),
        price: item.price || 0,
        total_amount: item.return_qty ? -(Math.abs(item.return_qty) * item.price || 0) : -(Math.abs(item.qty) * item.price || 0),
        gst_amt: Number.isNaN(gstAmount) || !gstAmount ? 0 : gstAmount,
        gst_rate: Number.isNaN(gstRate) || !gstRate ? 0 : gstRate,
        is_return: true,  // ✅ Mark as return
        is_exchange: false, // ❌ Not an exchange item
        organization_id: new mongoose.Types.ObjectId(organizationId),
        organization_name: req.body.organization_name || "Unknown Organization",
        branch_id: new mongoose.Types.ObjectId(branchId),
        branch_name: req.body.branch_name || "Unknown Branch",
        created_at: new Date(),
      };      
    });
    
// ✅ Extract Payment Amounts
const cashAmount = Number(req.body.paymentAmounts?.Cash) || 0;
const cardAmount = Number(req.body.paymentAmounts?.Card) || 0;
const gpayAmount = Number(req.body.paymentAmounts?.GPay) || 0;

// ✅ Log Payment Amounts Before Allocation
console.log("✅ Payment Amounts Before Allocation:", {
  Cash: cashAmount,
  Card: cardAmount,
  GPay: gpayAmount,
  Total: cashAmount + cardAmount + gpayAmount
});

// ✅ Calculate Total Exchange Amount for Proportional Distribution
const totalExchangeAmount = exchangeItems.reduce((sum, item) => {
  return sum + (Number(item.total_amount) || 0);
}, 0);

if (totalExchangeAmount <= 0) {
  console.warn("⚠️ Invalid Total Exchange Amount:", totalExchangeAmount);
}

// ✅ Track Distributed Payments
let totalDistributedCash = 0;
let totalDistributedCard = 0;
let totalDistributedGpay = 0;

// ✅ Modify Exchange Items Mapping
const exchangeItemsData = exchangeItems.map((item, index) => {
  const price = Number(item.price) || 0;
  const qty = Number(item.qty) || 1;

  const { gstRate, gstAmount } = calculateGST(price, qty);

  // ✅ Prevent division by zero
  const proportion = totalExchangeAmount > 0 ? (price * qty) / totalExchangeAmount : 1;

  // ✅ Allocate Payments
  let productCash = Math.round(cashAmount * proportion);
  let productCard = Math.round(cardAmount * proportion);
  let productGpay = Math.round(gpayAmount * proportion);

  // ✅ Ensure Last Item Gets Remaining Balance to Avoid Floating Point Errors
  if (index === exchangeItems.length - 1) {
    productCash = Math.round(cashAmount - totalDistributedCash);
    productCard = Math.round(cardAmount - totalDistributedCard);
    productGpay = Math.round(gpayAmount - totalDistributedGpay);
  }

  // ✅ Update Running Totals
  totalDistributedCash += productCash;
  totalDistributedCard += productCard;
  totalDistributedGpay += productGpay;

  console.log(`✅ Allocating Payments for ${item.product_name}:`, {
    Cash: productCash,
    Card: productCard,
    GPay: productGpay
  });

  return {
    document_no,
    sales_bill_no,
    sales_rep: item.sales_rep || "Unknown",
    product_id: new mongoose.Types.ObjectId(item.product_id),
    product_name: item.product_name || "Unknown Product",
    category_id: item.category_id ? new mongoose.Types.ObjectId(item.category_id) : null,
    category_name: item.category_name || "Unknown",
    type_id: item.type_id ? new mongoose.Types.ObjectId(item.type_id) : null,
    type_name: item.type_name || "Unknown",
    party_id: item.party_id ? new mongoose.Types.ObjectId(item.party_id) : null,
    party_name: item.party_name || "Unknown",
    qty: item.qty || 0,
    price: item.price || 0,
    total_amount: (item.qty || 0) * (item.price || 0),
    gst_amt: Number.isNaN(gstAmount) || !gstAmount ? 0 : gstAmount,
    gst_rate: Number.isNaN(gstRate) || !gstRate ? 0 : gstRate,
    cash: productCash,
    card: productCard,
    gpay: productGpay,
    is_return: false,  // ❌ Not a return item
    is_exchange: true,
    organization_id: new mongoose.Types.ObjectId(organizationId),
    organization_name: req.body.organization_name || "Unknown Organization",
    branch_id: new mongoose.Types.ObjectId(branchId),
    branch_name: req.body.branch_name || "Unknown Branch",
    created_at: new Date(),
  };
});

    console.log("✅ Processed Return Items Data:", JSON.stringify(returnItemsData, null, 2));
    console.log("✅ Processed Exchange Items Data:", JSON.stringify(exchangeItemsData, null, 2));

    // ✅ Insert into SalesItems (Return + Exchange)
    await SalesItems.insertMany([...returnItemsData, ...exchangeItemsData]);

    // ✅ Update Stock Quantities
    for (const item of returnItems) {
      const returnQty = Math.abs(item.return_qty || item.qty || 0); // Ensure valid return qty

      if (returnQty < 1) {
        console.warn(`⚠️ Skipping stock update for ${item.product_name} due to invalid qty: ${returnQty}`);
        continue;
      }

      console.log(`📌 Updating stock for Product ID: ${item.product_id}, Return Qty: ${returnQty}`);

       // ✅ Find and update stock with organization/branch filter
      await OnHandQty.findOneAndUpdate(
        { 
          product_id: item.product_id,
          organization_id: new mongoose.Types.ObjectId(organizationId),
          branch_id: new mongoose.Types.ObjectId(branchId)
        },
        { $inc: { qty: returnQty } },  // ✅ Increase stock for returned items
        { upsert: true, new: true }
      );
    }

    for (const item of exchangeItems) {
      const exchangeQty = item.qty || 0;

      // ✅ Find and update stock with organization/branch filter
      await OnHandQty.findOneAndUpdate(
        { 
          product_id: item.product_id,
          organization_id: new mongoose.Types.ObjectId(organizationId),
          branch_id: new mongoose.Types.ObjectId(branchId)
        },
        { $inc: { qty: -exchangeQty } }, // ✅ Deduct stock for exchanged items
        { upsert: true, new: true }
      );
    }

    res.status(201).json({
      message: "✅ Sales Return Processed Successfully",
      document_no,
    });

  } catch (error) {
    console.error("❌ Error processing sales return:", error);
    res.status(500).json({ message: "Error processing sales return", error: error.message });
  }
});

app.get('/api/gstreport', async (req, res) => {
  try {
    const { fromDate, toDate, category, organizationId, branchId } = req.query;

    if (!fromDate || !toDate) {
      return res.status(400).json({ message: 'From date and to date are required' });
    }
    if (!organizationId || !branchId) {
      return res.status(400).json({ message: 'OrganizationId and BranchId are required' });
    }

    // 👇 Log the inputs
    console.log("📌 GST API called with:", { fromDate, toDate, category, organizationId, branchId });

    const startDate = new Date(fromDate);
    startDate.setUTCHours(0, 0, 0, 0);

    const endDate = new Date(toDate);
    endDate.setUTCHours(23, 59, 59, 999);

    const query = {
      status: "complete",
      date: { $gte: startDate, $lte: endDate },
      organization_id: new mongoose.Types.ObjectId(organizationId),  // ✅ org filter
      branch_id: new mongoose.Types.ObjectId(branchId)               // ✅ branch filter
    };

    console.log("📌 MongoDB query:", query);

    const salesMaster = await SalesMaster.find(query).sort({ date: 1 }).lean();

    // 👇 Log how many docs were found
    console.log(`📊 SalesMaster docs found: ${salesMaster.length}`);

    // 🔧 ADDED: Debug logging for all SalesMaster documents
    if (salesMaster.length === 0) {
       return res.status(404).json({ message: "No sales found for the selected date range." });
    }

    if (salesMaster.length === 0) {
      
      // 🔧 ADDED: Let's check what documents exist in the date range
      const allSales = await SalesMaster.find({}).select('date status document_no').lean();
      console.log("📌 All SalesMaster documents:", allSales.map(s => ({
        document_no: s.document_no,
        date: s.date,
        status: s.status
      })));
      
      return res.status(200).json({
        sales: [],
        gstSummary: [],
        totalGST: { gstAmount: 0, cgst: 0, sgst: 0, taxableValue: 0 },
        paymentMethodSummary: []
      });
    }

    const documentNumbers = salesMaster.map(s => s.document_no);
    console.log("📌 Matching document numbers:", documentNumbers);

    const salesItems = await SalesItems.find({ document_no: { $in: documentNumbers } })
      .populate('product_id', 'product_name gst hsn_code category_id')
      .populate('category_id', 'name')
      .lean();

    console.log(`📊 SalesItems found: ${salesItems.length}`);

    const processedSales = salesMaster.map(sale => {
      const items = salesItems.filter(i => i.document_no === sale.document_no);

      return {
        ...sale,
        items: items.map(item => {
          const gstRate = item.gst_rate || (item.product_id ? item.product_id.gst : 0);
          const taxableValue = item.total_amount || (item.price * item.qty);
          const gstAmount = item.gst_amt || (taxableValue * (gstRate / 100));

          return {
            productId: item.product_id?._id,
            productName: item.product_name || item.product_id?.product_name || 'Unknown',
            category: item.category_id?.name || item.category_name || 'Unknown',
            hsnCode: item.product_id?.hsn_code || 'N/A',
            gstRate,
            quantity: item.qty,
            price: item.price,
            total: taxableValue,
            gstAmount,
            cgst: gstAmount / 2,
            sgst: gstAmount / 2
          };
        })
      };
    });

    // Apply category filter
    let filteredSales = processedSales;
    if (category) {
      filteredSales = filteredSales
        .map(s => ({ ...s, items: s.items.filter(i => i.category === category) }))
        .filter(s => s.items.length > 0);
    }

    // GST summary
    const gstSummaryMap = {};
    filteredSales.forEach(s => {
      s.items.forEach(i => {
        const rate = i.gstRate ? `${i.gstRate}%` : '0%';
        if (!gstSummaryMap[rate]) {
          gstSummaryMap[rate] = { gstRate: rate, gstAmount: 0, cgst: 0, sgst: 0, taxableValue: 0 };
        }
        gstSummaryMap[rate].gstAmount += i.gstAmount || 0;
        gstSummaryMap[rate].cgst += i.cgst || 0;
        gstSummaryMap[rate].sgst += i.sgst || 0;
        gstSummaryMap[rate].taxableValue += i.total || 0;
      });
    });

    const gstSummary = Object.values(gstSummaryMap);
    const totalGST = {
      gstAmount: gstSummary.reduce((a, b) => a + b.gstAmount, 0),
      cgst: gstSummary.reduce((a, b) => a + b.cgst, 0),
      sgst: gstSummary.reduce((a, b) => a + b.sgst, 0),
      taxableValue: gstSummary.reduce((a, b) => a + b.taxableValue, 0)
    };

    // Payment method summary ✅ fixed
    const paymentMethodSummary = {};
    filteredSales.forEach(sale => {
      if (sale.payment_method && typeof sale.payment_method === 'object') {
        for (const [method, amount] of Object.entries(sale.payment_method)) {
          if (amount > 0) {
            paymentMethodSummary[method] = (paymentMethodSummary[method] || 0) + amount;
          }
        }
      }
    });

    // Round values
    gstSummary.forEach(i => {
      i.gstAmount = Number(i.gstAmount.toFixed(2));
      i.cgst = Number(i.cgst.toFixed(2));
      i.sgst = Number(i.sgst.toFixed(2));
      i.taxableValue = Number(i.taxableValue.toFixed(2));
    });
    Object.keys(totalGST).forEach(k => { totalGST[k] = Number(totalGST[k].toFixed(2)); });

    res.status(200).json({
      sales: filteredSales,
      gstSummary,
      totalGST,
      paymentMethodSummary: Object.entries(paymentMethodSummary).map(([m, a]) => ({
        method: m, amount: Number(a.toFixed(2))
      }))
    });
  } catch (err) {
    console.error("Error fetching GST report:", err);
    res.status(500).json({ message: "Error fetching GST report data" });
  }
});

app.get('/api/sales-product', async (req, res) => {
  const { fromDate, toDate, productName, organizationId, branchId } = req.query;

  if (!organizationId || !branchId) {
    return res.status(400).json({ message: "OrganizationId and BranchId are required" });
  }

  const startDate = new Date(fromDate);
  startDate.setHours(0, 0, 0, 0);
  const endDate = new Date(toDate);
  endDate.setHours(23, 59, 59, 999);

  // Base queries with date + org/branch filters
  const baseFilter = {
    organization_id: new mongoose.Types.ObjectId(organizationId),
    branch_id: new mongoose.Types.ObjectId(branchId),
    created_at: { $gte: startDate, $lte: endDate }
  };

  const salesQuery = {
    ...baseFilter,
    document_no: { $regex: '^SO_' },
    is_return: false,
    is_exchange: false
  };

  const exchangeQuery = {
    ...baseFilter,
    document_no: { $regex: '^SR_' },
    is_return: false,
    is_exchange: true
  };

  const returnQuery = {
    ...baseFilter,
    document_no: { $regex: '^SR_' },
    is_return: true,
    is_exchange: false
  };

  // Apply product filter if provided
  if (productName) {
    salesQuery.product_name = productName;
    exchangeQuery.product_name = productName;
    returnQuery.product_name = productName;
  }

  try {
    const salesItems = await SalesItems.find(salesQuery).exec();
    const exchangeItems = await SalesItems.find(exchangeQuery).exec();
    const returnItems = await SalesItems.find(returnQuery).exec();

    const allSalesItems = [...salesItems, ...exchangeItems, ...returnItems];

    res.json({ salesItems: allSalesItems });
  } catch (error) {
    console.error('Error fetching sales data:', error);
    res.status(500).json({ message: 'Error fetching sales data' });
  }
});

const groupDataByCategory = (items) => {
  const groupedCategories = {};

  items.forEach((item) => {
    if (!groupedCategories[item.category_name]) {
      groupedCategories[item.category_name] = {
        category_name: item.category_name,
        products: [],
        total_qty: 0,
        total_amount: 0,
      };
    }

    groupedCategories[item.category_name].products.push(item);
    groupedCategories[item.category_name].total_qty += item.qty;
    groupedCategories[item.category_name].total_amount += item.qty * item.price;
  });

  return Object.values(groupedCategories);
};

app.get("/api/sales-details/:organization_id/:branch_id", async (req, res) => {
  try {
    const { organization_id, branch_id } = req.params;

    console.log("📌 Fetching Sales Details for org:", organization_id, "branch:", branch_id);

    let query = {};
    if (organization_id && mongoose.Types.ObjectId.isValid(organization_id)) {
      query.organization_id = new mongoose.Types.ObjectId(organization_id);
    }
    if (branch_id && mongoose.Types.ObjectId.isValid(branch_id)) {
      query.branch_id = new mongoose.Types.ObjectId(branch_id);
    }

    const sales = await SalesMaster.find(query).lean();

    if (!sales || sales.length === 0) {
      console.warn("⚠ No sales records found for the specified organization and branch!");
      return res.status(404).json({ message: "No sales records found." });
    }

    console.log("✅ Sales Records Fetched:", sales.length);
    res.status(200).json(sales);

  } catch (error) {
    console.error("❌ Error fetching sales details:", error);
    res.status(500).json({
      error: "Failed to fetch sales details",
      details: error.message,
    });
  }
});
  
  app.get("/api/sales-products/:document_no", async (req, res) => {
    try {
      const { document_no } = req.params;
      console.log(`📌 Fetching products for: ${document_no}`);
  
      const salesProducts = await SalesItems.find({ document_no });
  
      if (!salesProducts || salesProducts.length === 0) {
        console.warn(`⚠ No products found for: ${document_no}`);
        return res.status(404).json({ products: [] }); // Return empty array instead of error
      }
  
      const formattedProducts = salesProducts.map((item) => ({
        product_id: item.product_id,
        product_name: item.product_name,
        qty: item.qty,
        price: item.price,
        total_amount: item.total_amount,
      }));
  
      res.status(200).json({ products: formattedProducts });
    } catch (error) {
      console.error("❌ Error fetching sales products:", error);
      res.status(500).json({ products: [], error: "Server error" });
    }
  });
  
app.get("/api/stockin/details/:document_no", async (req, res) => {
  const { document_no } = req.params;
  const { organization_id } = req.query;

  try {
    if (!organization_id || !mongoose.Types.ObjectId.isValid(organization_id)) {
      return res.status(400).json({ message: "Valid organization_id is required" });
    }

    // ✅ Find master only by org
    const master = await StockIn.findOne({ document_no, organization_id });
    if (!master) return res.status(404).json({ message: "StockInMaster not found" });

    // ✅ Items also filtered by org
    const items = await StockItem.find({ document_no, organization_id });

    res.json({ master, items });
  } catch (error) {
    console.error("Error fetching stock-in details:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// Cancel a sale - PUT /api/sales/:document_no/cancel
app.put('/api/sales/:document_no/cancel', async (req, res) => {
  try {

    // 2. Update onhandqty for each product
    const saleItems = await SalesItems.find({ document_no: req.params.document_no });
    await Promise.all(
      saleItems.map(item => 
        OnHandQty.findOneAndUpdate(
          { product_id: item.product_id },
          { $inc: { qty: item.qty } } // Add back to stock
        )
      )
    );

    res.json(updatedSale);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Cancel a sale - POST /api/sales/cancel
app.post('/api/sales/cancel', async (req, res) => {
  try {
    // 1. Validate required fields
    if (!req.body.original_document_no || !req.body.reason || !req.body.sales_rep) {
      return res.status(400).json({ 
        message: 'Original document number, reason, and sales rep are required' 
      });
    }

    // 2. Get organization and branch info from request
    const { organization_id, organization_name, branch_id, branch_name } = req.body;
    
    if (!organization_id || !branch_id) {
      return res.status(400).json({ 
        message: 'Organization and branch information are required' 
      });
    }

      // 3. Get next cancellation document number with CN prefix and org/branch info
    const cancelDocNo = await getNextCancellationDocumentNumber(
      organization_id, 
      branch_id,
      organization_name,
      branch_name
    );

    // 4. Find the original sale - include organization and branch in the query
    const originalSale = await SalesMaster.findOne({ 
      document_no: req.body.original_document_no,
      organization_id: req.body.organization_id,
      branch_id: req.body.branch_id
    });
    
    if (!originalSale) {
      return res.status(404).json({ message: 'Original sale not found' });
    }

    // 5. Create cancellation record with negative values - include organization/branch
    const cancelData = {
      document_no: cancelDocNo,
      date: new Date(),
      description: `CANCELLED: ${req.body.original_document_no} - ${req.body.reason}`,
      cashier_id: originalSale.cashier_id,
      cashier_name: originalSale.cashier_name,
      customer_name: originalSale.customer_name,
      customer_phone: originalSale.customer_phone,
      status: "cancelled",
      grand_total: -Math.abs(originalSale.grand_total),
      payment_method: originalSale.payment_method,
      cancellation_reason: req.body.reason,
      original_document_no: req.body.original_document_no,
      sales_return: 'no',
      sales_rep: req.body.sales_rep,
      // Add organization and branch fields
      organization_id: req.body.organization_id,
      organization_name: req.body.organization_name,
      branch_id: req.body.branch_id,
      branch_name: req.body.branch_name
    };

    // 6. Save cancellation transaction
    const newCancellation = await SalesMaster.create(cancelData);
    
    // 7. Get original sale items - include organization and branch in query
    const originalItems = await SalesItems.find({ 
      document_no: req.body.original_document_no,
      organization_id: req.body.organization_id,
      branch_id: req.body.branch_id
    });

    // 8. Create cancellation items with negative values - include organization/branch
    const cancelItems = originalItems.map(item => ({
      document_no: cancelDocNo,
      sales_bill_no: item.sales_bill_no,
      sales_rep: req.body.sales_rep || item.sales_rep,
      product_id: item.product_id,
      product_name: item.product_name,
      category_id: item.category_id,
      category_name: item.category_name,
      type_id: item.type_id,
      type_name: item.type_name,
      party_id: item.party_id,
      party_name: item.party_name,
      qty: -Math.abs(item.qty),
      price: item.price,
      total_amount: -Math.abs(item.total_amount),
      gst_rate: item.gst_rate,
      gst_amt: item.gst_amt,
      cash: -Math.abs(item.cash),
      card: -Math.abs(item.card),
      gpay: -Math.abs(item.gpay),
      is_return: false,
      // Add organization and branch fields
      organization_id: req.body.organization_id,
      organization_name: req.body.organization_name,
      branch_id: req.body.branch_id,
      branch_name: req.body.branch_name
    }));

    await SalesItems.insertMany(cancelItems);

    // 9. Update original sale status - include organization and branch in query
    await SalesMaster.findOneAndUpdate(
      { 
        document_no: req.body.original_document_no,
        organization_id: req.body.organization_id,
        branch_id: req.body.branch_id
      },
      { $set: { status: 'cancelled' } }
    );

    // 10. Update stock quantities - include organization and branch in query
    await Promise.all(
      originalItems.map(item => 
        OnHandQty.findOneAndUpdate(
          { 
            product_id: item.product_id,
            organization_id: req.body.organization_id,
            branch_id: req.body.branch_id
          },
          { $inc: { qty: item.qty } } // Add back to stock
        )
      )
    );

    res.status(201).json(newCancellation);
  } catch (error) {
    console.error("Cancellation error:", error);
    res.status(500).json({ message: error.message });
  }
});

// Helper function to get next cancellation document number
async function getNextCancellationDocumentNumber(organizationId, branchId, organizationName, branchName) {
  try {
    // Get organization and branch names (you may need to fetch these from database)
    // For now, I'll assume they're passed as parameters or available in the request
    const orgPrefix = organizationName.substring(0, 3).toUpperCase();
    const branchPrefix = branchName.substring(0, 3).toUpperCase();
    
    // Use the sales_cancel_document counter
    const counter = await SalesCounter.findOneAndUpdate(
      { _id: "sales_cancel_document" },
      { 
        $inc: { sequence_value: 1 },
        $set: { last_used: new Date() }
      },
      { 
        upsert: true, 
        new: true,
        returnDocument: 'after' 
      }
    );

    let sequenceNumber = counter.sequence_value;
    
    // If this is the first time (sequence_value = 1), start from 100001
    if (sequenceNumber === 1) {
      sequenceNumber = 100001;
      // Update the counter to start from 100001
      await SalesCounter.updateOne(
        { _id: "sales_cancel_document" },
        { sequence_value: 100001, last_used: new Date() }
      );
    }

    // Format the document number with prefix and 6-digit number
    return `CN_${orgPrefix}_${sequenceNumber.toString().padStart(6, '0')}`;
    
  } catch (error) {
    console.error("Error getting next cancellation document number:", error);
    // Fallback: use timestamp starting from 100001
    const orgPrefix = organizationName.substring(0, 3).toUpperCase();
    const branchPrefix = branchName.substring(0, 3).toUpperCase();
    return `CN_${orgPrefix}_100001`;
  }
}

app.get("/api/organizations/:id", async (req, res) => {
  const { id } = req.params;
  try {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid organization id." });
    }
    const org = await Organization.findById(id);
    if (!org) return res.status(404).json({ message: "Organization not found." });

    res.json({ ...org.toObject(), _id: org._id.toString() });
  } catch (e) {
    console.error("Organization fetch error:", e);
    res.status(500).json({ message: "Server error" });
  }
});

app.get("/api/organizations", async (req, res) => {
  try {
    const orgs = await Organization.find({}, "_id organization_name"); 
    // Or use the field names you actually have in DB
    res.json(
      orgs.map(o => ({
        organization_id: o._id.toString(),
        organization_name: o.organization_name
      }))
    );
  } catch (err) {
    console.error("Error fetching organizations:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// Update your branch routes to ensure proper population
app.get('/api/branches', async (req, res) => {
   try {
    // Get organizationId from query params or auth token
    const organizationId = req.query.organizationId || req.user.organizationId;
    
    const branches = await Branch.find({ organization_id: organizationId })
      .populate('organization_id', 'organization_name')
      .populate('sales_rep_id', 'name');
      
    res.json(branches);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/branches/create', async (req, res) => {
  try {
    const { branch_name, branch_address, organization_id, sales_rep_id } = req.body;
    
    if (!branch_name || !branch_address || !organization_id) {
      return res.status(400).json({ message: 'Branch name, address, and organization are required' });
    }

    const existingBranch = await Branch.findOne({ branch_name, organization_id });
    if (existingBranch) {
      return res.status(400).json({ 
        field: 'branch_name',
        message: 'Branch with this name already exists for this organization' 
      });
    }

    // ✅ Fetch related documents
    const org = await Organization.findById(organization_id);
    const reps = await SalesRep.find({ _id: { $in: sales_rep_id || [] } });

    const branch = new Branch({
      branch_name,
      branch_address,
      organization_id,
      organization_name: org ? org.organization_name : null,
      sales_rep_id,
      sales_rep_names: reps.map(r => r.name)
    });

    const newBranch = await branch.save();
    res.status(201).json(newBranch);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Update branch
app.put('/api/branches/:id', async (req, res) => {
  try {
    const { branch_name, branch_address, sales_rep_id } = req.body;
    
    const updatedBranch = await Branch.findByIdAndUpdate(
      req.params.id,
      { 
        branch_name,
        branch_address,
        sales_rep_id: sales_rep_id || []
      },
      { new: true }
    );

    if (!updatedBranch) {
      return res.status(404).json({ message: 'Branch not found' });
    }

    res.json(updatedBranch);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Toggle branch status
app.put('/api/branches/:id/toggle-status', async (req, res) => {
  try {
    const branch = await Branch.findById(req.params.id);
    
    if (!branch) {
      return res.status(404).json({ message: 'Branch not found' });
    }

    branch.status = branch.status === 'Active' ? 'Inactive' : 'Active';
    const updatedBranch = await branch.save();
    
    res.json({ 
      status: updatedBranch.status,
      message: `Branch is now ${updatedBranch.status}`
    });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.get('/api/branches/sales-reps/:orgId', async (req, res) => {
  try {
    const orgId = new mongoose.Types.ObjectId(req.params.orgId); // ✅ use "new"

    const salesReps = await SalesRep.find({ 
      organization_id: orgId,
      status: 'Active'
    }).select('_id name rep_id status');
    
    res.json(salesReps);
  } catch (err) {
    console.error("Error fetching sales reps:", err);
    res.status(500).json({ message: err.message });
  }
});

const verifySuperAdmin = (req, res, next) => {
  // In a real app, you would verify JWT token or session
  const isSuperAdmin = true; // Replace with actual auth check
  if (isSuperAdmin) return next();
  return res.status(403).json({ message: 'Access denied. Superadmin privileges required.' });
};

app.post('/api/organization/create', verifySuperAdmin, async (req, res) => {
  try {
    const {
      organization_name,
      Admin_name,
      address,
      Phone_number,
      Email,
      Gst_no,
      Website_link,
      instagram_link,
      twitter_link,
      username,
      password
    } = req.body;

    // Check if organization exists
    const existingOrg = await Organization.findOne({ organization_name });
    if (existingOrg) {
      return res.status(400).json({
        field: 'organization_name',
        message: 'Organization name already exists'
      });
    }

    // Check if username exists
    const existingUser = await User.findOne({ username });
    if (existingUser) {
      return res.status(400).json({
        field: 'username',
        message: 'Username already exists'
      });
    }

    // Create organization
    const newOrganization = new Organization({
      organization_name,
      Admin_name,
      address,
      Phone_number,
      Email,
      Gst_no,
      Website_link,
      instagram_link,
      twitter_link,
      status: 'Active'
    });

    const savedOrganization = await newOrganization.save();

    // Create user account (plain text password)
    const newUser = new User({
      username,
      password, // Stored as plain text
      role: 'admin',
      organization_id: savedOrganization._id,
      organization_name
    });

    await newUser.save();

    res.status(201).json(savedOrganization);
  } catch (error) {
    console.error('Error creating organization:', error);
    res.status(500).json({ message: 'Failed to create organization' });
  }
});


app.get('/api/organization', verifySuperAdmin, async (req, res) => {
  try {
    const organizations = await Organization.aggregate([
      {
        $lookup: {
          from: "users",
          let: { orgId: "$_id" },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ["$organization_id", "$$orgId"] },
                role: "admin" // ✅ Only get the admin user
              }
            },
            { $project: { username: 1, _id: 0 } }
          ],
          as: "admin_user"
        }
      },
      {
        $addFields: {
          username: { $arrayElemAt: ["$admin_user.username", 0] }
        }
      },
      { $project: { admin_user: 0 } }
    ]);

    res.json(organizations);
  } catch (error) {
    console.error('Error fetching organizations:', error);
    res.status(500).json({ message: 'Failed to fetch organizations' });
  }
});

// Get single organization
app.get('/api/organization/:id', verifySuperAdmin, async (req, res) => {
  try {
    const organization = await Organization.findById(req.params.id);
    if (!organization) {
      return res.status(404).json({ message: 'Organization not found' });
    }
    res.json(organization);
  } catch (error) {
    console.error('Error fetching organization:', error);
    res.status(500).json({ message: 'Failed to fetch organization' });
  }
});

// Update organization (including status)
app.put('/api/organization/:id', verifySuperAdmin, async (req, res) => {
  try {
    const {
      organization_name,
      Admin_name,
      address,
      Phone_number,
      Email,
      Gst_no,
      Website_link,
      instagram_link,
      twitter_link,
      password,
      status
    } = req.body;

    // Find organization
    const organization = await Organization.findById(req.params.id);
    if (!organization) {
      return res.status(404).json({ message: 'Organization not found' });
    }

    // Check if organization name exists (if changing)
    if (organization_name && organization_name !== organization.organization_name) {
      const existingOrg = await Organization.findOne({ organization_name });
      if (existingOrg) {
        return res.status(400).json({
          field: 'organization_name',
          message: 'Organization name already exists'
        });
      }
    }

    // Update fields
    organization.organization_name = organization_name || organization.organization_name;
    organization.Admin_name = Admin_name || organization.Admin_name;
    organization.address = address || organization.address;
    organization.Phone_number = Phone_number || organization.Phone_number;
    organization.Email = Email || organization.Email;
    organization.Gst_no = Gst_no || organization.Gst_no;
    organization.Website_link = Website_link || organization.Website_link;
    organization.instagram_link = instagram_link || organization.instagram_link;
    organization.twitter_link = twitter_link || organization.twitter_link;
    organization.status = status || organization.status;

    const updatedOrganization = await organization.save();

    // Update password if provided
    if (password) {
      const user = await User.findOne({ organization_id: req.params.id });
      if (user) {
        user.password = password;
        await user.save();
      }
    }

    res.json(updatedOrganization);
  } catch (error) {
    console.error('Error updating organization:', error);
    res.status(500).json({ message: 'Failed to update organization' });
  }
});

// Toggle organization status (Active/Inactive)
app.put('/api/organization/:id/status', verifySuperAdmin, async (req, res) => {
  try {
    const organization = await Organization.findById(req.params.id);
    if (!organization) {
      return res.status(404).json({ message: 'Organization not found' });
    }

    // Toggle status
    organization.status = organization.status === 'Active' ? 'Inactive' : 'Active';
    const updatedOrganization = await organization.save();

    res.json(updatedOrganization);
  } catch (error) {
    console.error('Error toggling organization status:', error);
    res.status(500).json({ message: 'Failed to update status' });
  }
});

// Get user by organization ID
app.get('/api/user/organization/:orgId', verifySuperAdmin, async (req, res) => {
  try {
    const user = await User.findOne({ 
      organization_id: req.params.orgId,
      role: 'admin'
    });
    
    if (!user) {
      return res.status(404).json({ message: 'Admin user not found' });
    }
    
    // Return only necessary fields (don't return password hash in production)
    res.json({
      username: user.username,
      role: user.role
    });
  } catch (error) {
    console.error('Error fetching admin user:', error);
    res.status(500).json({ message: 'Failed to fetch admin user' });
  }
});

app.post("/api/login", async (req, res) => {
  const { username, password, role, organization_id, branch_id } = req.body;

  try {
    // 🔹 Super Admin: bypass org/branch validation
    if (role.trim().toLowerCase() === "super_admin") {
      const user = await User.findOne({
        username: username.trim(),
        password: password.trim(),
        role: role.trim()
      });

      if (!user) {
        return res.status(401).json({ message: "Invalid credentials." });
      }

      return res.status(200).json({
        message: "Login successful",
        role: user.role.trim().toLowerCase(),
        username: user.username,
        organization_id: null,
        organization_name: null,
        branch_id: null,
        branch_name: null,
      });
    }

    // 🔹 For all other roles (admin/sales/etc.)
    if (!mongoose.Types.ObjectId.isValid(organization_id)) {
      return res.status(400).json({ message: "Invalid organization id." });
    }

    const orgId = new mongoose.Types.ObjectId(organization_id);
    const user = await User.findOne({
      username: username.trim(),
      password: password.trim(),
      role: role.trim(),
      organization_id: orgId
    });

    if (!user) {
      return res.status(401).json({ message: "Invalid credentials." });
    }

    let branch = null;

    // Only enforce branch for sales role
    if (role.trim().toLowerCase() === "sales") {
      if (!branch_id || !mongoose.Types.ObjectId.isValid(branch_id)) {
        return res.status(400).json({ message: "Branch is required for sales login." });
      }
      branch = await Branch.findOne({ _id: branch_id, organization_id: orgId });
      if (!branch) {
        return res.status(404).json({ message: "Branch not found for this organization." });
      }
    }

    return res.status(200).json({
      message: "Login successful",
      role: user.role.trim().toLowerCase(),
      username: user.username,
      organization_id: user.organization_id?.toString() || null,
      organization_name: user.organization_name || null,
      branch_id: branch?._id?.toString() || null,
      branch_name: branch?.branch_name || null,
    });

  } catch (error) {
    console.error("Error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// Preview credentials check (before final login)
app.post("/api/login-preview", async (req, res) => {
  const { username, password } = req.body;

  try {
    const user = await User.findOne({
      username: username.trim(),
      password: password.trim()
    });

    if (!user) {
      return res.status(401).json({ message: "Invalid username or password." });
    }

    // ✅ Super Admin preview response
    if (user.role.trim().toLowerCase() === "super_admin") {
      return res.status(200).json({
        role: user.role,
        username: user.username
      });
    }

    res.status(200).json({
      role: user.role,
      organization_id: user.organization_id.toString(),
      organization_name: user.organization_name
    });
  } catch (error) {
    console.error("Preview error:", error);
    res.status(500).json({ message: "Server error" });
  }
});

app.get("/api/branches/:organizationId", async (req, res) => {
  try {
    const { organizationId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(organizationId)) {
      return res.status(400).json({ message: "Invalid organization id" });
    }

    const branches = await Branch.find({ organization_id: organizationId });
    res.json(branches);
  } catch (error) {
    console.error("Error fetching branches:", error);
    res.status(500).json({ message: "Server error" });
  }
});

// routes/branchRoutes.js
app.get("/api/organization-branches", async (req, res) => {
  try {
    const { organization_id } = req.query;

    if (!organization_id || !mongoose.Types.ObjectId.isValid(organization_id)) {
      return res.status(400).json({ message: "Valid organization_id is required" });
    }

    // Return only branch names & IDs (lightweight response)
    const branches = await Branch.find(
      { organization_id },
      { _id: 1, branch_name: 1 }  // Only fetch _id & branch_name
    );

    res.json(branches);
  } catch (error) {
    console.error("Error fetching organization branches:", error);
    res.status(500).json({ message: "Server error" });
  }
});

app.listen(PORT, () => console.log( `Server running on port ${PORT}`));