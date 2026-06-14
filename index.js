const crypto = require("crypto");
const mongoose = require("mongoose");
const twilio = require("twilio");

let isConnected = false;

const twilioClient =
  process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN
    ? twilio(
        process.env.TWILIO_ACCOUNT_SID,
        process.env.TWILIO_AUTH_TOKEN,
      )
    : null;

function formatRecipientPhone(phone) {
  const trimmedPhone = String(phone).trim();

  if (trimmedPhone.startsWith("+")) {
    return trimmedPhone;
  }

  return `+91${trimmedPhone.replace(/\D/g, "")}`;
}

async function connectDB() {
  if (isConnected) return;

  await mongoose.connect(process.env.MONGODB_URI);
  isConnected = true;
  console.log("Mongo Connected");
}

const EventSchema = new mongoose.Schema(
  {
    title: String,
    venue: String,
    status: {
      type: String,
      default: "ACTIVE",
    },
  },
  {
    timestamps: true,
  },
);

const Event = mongoose.models.Event || mongoose.model("Event", EventSchema);

const BookingSchema = new mongoose.Schema(
  {
    bookingNumber: {
      type: String,
      required: true,
      unique: true,
    },
    paymentId: {
      type: String,
      required: true,
    },
    razorpayOrderId: {
      type: String,
      required: true,
      unique: true,
    },
    razorpayPaymentId: String,
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: true,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TicketCategory",
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
    },
    amount: {
      type: Number,
      required: true,
    },
    customerName: String,
    phone: String,
    email: String,
    paidAt: Date,
    status: {
      type: String,
      enum: ["PENDING", "CONFIRMED", "FAILED", "CANCELLED"],
      default: "PENDING",
    },
  },
  {
    timestamps: true,
  },
);

const Booking =
  mongoose.models.Booking || mongoose.model("Booking", BookingSchema);

const Razorpay = require("razorpay");

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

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
  mongoose.models.Payment || mongoose.model("Payment", PaymentSchema);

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
    checkedIn: {
      type: Boolean,
      default: false,
    },
    checkedInAt: Date,
  },
  {
    timestamps: true,
  },
);

const Ticket = mongoose.models.Ticket || mongoose.model("Ticket", TicketSchema);

const TicketCategorySchema = new mongoose.Schema(
  {
    eventId: {
      type: String,
      required: true,
    },
    name: {
      type: String,
      required: true,
    },
    price: {
      type: Number,
      required: true,
    },
    totalTickets: {
      type: Number,
      required: true,
    },
    soldTickets: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      default: "ACTIVE",
    },
  },
  {
    timestamps: true,
  },
);

const TicketCategory =
  mongoose.models.TicketCategory ||
  mongoose.model("TicketCategory", TicketCategorySchema);

function generateTicketNumber() {
  const random = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `EVT-${Date.now()}-${random}`;
}

function generateBookingNumber() {
  const random = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `BK-${Date.now()}-${random}`;
}

function generateTicketLink(ticketNumber) {
  const baseUrl = process.env.TICKET_PUBLIC_BASE_URL;

  if (baseUrl) {
    return `${baseUrl.replace(/\/$/, "")}/ticket/${ticketNumber}`;
  }

  return `/ticket/${ticketNumber}`;
}

async function sendTicketSMS(phone, ticketLink) {
  if (!twilioClient || !process.env.TWILIO_PHONE_NUMBER || !phone) return;

  console.log("SMS service start", {
    phone,
    ticketLink,
    hasTwilioClient: Boolean(twilioClient),
    hasFromNumber: Boolean(process.env.TWILIO_PHONE_NUMBER),
  });

  const message = `Booking confirmed! Your ticket: ${ticketLink}`;
  const to = formatRecipientPhone(phone);

  try {
    const response = await twilioClient.messages.create({
      body: message,
      from: process.env.TWILIO_PHONE_NUMBER,
      to,
    });

    console.log("SMS service response", {
      sid: response.sid,
      status: response.status,
      to,
    });

    return response;
  } catch (error) {
    console.error("SMS service error", {
      message: error.message,
      code: error.code,
      status: error.status,
    });
    throw error;
  }
}

async function createEventService(title, venue) {
  return Event.create({
    title,
    venue,
  });
}

async function getEventsService() {
  return Event.find();
}

const Query = {
  healthCheck: async () => "Backend Running",
  getEvents: async () => getEventsService(),
};

const Mutation = {
  createEvent: async (_, args) => createEventService(args.title, args.venue),
};

