import mongoose from "mongoose";

const TicketSchema = new mongoose.Schema(
  {
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
      required: true,
    },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: true,
    },
    ticketNumber: {
      type: String,
      unique: true,
      required: true,
    },
    qrCodeUrl: String,
    attendeeName: String,
    status: {
      type: String,
      enum: ["ACTIVE", "USED", "CANCELLED"],
      default: "ACTIVE",
    },
    scanned: {
      type: Boolean,
      default: false,
    },
    checkedIn: {
      type: Boolean,
      default: false,
    },
    scannedAt: Date,
    checkedInAt: Date,
  },
  {
    timestamps: true,
  },
);

const Ticket =
  mongoose.models.Ticket ||
  mongoose.model(
    "Ticket",
    TicketSchema
  );

export default Ticket;
