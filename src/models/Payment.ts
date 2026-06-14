import mongoose from "mongoose";

const PaymentSchema = new mongoose.Schema(
  {
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
    },
    razorpayOrderId: String,
    razorpayPaymentId: String,
    amount: Number,
    status: String,
    gatewayResponse: Object,
  },
  {
    timestamps: true,
  },
);

const Payment =
  mongoose.models.Payment ||
  mongoose.model(
    "Payment",
    PaymentSchema
  );

export default Payment;