exports.handler = async (event) => {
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

      const category = await TicketCategory.create({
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

      const categories = await TicketCategory.find({
        eventId: event.arguments.eventId,
      });

      return categories.map((cat) => ({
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
        console.log("createPaymentOrder request", event.arguments);

        console.log("createPaymentOrder lookup category", {
          categoryId: event.arguments.categoryId,
        });
        const category = await TicketCategory.findById(
          event.arguments.categoryId,
        );

        console.log("createPaymentOrder category result", {
          found: Boolean(category),
          categoryId: event.arguments.categoryId,
          price: category && category.price,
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
        } catch (error) {
          console.error("createPaymentOrder razorpay create failed", {
            message: error.message,
            code: error.code,
            status: error.status,
            responseStatus: error.response && error.response.status,
            responseData: error.response && error.response.data,
            stack: error.stack,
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

        const paymentInsertResult = await Payment.collection.insertOne(
          paymentDoc,
        );

        console.log("createPaymentOrder payment saved", {
          paymentId: paymentInsertResult.insertedId && paymentInsertResult.insertedId.toString(),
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

        const bookingInsertResult = await Booking.collection.insertOne(
          bookingDoc,
        );

        console.log("createPaymentOrder booking saved", {
          bookingId: bookingInsertResult.insertedId && bookingInsertResult.insertedId.toString(),
          bookingNumber,
          razorpayOrderId: order.id,
        });

        return {
          orderId: order.id,
          amount,
          currency: "INR",
        };
      } catch (error) {
        console.error("createPaymentOrder failed", {
          message: error.message,
          stack: error.stack,
          categoryId: event && event.arguments && event.arguments.categoryId,
          eventId: event && event.arguments && event.arguments.eventId,
        });
        throw error;
      }
    }
    case "verifyPayment": {
      await connectDB();
      console.log("verifyPayment request", event.arguments);

      const {
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
      } = event.arguments;

      const generatedSignature = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest("hex");

      if (generatedSignature !== razorpaySignature) {
        throw new Error("Payment verification failed");
      }

      const booking = await Booking.findOne({ razorpayOrderId });
      console.log("verifyPayment booking found", {
        found: Boolean(booking),
        bookingId: booking ? booking._id.toString() : null,
        status: booking ? booking.status : null,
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

      const payment = await Payment.findOne({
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

      await TicketCategory.findByIdAndUpdate(booking.categoryId, {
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
          scanned: false,
          checkedIn: false,
        });
      }

      const createdTickets = await Ticket.insertMany(tickets);
      console.log("verifyPayment tickets created", {
        count: createdTickets.length,
        ticketNumbers: createdTickets.map((ticket) => ticket.ticketNumber),
      });

      if (booking.phone) {
        try {
          await Promise.all(
            createdTickets.map((ticket) =>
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
      console.log("getPaymentStatus request", event.arguments);

      const payment = await Payment.findOne({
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
      console.log("getBookingByOrderId request", event.arguments);

      const payment = await Payment.findOne({
        razorpayOrderId: event.arguments.razorpayOrderId,
      });

      if (!payment) {
        throw new Error("Payment not found");
      }

      const booking = await Booking.findOne({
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
      console.log("verifyTicket request", event.arguments);
      const ticketNumber = event.arguments.ticketNumber;
      const ticket = await Ticket.findOne({
        ticketNumber,
      });
      console.log("verifyTicket lookup", {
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

      const booking = await Booking.findById(ticket.bookingId);

      ticket.scanned = true;
      ticket.checkedIn = true;
      ticket.scannedAt = new Date();
      ticket.checkedInAt = new Date();

      await ticket.save();

      return {
        success: true,
        message: "Entry Allowed",
        ticketNumber,
        customerName: booking ? booking.customerName : null,
      };
    }
    case "getTicket": {
      await connectDB();
      console.log("getTicket request", event.arguments);
      const ticketNumber = event.arguments.ticketNumber;
      const ticket = await Ticket.findOne({
        ticketNumber,
      });
      console.log("getTicket lookup", {
        found: Boolean(ticket),
        ticketNumber,
      });

      if (!ticket) {
        throw new Error("Ticket not found");
      }

      const booking = await Booking.findById(ticket.bookingId);
      const eventDoc = await Event.findById(ticket.eventId);

      return {
        ticketNumber: ticket.ticketNumber,
        customerName: booking ? booking.customerName : null,
        eventName: eventDoc ? eventDoc.title : null,
        venue: eventDoc ? eventDoc.venue : null,
        qrCodeUrl: ticket.qrCodeUrl,
      };
    }
    default:
      throw new Error(`Unknown field ${fieldName}`);
  }
};
