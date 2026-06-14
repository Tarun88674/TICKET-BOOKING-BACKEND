import * as crypto from "crypto";

import Booking from "../../models/Booking";
import Payment from "../../models/Payment";
import Ticket from "../../models/Ticket";
import TicketCategory from "../../models/TicketCategory";
import { generateTicketNumber } from "../../utils/ticketNumber";

export const bookingResolvers = {
  Mutation: {
    verifyPayment: async (
      _: unknown,
      {
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
      }: {
        razorpayOrderId: string;
        razorpayPaymentId: string;
        razorpaySignature: string;
      },
    ) => {
      const generatedSignature = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET as string)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest("hex");

      if (generatedSignature !== razorpaySignature) {
        throw new Error("Payment verification failed");
      }

      const bookingModel = Booking as any;
      const paymentModel = Payment as any;
      const ticketCategoryModel = TicketCategory as any;
      const ticketModel = Ticket as any;

      const booking = await bookingModel.findOne({ razorpayOrderId });

      if (!booking) {
        throw new Error("Booking not found");
      }

      if (booking.status === "CONFIRMED") {
        return {
          success: true,
          message: "Payment already verified",
        };
      }

      booking.status = "CONFIRMED";
      booking.razorpayPaymentId = razorpayPaymentId;
      booking.paidAt = new Date();

      await booking.save();

      const payment = await paymentModel.findOne({ razorpayOrderId });

      if (payment) {
        payment.status = "PAID";
        payment.razorpayPaymentId = razorpayPaymentId;
        payment.gatewayResponse = {
          razorpaySignature,
        };
        await payment.save();
      }

      await ticketCategoryModel.findByIdAndUpdate(booking.categoryId, {
        $inc: {
          soldTickets: booking.quantity,
        },
      });

      const tickets = Array.from({ length: booking.quantity }, () => ({
        bookingId: booking._id,
        eventId: booking.eventId,
        attendeeName: booking.customerName,
        ticketNumber: generateTicketNumber(),
        status: "ACTIVE",
        checkedIn: false,
      }));

      await ticketModel.insertMany(tickets);

      return {
        success: true,
        message: "Payment verified successfully",
      };
    },
  },
  Query: {
    getPaymentStatus: async (
      _: unknown,
      { razorpayOrderId }: { razorpayOrderId: string },
    ) => {
      const paymentModel = Payment as any;
      const payment = await paymentModel.findOne({ razorpayOrderId });

      if (!payment) {
        throw new Error("Payment not found");
      }

      return {
        status: payment.status,
      };
    },

    getBookingByOrderId: async (
      _: unknown,
      { razorpayOrderId }: { razorpayOrderId: string },
    ) => {
      const paymentModel = Payment as any;
      const bookingModel = Booking as any;

      const payment = await paymentModel.findOne({ razorpayOrderId });

      if (!payment) {
        throw new Error("Payment not found");
      }

      const booking = await bookingModel.findOne({
        paymentId: payment._id.toString(),
      });

      if (!booking) {
        throw new Error("Booking not found");
      }

      return {
        id: booking._id.toString(),
        bookingNumber: booking.bookingNumber,
        paymentId: booking.paymentId,
        customerName: booking.customerName,
        phone: booking.phone,
        email: booking.email,
        amount: booking.amount,
        quantity: booking.quantity,
        status: booking.status,
      };
    },
  },
};
