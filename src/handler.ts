import { connectDB } from "./config/mongo";
import * as crypto from "crypto";

import Booking from "./models/Booking";
import Event from "./models/Event";

import Payment from "./models/Payment";
import Ticket from "./models/Ticket";

import TicketCategory from "./models/TicketCategory";
import { razorpay } from "./utils/razorpay";
import { generateTicketNumber } from "./utils/ticketNumber";
import { generateTicketLink } from "./utils/ticketLink";
import { sendTicketSMS } from "./services/sms.service";

import { Query } from "./resolvers/query";

import { Mutation } from "./resolvers/mutation";

function generateBookingNumber() {
  const random = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `BK-${Date.now()}-${random}`;
}

export const handler = async (event: any) => {
  await connectDB();

  const fieldName = event.info.fieldName;

  switch (fieldName) {
    case "healthCheck":
      return Query.healthCheck();

    case "getEvents": {
      await connectDB();

      const events = await Event.find();

      return events.map((event) => ({
        id: event._id.toString(),
        title: event.title,
        venue: event.venue,
      }));
    }

    case "createEvent":
      await connectDB();

      const created = await Event.create({
        title: event.arguments.title,

        venue: event.arguments.venue,
      });

      return {
        id: created._id.toString(),
        title: created.title,
        venue: created.venue,
      };
    case "createTicketCategory": {
      await connectDB();
      const ticketCategoryModel = TicketCategory as any;

      const category = await ticketCategoryModel.create({
        eventId: event.arguments.eventId,
        name: event.arguments.name,
        price: event.arguments.price,
        totalTickets: event.arguments.totalTickets,
      });

      return {
        id: category._id.toString(),
        eventId: category.eventId,
        name: category.name,
        price: category.price,
        totalTickets: category.totalTickets,
        soldTickets: category.soldTickets,
        status: category.status,
      };
    }

    case "getTicketCategories": {
      await connectDB();
      const ticketCategoryModel = TicketCategory as any;

      const categories = await ticketCategoryModel.find({
        eventId: event.arguments.eventId,
      });

      return categories.map((cat: any) => ({
        id: cat._id.toString(),
        eventId: cat.eventId,
        name: cat.name,
        price: cat.price,
        totalTickets: cat.totalTickets,
        soldTickets: cat.soldTickets,
        status: cat.status,
      }));
    }
    case "createPaymentOrder": {
      try {
        await connectDB();
        const ticketCategoryModel = TicketCategory as any;
        const bookingModel = Booking as any;
        const paymentModel = Payment as any;
        console.log("createPaymentOrder request", event.arguments);

        console.log("createPaymentOrder lookup category", {
          categoryId: event.arguments.categoryId,
        });
        const category = await ticketCategoryModel.findById(
          event.arguments.categoryId,
        );

        console.log("createPaymentOrder category result", {
          found: Boolean(category),
          categoryId: event.arguments.categoryId,
          price: category?.price ?? null,
        });

        if (!category) throw new Error("Category not found");

        const amount = category.price * event.arguments.quantity;
        console.log("createPaymentOrder computed amount", {
          quantity: event.arguments.quantity,
          price: category.price,
          amount,
        });

        console.log("createPaymentOrder razorpay preflight", {
          hasKeyId: Boolean(process.env.RAZORPAY_KEY_ID),
          hasKeySecret: Boolean(process.env.RAZORPAY_KEY_SECRET),
          amountPaise: amount * 100,
        });

        let order;
        try {
          order = await razorpay.orders.create({
            amount: amount * 100,
            currency: "INR",
            receipt: "event_" + Date.now(),
          });
        } catch (error: any) {
          console.error("createPaymentOrder razorpay create failed", {
            message: error?.message,
            code: error?.code,
            status: error?.status,
            responseStatus: error?.response?.status,
            responseData: error?.response?.data,
            stack: error?.stack,
          });
          throw error;
        }

        console.log("createPaymentOrder razorpay order created", {
          orderId: order.id,
          amount,
        });

        console.log("createPaymentOrder payment create start", {
          razorpayOrderId: order.id,
          amount,
        });

        const paymentDoc = {
          razorpayOrderId: order.id,
          amount,
          status: "PENDING",
          gatewayResponse: {
            orderId: order.id,
          },
        };

        console.log("createPaymentOrder payment insert payload", paymentDoc);

        const paymentInsertResult = await paymentModel.collection.insertOne(
          paymentDoc,
        );

        console.log("createPaymentOrder payment saved", {
          paymentId: paymentInsertResult.insertedId?.toString(),
          razorpayOrderId: order.id,
        });

        const bookingNumber = generateBookingNumber();
        console.log("createPaymentOrder booking create start", {
          razorpayOrderId: order.id,
          amount,
          bookingNumber,
        });

        const bookingDoc = {
          bookingNumber,
          paymentId: paymentInsertResult.insertedId.toString(),
          razorpayOrderId: order.id,
          eventId: event.arguments.eventId,
          categoryId: event.arguments.categoryId,
          quantity: event.arguments.quantity,
          amount,
          customerName: event.arguments.customerName,
          phone: event.arguments.phone,
          email: event.arguments.email,
          status: "PENDING",
        };

        console.log("createPaymentOrder booking insert payload", bookingDoc);

        const bookingInsertResult = await bookingModel.collection.insertOne(
          bookingDoc,
        );

        console.log("createPaymentOrder booking saved", {
          bookingId: bookingInsertResult.insertedId?.toString(),
          bookingNumber,
          razorpayOrderId: order.id,
        });

        return {
          orderId: order.id,
          amount,
          currency: "INR",
        };
      } catch (error: any) {
        console.error("createPaymentOrder failed", {
          message: error?.message,
          stack: error?.stack,
          categoryId: event?.arguments?.categoryId,
          eventId: event?.arguments?.eventId,
        });
        throw error;
      }
    }
    case "verifyPayment": {
      await connectDB();
      const bookingModel = Booking as any;
      const paymentModel = Payment as any;
      const ticketCategoryModel = TicketCategory as any;
      const ticketModel = Ticket as any;
      console.log("verifyPayment request", event.arguments);

      const {
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
      } = event.arguments;

      const generatedSignature = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest("hex");

      if (generatedSignature !== razorpaySignature) {
        throw new Error("Payment verification failed");
      }

      const booking = await bookingModel.findOne({ razorpayOrderId });
      console.log("verifyPayment booking found", {
        found: Boolean(booking),
        bookingId: booking?._id?.toString(),
        status: booking?.status,
      });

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

      const payment = await paymentModel.findOne({
        razorpayOrderId,
      });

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

      const tickets = [];

      for (let i = 0; i < booking.quantity; i += 1) {
        const ticketNumber = generateTicketNumber();
        const ticketLink = generateTicketLink(ticketNumber);

        tickets.push({
          bookingId: booking._id,
          eventId: booking.eventId,
          attendeeName: booking.customerName,
          ticketNumber,
          qrCodeUrl: ticketLink,
          status: "ACTIVE",
          checkedIn: false,
        });
      }

      const createdTickets = await ticketModel.insertMany(tickets);
      console.log("verifyPayment tickets created", {
        count: createdTickets.length,
        ticketNumbers: createdTickets.map((ticket: any) => ticket.ticketNumber),
      });

      if (booking.phone) {
        try {
          await Promise.all(
            createdTickets.map((ticket: any) =>
              sendTicketSMS(booking.phone, ticket.qrCodeUrl),
            ),
          );
          console.log("verifyPayment sms sent", {
            phone: booking.phone,
            count: createdTickets.length,
          });
        } catch (error) {
          console.error("Ticket SMS send failed", error);
        }
      }

      return {
        success: true,
        message: "Payment verified successfully",
      };
    }
    case "getPaymentStatus": {
      await connectDB();
      const paymentModel = Payment as any;
      console.log("getPaymentStatus request", event.arguments);

      const payment = await paymentModel.findOne({
        razorpayOrderId: event.arguments.razorpayOrderId,
      });

      if (!payment) {
        throw new Error("Payment not found");
      }

      return {
        status: payment.status,
      };
    }
    case "getBookingByOrderId": {
      await connectDB();
      const paymentModel = Payment as any;
      const bookingModel = Booking as any;
      console.log("getBookingByOrderId request", event.arguments);

      const payment = await paymentModel.findOne({
        razorpayOrderId: event.arguments.razorpayOrderId,
      });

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
    }
    case "verifyTicket": {
      await connectDB();
      const ticketModel = Ticket as any;
      console.log("verifyTicket request", event.arguments);

      const { ticketNumber } = event.arguments;

      const ticket = await ticketModel.findOne({ ticketNumber });
      console.log("verifyTicket ticket lookup", {
        found: Boolean(ticket),
        ticketNumber,
      });

      if (!ticket) {
        return {
          success: false,
          message: "Invalid Ticket",
        };
      }

      if (ticket.scanned || ticket.checkedIn) {
        return {
          success: false,
          message: "Ticket Already Used",
          ticketNumber,
        };
      }

      const bookingModel = Booking as any;
      const booking = await bookingModel.findById(ticket.bookingId);

      ticket.scanned = true;
      ticket.checkedIn = true;
      ticket.scannedAt = new Date();
      ticket.checkedInAt = new Date();

      await ticket.save();

      return {
        success: true,
        message: "Entry Allowed",
        ticketNumber,
        customerName: booking?.customerName ?? null,
      };
    }
    case "getTicket": {
      await connectDB();
      const ticketModel = Ticket as any;
      const bookingModel = Booking as any;
      const eventModel = Event as any;
      console.log("getTicket request", event.arguments);

      const { ticketNumber } = event.arguments;

      const ticket = await ticketModel.findOne({ ticketNumber });
      console.log("getTicket ticket lookup", {
        found: Boolean(ticket),
        ticketNumber,
      });

      if (!ticket) {
        throw new Error("Ticket not found");
      }

      const booking = await bookingModel.findById(ticket.bookingId);
      const eventDoc = await eventModel.findById(ticket.eventId);

      return {
        ticketNumber: ticket.ticketNumber,
        customerName: booking?.customerName ?? null,
        eventName: eventDoc?.title ?? null,
        venue: eventDoc?.venue ?? null,
        qrCodeUrl: ticket.qrCodeUrl,
      };
    }
    default:
      throw new Error(`Unknown field ${fieldName}`);
  }
};
