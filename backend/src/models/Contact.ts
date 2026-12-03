import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IContactMessage extends Document {
  name: string;
  email: string;
  subject: string;
  message: string;
  orderNumber?: string;
  phone?: string;
  business?: { company?: string; ice?: string; quantity?: string; city?: string; invoice?: boolean };
  status: 'new' | 'read' | 'archived';
  createdAt: Date;
  updatedAt: Date;
}

const contactMessageSchema = new Schema<IContactMessage>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    subject: { type: String, required: true, trim: true },
    message: { type: String, required: true },
    orderNumber: { type: String, trim: true, maxlength: 40 },
    phone: { type: String, trim: true, maxlength: 30 },
    business: {
      type: new Schema(
        {
          company: { type: String, trim: true, maxlength: 120 },
          ice: { type: String, trim: true, maxlength: 20 },
          quantity: { type: String, trim: true, maxlength: 80 },
          city: { type: String, trim: true, maxlength: 60 },
          invoice: { type: Boolean },
        },
        { _id: false }
      ),
      default: undefined,
    },
    status: { type: String, enum: ['new', 'read', 'archived'], default: 'new' },
  },
  { timestamps: true }
);

contactMessageSchema.index({ status: 1, createdAt: -1 });

export const ContactMessage = mongoose.model<IContactMessage>(
  'ContactMessage',
  contactMessageSchema
);

export interface INewsletterSubscriber extends Document {
  email: string;
  isActive: boolean;
  /** The last newsletter sent to this address (so a send that continues never repeats anyone) */
  lastCampaign?: Types.ObjectId;
  unsubscribedAt?: Date;
  createdAt: Date;
}

const newsletterSchema = new Schema<INewsletterSubscriber>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    isActive: { type: Boolean, default: true },
    lastCampaign: { type: Schema.Types.ObjectId, ref: 'NewsletterCampaign' },
    unsubscribedAt: { type: Date },
  },
  { timestamps: true }
);

newsletterSchema.index({ isActive: 1, lastCampaign: 1 });

export const NewsletterSubscriber = mongoose.model<INewsletterSubscriber>(
  'NewsletterSubscriber',
  newsletterSchema
);

/**
 * A newsletter written in Admin → Inbox → Newsletter: sent to the active subscribers in groups
 * of up to 100 (the email service's limit per call and the free plan's daily limit), so a big list
 * is finished with "Continue sending" on later days.
 */
export interface INewsletterCampaign extends Document {
  subject: string;
  message: string;
  products: Types.ObjectId[];
  sentBy: Types.ObjectId;
  sent: number;
  failed: number;
  finishedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const newsletterCampaignSchema = new Schema<INewsletterCampaign>(
  {
    subject: { type: String, required: true, maxlength: 150 },
    message: { type: String, required: true, maxlength: 5000 },
    products: [{ type: Schema.Types.ObjectId, ref: 'Product' }],
    sentBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    sent: { type: Number, default: 0 },
    failed: { type: Number, default: 0 },
    finishedAt: { type: Date },
  },
  { timestamps: true }
);

newsletterCampaignSchema.index({ createdAt: -1 });

export const NewsletterCampaign = mongoose.model<INewsletterCampaign>('NewsletterCampaign', newsletterCampaignSchema);
