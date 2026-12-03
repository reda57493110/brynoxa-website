import mongoose, { Document, Schema } from 'mongoose';

/**
 * A company the shop buys its products from (Admin → Business → Suppliers). Stock receipts
 * (Inventory → Receive) keep the supplier's name as typed; they are matched to this card by
 * `nameKey` (the name in lower case, spaces trimmed), so what was bought adds up here.
 */
export interface ISupplier extends Document {
  name: string;
  nameKey: string;
  contactName?: string;
  phone?: string;
  email?: string;
  /** ICE / tax number */
  ice?: string;
  city?: string;
  address?: string;
  /** What they sell: "Laptops HP, Dell", "Monitors"… */
  sells?: string;
  /** "Cash on pickup", "Transfer 30 days"… */
  paymentTerms?: string;
  notes?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** "  HP  Maroc " → "hp maroc": how a receipt's typed name finds its supplier card */
export function supplierKey(name: string) {
  return String(name || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

const supplierSchema = new Schema<ISupplier>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    nameKey: { type: String, required: true, unique: true },
    contactName: { type: String, trim: true, maxlength: 120 },
    phone: { type: String, trim: true, maxlength: 30 },
    email: { type: String, trim: true, lowercase: true, maxlength: 160 },
    ice: { type: String, trim: true, maxlength: 30 },
    city: { type: String, trim: true, maxlength: 60 },
    address: { type: String, trim: true, maxlength: 240 },
    sells: { type: String, trim: true, maxlength: 240 },
    paymentTerms: { type: String, trim: true, maxlength: 120 },
    notes: { type: String, maxlength: 2000 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Supplier = mongoose.model<ISupplier>('Supplier', supplierSchema);
